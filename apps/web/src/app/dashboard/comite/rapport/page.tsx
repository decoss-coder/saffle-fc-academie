import { DashboardShell, requireCommitteeViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { attendanceRate } from "@/lib/convocations/constants";
import { resolvePlayerTeam } from "@/lib/players/constants";

const fmt = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} FCFA`;

/** Un objectif : produire le rapport du mois, à enregistrer en PDF via « Imprimer ». */
export default async function RapportPage({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const { mois } = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(mois ?? "") ? (mois as string) : new Date().toISOString().slice(0, 7);
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);

  const { user, profile } = await requireCommitteeViewer();
  const supabase = await createClient();

  const [{ data: players }, { data: sessions }, { data: payments }, { data: dues }, { data: matches }] = await Promise.all([
    supabase.from("players").select("id, team, category").eq("is_archived", false),
    supabase.from("convocation_entries").select("player_id, attendance_status, convocations!inner ( event_date, event_type )").eq("convocations.event_type", "training").gte("convocations.event_date", start.toISOString()).lt("convocations.event_date", end.toISOString()),
    supabase.from("payments").select("amount, created_at").gte("created_at", start.toISOString()).lt("created_at", end.toISOString()),
    supabase.from("player_dues").select("remaining_amount"),
    supabase.from("club_matches").select("title, team, opponent, score_home, score_away, match_date").gte("match_date", start.toISOString()).lt("match_date", end.toISOString()).order("match_date"),
  ]);

  const teamOf = new Map((players ?? []).map((p) => [p.id, resolvePlayerTeam(p) ?? "Sans équipe"]));
  const byTeam = new Map<string, Array<string | null>>();
  for (const s of sessions ?? []) byTeam.set(teamOf.get(s.player_id) ?? "Sans équipe", [...(byTeam.get(teamOf.get(s.player_id) ?? "Sans équipe") ?? []), s.attendance_status]);
  const collected = (payments ?? []).reduce((s, p) => s + Number(p.amount), 0);
  const outstanding = (dues ?? []).reduce((s, d) => s + Number(d.remaining_amount), 0);

  return (
    <DashboardShell
      title={`Rapport mensuel — ${month}`}
      breadcrumbs={[{ label: "Comité", href: "/dashboard/comite" }, { label: "Rapport" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={<form className="flex gap-2 print:hidden"><input type="month" name="mois" defaultValue={month} className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm" /><button className="rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm">Afficher</button></form>}
    >
      <section className="space-y-4 rounded-2xl border border-green-200 bg-white p-6 text-sm shadow-sm">
        <p><strong>Effectif actif :</strong> {players?.length ?? 0} joueurs</p>
        <p><strong>Encaissé ce mois :</strong> {fmt(collected)} · <strong>Reste à encaisser (total) :</strong> {fmt(outstanding)}</p>
        <div>
          <h2 className="font-semibold text-green-900">Présence aux entraînements</h2>
          <ul className="mt-1 list-disc pl-5">
            {[...byTeam.entries()].map(([t, st]) => <li key={t}>{t} : {attendanceRate(st) === null ? "non pointée" : `${attendanceRate(st)} %`}</li>)}
            {byTeam.size === 0 ? <li>Aucun entraînement pointé ce mois.</li> : null}
          </ul>
        </div>
        <div>
          <h2 className="font-semibold text-green-900">Matchs</h2>
          <ul className="mt-1 list-disc pl-5">
            {(matches ?? []).map((m, i) => <li key={i}>{m.team} — {m.title}{m.opponent ? ` contre ${m.opponent}` : ""} : {m.score_home ?? "?"} – {m.score_away ?? "?"}</li>)}
            {(matches ?? []).length === 0 ? <li>Aucun match ce mois.</li> : null}
          </ul>
        </div>
        <p className="text-xs text-slate-500 print:hidden">Pour obtenir un PDF : Imprimer → Enregistrer au format PDF.</p>
      </section>
    </DashboardShell>
  );
}
