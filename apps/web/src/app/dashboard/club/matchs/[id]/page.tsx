import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell, requireClubViewer, canManagePlayers } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PLAYER_GROUPS } from "@/lib/players/constants";
import { navActionClass, primaryActionClass } from "@/lib/dashboard-ui";
import { setLineup, addMatchEvent, deleteMatchEvent } from "./actions";

const EVENT_LABELS: Record<string, string> = { goal: "But", assist: "Passe décisive", yellow: "Carton jaune", red: "Carton rouge" };

/** Un objectif : composer l'équipe et noter les événements d'un match. */
export default async function MatchSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, profile } = await requireClubViewer();
  const canEdit = canManagePlayers(profile.role, profile.isSuperAdmin);
  const supabase = await createClient();

  const { data: match } = await supabase.from("club_matches").select("id, title, team, opponent, match_date").eq("id", id).maybeSingle();
  if (!match) notFound();

  const category = PLAYER_GROUPS.find((g) => g.team === match.team)?.category;
  const playersQuery = supabase.from("players").select("id, first_name, last_name").eq("is_archived", false).order("last_name");
  const [{ data: players }, { data: lineup }, { data: events }] = await Promise.all([
    category ? playersQuery.eq("category", category) : playersQuery,
    supabase.from("match_lineups").select("player_id, role").eq("match_id", id),
    supabase.from("match_events").select("id, player_id, event_type, minute").eq("match_id", id).order("minute"),
  ]);

  const nameOf = (pid: string) => { const p = players?.find((x) => x.id === pid); return p ? `${p.last_name} ${p.first_name}` : "Joueur"; };

  return (
    <DashboardShell
      title={`Feuille de match — ${match.title}`}
      breadcrumbs={[{ label: "Club", href: "/dashboard/club" }, { label: "Matchs", href: "/dashboard/club/matchs" }, { label: "Feuille" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={<Link href="/dashboard/club/matchs" className={navActionClass}>Retour</Link>}
    >
      <section className="space-y-2 rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-green-900">Composition ({match.team})</h2>
        {(players ?? []).map((p) => {
          const role = lineup?.find((l) => l.player_id === p.id)?.role ?? "none";
          return canEdit ? (
            <form key={p.id} action={setLineup} className="flex items-center justify-between text-sm">
              <input type="hidden" name="match_id" value={id} />
              <input type="hidden" name="player_id" value={p.id} />
              <span>{p.last_name} {p.first_name}</span>
              <span className="flex gap-2">
                <select name="role" defaultValue={role} className="rounded-xl border border-green-200 px-2 py-1">
                  <option value="none">Non retenu</option>
                  <option value="starter">Titulaire</option>
                  <option value="sub">Remplaçant</option>
                </select>
                <button className="text-xs underline">OK</button>
              </span>
            </form>
          ) : (
            <p key={p.id} className="flex justify-between text-sm"><span>{p.last_name} {p.first_name}</span><span>{role === "starter" ? "Titulaire" : role === "sub" ? "Remplaçant" : "—"}</span></p>
          );
        })}
      </section>

      <section className="space-y-3 rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-green-900">Événements</h2>
        {canEdit ? (
          <form action={addMatchEvent} className="flex flex-wrap gap-2 text-sm">
            <input type="hidden" name="match_id" value={id} />
            <select name="player_id" required className="rounded-xl border border-green-200 px-2 py-1">
              {(players ?? []).map((p) => <option key={p.id} value={p.id}>{p.last_name} {p.first_name}</option>)}
            </select>
            <select name="event_type" className="rounded-xl border border-green-200 px-2 py-1">
              {Object.entries(EVENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input name="minute" type="number" min={0} max={130} placeholder="Minute" className="w-24 rounded-xl border border-green-200 px-2 py-1" />
            <button className={primaryActionClass}>Ajouter</button>
          </form>
        ) : null}
        <ul className="space-y-1 text-sm">
          {(events ?? []).map((e) => (
            <li key={e.id} className="flex items-center justify-between">
              <span>{e.minute !== null ? `${e.minute}' ` : ""}{EVENT_LABELS[e.event_type]} — {nameOf(e.player_id)}</span>
              {canEdit ? <form action={deleteMatchEvent}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="match_id" value={id} /><button className="text-xs text-red-700 underline">Retirer</button></form> : null}
            </li>
          ))}
          {(events ?? []).length === 0 ? <li className="text-slate-500">Aucun événement.</li> : null}
        </ul>
      </section>
    </DashboardShell>
  );
}
