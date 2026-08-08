// Miroir de apps/web/src/app/dashboard/notifications/page.tsx
import type { SupabaseClient } from "@supabase/supabase-js";

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  absence: "Absence",
  late: "Retard",
  performance: "Performance",
  payment_overdue: "Paiement en retard",
  general: "Général",
};

export type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function fetchNotifications(
  supabase: SupabaseClient,
  userId: string,
): Promise<NotificationRow[]> {
  const { data } = await supabase
    .from("notifications")
    .select("id, type, title, body, link, read_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  return (data ?? []) as NotificationRow[];
}

/** Miroir exact du web : pas de filtre user_id, la RLS scope la mise à jour au seul appelant. */
export async function markAllNotificationsRead(supabase: SupabaseClient) {
  return supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
}
