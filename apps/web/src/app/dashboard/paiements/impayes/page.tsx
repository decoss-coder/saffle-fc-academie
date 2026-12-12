import Link from "next/link";
import { DashboardShell } from "@/lib/auth";
import { requireFinanceViewer } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { resolvePlayerTeam } from "@/lib/players/constants";
import { navActionClass } from "@/lib/dashboard-ui";
import { EmptyState } from "@/components/empty-state";
import { InfoBanner } from "@/components/info-banner";
import { canManagePayments } from "@/lib/auth";
import { remindDue } from "./actions";

const fmt = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} FCFA`;

/** Un objectif : savoir qui doit combien, par équipe. */
export default async function ImpayesPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const { user, profile } = await requireFinanceViewer();
  const supabase = await createClient();

  const { data: dues } = await supabase
    .from("player_dues")
    .select("id, label, remaining_amount, due_date, players ( first_name, last_name, team, category )")
    .gt("remaining_amount", 0)
    .order("due_date", { ascending: true, nullsFirst: false });

  const canRemind = canManagePayments(profile.role, profile.isSuperAdmin);
  const today = new Date().toISOString().slice(0, 10);
  const byTeam = new Map<string, { total: number; late: number; count: number }>();
  for (const d of dues ?? []) {
    const p = Array.isArray(d.players) ? d.players[0] : d.players;
    const team = (p && resolvePlayerTeam(p)) ?? "Sans équipe";
    const cur = byTeam.get(team) ?? { total: 0, late: 0, count: 0 };
    cur.total += Number(d.remaining_amount);
    cur.count += 1;
    if (d.due_date && d.due_date < today) cur.late += Number(d.remaining_amount);
    byTeam.set(team, cur);
  }

  return (
    <DashboardShell
      title="Impayés par équipe"
      breadcrumbs={[{ label: "Finance", href: "/dashboard/paiements" }, { label: "Impayés" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={
        <div className="flex gap-2">
          <a href="/api/export/paiements" className={navActionClass}>Exporter (Excel)</a>
          <Link href="/dashboard/paiements" className={navActionClass}>Retour</Link>
        </div>
      }
    >
      {msg ? <InfoBanner title="Relance"><p>{msg}</p></InfoBanner> : null}
      {byTeam.size === 0 ? (
        <EmptyState message="Aucun impayé." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {[...byTeam.entries()].map(([team, v]) => (
            <section key={team} className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-green-900">{team}</h2>
              <p className="mt-2 text-2xl font-semibold text-green-900">{fmt(v.total)}</p>
              <p className="text-sm text-slate-600">{v.count} échéance(s) · dont {fmt(v.late)} en retard</p>
            </section>
          ))}
        </div>
      )}
      {canRemind && (dues ?? []).length > 0 ? (
        <section className="space-y-2">
          <h2 className="font-semibold text-green-900">Échéances à relancer</h2>
          <ul className="space-y-2">
            {(dues ?? []).slice(0, 100).map((d) => {
              const p = Array.isArray(d.players) ? d.players[0] : d.players;
              return (
                <li key={d.id} className="flex items-center justify-between rounded-2xl border border-green-200 bg-white p-3 text-sm shadow-sm">
                  <span>{p ? `${p.last_name} ${p.first_name}` : "Joueur"} · {d.label} · {fmt(Number(d.remaining_amount))}</span>
                  <form action={remindDue}><input type="hidden" name="due_id" value={d.id} /><button className="text-xs underline">Relancer</button></form>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </DashboardShell>
  );
}
