// Miroir simplifié de apps/web/src/lib/dashboard/snapshot.ts + alerts.ts (profil staff uniquement)
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canManageConvocations,
  canManagePayments,
  canManagePhones,
  canManagePlayers,
  canManageClub,
  canViewClubOperations,
  COMMITTEE_ROLES,
} from "./permissions";

export type StaffKpi = { label: string; value: number };

export async function fetchStaffDashboard(supabase: SupabaseClient, role: string, userId: string) {
  const certLimit = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const [
    activePlayers,
    pendingWavePayments,
    pendingDocuments,
    unactivatedMembers,
    unactivatedParents,
    overdueDues,
    expiringMedicalCerts,
    unreadNotifications,
    pendingConvocationResponses,
  ] = await Promise.all([
    countRows(supabase, "players", (q) => q.eq("is_archived", false)),
    canManagePayments(role)
      ? countRows(supabase, "payments", (q) => q.eq("status", "pending").eq("payment_method", "wave"))
      : Promise.resolve(0),
    canViewClubOperations(role)
      ? countRows(supabase, "player_documents", (q) => q.eq("status", "pending"))
      : Promise.resolve(0),
    canManagePhones(role)
      ? countRows(supabase, "phone_registry", (q) =>
          q
            .is("linked_user_id", null)
            .neq("role", "parent")
            .not("role", "in", `(${COMMITTEE_ROLES.map((r) => `"${r}"`).join(",")})`),
        )
      : Promise.resolve(0),
    canManagePlayers(role)
      ? countRows(supabase, "phone_registry", (q) => q.is("linked_user_id", null).eq("role", "parent"))
      : Promise.resolve(0),
    canManagePayments(role)
      ? countRows(supabase, "player_dues", (q) => q.eq("status", "overdue"))
      : Promise.resolve(0),
    canViewClubOperations(role) || canManageClub(role)
      ? countRows(supabase, "players", (q) =>
          q.eq("is_archived", false).not("medical_cert_expires_at", "is", null).lte("medical_cert_expires_at", certLimit),
        )
      : Promise.resolve(0),
    countRows(supabase, "notifications", (q) => q.eq("user_id", userId).is("read_at", null)),
    canManageConvocations(role) ? countPendingConvocationResponses(supabase) : Promise.resolve(0),
  ]);

  let alertCount = 0;
  if (canManagePayments(role) && pendingWavePayments > 0) alertCount++;
  if (canManageConvocations(role) && pendingConvocationResponses > 0) alertCount++;
  if (canManagePlayers(role) && pendingDocuments > 0) alertCount++;
  if (canManagePayments(role) && overdueDues > 0) alertCount++;
  if ((canViewClubOperations(role) || canManageClub(role)) && expiringMedicalCerts > 0) alertCount++;
  if (canManagePlayers(role) && unactivatedParents > 0) alertCount++;
  if (canManagePhones(role) && unactivatedMembers > 0) alertCount++;
  if (unreadNotifications > 0) alertCount++;

  const kpis: StaffKpi[] = [];
  if (canViewClubOperations(role)) kpis.push({ label: "Joueurs actifs", value: activePlayers });
  kpis.push({ label: "Alertes ouvertes", value: alertCount });
  if (canManagePayments(role)) kpis.push({ label: "Wave en attente", value: pendingWavePayments });
  if (canManagePlayers(role)) kpis.push({ label: "Docs à valider", value: pendingDocuments });
  if (canManagePlayers(role)) kpis.push({ label: "Parents non activés", value: unactivatedParents });
  if (canManagePhones(role)) kpis.push({ label: "Agents non activés", value: unactivatedMembers });

  return { kpis, activePlayers, unactivatedParents, unactivatedMembers, now };
}

async function countRows(
  supabase: SupabaseClient,
  table: string,
  build: (q: any) => any,
): Promise<number> {
  const base = supabase.from(table).select("*", { count: "exact", head: true });
  const { count } = await build(base);
  return count ?? 0;
}

export async function fetchUnreadNotificationsCount(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  return countRows(supabase, "notifications", (q) => q.eq("user_id", userId).is("read_at", null));
}

async function countPendingConvocationResponses(supabase: SupabaseClient): Promise<number> {
  const now = new Date().toISOString();
  const { data: upcoming } = await supabase.from("convocations").select("id").gte("event_date", now);
  const ids = (upcoming ?? []).map((c: { id: string }) => c.id);
  if (!ids.length) return 0;
  const { count } = await supabase
    .from("convocation_entries")
    .select("*", { count: "exact", head: true })
    .in("convocation_id", ids)
    .eq("response", "pending");
  return count ?? 0;
}
