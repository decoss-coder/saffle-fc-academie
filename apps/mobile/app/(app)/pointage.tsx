import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { getSupabase } from "../../lib/supabase";
import { pendingCount } from "../../lib/offlineQueue";
import { formatDateTime } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type Session = { id: string; title: string; event_date: string; location: string | null };

/** Un objectif : choisir l'entraînement à pointer. (La feuille est l'écran suivant.) */
export default function PointageScreen() {
  const router = useRouter();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    // Séances des 14 derniers jours et des 2 prochains jours.
    const from = new Date(Date.now() - 14 * 86400000).toISOString();
    const to = new Date(Date.now() + 2 * 86400000).toISOString();
    const { data } = await supabase
      .from("convocations")
      .select("id, title, event_date, location")
      .eq("event_type", "training")
      .gte("event_date", from)
      .lte("event_date", to)
      .order("event_date", { ascending: false });
    setSessions((data ?? []) as Session[]);
    setPending(await pendingCount());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Pointage" subtitle="Choisissez l'entraînement" showBack />
      {pending > 0 ? (
        <View style={styles.pending}>
          <Badge label={`${pending} saisie(s) en attente de synchronisation`} variant="warn" />
        </View>
      ) : null}
      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}>
          {sessions.length === 0 ? (
            <Text style={styles.empty}>Aucun entraînement récent.</Text>
          ) : (
            sessions.map((s) => (
              <Pressable key={s.id} style={styles.card} onPress={() => router.push({ pathname: "/(app)/pointage-feuille", params: { id: s.id, title: s.title } })}>
                <Text style={styles.title}>{s.title}</Text>
                <Text style={styles.meta}>
                  {formatDateTime(s.event_date)}
                  {s.location ? ` · ${s.location}` : ""}
                </Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  pending: { paddingHorizontal: 20, paddingBottom: 8 },
  empty: { color: colors.textMuted, fontFamily: fonts.regular },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 10, ...cardShadow },
  title: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold },
  meta: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
});
