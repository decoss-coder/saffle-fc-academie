import { useEffect, useState } from "react";
import { router, usePathname } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../lib/supabase";
import { useSession } from "../lib/session";
import { fetchUnreadNotificationsCount } from "../lib/dashboardData";
import { colors, fonts } from "../lib/theme";
import { initials } from "../lib/profile";

export function HeaderActions() {
  const { profile, session } = useSession();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!session) return;
    const supabase = getSupabase();
    let active = true;
    fetchUnreadNotificationsCount(supabase, session.user.id).then((count) => {
      if (active) setUnread(count);
    });
    return () => {
      active = false;
    };
  }, [session, pathname]);

  return (
    <View style={styles.row}>
      <Pressable
        style={styles.iconButton}
        onPress={() => router.push("/(app)/notifications")}
        accessibilityLabel="Notifications"
      >
        <View style={styles.bellWrap}>
          <View style={styles.bellDome} />
          <View style={styles.bellBase} />
          <View style={styles.bellClapper} />
        </View>
        {unread > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
          </View>
        ) : null}
      </Pressable>

      <Pressable
        style={styles.avatar}
        onPress={() => router.push("/(app)/profil")}
        accessibilityLabel="Profil"
      >
        <Text style={styles.avatarText}>{initials(profile?.full_name)}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surfaceSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  bellWrap: { width: 16, height: 17, alignItems: "center" },
  bellDome: {
    width: 14,
    height: 12,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderWidth: 1.6,
    borderBottomWidth: 0,
    borderColor: colors.green900,
  },
  bellBase: {
    width: 17,
    height: 1.6,
    backgroundColor: colors.green900,
    borderRadius: 1,
    marginTop: 1,
  },
  bellClapper: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.green900,
    marginTop: 1.5,
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.green900,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeText: { color: colors.white, fontSize: 9, fontFamily: fonts.extraBold },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surfaceSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.green900, fontSize: 13, fontFamily: fonts.bold },
});
