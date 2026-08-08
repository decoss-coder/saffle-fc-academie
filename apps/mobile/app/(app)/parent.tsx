import { useCallback, useEffect, useState } from "react";
import { router } from "expo-router";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import { getLinkedPlayerIds } from "../../lib/guardians";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type PlayerCard = {
  id: string;
  matricule: string;
  first_name: string;
  last_name: string;
  category: string;
  team: string | null;
  photo_url: string | null;
};

export default function ParentHomeScreen() {
  const { session } = useSession();
  const [children, setChildren] = useState<PlayerCard[]>([]);
  const [openDues, setOpenDues] = useState(0);
  const [pendingConvocations, setPendingConvocations] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!session) return;
    const supabase = getSupabase();
    const playerIds = await getLinkedPlayerIds(supabase, session.user.id);

    const [{ data: players }, { data: dues }, { data: entries }] = await Promise.all([
      playerIds.length
        ? supabase
            .from("players")
            .select("id, matricule, first_name, last_name, category, team, photo_url")
            .in("id", playerIds)
            .eq("is_archived", false)
        : Promise.resolve({ data: [] }),
      playerIds.length
        ? supabase.from("player_dues").select("id").in("player_id", playerIds).in("status", ["pending", "partial", "overdue"])
        : Promise.resolve({ data: [] }),
      playerIds.length
        ? supabase
            .from("convocation_entries")
            .select("id, response, convocations(event_date)")
            .in("player_id", playerIds)
            .eq("response", "pending")
        : Promise.resolve({ data: [] }),
    ]);

    setChildren((players ?? []) as PlayerCard[]);
    setOpenDues((dues ?? []).length);
    const now = Date.now();
    setPendingConvocations(
      (entries ?? []).filter((e: any) => {
        const c = Array.isArray(e.convocations) ? e.convocations[0] : e.convocations;
        return c && new Date(c.event_date).getTime() > now;
      }).length,
    );
    setLoading(false);
  }, [session]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Mes enfants" showBack />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}>
          {openDues > 0 ? (
            <Pressable style={styles.banner} onPress={() => router.push("/(app)/parent-paiements")}>
              <Text style={styles.bannerText}>Cotisations en attente ({openDues}) ›</Text>
            </Pressable>
          ) : null}
          {pendingConvocations > 0 ? (
            <Pressable style={styles.banner} onPress={() => router.push("/(app)/parent-convocations")}>
              <Text style={styles.bannerText}>Convocations à répondre ({pendingConvocations}) ›</Text>
            </Pressable>
          ) : null}

          <View style={styles.grid}>
            {children.map((child) => (
              <View key={child.id} style={styles.card}>
                {child.photo_url ? (
                  <Image source={{ uri: child.photo_url }} style={styles.photo} />
                ) : (
                  <View style={styles.photoFallback}>
                    <Text style={styles.photoInitial}>{child.first_name[0]}</Text>
                  </View>
                )}
                <Text style={styles.name}>
                  {child.first_name} {child.last_name}
                </Text>
                <Text style={styles.meta}>
                  {child.matricule} · {child.category.toUpperCase()}
                  {child.team ? ` · ${child.team}` : ""}
                </Text>
              </View>
            ))}
          </View>

          {children.length === 0 ? <Text style={styles.empty}>Aucun enfant lié à votre compte.</Text> : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 40, fontFamily: fonts.regular },
  banner: {
    backgroundColor: colors.warnBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#d97706",
    padding: 14,
    marginBottom: 10,
  },
  bannerText: { color: colors.warn, fontSize: 13, fontFamily: fonts.semiBold },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    flexBasis: "47%",
    flexGrow: 1,
    alignItems: "center",
    ...cardShadow,
  },
  photo: { width: 56, height: 56, borderRadius: 28, marginBottom: 8 },
  photoFallback: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surfaceSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  photoInitial: { color: colors.green900, fontSize: 20, fontFamily: fonts.bold },
  name: { color: colors.textPrimary, fontSize: 14, fontFamily: fonts.semiBold, textAlign: "center" },
  meta: { color: colors.textSecondary, fontSize: 11, fontFamily: fonts.regular, marginTop: 4, textAlign: "center" },
});
