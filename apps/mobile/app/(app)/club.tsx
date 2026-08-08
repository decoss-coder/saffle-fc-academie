import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { fetchClubModules, type ClubModule } from "../../lib/clubData";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

export default function ClubScreen() {
  const [modules, setModules] = useState<ClubModule[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    fetchClubModules(supabase).then((rows) => {
      setModules(rows);
      setLoading(false);
    });
  }, []);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Vie du club" subtitle="9 modules opérationnels" showBack />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <View style={styles.grid}>
          {modules.map((m) => (
            <View key={m.key} style={styles.card}>
              <Text style={styles.count}>{m.count}</Text>
              <Text style={styles.label}>{m.label}</Text>
            </View>
          ))}
        </View>
      )}

      <Text style={styles.note}>
        Le détail de chaque module (fiches, historique) arrive prochainement sur mobile — les chiffres
        ci-dessus sont en revanche à jour en temps réel.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    flexBasis: "47%",
    flexGrow: 1,
    ...cardShadow,
  },
  count: { color: colors.textPrimary, fontSize: 24, fontFamily: fonts.semiBold },
  label: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.medium, marginTop: 4 },
  note: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.regular, marginTop: 20, lineHeight: 18 },
});
