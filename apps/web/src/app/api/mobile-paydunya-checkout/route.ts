import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MIN_PAYMENT_FCFA } from "@/lib/payments/constants";
import {
  initiateCommitteePaydunyaCheckout,
  initiatePlayerPaydunyaCheckout,
} from "@/lib/paydunya/initiate";

type CheckoutKind = "player" | "committee";

async function isPaydunyaEnabled(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "paydunya_enabled")
    .maybeSingle();
  return String(data?.value ?? "").trim().toLowerCase() === "true";
}

/**
 * Pont mobile PayDunya — secrets serveur uniquement.
 * Même ordre prepare → create → attach que le web.
 * Deep links : safflefc://{return_path}?paydunya=success|cancel
 */
export async function POST(request: Request) {
  let body: {
    kind?: string;
    due_id?: string;
    amount?: number;
    return_path?: string;
  };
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

  const kind = body.kind as CheckoutKind | undefined;
  const dueId = String(body.due_id ?? "");
  const amount = Number(body.amount ?? 0);
  const returnPath = String(body.return_path ?? "").replace(/^\/+/, "");

  if (
    (kind !== "player" && kind !== "committee") ||
    !dueId ||
    !returnPath ||
    !Number.isFinite(amount)
  ) {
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

  if (!(await isPaydunyaEnabled(supabase))) {
    return NextResponse.json({ error: "paydunya_disabled" }, { status: 503 });
  }

  let dueLabel = "Cotisation";

  if (kind === "player") {
    const { data: due } = await supabase
      .from("player_dues")
      .select("id, remaining_amount, label")
      .eq("id", dueId)
      .maybeSingle();

    if (!due || amount > Number(due.remaining_amount)) {
      return NextResponse.json({ error: "invalid_due" }, { status: 400 });
    }
    dueLabel = due.label ?? dueLabel;
  } else {
    const { data: due } = await supabase
      .from("committee_dues")
      .select("id, amount_due, amount_paid, label")
      .eq("id", dueId)
      .maybeSingle();

    const remaining = due
      ? Number(due.amount_due) - Number(due.amount_paid)
      : 0;

    if (!due || amount > remaining) {
      return NextResponse.json({ error: "invalid_due" }, { status: 400 });
    }
    dueLabel = due.label ?? "Cotisation comité";
  }

  const result =
    kind === "player"
      ? await initiatePlayerPaydunyaCheckout({
          supabase,
          dueId,
          amount,
          dueLabel,
          returnPath,
        })
      : await initiateCommitteePaydunyaCheckout({
          supabase,
          dueId,
          amount,
          dueLabel,
          returnPath,
        });

  if (!result.ok) {
    if (result.error === "paydunya_unknown") {
      return NextResponse.json(
        { error: "paydunya_unknown", paymentId: result.paymentId },
        { status: 502 },
      );
    }
    return NextResponse.json(
      { error: result.error },
      { status: result.error === "prepare_failed" ? 400 : 502 },
    );
  }

  return NextResponse.json({
    success: true,
    checkoutUrl: result.checkoutUrl,
  });
}
