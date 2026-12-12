import { DashboardShell, requireCommitteeViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { primaryActionClass } from "@/lib/dashboard-ui";
import { EmptyState } from "@/components/empty-state";
import { InfoBanner } from "@/components/info-banner";
import { addMinutes } from "./actions";

/** Un objectif : garder la trace des décisions de chaque réunion. */
export default async function PvPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { user, profile } = await requireCommitteeViewer();
  const supabase = await createClient();
  const { data: minutes } = await supabase.from("meeting_minutes").select("*").order("meeting_date", { ascending: false });
  const canWrite = ["admin", "president", "board"].includes(profile.role) || profile.isSuperAdmin;

  return (
    <DashboardShell
      title="Procès-verbaux"
      breadcrumbs={[{ label: "Comité", href: "/dashboard/comite" }, { label: "Procès-verbaux" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      {error ? <InfoBanner title="Erreur"><p>{error}</p></InfoBanner> : null}
      {canWrite ? (
        <form action={addMinutes} className="space-y-3 rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
          <div className="flex gap-3">
            <input type="date" name="meeting_date" required className="rounded-xl border border-green-200 px-3 py-2 text-sm" />
            <input name="title" required placeholder="Objet de la réunion" className="flex-1 rounded-xl border border-green-200 px-3 py-2 text-sm" />
          </div>
          <input name="attendees" placeholder="Présents" className="w-full rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <textarea name="decisions" required rows={4} placeholder="Décisions prises" className="w-full rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <input name="responsible" placeholder="Responsable du suivi" className="w-full rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <button className={primaryActionClass}>Enregistrer</button>
        </form>
      ) : null}
      {!minutes || minutes.length === 0 ? <EmptyState message="Aucun procès-verbal." /> : (
        <ul className="space-y-3">
          {minutes.map((m) => (
            <li key={m.id} className="rounded-2xl border border-green-200 bg-white p-5 text-sm shadow-sm">
              <p className="font-semibold text-green-900">{m.title} · {new Intl.DateTimeFormat("fr-CI", { dateStyle: "long" }).format(new Date(m.meeting_date))}</p>
              {m.attendees ? <p className="text-xs text-slate-500">Présents : {m.attendees}</p> : null}
              <p className="mt-2 whitespace-pre-line text-slate-700">{m.decisions}</p>
              {m.responsible ? <p className="mt-2 text-xs text-slate-500">Suivi : {m.responsible}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
