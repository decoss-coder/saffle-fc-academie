import { useCallback, useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import {
  fetchMyRegistryPhone,
  fetchMyCommitteeDues,
  fetchMyCommitteePaymentHistory,
  type MyCommitteeDue,
  type MyCommitteePaymentHistory,
} from "../../lib/committeeData";
import { formatFcfa, PAYMENT_STATUS_LABELS, paymentStatusVariant, MIN_PAYMENT_FCFA } from "../../lib/paymentsData";
import { initiateWaveCheckout } from "../../lib/wave";
import { formatDate } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type Tab = "cours" | "historique";

export default function ComiteCotisationsScreen() {
  const { session } = useSession();
  const [tab, setTab] = useState<Tab>("cours");
  const [linked, setLinked] = useState(true);
  const [dues, setDues] = useState<MyCommitteeDue[]>([]);
  const [history, setHistory] = useState<MyCommitteePaymentHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    const supabase = getSupabase();
    const phone = await fetchMyRegistryPhone(supabase, session.user.id);
    if (!phone) {
      setLinked(false);
      setLoading(false);
      return;
    }
    const [duesRows, historyRows] = await Promise.all([
      fetchMyCommitteeDues(supabase, phone),
      fetchMyCommitteePaymentHistory(supabase, phone),
    ]);
    setDues(duesRows);
    setHistory(historyRows);
    setLoading(false);
  }, [session]);

  useEffect(() => {
    load();
  }, [load]);

  async function handlePay(due: MyCommitteeDue) {
    setPayError(null);
    setPayingId(due.id);
    const supabase = getSupabase();
    const { checkoutUrl, error } = await initiateWaveCheckout(supabase, {
      kind: "committee",
      dueId: due.id,
      amount: due.remaining,
      returnPath: "comite-cotisations",
    });
    setPayingId(null);
    if (error || !checkoutUrl) {
      setPayError(error ?? "Paiement indisponible.");
      return;
    }
    Linking.openURL(checkoutUrl);
  }

  if (!loading && !linked) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Mes cotisations" showBack />
        <Text style={styles.empty}>Compte non lié au registre du comité directeur.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Mes cotisations" subtitle="Comité directeur" showBack />

      {payError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{payError}</Text>
        </View>
      ) : null}

      <View style={styles.tabs}>
        <Pressable onPress={() => setTab("cours")} style={[styles.tabButton, tab === "cours" && styles.tabButtonActive]}>
          <Text style={[styles.tabText, tab === "cours" && styles.tabTextActive]}>En cours ({dues.length})</Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("historique")}
          style={[styles.tabButton, tab === "historique" && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, tab === "historique" && styles.tabTextActive]}>
            Historique ({history.length})
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : tab === "cours" ? (
        <FlatList
          data={dues}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucune cotisation en cours.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.label}>{item.label}</Text>
              <Text style={styles.remaining}>{formatFcfa(item.remaining)}</Text>
              {item.remaining >= MIN_PAYMENT_FCFA ? (
                <Pressable
                  style={styles.payButton}
                  disabled={payingId === item.id}
                  onPress={() => handlePay(item)}
                >
                  {payingId === item.id ? (
                    <ActivityIndicator color={colors.white} size="small" />
                  ) : (
                    <Text style={styles.payButtonText}>Payer avec Wave</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          )}
        />
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucun paiement enregistré.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.label}>{item.dueLabel}</Text>
                <Badge label={PAYMENT_STATUS_LABELS[item.status] ?? item.status} variant={paymentStatusVariant(item.status)} />
              </View>
              <Text style={styles.remaining}>{formatFcfa(item.amount)}</Text>
              <Text style={styles.note}>
                {item.paid_at ? formatDate(item.paid_at) : ""}
                {item.receipt_number ? ` · Reçu ${item.receipt_number}` : ""}
              </Text>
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
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 40, fontFamily: fonts.regular, paddingHorizontal: 20 },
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
  label: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold },
  remaining: { color: colors.textPrimary, fontSize: 18, fontFamily: fonts.bold, marginTop: 6 },
  note: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.regular, marginTop: 6 },
  payButton: {
    backgroundColor: colors.green800,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 12,
  },
  payButtonText: { color: colors.white, fontSize: 13, fontFamily: fonts.bold },
  errorBanner: {
    marginHorizontal: 20,
    marginBottom: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.dangerBg,
    padding: 12,
  },
  errorText: { color: colors.danger, fontSize: 12, fontFamily: fonts.medium },
});
