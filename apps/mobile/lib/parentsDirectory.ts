// Miroir simplifié de apps/web/src/lib/parents/directory.ts (fetchParentDirectory)
import type { SupabaseClient } from "@supabase/supabase-js";

export type ParentDirectoryEntry = {
  key: string;
  phone: string;
  displayName: string;
  activated: boolean;
  childrenCount: number;
  openDuesCount: number;
  pendingConvocationsCount: number;
};

export async function fetchParentDirectory(supabase: SupabaseClient): Promise<ParentDirectoryEntry[]> {
  const [{ data: registry }, { data: players }, { data: dues }, { data: entries }] = await Promise.all([
    supabase
      .from("phone_registry")
      .select("phone_normalized, full_name, linked_user_id")
      .eq("role", "parent")
      .order("full_name"),
    supabase
      .from("players")
      .select("id, phone, guardian_name")
      .eq("is_archived", false)
      .not("phone", "is", null),
    supabase.from("player_dues").select("player_id").in("status", ["pending", "partial", "overdue"]),
    supabase
      .from("convocation_entries")
      .select("player_id, response, convocations(event_date)")
      .eq("response", "pending"),
  ]);

  const now = Date.now();
  const openDuesByPlayer = new Map<string, number>();
  (dues ?? []).forEach((d: { player_id: string }) => {
    openDuesByPlayer.set(d.player_id, (openDuesByPlayer.get(d.player_id) ?? 0) + 1);
  });
  const pendingConvocationsByPlayer = new Map<string, number>();
  (entries ?? []).forEach((e: any) => {
    const convocation = Array.isArray(e.convocations) ? e.convocations[0] : e.convocations;
    if (!convocation || new Date(convocation.event_date).getTime() <= now) return;
    pendingConvocationsByPlayer.set(e.player_id, (pendingConvocationsByPlayer.get(e.player_id) ?? 0) + 1);
  });

  const childrenByPhone = new Map<string, string[]>();
  (players ?? []).forEach((p: { id: string; phone: string }) => {
    childrenByPhone.set(p.phone, [...(childrenByPhone.get(p.phone) ?? []), p.id]);
  });

  return (registry ?? []).map((r: any) => {
    const childIds = childrenByPhone.get(r.phone_normalized) ?? [];
    const openDuesCount = childIds.reduce((sum, id) => sum + (openDuesByPlayer.get(id) ?? 0), 0);
    const pendingConvocationsCount = childIds.reduce(
      (sum, id) => sum + (pendingConvocationsByPlayer.get(id) ?? 0),
      0,
    );
    return {
      key: r.phone_normalized,
      phone: r.phone_normalized,
      displayName: r.full_name || r.phone_normalized,
      activated: Boolean(r.linked_user_id),
      childrenCount: childIds.length,
      openDuesCount,
      pendingConvocationsCount,
    };
  });
}
