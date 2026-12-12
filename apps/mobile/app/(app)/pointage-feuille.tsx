import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import {
  enqueueAttendance,
  flushAttendanceQueue,
  pendingCount,
  type AttendanceStatus,
} from "../../lib/offlineQueue";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type Entry = { id: string; attendance_status: AttendanceStatus | null; players: { first_name: string; last_name: string } | { first_name: string; last_name: string }[] | null };

const OPTIONS: Array<{ value: AttendanceStatus; label: string }> = [
  { value: "present", label: "Présent" },
  { value: "late", label: "Retard" },
  { value: "absent", label: "Absent" },
  { value: "excused", label: "Excusé" },
];

/** Un objectif : marquer la présence de chaque joueur, même sans réseau. */
export default function PointageFeuilleScreen() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const { session } = useSession();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [local, setLocal] = useState<Record<string, AttendanceStatus>>({});
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const sync = useCallback(async () => {
    if (!session) return;
    setSyncing(true);
    try {
      const { sent, remaining } = await flushAttendanceQueue(getSupabase(), session.user.id);
      setPending(remaining);
      setMessage(remaining > 0 ? `${remaining} saisie(s) pas encore envoyée(s) — réessayez avec du réseau.` : sent > 0 ? "Présences synchronisées." : null);
    } finally {
      setSyncing(false);
    }
  }, [session]);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await getSupabase()
          .from("convocation_entries")
          .select("id, attendance_status, players ( first_name, last_name )")
          .eq("convocation_id", id);
        setEntries((data ?? []) as Entry[]);
      } catch {
        setMessage("Liste indisponible sans réseau : ouvrez la séance une première fois avec du réseau.");
      }
      setPending(await pendingCount());
      setLoading(false);
      sync();
    })();
  }, [id, sync]);

  // Sans dépendance réseau dédiée : tant qu'il reste des saisies, on retente toutes les 15 s.
  useEffect(() => {
    if (pending === 0) return;
    const timer = setInterval(() => { sync(); }, 15000);
    return () => clearInterval(timer);
  }, [pending, sync]);

  async function mark(entryId: string, status: AttendanceStatus) {
    setLocal((prev) => ({ ...prev, [entryId]: status }));
    await enqueueAttendance({ entryId, status });
    setPending(await pendingCount());
    sync();
  }

  const nameOf = (e: Entry) => {
    const p = Array.isArray(e.players) ? e.players[0] : e.players;
    return p ? `${p.last_name} ${p.first_name}` : "Joueur";
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={title ?? "Feuille de présence"} subtitle="Touchez un statut" showBack />
      <View style={styles.bar}>
        {pending > 0 ? <Badge label={`${pending} en attente de synchronisation`} variant="warn" /> : <Badge label="Tout est synchronisé" variant="good" />}
        <Pressable onPress={sync} disabled={syncing}>
          <Text style={styles.link}>{syncing ? "Envoi…" : "Synchroniser"}</Text>
        </Pressable>
      </View>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}>
          {entries.map((e) => {
            const current = local[e.id] ?? e.attendance_status;
            return (
              <View key={e.id} style={styles.card}>
                <Text style={styles.name}>{nameOf(e)}</Text>
                <View style={styles.row}>
                  {OPTIONS.map((o) => (
                    <Pressable key={o.value} onPress={() => mark(e.id, o.value)} style={[styles.chip, current === o.value && styles.chipOn]}>
                      <Text style={[styles.chipText, current === o.value && styles.chipTextOn]}>{o.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingBottom: 8 },
  link: { color: colors.green800, fontFamily: fonts.bold, fontSize: 13 },
  message: { paddingHorizontal: 20, paddingBottom: 8, color: colors.textSecondary, fontFamily: fonts.regular, fontSize: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 10, ...cardShadow },
  name: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, marginBottom: 10 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 10 },
  chipOn: { backgroundColor: colors.green800, borderColor: colors.green800 },
  chipText: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: 13 },
  chipTextOn: { color: "#fff" },
});
