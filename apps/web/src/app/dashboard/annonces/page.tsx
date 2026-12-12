import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { primaryActionClass } from "@/lib/dashboard-ui";
import { COACH_TEAM_OPTIONS } from "@/lib/teams";
import { EmptyState } from "@/components/empty-state";
import { InfoBanner } from "@/components/info-banner";
import { publishAnnouncement, deleteAnnouncement } from "./actions";

const PUBLISHER_ROLES = ["admin", "president", "communication", "coach"];

/** Un objectif : lire les annonces du club ; les publicateurs peuvent en écrire une. */
export default async function AnnoncesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const { user, profile } = await requireUser();
  const supabase = await createClient();

  const { data: announcements } = await supabase
    .from("announcements")
    .select("id, title, body, audience, team, is_important, author_id, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  // Accusé de lecture : on marque comme lues celles que l'utilisateur vient d'afficher.
  if (announcements?.length) {
    await supabase.from("announcement_reads").upsert(
      announcements.map((a) => ({ announcement_id: a.id, user_id: user.id })),
      { onConflict: "announcement_id,user_id", ignoreDuplicates: true },
    );
  }

  const canPublish = PUBLISHER_ROLES.includes(profile.role) || profile.isSuperAdmin;
  const teamOptions = COACH_TEAM_OPTIONS.filter((o) => o.value !== "*");

  return (
    <DashboardShell
      title="Annonces"
      breadcrumbs={[{ label: "Pilotage", href: "/dashboard" }, { label: "Annonces" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      {error ? <InfoBanner title="Erreur"><p>{error}</p></InfoBanner> : null}

      {canPublish ? (
        <form action={publishAnnouncement} className="space-y-3 rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-green-900">Nouvelle annonce</h2>
          <input name="title" required placeholder="Titre" className="w-full rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <textarea name="body" required rows={4} placeholder="Message" className="w-full rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <div className="flex flex-wrap items-center gap-4 text-sm text-green-900">
            <select name="audience" defaultValue="club" className="rounded-xl border border-green-200 px-3 py-2">
              <option value="club">Tout le club</option>
              <option value="team">Une équipe</option>
            </select>
            <select name="team" defaultValue="" className="rounded-xl border border-green-200 px-3 py-2">
              <option value="">— équipe —</option>
              {teamOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <label className="flex items-center gap-2"><input type="checkbox" name="important" /> Importante</label>
          </div>
          <button type="submit" className={primaryActionClass}>Publier</button>
        </form>
      ) : null}

      {!announcements || announcements.length === 0 ? (
        <EmptyState message="Aucune annonce pour l'instant." />
      ) : (
        <ul className="space-y-3">
          {announcements.map((a) => (
            <li key={a.id} className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-green-900">
                    {a.is_important ? "⚠ " : ""}{a.title}
                  </p>
                  <p className="text-xs text-slate-500">
                    {a.audience === "team" ? a.team : "Tout le club"} ·{" "}
                    {new Intl.DateTimeFormat("fr-CI", { dateStyle: "medium" }).format(new Date(a.created_at))}
                  </p>
                </div>
                {a.author_id === user.id || ["admin", "president"].includes(profile.role) ? (
                  <form action={deleteAnnouncement}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="text-xs text-red-700 underline">Supprimer</button>
                  </form>
                ) : null}
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{a.body}</p>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
