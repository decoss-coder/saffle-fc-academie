// Système de couleurs mobile — calé pixel-près sur apps/web/src/components/dashboard-shell.tsx
// et kpi-strip.tsx / mobile-bottom-nav.tsx (valeurs relevées directement dans le code web).
export const colors = {
  bg: "#f5f7f2",
  headerBg: "#f8faf6",
  surface: "#ffffff",
  surfaceSoft: "#eef4ea",
  border: "#dce4d4",

  // slate-950 / slate-500 / slate-400 (Tailwind) — mêmes tons que le web.
  textPrimary: "#020617",
  textSecondary: "#64748b",
  textMuted: "#94a3b8",

  // club-green (#14532d) = accent actif (nav, icônes, liens) ; green-800 (#166534) = CTA remplis.
  green700: "#15803d",
  green800: "#166534",
  green900: "#14532d",

  // Réservé au bouton de connexion (border-[#d8b451]/40 sur le web) — pas un accent généralisé.
  gold: "#d8b451",
  goldSoft: "#f2ead5",

  danger: "#7f1d1d",
  dangerBg: "#fee2e2",
  warn: "#78350f",
  warnBg: "#fef3c7",
  success: "#14532d",
  successBg: "#dcfce7",
  neutral: "#374151",
  neutralBg: "#f3f4f6",

  white: "#ffffff",
} as const;

// Police miroir du web (DM Sans côté TecFee Pro) — géométrique, arrondie.
export const fonts = {
  regular: "DMSans_400Regular",
  medium: "DMSans_500Medium",
  semiBold: "DMSans_600SemiBold",
  bold: "DMSans_700Bold",
  extraBold: "DMSans_800ExtraBold",
} as const;

// Ombre légère (shadow-sm web) pour les cartes blanches.
export const cardShadow = {
  shadowColor: "#0f172a",
  shadowOpacity: 0.06,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
} as const;

// Miroir de STATUS_VARIANT_CLASSES (apps/web/src/lib/dashboard-ui.ts).
export type BadgeVariant = "good" | "warn" | "bad" | "neutral";

export function badgeColors(variant: BadgeVariant): { bg: string; text: string } {
  switch (variant) {
    case "good":
      return { bg: colors.successBg, text: colors.success };
    case "bad":
      return { bg: colors.dangerBg, text: colors.danger };
    case "neutral":
      return { bg: colors.neutralBg, text: colors.neutral };
    default:
      return { bg: colors.warnBg, text: colors.warn };
  }
}
