"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { redirect } from "next/navigation";
import { requireTreasurer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Met en file un rappel pour les tuteurs d'une échéance (un rappel manuel par jour et par échéance). */
export async function remindDue(formData: FormData): Promise<void> {
  await requireTreasurer();
  const dueId = String(formData.get("due_id") ?? "");
  const back = "/dashboard/paiements/impayes";
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!dueId || !admin) redirect(`${back}?msg=${encodeURIComponent("Relance indisponible (clé de service absente).")}`);

  const { data: due } = await supabase
    .from("player_dues")
    .select("id, label, remaining_amount, player_id")
    .eq("id", dueId)
    .gt("remaining_amount", 0)
    .maybeSingle();
  if (!due) redirect(`${back}?msg=${encodeURIComponent("Échéance introuvable ou déjà réglée.")}`);

  const { data: guardians } = await supabase.from("player_guardians").select("guardian_id").eq("player_id", due.player_id);
  if (!guardians?.length) redirect(`${back}?msg=${encodeURIComponent("Aucun parent lié à ce joueur.")}`);

  const day = new Date().toISOString().slice(0, 10);
  const rows = guardians.map((g) => ({
    user_id: g.guardian_id,
    channel: "push",
    title: "Rappel de cotisation",
    body: `${due.label} — reste ${due.remaining_amount} FCFA.`,
    link: "/dashboard/parent/paiements",
    dedupe_key: `manual:${due.id}:${day}`,
  }));
  await admin.from("notification_outbox").upsert(rows, { onConflict: "user_id,channel,dedupe_key", ignoreDuplicates: true });

  revalidateDashboard(back);
  redirect(`${back}?msg=${encodeURIComponent("Rappel mis en file pour les parents.")}`);
}
