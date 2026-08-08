import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getSupabase } from "../../lib/supabase";
import {
  confirmPayment,
  fetchOpenDues,
  fetchPendingWavePayments,
  formatFcfa,
  DUE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type DueRow,
  type PendingWavePayment,
} from "../../lib/paymentsData";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type Tab = "suivi" | "wave";

const STATUS_COLORS: Record<string, string> = {
  pending: colors.warn,
  partial: colors.warn,
  overdue: colors.danger,
  paid: colors.success,
  cancelled: colors.textMuted,
};

export default function PaiementsScreen() {
  const [tab, setTab] = useState<Tab>("suivi");
  const [loading, setLoading] = useState(true);
  const [dues, setDues] = useState<DueRow[]>([]);
  const [wavePayments, setWavePayments] = useState<PendingWavePayment[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabase();
    const [openDues, pending] = await Promise.all([
      fetchOpenDues(supabase),
      fetchPendingWavePayments(supabase),
    ]);
    setDues(openDues);
    setWavePayments(pending);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleConfirm(paymentId: string) {
    setConfirmingId(paymentId);
    const supabase = getSupabase();
    const { error } = await confirmPayment(supabase, paymentId);
    setConfirmingId(null);
    if (!error) {
      load();
    }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Paiements"
        subtitle="Suivez les cotisations et confirmez les paiements Wave."
      />

      <View style={styles.tabs}>
        <Pressable
          onPress={() => setTab("suivi")}
          style={[styles.tabButton, tab === "suivi" && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, tab === "suivi" && styles.tabTextActive]}>
            Suivi ({dues.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("wave")}
          style={[styles.tabButton, tab === "wave" && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, tab === "wave" && styles.tabTextActive]}>
            Wave ({wavePayments.length})
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : tab === "suivi" ? (
        <FlatList
          data={dues}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucune cotisation ouverte.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.name}>{item.playerName}</Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: `${STATUS_COLORS[item.status] ?? colors.textMuted}22` },
                  ]}
                >
                  <Text style={[styles.badgeText, { color: STATUS_COLORS[item.status] ?? colors.textSecondary }]}>
                    {DUE_STATUS_LABELS[item.status] ?? item.status}
                  </Text>
                </View>
              </View>
              {item.matricule ? <Text style={styles.meta}>{item.matricule}</Text> : null}
              <Text style={styles.label}>{item.label}</Text>
              <View style={styles.amountsRow}>
                <Text style={styles.amount}>Dû : {formatFcfa(item.amount_due)}</Text>
                <Text style={styles.amountRemaining}>Reste : {formatFcfa(item.remaining_amount)}</Text>
              </View>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={wavePayments}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={
            <Text style={styles.empty}>Aucun paiement Wave en attente de confirmation.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.name}>
                {formatFcfa(item.amount)} · {item.playerName}
              </Text>
              <Text style={styles.meta}>
                {item.dueLabel} · {PAYMENT_METHOD_LABELS[item.payment_method] ?? item.payment_method}
              </Text>
              <Pressable
                style={styles.confirmButton}
                onPress={() => handleConfirm(item.id)}
                disabled={confirmingId === item.id}
              >
                {confirmingId === item.id ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.confirmButtonText}>Confirmer l'encaissement</Text>
                )}
              </Pressable>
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
  tabText: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.medium },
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
  name: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold },
  meta: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  label: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 6 },
  amountsRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 10 },
  amount: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular },
  amountRemaining: { color: colors.textPrimary, fontSize: 13, fontFamily: fonts.semiBold },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontFamily: fonts.bold },
  confirmButton: {
    backgroundColor: colors.green800,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 12,
  },
  confirmButtonText: { color: colors.white, fontSize: 13, fontFamily: fonts.bold },
});
