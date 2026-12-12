// L3 — File d'attente hors-ligne pour la saisie de présence sur le terrain.
// Le pointage est stocké localement puis envoyé dès que le réseau revient.
// Règle de conflit : la saisie la plus récente (recordedAt) l'emporte ; l'historique côté base garde la trace.
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SupabaseClient } from "@supabase/supabase-js";

const KEY = "sa_attendance_queue_v1";

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export type QueuedAttendance = {
  entryId: string;
  status: AttendanceStatus | null;
  performance?: "excellent" | "satisfactory" | "needs_improvement" | null;
  recordedAt: string; // ISO
};

async function readQueue(): Promise<QueuedAttendance[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as QueuedAttendance[]) : [];
  } catch {
    return [];
  }
}

async function writeQueue(items: QueuedAttendance[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(items));
}

/** Ajoute ou remplace la saisie d'un joueur (une seule entrée en attente par joueur et séance). */
export async function enqueueAttendance(item: Omit<QueuedAttendance, "recordedAt">) {
  const queue = await readQueue();
  const next = queue.filter((q) => q.entryId !== item.entryId);
  next.push({ ...item, recordedAt: new Date().toISOString() });
  await writeQueue(next);
}

export async function pendingCount() {
  return (await readQueue()).length;
}

/**
 * Envoie la file. Les éléments en échec restent en file pour le prochain essai.
 * Retourne le nombre envoyé et le nombre restant (pour l'indicateur « en attente de synchronisation »).
 */
export async function flushAttendanceQueue(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ sent: number; remaining: number }> {
  const queue = await readQueue();
  const failed: QueuedAttendance[] = [];
  let sent = 0;

  for (const item of queue) {
    const { error } = await supabase
      .from("convocation_entries")
      .update({
        attendance_status: item.status,
        attendance_recorded_by: userId,
        attendance_recorded_at: item.recordedAt,
        ...(item.performance !== undefined ? { performance_level: item.performance } : {}),
      })
      .eq("id", item.entryId);
    if (error) failed.push(item);
    else sent += 1;
  }

  await writeQueue(failed);
  return { sent, remaining: failed.length };
}
