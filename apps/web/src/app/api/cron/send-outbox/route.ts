import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Envoie la file `notification_outbox` (SMS / WhatsApp) via un fournisseur HTTP configurable.
 * Variables : CRON_SECRET, MESSAGING_WEBHOOK_URL, MESSAGING_WEBHOOK_TOKEN (optionnel).
 * Le fournisseur reçoit : { channel, to, message } et doit répondre 2xx en cas de succès.
 * Les canaux « push » sont marqués « skipped » : le push mobile n'est pas branché.
 * Heures silencieuses : le Côte d'Ivoire est à UTC+0, on compare donc l'heure UTC.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const admin = createAdminClient();
  const webhook = process.env.MESSAGING_WEBHOOK_URL;
  if (!admin) return NextResponse.json({ error: "Clé de service absente" }, { status: 500 });
  if (!webhook) return NextResponse.json({ error: "Aucun fournisseur configuré (MESSAGING_WEBHOOK_URL)" }, { status: 503 });

  const { data: queued } = await admin
    .from("notification_outbox")
    .select("id, user_id, channel, title, body")
    .eq("status", "queued")
    .order("created_at")
    .limit(100);

  const userIds = [...new Set((queued ?? []).map((q) => q.user_id))];
  const [{ data: profiles }, { data: prefs }] = userIds.length
    ? await Promise.all([
        admin.from("profiles").select("id, phone").in("id", userIds),
        admin.from("notification_preferences").select("user_id, quiet_start, quiet_end").in("user_id", userIds),
      ])
    : [{ data: [] }, { data: [] }];

  const nowHm = new Date().toISOString().slice(11, 16);
  const inQuiet = (start?: string | null, end?: string | null) => {
    if (!start || !end) return false;
    const s = start.slice(0, 5);
    const e = end.slice(0, 5);
    return s <= e ? nowHm >= s && nowHm < e : nowHm >= s || nowHm < e;
  };

  let sent = 0, failed = 0, skipped = 0, held = 0;
  for (const item of queued ?? []) {
    const pref = prefs?.find((p) => p.user_id === item.user_id);
    if (inQuiet(pref?.quiet_start, pref?.quiet_end)) { held += 1; continue; } // reste en file
    const phone = profiles?.find((p) => p.id === item.user_id)?.phone;

    if (item.channel === "push" || !phone) {
      await admin.from("notification_outbox").update({ status: "skipped", error: item.channel === "push" ? "push non branché" : "pas de téléphone" }).eq("id", item.id);
      skipped += 1;
      continue;
    }
    try {
      const res = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(process.env.MESSAGING_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.MESSAGING_WEBHOOK_TOKEN}` } : {}) },
        body: JSON.stringify({ channel: item.channel, to: phone, message: `${item.title} — ${item.body}` }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await admin.from("notification_outbox").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", item.id);
      sent += 1;
    } catch (e) {
      await admin.from("notification_outbox").update({ status: "failed", error: e instanceof Error ? e.message.slice(0, 200) : "erreur" }).eq("id", item.id);
      failed += 1;
    }
  }
  return NextResponse.json({ sent, failed, skipped, held });
}
