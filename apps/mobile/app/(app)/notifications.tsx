import { useCallback, useEffect, useState } from "react";
import { router } from "expo-router";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../../lib/supabase";
import { useSession } from "../../lib/session";
import {
  fetchNotifications,
  markAllNotificationsRead,
  NOTIFICATION_TYPE_LABELS,
  type NotificationRow,
} from "../../lib/notificationsData";
import { formatRelativeDate } from "../../lib/format";
import { ScreenHeader } from "../../components/ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { colors, fonts, cardShadow } from "../../lib/theme";

export default function NotificationsScreen() {
  const { session } = useSession();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const supabase = getSupabase();
    const rows = await fetchNotifications(supabase, session.user.id);
    setItems(rows);
    setLoading(false);
  }, [session]);

  useEffect(() => {
    load();
  }, [load]);

  const unreadCount = items.filter((n) => !n.read_at).length;

  async function handleMarkAll() {
    setMarking(true);
    const supabase = getSupabase();
    await markAllNotificationsRead(supabase);
    setMarking(false);
    load();
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} non lue(s)` : "Tout est à jour"}
        showBack
        right={
          unreadCount > 0 ? (
            <Pressable onPress={handleMarkAll} disabled={marking} style={styles.markAll}>
              <Text style={styles.markAllText}>{marking ? "…" : "Tout marquer"}</Text>
            </Pressable>
          ) : undefined
        }
      />

      {loading ? (
        <ActivityIndicator color={colors.green800} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BOTTOM_NAV_HEIGHT + 24 }}
          ListEmptyComponent={<Text style={styles.empty}>Aucune notification.</Text>}
          renderItem={({ item }) => {
            const unread = !item.read_at;
            const content = (
              <View style={[styles.card, unread && styles.cardUnread]}>
                <View style={styles.cardHeader}>
                  <Text style={styles.type}>{NOTIFICATION_TYPE_LABELS[item.type] ?? item.type}</Text>
                  <Text style={styles.date}>{formatRelativeDate(item.created_at)}</Text>
                </View>
                <Text style={styles.title}>{item.title}</Text>
                {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
              </View>
            );
            if (item.link) {
              return <Pressable onPress={() => router.push(item.link as never)}>{content}</Pressable>;
            }
            return content;
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  markAll: {
    borderWidth: 1,
    borderColor: colors.green900,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  markAllText: { color: colors.green900, fontSize: 12, fontFamily: fonts.semiBold },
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
  cardUnread: { borderColor: colors.green900, backgroundColor: colors.surfaceSoft },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  type: { color: colors.green900, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.5 },
  date: { color: colors.textMuted, fontSize: 11, fontFamily: fonts.regular },
  title: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, marginTop: 6 },
  body: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
});
