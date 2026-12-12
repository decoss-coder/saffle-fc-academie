import { DashboardShell, requireCommitteeViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { attendanceRate } from "@/lib/convocations/constants";
import { resolvePlayerTeam } from "@/lib/players/constants";

const fmt = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} FCFA`;

/** Un objectif : lire en un coup d'œil la santé du club (effectifs, présence, impayés). */
export default async function SynthesePage() {
  const { user, profile } = await requireCommitteeViewer();
  const supabase = await createClient();

  const [{ data: players }, { data: attendance }, { data: dues }] = await Promise.all([
    supabase.from("players").select("id, team, category").eq("is_archived", false),
    supabase.from("convocation_entries").select("player_id, attendance_status"),
    supabase.from("player_dues").select("amount_due, amount_paid, remaining_amount"),
  ]);

  const teamOf = new Map((players ?? []).map((p) => [p.id, resolvePlayerTeam(p) ?? "Sans équipe"]));
  const headcount = new Map<string, number>();
  for (const t of teamOf.values()) headcount.set(t, (headcount.get(t) ?? 0) + 1);

  const presenceByTeam = new Map<string, Array<string | null>>();
  for (const a of attendance ?? []) {
    const t = teamOf.get(a.player_id);
    if (!t) continue;
    presenceByTeam.set(t, [...(presenceByTeam.get(t) ?? []), a.attendance_status]);
  }

  const due = (dues ?? []).reduce((s, d) => s + Number(d.amount_due), 0);
  const paid = (dues ?? []).reduce((s, d) => s + Number(d.amount_paid), 0);
  const remaining = (dues ?? []).reduce((s, d) => s + Number(d.remaining_amount), 0);

  return (
    <DashboardShell
      title="Synthèse du club"
      breadcrumbs={[{ label: "Administration", href: "/dashboard" }, { label: "Comité", href: "/dashboard/comite" }, { label: "Synthèse" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm"><p className="text-xs text-slate-500">Joueurs actifs</p><p className="text-2xl font-semibold text-green-900">{players?.length ?? 0}</p></div>
        <div className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm"><p className="text-xs text-slate-500">Cotisations encaissées</p><p className="text-2xl font-semibold text-green-900">{fmt(paid)}</p><p className="text-xs text-slate-500">sur {fmt(due)}</p></div>
        <div className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm"><p className="text-xs text-slate-500">Reste à encaisser</p><p className="text-2xl font-semibold text-red-700">{fmt(remaining)}</p></div>
      </section>
      <section className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-green-900">Par équipe</h2>
        <table className="mt-3 w-full text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-1">Équipe</th><th>Effectif</th><th>Présence</th></tr></thead>
          <tbody>
            {[...headcount.entries()].map(([team, n]) => {
              const rate = attendanceRate(presenceByTeam.get(team) ?? []);
              return <tr key={team} className="border-t border-green-100"><td className="py-2 font-medium text-green-900">{team}</td><td>{n}</td><td>{rate === null ? "—" : `${rate} %`}</td></tr>;
            })}
          </tbody>
        </table>
      </section>
    </DashboardShell>
  );
}
