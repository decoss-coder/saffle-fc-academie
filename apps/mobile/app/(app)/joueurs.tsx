import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getSupabase } from "../../lib/supabase";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

type Player = {
  id: string;
  first_name: string;
  last_name: string;
  category: string;
  matricule: string;
};

export default function JoueursScreen() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    supabase
      .from("players")
      .select("id, first_name, last_name, category, matricule")
      .eq("is_archived", false)
      .order("last_name")
      .then(({ data }) => {
        setPlayers((data ?? []) as Player[]);
        setLoading(false);
      });
  }, []);

  const filtered = players.filter((p) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      `${p.first_name} ${p.last_name}`.toLowerCase().includes(term) ||
      p.matricule.toLowerCase().includes(term)
    );
  });

  return (
    <View style={styles.container}>
      <ScreenHeader title="Joueurs" subtitle={`${players.length} joueur(s) actif(s)`} />

      <TextInput
        style={styles.search}
        placeholder="Rechercher un nom ou un matricule…"
        placeholderTextColor={colors.textMuted}
        value={search}
        onChangeText={setSearch}
      />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucun joueur trouvé.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.name}>
                {item.first_name} {item.last_name}
              </Text>
              <Text style={styles.meta}>
                {item.category.toUpperCase()} · {item.matricule}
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
  search: {
    marginHorizontal: 20,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: fonts.regular,
    marginBottom: 16,
  },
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
  name: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold },
  meta: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
});
