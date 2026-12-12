"use server";

import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { revalidateDashboard } from "@/lib/revalidate";
import { COACH_TEAM_OPTIONS } from "@/lib/teams";

export type TeamAssignmentState = { error?: string; success?: string };

/** Remplace l'ensemble des équipes d'un coach (une seule action = un résultat). */
export async function saveCoachTeams(
  _prev: TeamAssignmentState,
  formData: FormData,
): Promise<TeamAssignmentState> {
  const { user } = await requireAdmin();
  const supabase = await createClient();

  const coachId = String(formData.get("coach_user_id") ?? "");
  const teams = formData.getAll("teams").map(String);
  const allowed = new Set(COACH_TEAM_OPTIONS.map((o) => o.value));

  if (!coachId) return { error: "Coach introuvable." };
  if (teams.some((t) => !allowed.has(t))) {
    return { error: "Équipe non reconnue." };
  }

  // « Toutes les équipes » remplace les choix individuels.
  const next = teams.includes("*") ? ["*"] : [...new Set(teams)];

  const { data: coach } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", coachId)
    .maybeSingle();
  if (!coach || coach.role !== "coach") {
    return { error: "Ce compte n'est pas un coach." };
  }

  const { error: deleteError } = await supabase
    .from("coach_team_assignments")
    .delete()
    .eq("coach_user_id", coachId);
  if (deleteError) return { error: "Impossible de mettre à jour les équipes." };

  if (next.length > 0) {
    const { error: insertError } = await supabase
      .from("coach_team_assignments")
      .insert(
        next.map((team) => ({
          coach_user_id: coachId,
          team,
          created_by: user.id,
        })),
      );
    if (insertError) {
      return { error: "Équipes supprimées mais non réenregistrées : réessayez." };
    }
  }

  revalidateDashboard("/dashboard/admin/equipes", "/dashboard/joueurs");
  return {
    success:
      next.length === 0
        ? "Ce coach n'a plus aucune équipe : il ne voit plus aucun joueur."
        : "Équipes enregistrées.",
  };
}
