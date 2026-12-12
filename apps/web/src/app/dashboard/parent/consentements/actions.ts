"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const KINDS = new Set(["image_rights", "outing", "medical"]);

export async function setConsent(formData: FormData): Promise<void> {
  const { user } = await requireUser();
  const supabase = await createClient();
  const playerId = String(formData.get("player_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const granted = formData.get("granted") === "yes";
  if (!playerId || !KINDS.has(kind)) return;

  // La RLS exige d'être tuteur lié à ce joueur ; sinon l'écriture est refusée.
  await supabase.from("player_consents").upsert(
    { player_id: playerId, kind, granted, signed_by: user.id, signed_at: new Date().toISOString() },
    { onConflict: "player_id,kind" },
  );
  revalidateDashboard("/dashboard/parent/consentements");
}
