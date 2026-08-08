import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { fetchBudgets, BUDGET_STATUS_LABELS, type BudgetRow } from "../../lib/budgetData";
import { formatFcfa } from "../../lib/paymentsData";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

export default function BudgetScreen() {
  const [items, setItems] = useState<BudgetRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    fetchBudgets(supabase).then((rows) => {
      setItems(rows);
      setLoading(false);
    });
  }, []);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Budget" subtitle="Budgets prévisionnels par saison" showBack />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucun budget créé.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.season}>{item.seasonName.toUpperCase()}</Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.status}>{BUDGET_STATUS_LABELS[item.status] ?? item.status}</Text>
              <View style={styles.amounts}>
                <View>
                  <Text style={styles.amountLabel}>Recettes prévues</Text>
                  <Text style={styles.amountValue}>{formatFcfa(item.total_recettes_planned)}</Text>
                </View>
                <View>
                  <Text style={styles.amountLabel}>Dépenses prévues</Text>
                  <Text style={styles.amountValue}>{formatFcfa(item.total_depenses_planned)}</Text>
                </View>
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
  season: { color: colors.green900, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.5 },
  title: { color: colors.textPrimary, fontSize: 16, fontFamily: fonts.semiBold, marginTop: 4 },
  status: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 2 },
  amounts: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  amountLabel: { color: colors.textMuted, fontSize: 11, fontFamily: fonts.regular },
  amountValue: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.bold, marginTop: 2 },
});
