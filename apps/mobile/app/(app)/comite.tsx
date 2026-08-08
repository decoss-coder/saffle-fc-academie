import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import { canManageFinance } from "../../lib/permissions";
import {
  fetchCommitteeMembers,
  fetchCommitteeDues,
  fetchPendingCommitteePayments,
  confirmCommitteePayment,
  ROLE_POSITION_LABELS,
  type CommitteeMember,
  type CommitteeDueRow,
  type PendingCommitteePayment,
} from "../../lib/committeeData";
import { formatFcfa, dueStatusVariant, DUE_STATUS_LABELS } from "../../lib/paymentsData";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type Tab = "cotisations" | "membres";

export default function ComiteScreen() {
  const { profile, session } = useSession();
  const [tab, setTab] = useState<Tab>("cotisations");
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [dues, setDues] = useState<CommitteeDueRow[]>([]);
  const [pending, setPending] = useState<PendingCommitteePayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const canManage = profile ? canManageFinance(profile.role) : false;

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const [membersRows, duesRows, pendingRows] = await Promise.all([
      fetchCommitteeMembers(supabase),
      fetchCommitteeDues(supabase),
      fetchPendingCommitteePayments(supabase),
    ]);
    setMembers(membersRows);
    setDues(duesRows);
    setPending(pendingRows);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleConfirm(paymentId: string) {
    if (!session) return;
    setConfirmingId(paymentId);
    const supabase = getSupabase();
    await confirmCommitteePayment(supabase, paymentId);
    setConfirmingId(null);
    load();
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Comité directeur" subtitle={`${members.length} membre(s)`} showBack />

      <View style={styles.tabs}>
        <Pressable
          onPress={() => setTab("cotisations")}
          style={[styles.tabButton, tab === "cotisations" && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, tab === "cotisations" && styles.tabTextActive]}>
            Cotisations ({dues.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("membres")}
          style={[styles.tabButton, tab === "membres" && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, tab === "membres" && styles.tabTextActive]}>
            Membres ({members.length})
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : tab === "membres" ? (
        <FlatList
          data={members}
          keyExtractor={(item) => item.phone_normalized}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.name}>{item.full_name}</Text>
              <Text style={styles.meta}>{item.position_title ?? ROLE_POSITION_LABELS[item.role] ?? item.role}</Text>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={dues}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListHeaderComponent={
            canManage && pending.length ? (
              <View style={{ marginBottom: 16 }}>
                <Text style={styles.sectionTitle}>PAIEMENTS WAVE EN ATTENTE</Text>
                {pending.map((p) => (
                  <View key={p.id} style={styles.pendingCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{formatFcfa(p.amount)}</Text>
                      <Text style={styles.meta}>
                        {p.memberName} · {p.dueLabel}
                      </Text>
                    </View>
                    <Pressable
                      style={styles.confirmButton}
                      disabled={confirmingId === p.id}
                      onPress={() => handleConfirm(p.id)}
                    >
                      {confirmingId === p.id ? (
                        <ActivityIndicator color={colors.white} size="small" />
                      ) : (
                        <Text style={styles.confirmText}>Confirmer</Text>
                      )}
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null
          }
          ListEmptyComponent={<Text style={styles.empty}>Aucune cotisation.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.name}>{item.memberName}</Text>
                <Badge label={DUE_STATUS_LABELS[item.status] ?? item.status} variant={dueStatusVariant(item.status)} />
              </View>
              <Text style={styles.meta}>{item.label}</Text>
              <View style={styles.footer}>
                <Text style={styles.due}>Dû : {formatFcfa(item.amount_due)}</Text>
                <Text style={styles.remaining}>Reste : {formatFcfa(item.remaining)}</Text>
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
  sectionTitle: { color: colors.textMuted, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 1, marginBottom: 8 },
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
  pendingCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.warnBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#d97706",
    padding: 16,
    marginBottom: 10,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold },
  meta: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
  footer: { flexDirection: "row", justifyContent: "space-between", marginTop: 10 },
  due: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular },
  remaining: { color: colors.textPrimary, fontSize: 13, fontFamily: fonts.bold },
  confirmButton: { backgroundColor: colors.green800, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  confirmText: { color: colors.white, fontSize: 12, fontFamily: fonts.bold },
});
