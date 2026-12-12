import { DashboardShell, requireClubViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/empty-state";

/** Un objectif : voir qui marque et qui fait marquer. */
export default async function ClassementPage({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  const { saison } = await searchParams;
  const { user, profile } = await requireClubViewer();
  const supabase = await createClient();
  const { data: seasons } = await supabase.from("seasons").select("id, name, start_date, end_date").order("start_date", { ascending: false });
  const season = seasons?.find((x) => x.id === saison) ?? null;
  let eventsQuery = supabase.from("match_events").select("player_id, event_type, club_matches!inner ( match_date )").in("event_type", ["goal", "assist"]);
  if (season) eventsQuery = eventsQuery.gte("club_matches.match_date", `${season.start_date}T00:00:00Z`).lte("club_matches.match_date", `${season.end_date}T23:59:59Z`);
  const { data: events } = await eventsQuery;
  const ids = [...new Set((events ?? []).map((e) => e.player_id))];
  const { data: players } = ids.length ? await supabase.from("players").select("id, first_name, last_name, team").in("id", ids) : { data: [] };

  const rows = ids.map((id) => {
    const p = players?.find((x) => x.id === id);
    return {
      id,
      name: p ? `${p.last_name} ${p.first_name}` : "Joueur",
      team: p?.team ?? "—",
      goals: (events ?? []).filter((e) => e.player_id === id && e.event_type === "goal").length,
      assists: (events ?? []).filter((e) => e.player_id === id && e.event_type === "assist").length,
    };
  }).sort((a, b) => b.goals - a.goals || b.assists - a.assists);

  return (
    <DashboardShell
      title="Buteurs et passeurs"
      breadcrumbs={[{ label: "Club", href: "/dashboard/club" }, { label: "Classement" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      <form className="flex gap-2 text-sm">
        <select name="saison" defaultValue={season?.id ?? ""} className="rounded-xl border border-green-200 px-3 py-2">
          <option value="">Toutes les saisons</option>
          {(seasons ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <button className="rounded-full border border-slate-300 px-4 py-2">Afficher</button>
      </form>
      {rows.length === 0 ? <EmptyState message="Aucun but ni passe enregistrés." /> : (
        <table className="w-full rounded-2xl border border-green-200 bg-white text-sm shadow-sm">
          <thead><tr className="text-left text-slate-500"><th className="p-3">Joueur</th><th>Équipe</th><th>Buts</th><th>Passes</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-green-100"><td className="p-3 font-medium text-green-900">{r.name}</td><td>{r.team}</td><td>{r.goals}</td><td>{r.assists}</td></tr>)}</tbody>
        </table>
      )}
    </DashboardShell>
  );
}
