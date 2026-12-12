import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLinkedPlayerIds } from "@/lib/guardians";
import { attendanceRate } from "@/lib/convocations/constants";
import { EmptyState } from "@/components/empty-state";

/** Un objectif : voir mes chiffres (présence, buts, passes). Jamais discipline ni médical. */
export default async function PlayerStatsPage() {
  const { user, profile } = await requireUser();
  const supabase = await createClient();
  const playerIds = await getLinkedPlayerIds(supabase, user.id);

  if (playerIds.length === 0) {
    return (
      <DashboardShell title="Mes statistiques" userName={profile.full_name || "Utilisateur"} userRole={profile.role}>
        <EmptyState message="Aucun joueur lié à ce compte." />
      </DashboardShell>
    );
  }

  const [{ data: players }, { data: attendance }, { data: events }, { data: equipment }] = await Promise.all([
    supabase.from("players").select("id, first_name, last_name").in("id", playerIds),
    supabase.from("convocation_entries").select("player_id, attendance_status").in("player_id", playerIds),
    supabase.from("match_events").select("player_id, event_type").in("player_id", playerIds),
    supabase.from("player_equipment").select("player_id, shoe_loaned, shoe_size").in("player_id", playerIds),
  ]);

  return (
    <DashboardShell
      title="Mes statistiques"
      breadcrumbs={[{ label: "Joueur", href: "/dashboard" }, { label: "Statistiques" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {(players ?? []).map((p) => {
          const rate = attendanceRate((attendance ?? []).filter((a) => a.player_id === p.id).map((a) => a.attendance_status));
          const count = (type: string) => (events ?? []).filter((e) => e.player_id === p.id && e.event_type === type).length;
          return (
            <section key={p.id} className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-green-900">{p.first_name} {p.last_name}</h2>
              <dl className="mt-3 grid grid-cols-3 gap-3 text-center text-sm">
                <div><dt className="text-xs text-slate-500">Présence</dt><dd className="text-xl font-semibold text-green-900">{rate === null ? "—" : `${rate} %`}</dd></div>
                <div><dt className="text-xs text-slate-500">Buts</dt><dd className="text-xl font-semibold text-green-900">{count("goal")}</dd></div>
                <div><dt className="text-xs text-slate-500">Passes</dt><dd className="text-xl font-semibold text-green-900">{count("assist")}</dd></div>
              </dl>
              {(() => {
                const eq = (equipment ?? []).find((e) => e.player_id === p.id);
                return eq?.shoe_loaned ? <p className="mt-3 text-xs text-amber-700">Chaussures prêtées par le club{eq.shoe_size ? ` (pointure ${eq.shoe_size})` : ""} : à rendre en fin de saison.</p> : null;
              })()}
            </section>
          );
        })}
      </div>
    </DashboardShell>
  );
}
