import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createWaveCheckout } from "@/lib/wave/client";
import { MIN_PAYMENT_FCFA } from "@/lib/payments/constants";

// Pont public utilisé par l'app mobile pour initier un paiement Wave.
// createWaveCheckout() exige WAVE_API_KEY (secret serveur, jamais embarqué
// dans le client mobile) — cette route fait exactement ce que font
// initiateWavePayment()/initiateCommitteeWavePayment() côté web
// (apps/web/src/app/dashboard/paiements/actions.ts et dashboard/comite/actions.ts),
// mais avec un client Supabase scopé au token du mobile (pas de service_role) :
// RLS et auth.uid() se comportent identiquement à la session par cookie du web.
type CheckoutKind = "player" | "committee";

export async function POST(request: Request) {
  let body: { kind?: string; due_id?: string; amount?: number; return_path?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const kind = body.kind;
  const dueId = String(body.due_id ?? "");
  const amount = Number(body.amount ?? 0);
  const returnPath = String(body.return_path ?? "").replace(/^\/+/, "");

  if ((kind !== "player" && kind !== "committee") || !dueId || !returnPath || !Number.isFinite(amount)) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (amount < MIN_PAYMENT_FCFA) {
    return NextResponse.json({ error: "invalid_amount" }, { status: 400 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return NextResponse.json({ error: "server_misconfigured" }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { data: waveFlag } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "wave_direct_enabled")
    .maybeSingle();
  if (String(waveFlag?.value ?? "").trim().toLowerCase() !== "true") {
    return NextResponse.json({ error: "wave_disabled" }, { status: 503 });
  }

  if (kind === "player") {
    const { data: due } = await supabase
      .from("player_dues")
      .select("id, remaining_amount")
      .eq("id", dueId)
      .maybeSingle();

    if (!due || amount > Number(due.remaining_amount)) {
      return NextResponse.json({ error: "invalid_due" }, { status: 400 });
    }
  }

  const prefix = kind === "player" ? "due" : "comite";
  const ref = `${prefix}-${dueId}-${Date.now()}`;
  const deepLinkBase = `safflefc://${returnPath}`;

  let checkout;
  try {
    checkout = await createWaveCheckout({
      amount,
      clientReference: ref,
      successUrl: `${deepLinkBase}?wave=success`,
      errorUrl: `${deepLinkBase}?wave=error`,
    });
  } catch {
    return NextResponse.json({ error: "wave_unavailable" }, { status: 502 });
  }

  const rpcName = kind === "player" ? "initiate_wave_payment" : "initiate_committee_wave_payment";
  const { error: rpcError } = await supabase.rpc(rpcName, {
    p_due_id: dueId,
    p_amount: amount,
    p_wave_session_id: checkout.sessionId,
    p_wave_checkout_url: checkout.launchUrl,
  });

  if (rpcError) {
    return NextResponse.json({ error: "payment_init_failed" }, { status: 500 });
  }

  return NextResponse.json({ success: true, checkoutUrl: checkout.launchUrl });
}
