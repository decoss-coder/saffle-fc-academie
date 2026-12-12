"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const EVENT_TYPES = new Set(["goal", "assist", "yellow", "red"]);

export async function setLineup(formData: FormData): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  const matchId = String(formData.get("match_id") ?? "");
  const playerId = String(formData.get("player_id") ?? "");
  const role = String(formData.get("role") ?? "");
  if (!matchId || !playerId) return;

  if (role === "none") {
    await supabase.from("match_lineups").delete().eq("match_id", matchId).eq("player_id", playerId);
  } else if (role === "starter" || role === "sub") {
    await supabase.from("match_lineups").upsert({ match_id: matchId, player_id: playerId, role });
  }
  revalidateDashboard(`/dashboard/club/matchs/${matchId}`);
}

export async function addMatchEvent(formData: FormData): Promise<void> {
  const { user } = await requireUser();
  const supabase = await createClient();
  const matchId = String(formData.get("match_id") ?? "");
  const playerId = String(formData.get("player_id") ?? "");
  const eventType = String(formData.get("event_type") ?? "");
  const minuteRaw = String(formData.get("minute") ?? "");
  const minute = minuteRaw === "" ? null : Number(minuteRaw);
  if (!matchId || !playerId || !EVENT_TYPES.has(eventType)) return;
  if (minute !== null && (!Number.isInteger(minute) || minute < 0 || minute > 130)) return;

  await supabase.from("match_events").insert({ match_id: matchId, player_id: playerId, event_type: eventType, minute, created_by: user.id });
  revalidateDashboard(`/dashboard/club/matchs/${matchId}`);
}

export async function deleteMatchEvent(formData: FormData): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  const matchId = String(formData.get("match_id") ?? "");
  await supabase.from("match_events").delete().eq("id", String(formData.get("id") ?? ""));
  revalidateDashboard(`/dashboard/club/matchs/${matchId}`);
}
