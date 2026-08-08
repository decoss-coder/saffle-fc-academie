import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { fetchSalaryLines, SALARY_STATUS_LABELS, salaryStatusVariant, type SalaryLineRow } from "../../lib/salariesData";
import { formatFcfa } from "../../lib/paymentsData";
import { formatMonthLabel } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

const FILTERS: { value: string | undefined; label: string }[] = [
  { value: undefined, label: "Tous" },
  { value: "pending", label: "En attente" },
  { value: "paid", label: "Payés" },
];

export default function SalairesScreen() {
  const [filter, setFilter] = useState<string | undefined>(undefined);
  const [items, setItems] = useState<SalaryLineRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabase();
    const rows = await fetchSalaryLines(supabase, filter);
    setItems(rows);
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const total = items.filter((i) => i.status !== "cancelled").reduce((sum, i) => sum + i.amount, 0);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Salaires" subtitle={`${formatFcfa(total)} au total`} showBack />

      <View style={styles.tabs}>
        {FILTERS.map((f) => (
          <Pressable
            key={f.label}
            onPress={() => setFilter(f.value)}
            style={[styles.tabButton, filter === f.value && styles.tabButtonActive]}
          >
            <Text style={[styles.tabText, filter === f.value && styles.tabTextActive]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucune ligne de salaire.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.month}>{formatMonthLabel(item.period_month)}</Text>
                <Badge label={SALARY_STATUS_LABELS[item.status] ?? item.status} variant={salaryStatusVariant(item.status)} />
              </View>
              <Text style={styles.beneficiary}>{item.beneficiaryName}</Text>
              <Text style={styles.label}>{item.label}</Text>
              <View style={styles.footer}>
                <Text style={styles.amount}>{formatFcfa(item.amount)}</Text>
                {item.payment_method ? <Text style={styles.method}>{item.payment_method}</Text> : null}
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  tabs: { flexDirection: "row", gap: 8, marginBottom: 16, paddingHorizontal: 20 },
  tabButton: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    alignItems: "center",
  },
  tabButtonActive: { backgroundColor: colors.surface, borderColor: colors.green900 },
  tabText: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.medium },
  tabTextActive: { color: colors.green900 },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 40, fontFamily: fonts.regular },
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
  month: { color: colors.green900, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.5, textTransform: "capitalize" },
  beneficiary: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, marginTop: 6 },
  label: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 2 },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 },
  amount: { color: colors.textPrimary, fontSize: 16, fontFamily: fonts.bold },
  method: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.regular, textTransform: "capitalize" },
});
