import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLinkedPlayerIds } from "@/lib/guardians";
import { EmptyState } from "@/components/empty-state";
import { InfoBanner } from "@/components/info-banner";
import { setConsent } from "./actions";

const KINDS = [
  { value: "image_rights", label: "Droit à l'image (photos et vidéos)" },
  { value: "outing", label: "Autorisation de sortie (déplacements, matchs)" },
  { value: "medical", label: "Autorisation de soins en cas d'urgence" },
] as const;

/** Un objectif : accorder ou retirer les autorisations de mon enfant. */
export default async function ConsentementsPage() {
  const { user, profile } = await requireUser();
  const supabase = await createClient();
  const playerIds = await getLinkedPlayerIds(supabase, user.id);

  const [{ data: players }, { data: consents }] = playerIds.length
    ? await Promise.all([
        supabase.from("players").select("id, first_name, last_name").in("id", playerIds),
        supabase.from("player_consents").select("player_id, kind, granted, signed_at").in("player_id", playerIds),
      ])
    : [{ data: [] }, { data: [] }];

  return (
    <DashboardShell
      title="Autorisations"
      breadcrumbs={[{ label: "Parent", href: "/dashboard/parent" }, { label: "Autorisations" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      <InfoBanner title="Valeur de ces autorisations">
        <p>La date et le signataire sont conservés. Le club doit confirmer si ce consentement numérique remplace le papier.</p>
      </InfoBanner>
      {!players || players.length === 0 ? (
        <EmptyState message="Aucun enfant lié à ce compte." />
      ) : (
        players.map((p) => (
          <section key={p.id} className="space-y-3 rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-green-900">{p.first_name} {p.last_name}</h2>
            {KINDS.map((k) => {
              const c = consents?.find((x) => x.player_id === p.id && x.kind === k.value);
              return (
                <form key={k.value} action={setConsent} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <input type="hidden" name="player_id" value={p.id} />
                  <input type="hidden" name="kind" value={k.value} />
                  <span className="text-green-900">
                    {k.label}
                    <span className="ml-2 text-xs text-slate-500">
                      {c ? `${c.granted ? "accordé" : "refusé"} le ${new Intl.DateTimeFormat("fr-CI", { dateStyle: "medium" }).format(new Date(c.signed_at))}` : "non renseigné"}
                    </span>
                  </span>
                  <span className="flex gap-2">
                    <button name="granted" value="yes" className="rounded-full bg-green-800 px-4 py-1.5 text-white">Accorder</button>
                    <button name="granted" value="no" className="rounded-full border border-slate-300 px-4 py-1.5 text-slate-700">Refuser</button>
                  </span>
                </form>
              );
            })}
          </section>
        ))
      )}
    </DashboardShell>
  );
}
