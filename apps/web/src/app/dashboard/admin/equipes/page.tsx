import Link from "next/link";
import { DashboardShell, requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { navActionClass } from "@/lib/dashboard-ui";
import { EmptyState } from "@/components/empty-state";
import { InfoBanner } from "@/components/info-banner";
import { CoachTeamForm } from "./team-form";

/** Un objectif : décider quelles équipes chaque coach peut voir. */
export default async function AdminEquipesPage() {
  const { user, profile } = await requireAdmin();
  const supabase = await createClient();

  const [{ data: coaches }, { data: assignments }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "coach")
      .order("full_name"),
    supabase.from("coach_team_assignments").select("coach_user_id, team"),
  ]);

  const teamsByCoach = new Map<string, string[]>();
  for (const row of assignments ?? []) {
    teamsByCoach.set(row.coach_user_id, [
      ...(teamsByCoach.get(row.coach_user_id) ?? []),
      row.team,
    ]);
  }

  return (
    <DashboardShell
      title="Équipes des coachs"
      breadcrumbs={[
        { label: "Administration", href: "/dashboard" },
        { label: "Équipes des coachs" },
      ]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={
        <Link href="/dashboard/admin/agents" className={navActionClass}>
          Retour aux agents
        </Link>
      }
    >
      <InfoBanner title="Qui voit quoi">
        <p>
          Un coach ne voit que les joueurs des équipes cochées. Sans équipe, il ne
          voit aucun joueur. « Toutes les équipes » convient au directeur sportif.
        </p>
      </InfoBanner>

      {!coaches || coaches.length === 0 ? (
        <EmptyState message="Aucun coach pour l'instant : un coach apparaît ici une fois son compte activé." />
      ) : (
        <div className="space-y-4">
          {coaches.map((coach) => (
            <CoachTeamForm
              key={coach.id}
              coachId={coach.id}
              coachName={coach.full_name ?? "Coach sans nom"}
              currentTeams={teamsByCoach.get(coach.id) ?? []}
            />
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
