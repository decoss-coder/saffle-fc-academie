import { useCallback, useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import { canManagePlayers } from "../../lib/permissions";
import {
  fetchClubDocuments,
  reviewPlayerDocument,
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

type Filter = "all" | "pending";

export default function DocumentsScreen() {
  const { profile, session } = useSession();
  const [filter, setFilter] = useState<Filter>("pending");
  const [items, setItems] = useState<PlayerDocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const canReview = profile ? canManagePlayers(profile.role) : false;

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabase();
    const rows = await fetchClubDocuments(supabase, filter === "pending");
    setItems(rows);
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleReview(doc: PlayerDocumentRow, status: "approved" | "rejected") {
    if (!session) return;
    setBusyId(doc.id);
    const supabase = getSupabase();
    await reviewPlayerDocument(supabase, doc.id, doc.player_id, status, notes[doc.id] ?? "", session.user.id);
    setBusyId(null);
    load();
  }

  async function handleOpen(doc: PlayerDocumentRow) {
    const supabase = getSupabase();
    const url = await getDocumentSignedUrl(supabase, doc.file_path);
    if (url) Linking.openURL(url);
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Documents" subtitle={`${items.length} document(s)`} showBack />

      <View style={styles.tabs}>
        <Pressable
          onPress={() => setFilter("pending")}
          style={[styles.tabButton, filter === "pending" && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, filter === "pending" && styles.tabTextActive]}>En attente</Text>
        </Pressable>
        <Pressable
          onPress={() => setFilter("all")}
          style={[styles.tabButton, filter === "all" && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, filter === "all" && styles.tabTextActive]}>Tous</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucun document.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.type}>{DOCUMENT_TYPE_LABELS[item.document_type] ?? item.document_type}</Text>
                <Badge
                  label={DOCUMENT_STATUS_LABELS[item.status] ?? item.status}
                  variant={documentStatusVariant(item.status)}
                />
              </View>
              <Text style={styles.fileName}>{item.file_name}</Text>
              <Text style={styles.meta}>
                {formatFileSize(item.file_size)} · {formatDate(item.created_at)}
              </Text>
              <Text style={styles.player}>
                {item.playerName} · {item.matricule}
              </Text>
              {item.admin_note ? <Text style={styles.note}>Note : {item.admin_note}</Text> : null}

              <Pressable onPress={() => handleOpen(item)} style={styles.openButton}>
                <Text style={styles.openText}>Ouvrir le document</Text>
              </Pressable>

              {canReview && item.status === "pending" ? (
                <>
                  <TextInput
                    style={styles.input}
                    placeholder="Note (optionnelle)"
                    placeholderTextColor={colors.textMuted}
                    value={notes[item.id] ?? ""}
                    onChangeText={(text) => setNotes((n) => ({ ...n, [item.id]: text }))}
                  />
                  <View style={styles.actionsRow}>
                    <Pressable
                      style={styles.approveButton}
                      disabled={busyId === item.id}
                      onPress={() => handleReview(item, "approved")}
                    >
                      {busyId === item.id ? (
                        <ActivityIndicator color={colors.white} size="small" />
                      ) : (
                        <Text style={styles.approveText}>Approuver</Text>
                      )}
                    </Pressable>
                    <Pressable
                      style={styles.rejectButton}
                      disabled={busyId === item.id}
                      onPress={() => handleReview(item, "rejected")}
                    >
                      <Text style={styles.rejectText}>Rejeter</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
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
  tabText: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.medium },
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
  type: { color: colors.green900, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.5 },
  fileName: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, marginTop: 6 },
  meta: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  player: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
  note: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.regular, marginTop: 6, fontStyle: "italic" },
  openButton: { marginTop: 10 },
  openText: { color: colors.green900, fontSize: 13, fontFamily: fonts.semiBold },
  input: {
    marginTop: 10,
    backgroundColor: colors.surfaceSoft,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: fonts.regular,
  },
  actionsRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  approveButton: {
    flex: 1,
    backgroundColor: colors.green800,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  approveText: { color: colors.white, fontSize: 13, fontFamily: fonts.bold },
  rejectButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  rejectText: { color: colors.danger, fontSize: 13, fontFamily: fonts.bold },
});
