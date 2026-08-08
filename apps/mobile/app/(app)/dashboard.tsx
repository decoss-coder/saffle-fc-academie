import { useEffect, useState } from "react";
import { router } from "expo-router";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import { canViewClubOperations, isPlayerAccountRole } from "../../lib/permissions";
import { fetchStaffDashboard, type StaffKpi } from "../../lib/dashboardData";
import { buildQuickActionItems } from "../../lib/nav";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";
import { CLUB } from "../../lib/club";

type PlayerCard = {
  id: string;
  first_name: string;
  last_name: string;
  category: string;
  matricule: string;
};

export default function DashboardScreen() {
  const { profile, session } = useSession();
  const [loadingData, setLoadingData] = useState(true);
  const [children, setChildren] = useState<PlayerCard[]>([]);
  const [kpis, setKpis] = useState<StaffKpi[]>([]);

  const isStaff = profile ? canViewClubOperations(profile.role) : false;
  const isPlayerAccount = profile ? isPlayerAccountRole(profile.role) : false;

  useEffect(() => {
    if (!profile || !session) return;
    const supabase = getSupabase();

    async function load() {
      if (profile!.role === "parent") {
        const { data } = await supabase
          .from("player_guardians")
          .select("players(id, first_name, last_name, category, matricule)")
          .eq("guardian_id", session!.user.id);
        const rows = (data ?? [])
          .map((row) => row.players)
          .flat()
          .filter(Boolean) as unknown as PlayerCard[];
        setChildren(rows);
      } else if (isPlayerAccount) {
        const { data } = await supabase
          .from("players")
          .select("id, first_name, last_name, category, matricule")
          .eq("user_id", session!.user.id);
        setChildren((data ?? []) as PlayerCard[]);
      } else if (isStaff) {
        const snapshot = await fetchStaffDashboard(supabase, profile!.role, session!.user.id);
        setKpis(snapshot.kpis);
      }
      setLoadingData(false);
    }

    load();
  }, [profile, session]);

  const showFamilyNav = profile ? isPlayerAccount || profile.role === "parent" : false;
  const quickActions = profile ? buildQuickActionItems(profile.role, showFamilyNav) : [];

  return (
    <View style={styles.container}>
      <ScreenHeader showLogo brand title={CLUB.shortName} subtitle="Académie" />

      {loadingData ? (
        <ActivityIndicator color={colors.green800} style={styles.spinner} />
      ) : isStaff ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}>
          <View style={styles.grid}>
            {kpis.map((item) => (
              <View key={item.label} style={styles.statCard}>
                <Text style={styles.statValue}>{item.value}</Text>
                <Text style={styles.statLabel}>{item.label}</Text>
              </View>
            ))}
          </View>

          {quickActions.length ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>ACTIONS RAPIDES</Text>
              <View style={styles.actionGrid}>
                {quickActions.map((item) => (
                  <Pressable
                    key={item.href}
                    style={styles.actionBlock}
                    onPress={() => router.push(item.href as never)}
                  >
                    <Text style={styles.actionLabel}>{item.label}</Text>
                    <Text style={styles.actionChevron}>›</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>
      ) : (
        <FlatList
          data={children}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, { paddingBottom: BOTTOM_NAV_HEIGHT + 24 }]}
          ListHeaderComponent={
            <Text style={[styles.sectionTitle, { marginTop: 0 }]}>MES ENFANTS</Text>
          }
          ListEmptyComponent={<Text style={styles.empty}>Aucun joueur lié à votre compte.</Text>}
          renderItem={({ item }) => (
            <View style={styles.playerCard}>
              <Text style={styles.playerName}>
                {item.first_name} {item.last_name}
              </Text>
              <Text style={styles.playerMeta}>
                {item.category.toUpperCase()} · {item.matricule}
              </Text>
            </View>
          )}
          ListFooterComponent={
            quickActions.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>ACTIONS RAPIDES</Text>
                <View style={styles.actionGrid}>
                  {quickActions.map((item) => (
                    <Pressable
                      key={item.href}
                      style={styles.actionBlock}
                      onPress={() => router.push(item.href as never)}
                    >
                      <Text style={styles.actionLabel}>{item.label}</Text>
                      <Text style={styles.actionChevron}>›</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  spinner: { marginTop: 40 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  statCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    flexBasis: "47%",
    flexGrow: 1,
    ...cardShadow,
  },
  statValue: { color: colors.textPrimary, fontSize: 24, fontFamily: fonts.semiBold },
  statLabel: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.medium, marginTop: 4 },
  section: { marginTop: 28 },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    marginBottom: 8,
  },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  actionBlock: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 16,
    flexBasis: "48%",
    flexGrow: 1,
    minHeight: 78,
    justifyContent: "space-between",
    ...cardShadow,
  },
  actionLabel: { color: colors.textPrimary, fontSize: 14, fontFamily: fonts.semiBold },
  actionChevron: { color: colors.green900, fontSize: 18, alignSelf: "flex-end" },
  list: { paddingHorizontal: 20, paddingBottom: 40 },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 40, fontFamily: fonts.regular },
  playerCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
    ...cardShadow,
  },
  playerName: { color: colors.textPrimary, fontSize: 16, fontFamily: fonts.semiBold },
  playerMeta: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
});
