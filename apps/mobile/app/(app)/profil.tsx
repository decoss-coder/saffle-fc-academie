import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession, type UserRole } from "../../lib/session";
import { ROLE_LABELS } from "../../lib/permissions";
import { initials } from "../../lib/profile";
import { signOut } from "../../lib/auth";
import { colors, fonts } from "../../lib/theme";

export default function ProfilScreen() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 22 }]}>
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>‹ Retour</Text>
        </Pressable>

        <View style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(profile?.full_name)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{profile?.full_name ?? "Utilisateur"}</Text>
            <Text style={styles.role}>
              {profile ? ROLE_LABELS[profile.role as UserRole] : ""}
            </Text>
            {profile?.phone ? <Text style={styles.phone}>{profile.phone}</Text> : null}
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>COMPTE</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Modifier mon profil</Text>
          <Text style={styles.rowChevron}>›</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Changer mon mot de passe</Text>
          <Text style={styles.rowChevron}>›</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>À PROPOS</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Confidentialité</Text>
          <Text style={styles.rowChevron}>›</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Conditions d'utilisation</Text>
          <Text style={styles.rowChevron}>›</Text>
        </View>
      </View>

      <Pressable onPress={handleSignOut} style={styles.logoutButton}>
        <Text style={styles.logoutText}>Déconnexion</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  back: { marginBottom: 16 },
  backText: { color: colors.green900, fontSize: 16, fontFamily: fonts.medium },
  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.green900, fontSize: 22, fontFamily: fonts.bold },
  name: { color: colors.textPrimary, fontSize: 20, fontFamily: fonts.semiBold },
  role: { color: colors.textSecondary, fontSize: 14, fontFamily: fonts.regular, marginTop: 2 },
  phone: { color: colors.textMuted, fontSize: 13, fontFamily: fonts.regular, marginTop: 2 },
  section: { paddingHorizontal: 20, marginTop: 8 },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 12,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 20,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 8,
  },
  rowLabel: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.medium },
  rowChevron: { color: colors.textMuted, fontSize: 18 },
  logoutButton: {
    marginHorizontal: 20,
    marginTop: 24,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  logoutText: { color: colors.danger, fontSize: 15, fontFamily: fonts.medium },
});
