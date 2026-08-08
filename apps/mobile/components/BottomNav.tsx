import { useState } from "react";
import { router, usePathname } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "../lib/session";
import { buildPrimaryNavItems } from "../lib/nav";
import { isParentRole, isPlayerAccountRole } from "../lib/permissions";
import { iconForHref } from "../lib/navIcons";
import { PlusSheet } from "./PlusSheet";
import { colors, fonts } from "../lib/theme";

export const BOTTOM_NAV_HEIGHT = 72;

export function BottomNav() {
  const { profile } = useSession();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [plusOpen, setPlusOpen] = useState(false);

  if (!profile) return null;

  const showFamilyNav = isParentRole(profile.role) || isPlayerAccountRole(profile.role);
  const items = buildPrimaryNavItems(profile.role, showFamilyNav);

  return (
    <>
      <View style={[styles.bar, { height: BOTTOM_NAV_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}>
        {items.map((item) => {
          const routePath = item.href.replace("(app)/", "");
          const active = pathname === routePath || (routePath === "/dashboard" && pathname === "/");
          return (
            <Pressable
              key={item.href}
              style={styles.tab}
              onPress={() => router.push(item.href as never)}
            >
              <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
                <Ionicons
                  name={iconForHref(item.href)}
                  size={20}
                  color={active ? colors.green900 : colors.textSecondary}
                />
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]} numberOfLines={1}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
        <Pressable style={styles.tab} onPress={() => setPlusOpen(true)}>
          <View style={[styles.iconWrap, plusOpen && styles.iconWrapActive]}>
            <Ionicons
              name="ellipsis-horizontal"
              size={20}
              color={plusOpen ? colors.green900 : colors.textSecondary}
            />
          </View>
          <Text style={[styles.tabLabel, plusOpen && styles.tabLabelActive]}>Plus</Text>
        </Pressable>
      </View>

      <PlusSheet open={plusOpen} onClose={() => setPlusOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    backgroundColor: colors.headerBg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingTop: 10,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrapActive: { backgroundColor: `${colors.green900}1a` },
  tabLabel: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.medium },
  tabLabelActive: { color: colors.green900, fontFamily: fonts.semiBold },
});
