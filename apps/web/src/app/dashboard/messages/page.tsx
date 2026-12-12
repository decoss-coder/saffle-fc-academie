import Link from "next/link";
import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLinkedPlayerIds } from "@/lib/guardians";
import { primaryActionClass } from "@/lib/dashboard-ui";
import { EmptyState } from "@/components/empty-state";
import { InfoBanner } from "@/components/info-banner";
import { startThread } from "./actions";

/** Un objectif : retrouver mes conversations avec le coach (ou en ouvrir une, côté parent). */
export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { user, profile } = await requireUser();
  const supabase = await createClient();

  const { data: threads } = await supabase
    .from("message_threads")
    .select("id, player_id, guardian_id, coach_id, created_at, players ( first_name, last_name )")
    .order("created_at", { ascending: false });

  const playerIds = profile.role === "parent" ? await getLinkedPlayerIds(supabase, user.id) : [];
  const { data: children } = playerIds.length
    ? await supabase.from("players").select("id, first_name, last_name").in("id", playerIds)
    : { data: [] };

  // Coachs joignables par enfant (fonction SQL réservée aux tuteurs du joueur).
  const contacts: Array<{ playerId: string; coachId: string; coachName: string; childName: string }> = [];
  for (const c of children ?? []) {
    const { data: coaches } = await supabase.rpc("contactable_coaches", { p_player_id: c.id });
    for (const k of (coaches ?? []) as Array<{ coach_id: string; full_name: string | null }>) {
      contacts.push({ playerId: c.id, coachId: k.coach_id, coachName: k.full_name ?? "Coach", childName: `${c.first_name} ${c.last_name}` });
    }
  }

  return (
    <DashboardShell
      title="Messages"
      breadcrumbs={[{ label: "Pilotage", href: "/dashboard" }, { label: "Messages" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      {error ? <InfoBanner title="Erreur"><p>{error}</p></InfoBanner> : null}
      <InfoBanner title="Règle du club">
        <p>Un parent écrit seulement au coach de l&apos;équipe de son enfant. L&apos;administration peut lire et masquer les messages. Pas de pièce jointe.</p>
      </InfoBanner>

      {contacts.length > 0 ? (
        <div className="flex flex-wrap gap-3 rounded-2xl border border-green-200 bg-white p-5 text-sm shadow-sm">
          {contacts.map((c) => (
            <form key={`${c.playerId}-${c.coachId}`} action={startThread}>
              <input type="hidden" name="player_id" value={c.playerId} />
              <input type="hidden" name="coach_id" value={c.coachId} />
              <button type="submit" className={primaryActionClass}>
                Écrire à {c.coachName} (pour {c.childName})
              </button>
            </form>
          ))}
        </div>
      ) : null}

      {!threads || threads.length === 0 ? (
        <EmptyState message="Aucune conversation." />
      ) : (
        <ul className="space-y-2">
          {threads.map((t) => {
            const p = Array.isArray(t.players) ? t.players[0] : t.players;
            return (
              <li key={t.id}>
                <Link href={`/dashboard/messages/${t.id}`} className="block rounded-2xl border border-green-200 bg-white p-4 text-sm shadow-sm hover:bg-green-50">
                  Conversation au sujet de <strong className="text-green-900">{p ? `${p.first_name} ${p.last_name}` : "un joueur"}</strong>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}
