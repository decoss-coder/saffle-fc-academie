import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HeaderActions } from "./HeaderActions";
import { colors, fonts } from "../lib/theme";

type ScreenHeaderProps = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  showBack?: boolean;
  /** Affiche le petit logo du club à gauche du titre. */
  showLogo?: boolean;
  /** Lockup marque (SAFFLE FF) : titre plus petit + légende minuscule ("Académie") collée dessous. */
  brand?: boolean;
  /** Par défaut, les actions (notifications/profil) s'affichent quand il n'y a pas de bouton retour. */
  showAccountActions?: boolean;
  right?: React.ReactNode;
};

export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  showBack,
  showLogo,
  brand,
  showAccountActions,
  right,
}: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const shouldShowActions = showAccountActions ?? !showBack;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 22 }]}>
      {showBack ? (
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>‹ Retour</Text>
        </Pressable>
      ) : null}
      <View style={styles.row}>
        <View style={styles.titleRow}>
          {showLogo ? (
            <Image source={require("../assets/logo.jpg")} style={styles.logo} resizeMode="cover" />
          ) : null}
          <View style={{ flex: 1 }}>
            {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
            <Text style={brand ? styles.brandTitle : styles.title}>{title}</Text>
            {subtitle ? (
              <Text style={brand ? styles.brandCaption : styles.subtitle}>{subtitle}</Text>
            ) : null}
          </View>
        </View>
        {right ?? (shouldShowActions ? <HeaderActions /> : null)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 20, paddingBottom: 16, backgroundColor: colors.bg },
  back: { marginBottom: 12 },
  backText: { color: colors.green800, fontSize: 16, fontFamily: fonts.medium },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  logo: { width: 36, height: 36, borderRadius: 10 },
  eyebrow: { color: colors.green700, fontSize: 12, fontFamily: fonts.bold, letterSpacing: 1 },
  title: { color: colors.textPrimary, fontSize: 24, fontFamily: fonts.semiBold, marginTop: 2 },
  subtitle: { color: colors.textSecondary, fontSize: 14, fontFamily: fonts.regular, marginTop: 3 },
  brandTitle: { color: colors.textPrimary, fontSize: 18, fontFamily: fonts.bold, letterSpacing: 0.3 },
  brandCaption: {
    color: colors.textMuted,
    fontSize: 10,
    fontFamily: fonts.semiBold,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    marginTop: 1,
  },
});
