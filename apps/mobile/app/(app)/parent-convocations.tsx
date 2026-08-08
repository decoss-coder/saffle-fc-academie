import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import { getLinkedPlayerIds } from "../../lib/guardians";
import {
  fetchParentConvocationEntries,
  respondConvocation,
  EVENT_TYPE_LABELS,
  type ParentConvocationEntry,
} from "../../lib/convocationsData";
import { formatDateTime } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

const RESPONSE_CHOICES: { value: "confirmed" | "declined" | "late"; label: string }[] = [
  { value: "confirmed", label: "Je serai présent" },
  { value: "declined", label: "Absent" },
  { value: "late", label: "En retard" },
];

export default function ParentConvocationsScreen() {
  const { session } = useSession();
  const [entries, setEntries] = useState<ParentConvocationEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    const supabase = getSupabase();
    const playerIds = await getLinkedPlayerIds(supabase, session.user.id);
    const rows = await fetchParentConvocationEntries(supabase, playerIds);
    setEntries(rows);
    setLoading(false);
  }, [session]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRespond(entryId: string, response: "confirmed" | "declined" | "late") {
    setSubmittingId(entryId);
    const supabase = getSupabase();
    await respondConvocation(supabase, entryId, response, comments[entryId] ?? "");
    setSubmittingId(null);
    load();
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Convocations" subtitle="Réponses pour vos enfants" showBack />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}>
          {entries.length ? (
            entries.map((entry) => (
              <View key={entry.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.type}>
                    {EVENT_TYPE_LABELS[entry.event_type] ?? entry.event_type} · {entry.playerName}
                  </Text>
                  {entry.response === "pending" ? (
                    <Badge label="À répondre" variant="warn" />
                  ) : (
                    <Badge label="Répondu" variant="good" />
                  )}
                </View>
                <Text style={styles.title}>{entry.title}</Text>
                <Text style={styles.meta}>
                  {formatDateTime(entry.event_date)}
                  {entry.location ? ` · ${entry.location}` : ""}
                </Text>
                {entry.notes ? <Text style={styles.notes}>{entry.notes}</Text> : null}

                {entry.response === "pending" ? (
                  <>
                    <TextInput
                      style={styles.input}
                      placeholder="Commentaire (optionnel)"
                      placeholderTextColor={colors.textMuted}
                      value={comments[entry.id] ?? ""}
                      onChangeText={(text) => setComments((c) => ({ ...c, [entry.id]: text }))}
                    />
                    <View style={styles.choices}>
                      {RESPONSE_CHOICES.map((choice) => (
                        <Pressable
                          key={choice.value}
                          style={styles.choiceButton}
                          disabled={submittingId === entry.id}
                          onPress={() => handleRespond(entry.id, choice.value)}
                        >
                          {submittingId === entry.id ? (
                            <ActivityIndicator color={colors.green900} size="small" />
                          ) : (
                            <Text style={styles.choiceText}>{choice.label}</Text>
                          )}
                        </Pressable>
                      ))}
                    </View>
                  </>
                ) : entry.response_comment ? (
                  <Text style={styles.notes}>« {entry.response_comment} »</Text>
                ) : null}
              </View>
            ))
          ) : (
            <Text style={styles.empty}>Aucune convocation pour le moment.</Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  empty: { color: colors.textMuted, fontFamily: fonts.regular, marginTop: 20 },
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
  type: { color: colors.green900, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.5, flex: 1 },
  title: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, marginTop: 6 },
  meta: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
  notes: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 8, fontStyle: "italic" },
  input: {
    marginTop: 12,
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
  choices: { flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" },
  choiceButton: {
    flexGrow: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.green900,
    paddingVertical: 10,
    alignItems: "center",
    minWidth: "30%",
  },
  choiceText: { color: colors.green900, fontSize: 12, fontFamily: fonts.semiBold, textAlign: "center" },
});
