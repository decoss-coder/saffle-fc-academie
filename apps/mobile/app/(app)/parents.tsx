import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { fetchParentDirectory, type ParentDirectoryEntry } from "../../lib/parentsDirectory";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

export default function ParentsScreen() {
  const [items, setItems] = useState<ParentDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    fetchParentDirectory(supabase).then((rows) => {
      setItems(rows);
      setLoading(false);
    });
  }, []);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Parents" subtitle={`${items.length} parent(s)`} showBack />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.key}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucun parent enregistré.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.name}>{item.displayName}</Text>
                <Badge label={item.activated ? "Activé" : "En attente"} variant={item.activated ? "good" : "warn"} />
              </View>
              <Text style={styles.phone}>{item.phone}</Text>
              <View style={styles.badgesRow}>
                <Text style={styles.children}>
                  {item.childrenCount} enfant{item.childrenCount > 1 ? "s" : ""}
                </Text>
                {item.openDuesCount > 0 ? (
                  <Text style={styles.alert}>{item.openDuesCount} cotisation(s) ouverte(s)</Text>
                ) : null}
                {item.pendingConvocationsCount > 0 ? (
                  <Text style={styles.alert}>{item.pendingConvocationsCount} convocation(s) à répondre</Text>
                ) : null}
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
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, flex: 1 },
  phone: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  badgesRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  children: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.medium },
  alert: { color: colors.warn, fontSize: 12, fontFamily: fonts.medium },
});
