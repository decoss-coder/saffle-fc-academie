import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/empty-state";

/** Un objectif : voir les derniers résultats de l'équipe de mon enfant. */
export default async function ResultatsPage() {
  const { user, profile } = await requireUser();
  const supabase = await createClient();
  const { data: results } = await supabase.rpc("family_match_results");

  return (
    <DashboardShell
      title="Résultats"
      breadcrumbs={[{ label: "Parent", href: "/dashboard/parent" }, { label: "Résultats" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      {!results || results.length === 0 ? (
        <EmptyState message="Aucun résultat publié pour l'instant." />
      ) : (
        <ul className="space-y-2">
          {results.map((r: { id: string; team: string; title: string; opponent: string | null; match_date: string; score_home: number; score_away: number }) => (
            <li key={r.id} className="flex items-center justify-between rounded-2xl border border-green-200 bg-white p-4 text-sm shadow-sm">
              <span>
                <strong className="text-green-900">{r.team}</strong> · {r.title}
                {r.opponent ? ` contre ${r.opponent}` : ""}
                <span className="ml-2 text-xs text-slate-500">{new Intl.DateTimeFormat("fr-CI", { dateStyle: "medium" }).format(new Date(r.match_date))}</span>
              </span>
              <span className="text-lg font-semibold text-green-900">{r.score_home} – {r.score_away}</span>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
