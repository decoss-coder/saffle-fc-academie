import { router } from "expo-router";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "../lib/session";
import { buildSecondaryNavItems } from "../lib/nav";
import { iconForHref } from "../lib/navIcons";
import { isParentRole, isPlayerAccountRole } from "../lib/permissions";
import { colors, fonts } from "../lib/theme";

export function PlusSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();

  if (!profile) return null;

  const showFamilyNav = isParentRole(profile.role) || isPlayerAccountRole(profile.role);
  const items = buildSecondaryNavItems(profile.role, showFamilyNav);

  function go(href: string) {
    onClose();
    router.push(href as never);
  }

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>Plus</Text>
        <Text style={styles.subtitle}>Tout le reste de votre espace club</Text>
        <ScrollView contentContainerStyle={styles.grid}>
          {items.map((item) => (
            <Pressable key={item.href} style={styles.tile} onPress={() => go(item.href)}>
              <View style={styles.tileIcon}>
                <Ionicons name={iconForHref(item.href)} size={22} color={colors.green900} />
              </View>
              <Text style={styles.tileLabel} numberOfLines={2}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(20,83,45,0.35)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: "78%",
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 0,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 16,
  },
  title: { color: colors.textPrimary, fontSize: 20, fontFamily: fonts.bold },
  subtitle: { color: colors.textSecondary, fontSize: 14, fontFamily: fonts.regular, marginTop: 3, marginBottom: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 18, paddingBottom: 12 },
  tile: { width: "28%", alignItems: "center", gap: 8 },
  tileIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.surfaceSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  tileLabel: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: fonts.medium,
    textAlign: "center",
  },
});
