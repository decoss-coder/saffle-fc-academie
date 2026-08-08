import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

// Miroir conceptuel de apps/web/src/components/nav-icons.tsx (NAV_ICON_MAP).
const ICON_MAP: Record<string, IoniconName> = {
  dashboard: "home",
  notifications: "notifications",
  "mes-documents": "document-text",
  documents: "document-text",
  parent: "people",
  "parent-convocations": "calendar",
  "parent-paiements": "wallet",
  "player-paiements": "wallet",
  joueurs: "football",
  parents: "people",
  convocations: "calendar",
  club: "business",
  paiements: "wallet",
  comite: "people",
  "comite-cotisations": "wallet",
  salaires: "wallet",
  budget: "bar-chart",
  agents: "shield",
  profil: "person-circle",
};

export function iconForHref(href: string): IoniconName {
  const key = href.replace("/(app)/", "").replace(/^\//, "");
  return ICON_MAP[key] ?? "ellipse";
}
