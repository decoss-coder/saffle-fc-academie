import { useCallback, useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import {
  fetchDuesForPlayers,
  fetchPaymentHistoryForPlayers,
  formatFcfa,
  DUE_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  dueStatusVariant,
  paymentStatusVariant,
  type DueRow,
  type PaymentHistoryRow,
} from "../../lib/paymentsData";
import { initiateWaveCheckout } from "../../lib/wave";
import { formatDate } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type Tab = "cours" | "historique";

export default function PlayerPaiementsScreen() {
  const { session, profile } = useSession();
  const [tab, setTab] = useState<Tab>("cours");
  const [playerName, setPlayerName] = useState("");
  const [dues, setDues] = useState<DueRow[]>([]);
  const [history, setHistory] = useState<PaymentHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const canPay = profile?.role === "player_team_a";

  const load = useCallback(async () => {
    if (!session) return;
    const supabase = getSupabase();
    const { data: player } = await supabase
      .from("players")
      .select("id, first_name, last_name, team")
      .eq("user_id", session.user.id)
      .eq("is_archived", false)
      .maybeSingle();

    if (!player) {
      setLoading(false);
      return;
    }
    setPlayerName(`${player.first_name} ${player.last_name}${player.team ? ` · ${player.team}` : ""}`);
    const [duesRows, historyRows] = await Promise.all([
      fetchDuesForPlayers(supabase, [player.id]),
      fetchPaymentHistoryForPlayers(supabase, [player.id], 10),
    ]);
    setDues(duesRows);
    setHistory(historyRows);
    setLoading(false);
  }, [session]);

  useEffect(() => {
    load();
  }, [load]);

  async function handlePay(due: DueRow) {
    setPayError(null);
    setPayingId(due.id);
    const supabase = getSupabase();
    const { checkoutUrl, error } = await initiateWaveCheckout(supabase, {
      kind: "player",
      dueId: due.id,
      amount: due.remaining_amount,
      returnPath: "player-paiements",
    });
    setPayingId(null);
    if (error || !checkoutUrl) {
      setPayError(error ?? "Paiement indisponible.");
      return;
    }
    Linking.openURL(checkoutUrl);
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Mes paiements" subtitle={playerName || undefined} showBack />

      <View style={styles.infoBanner}>
        <Text style={styles.infoBannerText}>
          {canPay
            ? "Vous pouvez régler vos cotisations directement ici."
            : "Consultation seule — les paiements sont gérés par votre parent ou tuteur."}
        </Text>
      </View>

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
          ListEmptyComponent={<Text style={styles.empty}>Aucune cotisation ouverte.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.label}>{item.label}</Text>
                <Badge label={DUE_STATUS_LABELS[item.status] ?? item.status} variant={dueStatusVariant(item.status)} />
              </View>
              <Text style={styles.remaining}>{formatFcfa(item.remaining_amount)}</Text>
              {canPay ? (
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
                <Text style={styles.label}>{formatFcfa(item.amount)}</Text>
                <Badge
                  label={PAYMENT_STATUS_LABELS[item.status] ?? item.status}
                  variant={paymentStatusVariant(item.status)}
                />
              </View>
              <Text style={styles.note}>
                {formatDate(item.created_at)}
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
  infoBanner: {
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSoft,
    padding: 12,
  },
  infoBannerText: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.regular },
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
  label: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold },
  remaining: { color: colors.textPrimary, fontSize: 18, fontFamily: fonts.bold, marginTop: 8 },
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
