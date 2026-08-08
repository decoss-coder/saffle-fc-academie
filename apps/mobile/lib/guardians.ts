// Miroir de apps/web/src/lib/guardians.ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { isParentRole, isPlayerAccountRole } from "./permissions";

export async function getLinkedPlayerIds(
  supabase: SupabaseClient,
  userId: string,
): Promise<string[]> {
  const [{ data: guardians }, { data: ownPlayers }] = await Promise.all([
    supabase.from("player_guardians").select("player_id").eq("guardian_id", userId),
    supabase.from("players").select("id").eq("user_id", userId).eq("is_archived", false),
  ]);

  const ids = new Set<string>();
  (guardians ?? []).forEach((g: { player_id: string }) => ids.add(g.player_id));
  (ownPlayers ?? []).forEach((p: { id: string }) => ids.add(p.id));
  return [...ids];
}

export async function canAccessFamilyPortal(
  supabase: SupabaseClient,
  userId: string,
  role: string,
): Promise<boolean> {
  if (isParentRole(role) || isPlayerAccountRole(role)) return true;
  const ids = await getLinkedPlayerIds(supabase, userId);
  return ids.length > 0;
}
