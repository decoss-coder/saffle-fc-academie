import { DashboardShell, requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { primaryActionClass } from "@/lib/dashboard-ui";
import { createSeason, activateSeason } from "./actions";

/** Un objectif : ouvrir une saison et choisir celle qui est active. */
export default async function SaisonsPage() {
  const { user, profile } = await requireAdmin();
  const supabase = await createClient();
  const { data: seasons } = await supabase.from("seasons").select("*").order("start_date", { ascending: false });

  return (
    <DashboardShell
      title="Saisons"
      breadcrumbs={[{ label: "Administration", href: "/dashboard" }, { label: "Saisons" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={<div className="flex gap-2"><a href="/dashboard/joueurs/import" className="rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-medium text-slate-700">Importer des joueurs</a><a href="/api/export/joueurs" className="rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-medium text-slate-700">Exporter les joueurs</a></div>}
    >
      <form action={createSeason} className="flex flex-wrap gap-3 rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
        <input name="name" required placeholder="2026-2027" className="rounded-xl border border-green-200 px-3 py-2 text-sm" />
        <input type="date" name="start_date" required className="rounded-xl border border-green-200 px-3 py-2 text-sm" />
        <input type="date" name="end_date" required className="rounded-xl border border-green-200 px-3 py-2 text-sm" />
        <button className={primaryActionClass}>Créer</button>
      </form>
      <ul className="space-y-2">
        {(seasons ?? []).map((s) => (
          <li key={s.id} className="flex items-center justify-between rounded-2xl border border-green-200 bg-white p-4 text-sm shadow-sm">
            <span className="font-medium text-green-900">{s.name} <span className="text-xs text-slate-500">({s.start_date} → {s.end_date})</span></span>
            {s.is_active ? <span className="text-green-700">Active</span> : (
              <form action={activateSeason}><input type="hidden" name="id" value={s.id} /><button className="text-xs underline">Activer</button></form>
            )}
          </li>
        ))}
      </ul>
    </DashboardShell>
  );
}
