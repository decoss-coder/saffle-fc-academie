import { useCallback, useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import { getLinkedPlayerIds } from "../../lib/guardians";
import {
  fetchDocumentsForPlayers,
  getDocumentSignedUrl,
  formatFileSize,
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_STATUS_LABELS,
  documentStatusVariant,
  type PlayerDocumentRow,
} from "../../lib/documentsData";
import { formatDate } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

export default function MesDocumentsScreen() {
  const { session } = useSession();
  const [docs, setDocs] = useState<PlayerDocumentRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!session) return;
    const supabase = getSupabase();
    const playerIds = await getLinkedPlayerIds(supabase, session.user.id);
    const rows = await fetchDocumentsForPlayers(supabase, playerIds);
    setDocs(rows);
    setLoading(false);
  }, [session]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleOpen(doc: PlayerDocumentRow) {
    const supabase = getSupabase();
    const url = await getDocumentSignedUrl(supabase, doc.file_path);
    if (url) Linking.openURL(url);
  }

  const byPlayer = docs.reduce<Record<string, PlayerDocumentRow[]>>((groups, doc) => {
    groups[doc.playerName] = [...(groups[doc.playerName] ?? []), doc];
    return groups;
  }, {});

  return (
    <View style={styles.container}>
      <ScreenHeader title="Documents" subtitle="Suivi des dossiers déposés" showBack />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}>
          {Object.keys(byPlayer).length === 0 ? (
            <Text style={styles.empty}>Aucun document déposé pour le moment.</Text>
          ) : (
            Object.entries(byPlayer).map(([playerName, items]) => (
              <View key={playerName} style={styles.section}>
                <Text style={styles.sectionTitle}>{playerName.toUpperCase()}</Text>
                {items.map((item) => (
                  <View key={item.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.type}>
                        {DOCUMENT_TYPE_LABELS[item.document_type] ?? item.document_type}
                      </Text>
                      <Badge
                        label={DOCUMENT_STATUS_LABELS[item.status] ?? item.status}
                        variant={documentStatusVariant(item.status)}
                      />
                    </View>
                    <Text style={styles.fileName}>{item.file_name}</Text>
                    <Text style={styles.meta}>
                      {formatFileSize(item.file_size)} · {formatDate(item.created_at)}
                    </Text>
                    {item.admin_note ? <Text style={styles.note}>Note : {item.admin_note}</Text> : null}
                    <Pressable onPress={() => handleOpen(item)} style={styles.openButton}>
                      <Text style={styles.openText}>Ouvrir le document</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ))
          )}

          <View style={styles.uploadNote}>
            <Text style={styles.uploadNoteText}>
              Le dépôt de nouveaux documents se fait pour l'instant depuis le portail web.
            </Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 40, fontFamily: fonts.regular },
  section: { marginBottom: 20 },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 12,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    marginBottom: 8,
  },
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
  type: { color: colors.green900, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.5 },
  fileName: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, marginTop: 6 },
  meta: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  note: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.regular, marginTop: 6, fontStyle: "italic" },
  openButton: { marginTop: 10 },
  openText: { color: colors.green900, fontSize: 13, fontFamily: fonts.semiBold },
  uploadNote: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginTop: 8,
  },
  uploadNoteText: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, textAlign: "center" },
});
