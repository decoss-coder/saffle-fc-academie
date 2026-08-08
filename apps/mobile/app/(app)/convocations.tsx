import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import {
  fetchStaffConvocations,
  EVENT_TYPE_LABELS,
  type ConvocationListItem,
} from "../../lib/convocationsData";
import { formatDateTime } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

export default function ConvocationsScreen() {
  const [upcoming, setUpcoming] = useState<ConvocationListItem[]>([]);
  const [past, setPast] = useState<ConvocationListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const { upcoming, past } = await fetchStaffConvocations(supabase);
    setUpcoming(upcoming);
    setPast(past);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function renderCard(item: ConvocationListItem, isPast: boolean) {
    return (
      <View key={item.id} style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.type}>{EVENT_TYPE_LABELS[item.event_type] ?? item.event_type}</Text>
          {isPast ? (
            <Badge label="Passée" variant="neutral" />
          ) : item.pending > 0 ? (
            <Badge label={`${item.pending} en attente`} variant="warn" />
          ) : (
            <Badge label="Complet" variant="good" />
          )}
        </View>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.meta}>
          {formatDateTime(item.event_date)}
          {item.location ? ` · ${item.location}` : ""}
        </Text>
        <Text style={styles.stats}>
          {item.responded}/{item.invited} réponses
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Convocations" subtitle={`${upcoming.length + past.length} au total`} showBack />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}>
          <Text style={styles.sectionTitle}>À VENIR ({upcoming.length})</Text>
          {upcoming.length ? (
            upcoming.map((item) => renderCard(item, false))
          ) : (
            <Text style={styles.empty}>Aucune convocation à venir.</Text>
          )}

          <Text style={[styles.sectionTitle, { marginTop: 24 }]}>PASSÉES ({past.length})</Text>
          {past.length ? (
            past.map((item) => renderCard(item, true))
          ) : (
            <Text style={styles.empty}>Aucune convocation passée.</Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 12,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    marginBottom: 8,
  },
  empty: { color: colors.textMuted, fontFamily: fonts.regular, marginBottom: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 10,
    ...cardShadow,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  type: { color: colors.green900, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.5 },
  title: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, marginTop: 6 },
  meta: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
  stats: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.regular, marginTop: 6 },
});
