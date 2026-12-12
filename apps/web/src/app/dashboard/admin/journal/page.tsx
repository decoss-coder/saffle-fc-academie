import { DashboardShell, requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/empty-state";

/** Un objectif : voir qui a modifié quoi (présences, paiements). Aucune donnée sensible affichée. */
export default async function JournalPage() {
  const { user, profile } = await requireAdmin();
  const supabase = await createClient();

  const [{ data: attendance }, { data: payments }] = await Promise.all([
    supabase.from("attendance_history").select("id, old_status, new_status, changed_at, changed_by").order("changed_at", { ascending: false }).limit(50),
    supabase.from("payment_audit_logs").select("id, action, user_id, created_at").order("created_at", { ascending: false }).limit(50),
  ]);

  const ids = [...new Set([...(attendance ?? []).map((a) => a.changed_by), ...(payments ?? []).map((p) => p.user_id)].filter(Boolean))] as string[];
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = (id: string | null) => profiles?.find((p) => p.id === id)?.full_name ?? "—";

  const events = [
    ...(attendance ?? []).map((a) => ({ id: a.id, at: a.changed_at, who: name(a.changed_by), what: `Présence : ${a.old_status ?? "—"} → ${a.new_status ?? "—"}` })),
    ...(payments ?? []).map((p) => ({ id: p.id, at: p.created_at, who: name(p.user_id), what: `Paiement : ${p.action}` })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <DashboardShell
      title="Journal d'activité"
      breadcrumbs={[{ label: "Administration", href: "/dashboard" }, { label: "Journal" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      {events.length === 0 ? <EmptyState message="Aucune activité enregistrée." /> : (
        <ul className="space-y-2">
          {events.map((e) => (
            <li key={e.id} className="rounded-2xl border border-green-200 bg-white p-3 text-sm shadow-sm">
              <span className="font-medium text-green-900">{e.who}</span> — {e.what}
              <span className="ml-2 text-xs text-slate-500">{new Intl.DateTimeFormat("fr-CI", { dateStyle: "short", timeStyle: "short" }).format(new Date(e.at))}</span>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
