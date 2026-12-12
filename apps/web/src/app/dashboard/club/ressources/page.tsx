import { DashboardShell, requireClubViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { primaryActionClass } from "@/lib/dashboard-ui";
import { EmptyState } from "@/components/empty-state";
import { InfoBanner } from "@/components/info-banner";
import { bookResource, cancelBooking } from "./actions";

const KIND_LABELS: Record<string, string> = { field: "Terrain", vehicle: "Véhicule", room: "Salle" };

/** Un objectif : réserver un terrain, un véhicule ou une salle sans conflit. */
export default async function RessourcesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { user, profile } = await requireClubViewer();
  const supabase = await createClient();
  const canBook = ["admin", "president", "coach", "logistics"].includes(profile.role) || profile.isSuperAdmin;

  const [{ data: resources }, { data: bookings }, { data: transports }] = await Promise.all([
    supabase.from("club_resources").select("id, name, kind").eq("is_active", true).order("name"),
    supabase.from("resource_bookings").select("id, resource_id, starts_at, ends_at, purpose, booked_by").gte("ends_at", new Date().toISOString()).order("starts_at"),
    supabase.from("transport_requests").select("id, description").eq("status", "approved").order("created_at", { ascending: false }).limit(20),
  ]);
  const nameOf = (rid: string) => resources?.find((r) => r.id === rid)?.name ?? "Ressource";
  const fmt = (d: string) => new Intl.DateTimeFormat("fr-CI", { dateStyle: "short", timeStyle: "short" }).format(new Date(d));

  return (
    <DashboardShell
      title="Réservations"
      breadcrumbs={[{ label: "Club", href: "/dashboard/club" }, { label: "Réservations" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      {error ? <InfoBanner title="Erreur"><p>{error}</p></InfoBanner> : null}
      {canBook ? (
        <form action={bookResource} className="flex flex-wrap items-end gap-3 rounded-2xl border border-green-200 bg-white p-5 text-sm shadow-sm">
          <select name="resource_id" required className="rounded-xl border border-green-200 px-3 py-2">
            {(resources ?? []).map((r) => <option key={r.id} value={r.id}>{KIND_LABELS[r.kind]} — {r.name}</option>)}
          </select>
          <label>Début <input type="datetime-local" name="starts_at" required className="rounded-xl border border-green-200 px-2 py-2" /></label>
          <label>Fin <input type="datetime-local" name="ends_at" required className="rounded-xl border border-green-200 px-2 py-2" /></label>
          <input name="purpose" required placeholder="Motif" className="rounded-xl border border-green-200 px-3 py-2" />
          {(transports ?? []).length > 0 ? (
            <select name="transport_request_id" defaultValue="" className="rounded-xl border border-green-200 px-3 py-2">
              <option value="">— demande de transport (facultatif) —</option>
              {(transports ?? []).map((t) => <option key={t.id} value={t.id}>{t.description.slice(0, 60)}</option>)}
            </select>
          ) : null}
          <button className={primaryActionClass}>Réserver</button>
        </form>
      ) : null}
      {!bookings || bookings.length === 0 ? <EmptyState message="Aucune réservation à venir." /> : (
        <ul className="space-y-2">
          {bookings.map((b) => (
            <li key={b.id} className="flex items-center justify-between rounded-2xl border border-green-200 bg-white p-4 text-sm shadow-sm">
              <span><strong className="text-green-900">{nameOf(b.resource_id)}</strong> · {fmt(b.starts_at)} → {fmt(b.ends_at)} · {b.purpose}</span>
              {b.booked_by === user.id || ["admin", "president", "logistics"].includes(profile.role) ? (
                <form action={cancelBooking}><input type="hidden" name="id" value={b.id} /><button className="text-xs text-red-700 underline">Annuler</button></form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
