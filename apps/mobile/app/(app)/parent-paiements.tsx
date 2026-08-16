import { useCallback, useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import { getLinkedPlayerIds } from "../../lib/guardians";
import {
  fetchDuesForPlayers,
  fetchPaymentHistoryForPlayers,
  formatFcfa,
  DUE_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  dueStatusVariant,
  paymentStatusVariant,
  MIN_PAYMENT_FCFA,
  type DueRow,
  type PaymentHistoryRow,
} from "../../lib/paymentsData";
import { initiateWaveCheckout } from "../../lib/wave";
import { initiatePaydunyaCheckout } from "../../lib/paydunya";
import { fetchPaymentFlags } from "../../lib/appSettings";
import { formatDate } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type Tab = "cours" | "historique";

export default function ParentPaiementsScreen() {
  const { session } = useSession();
  const [tab, setTab] = useState<Tab>("cours");
  const [dues, setDues] = useState<DueRow[]>([]);
  const [history, setHistory] = useState<PaymentHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [paydunyaEnabled, setPaydunyaEnabled] = useState(false);
  const [waveDirectEnabled, setWaveDirectEnabled] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const supabase = getSupabase();
    const playerIds = await getLinkedPlayerIds(supabase, session.user.id);
    const [duesRows, historyRows, flags] = await Promise.all([
      fetchDuesForPlayers(supabase, playerIds),
      fetchPaymentHistoryForPlayers(supabase, playerIds),
      fetchPaymentFlags(supabase),
    ]);
    setDues(duesRows);
    setHistory(historyRows);
    setPaydunyaEnabled(flags.paydunyaEnabled);
    setWaveDirectEnabled(flags.waveDirectEnabled);
    setAmounts((prev) => {
      const next = { ...prev };
      for (const due of duesRows) {
        if (next[due.id] == null) {
          next[due.id] = String(Math.floor(due.remaining_amount));
        }
      }
      return next;
    });
    setLoading(false);
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    const applyUrl = (url: string | null) => {
      if (!url) return;
      if (url.includes("paydunya=success")) {
        setBanner("Paiement reçu. La confirmation apparaît sous peu.");
      } else if (url.includes("paydunya=cancel")) {
        setBanner("Paiement annulé. Vous pouvez réessayer.");
      } else if (url.includes("wave=success")) {
        setBanner("Paiement Wave effectué. Confirmation sous peu.");
      } else if (url.includes("wave=error")) {
        setBanner("Paiement Wave annulé ou échoué.");
      }
    };
    Linking.getInitialURL().then(applyUrl);
    const sub = Linking.addEventListener("url", ({ url }) => applyUrl(url));
    return () => sub.remove();
  }, []);

  async function handlePay(due: DueRow, provider: "paydunya" | "wave") {
    setPayError(null);
    const raw = amounts[due.id] ?? String(due.remaining_amount);
    const amount = Number(raw);
    if (
      !Number.isFinite(amount) ||
      amount < MIN_PAYMENT_FCFA ||
      amount > due.remaining_amount
    ) {
      setPayError(
        `Montant invalide : entre ${MIN_PAYMENT_FCFA} et ${Math.floor(due.remaining_amount)} FCFA.`,
      );
      return;
    }

    setPayingId(`${due.id}-${provider}`);
    const supabase = getSupabase();
    const result =
      provider === "paydunya"
        ? await initiatePaydunyaCheckout(supabase, {
            kind: "player",
            dueId: due.id,
            amount,
            returnPath: "parent-paiements",
          })
        : await initiateWaveCheckout(supabase, {
            kind: "player",
            dueId: due.id,
            amount,
            returnPath: "parent-paiements",
          });
    setPayingId(null);
    if (result.error || !result.checkoutUrl) {
      setPayError(result.error ?? "Paiement indisponible.");
      return;
    }
    Linking.openURL(result.checkoutUrl);
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Paiements" subtitle="Cotisations de vos enfants" showBack />

      {banner ? (
        <View style={styles.infoBanner}>
          <Text style={styles.infoText}>{banner}</Text>
        </View>
      ) : null}

      {payError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{payError}</Text>
        </View>
      ) : null}

      <Text style={styles.hint}>
        Le club ne facture aucun frais supplémentaire.
      </Text>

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
                <Text style={styles.name}>{item.playerName}</Text>
                <Badge label={DUE_STATUS_LABELS[item.status] ?? item.status} variant={dueStatusVariant(item.status)} />
              </View>
              <Text style={styles.label}>{item.label}</Text>
              <Text style={styles.remaining}>{formatFcfa(item.remaining_amount)}</Text>
              {item.remaining_amount >= MIN_PAYMENT_FCFA ? (
                <View style={styles.payBlock}>
                  <Text style={styles.amountLabel}>Montant (FCFA)</Text>
                  <TextInput
                    style={styles.amountInput}
                    keyboardType="number-pad"
                    value={amounts[item.id] ?? ""}
                    onChangeText={(v) =>
                      setAmounts((prev) => ({ ...prev, [item.id]: v }))
                    }
                  />
                  {paydunyaEnabled ? (
                    <Pressable
                      style={styles.payButton}
                      disabled={payingId === `${item.id}-paydunya`}
                      onPress={() => handlePay(item, "paydunya")}
                    >
                      {payingId === `${item.id}-paydunya` ? (
                        <ActivityIndicator color={colors.white} size="small" />
                      ) : (
                        <Text style={styles.payButtonText}>Payer en ligne</Text>
                      )}
                    </Pressable>
                  ) : null}
                  {waveDirectEnabled ? (
                    <Pressable
                      style={styles.payButtonSecondary}
                      disabled={payingId === `${item.id}-wave`}
                      onPress={() => handlePay(item, "wave")}
                    >
                      {payingId === `${item.id}-wave` ? (
                        <ActivityIndicator color={colors.green900} size="small" />
                      ) : (
                        <Text style={styles.payButtonSecondaryText}>Payer avec Wave</Text>
                      )}
                    </Pressable>
                  ) : null}
                  {!paydunyaEnabled && !waveDirectEnabled ? (
                    <Text style={styles.unavailable}>
                      Paiement en ligne momentanément indisponible.
                    </Text>
                  ) : null}
                </View>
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
                <Text style={styles.name}>{formatFcfa(item.amount)}</Text>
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
  hint: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: fonts.regular,
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  infoBanner: {
    marginHorizontal: 20,
    marginBottom: 8,
    backgroundColor: colors.successBg,
    borderRadius: 10,
    padding: 12,
  },
  infoText: { color: colors.green900, fontFamily: fonts.regular, fontSize: 13 },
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
  name: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold },
  label: { color: colors.textSecondary, marginTop: 6, fontFamily: fonts.regular },
  remaining: { color: colors.green900, fontSize: 18, fontFamily: fonts.semiBold, marginTop: 8 },
  payBlock: { marginTop: 12, gap: 8 },
  amountLabel: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.medium },
  amountInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    color: colors.textPrimary,
  },
  payButton: {
    backgroundColor: colors.green800,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: "center",
  },
  payButtonText: { color: colors.white, fontFamily: fonts.semiBold },
  payButtonSecondary: {
    borderWidth: 1,
    borderColor: colors.green800,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: "center",
  },
  payButtonSecondaryText: { color: colors.green900, fontFamily: fonts.semiBold },
  unavailable: { color: colors.warn, fontSize: 13, fontFamily: fonts.regular },
  errorBanner: {
    marginHorizontal: 20,
    marginBottom: 8,
    backgroundColor: colors.dangerBg,
    borderRadius: 10,
    padding: 12,
  },
  errorText: { color: colors.danger, fontFamily: fonts.regular, fontSize: 13 },
  note: { color: colors.textMuted, marginTop: 6, fontFamily: fonts.regular, fontSize: 12 },
});
