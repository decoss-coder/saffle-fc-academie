import { DashboardShell, requireCommitteeViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { primaryActionClass } from "@/lib/dashboard-ui";
import { EmptyState } from "@/components/empty-state";
import { addProject, setProjectStatus } from "./actions";

const LABELS: Record<string, string> = { todo: "À faire", doing: "En cours", done: "Terminé" };

/** Un objectif : suivre les projets du club (responsable, échéance, statut). */
export default async function ProjetsPage() {
  const { user, profile } = await requireCommitteeViewer();
  const supabase = await createClient();
  const { data: projects } = await supabase.from("club_projects").select("*").order("due_date", { ascending: true, nullsFirst: false });
  const canWrite = ["admin", "president", "board"].includes(profile.role) || profile.isSuperAdmin;

  return (
    <DashboardShell
      title="Projets du club"
      breadcrumbs={[{ label: "Comité", href: "/dashboard/comite" }, { label: "Projets" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      {canWrite ? (
        <form action={addProject} className="flex flex-wrap gap-3 rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
          <input name="title" required placeholder="Projet" className="flex-1 rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <input name="owner_name" placeholder="Responsable" className="rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <input type="date" name="due_date" className="rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <button className={primaryActionClass}>Ajouter</button>
        </form>
      ) : null}
      {!projects || projects.length === 0 ? <EmptyState message="Aucun projet." /> : (
        <ul className="space-y-2">
          {projects.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-2xl border border-green-200 bg-white p-4 text-sm shadow-sm">
              <div>
                <p className="font-medium text-green-900">{p.title}</p>
                <p className="text-xs text-slate-500">{p.owner_name ?? "Sans responsable"} · {p.due_date ?? "sans échéance"}</p>
              </div>
              {canWrite ? (
                <form action={setProjectStatus} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <select name="status" defaultValue={p.status} className="rounded-xl border border-green-200 px-2 py-1">
                    {Object.entries(LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <button className="text-xs underline">OK</button>
                </form>
              ) : <span>{LABELS[p.status]}</span>}
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
