import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLinkedPlayerIds } from "@/lib/guardians";
import { EmptyState } from "@/components/empty-state";
import { CONVOCATION_EVENT_TYPES } from "@/lib/convocations/constants";

/** Un objectif : voir mes prochaines séances et mes prochains matchs. */
export default async function PlayerPlanningPage() {
  const { user, profile } = await requireUser();
  const supabase = await createClient();
  const playerIds = await getLinkedPlayerIds(supabase, user.id);

  const { data: entries } = playerIds.length
    ? await supabase
        .from("convocation_entries")
        .select("id, response, convocations!inner ( title, event_type, event_date, location )")
        .in("player_id", playerIds)
        .gte("convocations.event_date", new Date().toISOString())
    : { data: [] };

  const rows = (entries ?? [])
    .map((e) => ({ id: e.id, response: e.response, c: Array.isArray(e.convocations) ? e.convocations[0] : e.convocations }))
    .filter((r) => r.c)
    .sort((a, b) => new Date(a.c!.event_date).getTime() - new Date(b.c!.event_date).getTime());

  return (
    <DashboardShell
      title="Mon planning"
      breadcrumbs={[{ label: "Joueur", href: "/dashboard" }, { label: "Planning" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      {rows.length === 0 ? (
        <EmptyState message="Aucune séance ni aucun match à venir." />
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-2xl border border-green-200 bg-white p-4 text-sm shadow-sm">
              <p className="font-medium text-green-900">{r.c!.title}</p>
              <p className="text-xs text-slate-500">
                {CONVOCATION_EVENT_TYPES.find((t) => t.value === r.c!.event_type)?.label ?? r.c!.event_type} ·{" "}
                {new Intl.DateTimeFormat("fr-CI", { dateStyle: "full", timeStyle: "short" }).format(new Date(r.c!.event_date))}
                {r.c!.location ? ` · ${r.c!.location}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
