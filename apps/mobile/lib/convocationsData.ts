// Miroir de apps/web/src/app/dashboard/convocations/* et dashboard/parent/convocations/*
import type { SupabaseClient } from "@supabase/supabase-js";

export const EVENT_TYPE_LABELS: Record<string, string> = {
  training: "Entraînement",
  match: "Match",
  other: "Autre",
};

export const RESPONSE_LABELS: Record<string, string> = {
  pending: "En attente",
  confirmed: "Confirmé",
  declined: "Décliné",
  late: "En retard",
  absent: "Absent",
};

export type ConvocationListItem = {
  id: string;
  title: string;
  event_type: string;
  event_date: string;
  location: string | null;
  invited: number;
  pending: number;
  responded: number;
};

export async function fetchStaffConvocations(supabase: SupabaseClient): Promise<{
  upcoming: ConvocationListItem[];
  past: ConvocationListItem[];
}> {
  const { data: convocations } = await supabase
    .from("convocations")
    .select("id, title, event_type, event_date, location")
    .order("event_date", { ascending: false })
    .limit(50);

  const ids = (convocations ?? []).map((c: { id: string }) => c.id);
  const { data: entries } = ids.length
    ? await supabase.from("convocation_entries").select("convocation_id, response").in("convocation_id", ids)
    : { data: [] as { convocation_id: string; response: string }[] };

  const stats = new Map<string, { invited: number; pending: number }>();
  (entries ?? []).forEach((entry: { convocation_id: string; response: string }) => {
    const current = stats.get(entry.convocation_id) ?? { invited: 0, pending: 0 };
    current.invited += 1;
    if (entry.response === "pending") current.pending += 1;
    stats.set(entry.convocation_id, current);
  });

  const now = Date.now();
  const items: ConvocationListItem[] = (convocations ?? []).map((c: any) => {
    const s = stats.get(c.id) ?? { invited: 0, pending: 0 };
    return { ...c, invited: s.invited, pending: s.pending, responded: s.invited - s.pending };
  });

  const upcoming = items
    .filter((c) => new Date(c.event_date).getTime() > now)
    .sort((a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime());
  const past = items
    .filter((c) => new Date(c.event_date).getTime() <= now)
    .sort((a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime());

  return { upcoming, past };
}

export type ParentConvocationEntry = {
  id: string;
  response: string;
  response_comment: string | null;
  playerName: string;
  convocationId: string;
  title: string;
  event_type: string;
  event_date: string;
  location: string | null;
  notes: string | null;
};

export async function fetchParentConvocationEntries(
  supabase: SupabaseClient,
  playerIds: string[],
): Promise<ParentConvocationEntry[]> {
  if (!playerIds.length) return [];
  const { data } = await supabase
    .from("convocation_entries")
    .select(
      "id, response, response_comment, players(first_name, last_name), convocations(id, title, event_type, event_date, location, notes)",
    )
    .in("player_id", playerIds)
    .order("created_at", { ascending: false });

  const rows = (data ?? []).map((entry: any) => {
    const player = Array.isArray(entry.players) ? entry.players[0] : entry.players;
    const convocation = Array.isArray(entry.convocations) ? entry.convocations[0] : entry.convocations;
    return {
      id: entry.id,
      response: entry.response,
      response_comment: entry.response_comment,
      playerName: player ? `${player.first_name} ${player.last_name}` : "Joueur",
      convocationId: convocation?.id ?? "",
      title: convocation?.title ?? "",
      event_type: convocation?.event_type ?? "other",
      event_date: convocation?.event_date ?? new Date().toISOString(),
      location: convocation?.location ?? null,
      notes: convocation?.notes ?? null,
    };
  });

  return rows.sort((a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime());
}

export async function respondConvocation(
  supabase: SupabaseClient,
  entryId: string,
  response: "confirmed" | "declined" | "late" | "absent",
  comment: string,
) {
  return supabase.rpc("respond_convocation", {
    p_entry_id: entryId,
    p_response: response,
    p_comment: comment || null,
  });
}
