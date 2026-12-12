import Link from "next/link";
import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLinkedPlayerIds } from "@/lib/guardians";
import { navActionClass } from "@/lib/dashboard-ui";
import { EmptyState } from "@/components/empty-state";

const fmt = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} FCFA`;

/** Un objectif : voir, mois par mois, ce qui reste à payer pour mes enfants. */
export default async function EcheancierPage() {
  const { user, profile } = await requireUser();
  const supabase = await createClient();
  const playerIds = await getLinkedPlayerIds(supabase, user.id);

  const { data: dues } = playerIds.length
    ? await supabase
        .from("player_dues")
        .select("id, label, amount_due, amount_paid, remaining_amount, due_date, players ( first_name, last_name )")
        .in("player_id", playerIds)
        .order("due_date", { ascending: true, nullsFirst: false })
    : { data: [] };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <DashboardShell
      title="Échéancier des cotisations"
      breadcrumbs={[{ label: "Parent", href: "/dashboard/parent" }, { label: "Échéancier" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={<Link href="/dashboard/parent/paiements" className={navActionClass}>Payer</Link>}
    >
      {!dues || dues.length === 0 ? (
        <EmptyState message="Aucune échéance enregistrée." />
      ) : (
        <ul className="space-y-2">
          {dues.map((d) => {
            const player = Array.isArray(d.players) ? d.players[0] : d.players;
            const settled = Number(d.remaining_amount) <= 0;
            const late = !settled && d.due_date && d.due_date < today;
            return (
              <li key={d.id} className="flex items-center justify-between rounded-2xl border border-green-200 bg-white p-4 text-sm shadow-sm">
                <div>
                  <p className="font-medium text-green-900">{d.label}{player ? ` — ${player.first_name}` : ""}</p>
                  <p className="text-xs text-slate-500">
                    Échéance : {d.due_date ? new Intl.DateTimeFormat("fr-CI", { dateStyle: "medium" }).format(new Date(d.due_date)) : "—"}
                  </p>
                </div>
                <p className={settled ? "text-green-700" : late ? "font-semibold text-red-700" : "text-amber-700"}>
                  {settled ? "Réglé" : `${late ? "En retard · " : ""}reste ${fmt(Number(d.remaining_amount))}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}
