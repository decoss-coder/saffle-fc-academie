import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { fetchAgents, AGENT_ROLE_LABELS, type AgentRow } from "../../lib/agentsData";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

export default function AgentsScreen() {
  const [items, setItems] = useState<AgentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    fetchAgents(supabase).then((rows) => {
      setItems(rows);
      setLoading(false);
    });
  }, []);

  const pendingCount = items.filter((a) => !a.activated).length;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Agents"
        subtitle={`${items.length} agent(s) · ${pendingCount} en attente d'activation`}
        showBack
      />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucun agent enregistré.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.name}>{item.full_name}</Text>
                <Badge
                  label={item.activated ? "Activé" : "En attente"}
                  variant={item.activated ? "good" : "warn"}
                />
              </View>
              <Text style={styles.meta}>{item.position_title ?? AGENT_ROLE_LABELS[item.role] ?? item.role}</Text>
              <Text style={styles.phone}>{item.phone_normalized}</Text>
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
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, flex: 1 },
  meta: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
  phone: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
});
