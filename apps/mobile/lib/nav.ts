// Miroir de apps/web/src/lib/dashboard/nav.ts (structure du menu, adaptée aux routes mobiles)
import {
  canManageBudget,
  canManageClub,
  canManagePhones,
  canViewClubOperations,
  canUploadDocuments,
  canViewFinance,
  canViewSalaries,
  isCommitteeRegistryRole,
  isPlayerAccountRole,
} from "./permissions";

export type NavItem = { href: string; label: string; group: string };

export const NAV_GROUP_ORDER = [
  "Pilotage",
  "Parent",
  "Club",
  "Finance",
  "Administration",
] as const;

export function buildNavItems(userRole: string, showFamilyNav: boolean): NavItem[] {
  const items: NavItem[] = [
    { href: "/(app)/dashboard", label: "Accueil", group: "Pilotage" },
    { href: "/(app)/notifications", label: "Notifications", group: "Pilotage" },
  ];

  if (showFamilyNav) {
    items.push(
      { href: "/(app)/parent", label: "Mes enfants", group: "Parent" },
      { href: "/(app)/parent-convocations", label: "Convocations", group: "Parent" },
      { href: "/(app)/parent-paiements", label: "Paiements", group: "Parent" },
      { href: "/(app)/mes-documents", label: "Documents", group: "Parent" },
    );
  } else if (canUploadDocuments(userRole)) {
    items.push({ href: "/(app)/mes-documents", label: "Documents", group: "Parent" });
  }

  if (isPlayerAccountRole(userRole)) {
    items.push({ href: "/(app)/player-paiements", label: "Mes paiements", group: "Parent" });
  }

  if (canViewClubOperations(userRole)) {
    items.push(
      { href: "/(app)/joueurs", label: "Joueurs", group: "Club" },
      { href: "/(app)/parents", label: "Parents", group: "Club" },
      { href: "/(app)/documents", label: "Documents", group: "Club" },
      { href: "/(app)/convocations", label: "Convocations", group: "Club" },
      ...(userRole === "coach" || userRole === "admin" || userRole === "president"
        ? [{ href: "/(app)/pointage", label: "Pointage", group: "Club" }]
        : []),
    );
  }

  if (canViewClubOperations(userRole) || canManageClub(userRole)) {
    items.push({ href: "/(app)/club", label: "Vie du club", group: "Club" });
  }

  if (canViewFinance(userRole)) {
    items.push({ href: "/(app)/paiements", label: "Paiements", group: "Finance" });
  }

  if (canViewSalaries(userRole)) {
    items.push({ href: "/(app)/salaires", label: "Salaires", group: "Finance" });
  }

  if (isCommitteeRegistryRole(userRole)) {
    items.push({
      href: "/(app)/comite-cotisations",
      label: "Mes cotisations comité",
      group: "Finance",
    });
  }

  if (canManageBudget(userRole) || userRole === "board") {
    items.push({ href: "/(app)/budget", label: "Budget", group: "Finance" });
  }

  if (canViewFinance(userRole)) {
    items.push({ href: "/(app)/comite", label: "Comité directeur", group: "Administration" });
  }

  if (canManagePhones(userRole) || isCommitteeRegistryRole(userRole)) {
    items.push({ href: "/(app)/agents", label: "Agents", group: "Administration" });
  }

  return items;
}

export function groupNavItems(items: NavItem[]) {
  return items.reduce<Record<string, NavItem[]>>((groups, item) => {
    groups[item.group] = [...(groups[item.group] ?? []), item];
    return groups;
  }, {});
}

/** Accueil + jusqu'à 2 items pertinents pour la barre de navigation basse (mirroir StudentMobileNav). */
export function buildPrimaryNavItems(userRole: string, showFamilyNav: boolean): NavItem[] {
  const all = buildNavItems(userRole, showFamilyNav);
  const dashboard = all.find((item) => item.href === "/(app)/dashboard")!;
  const rest = all.filter(
    (item) => item.href !== "/(app)/dashboard" && item.href !== "/(app)/notifications"
  );
  return [dashboard, ...rest.slice(0, 2)];
}

function itemsExcludingHeaderAndPrimary(userRole: string, showFamilyNav: boolean): NavItem[] {
  const primaryHrefs = new Set(buildPrimaryNavItems(userRole, showFamilyNav).map((item) => item.href));
  return buildNavItems(userRole, showFamilyNav).filter(
    (item) => !primaryHrefs.has(item.href) && item.href !== "/(app)/notifications"
  );
}

/** Jusqu'à 4 blocs cliquables pour le dashboard (les plus prioritaires après la barre basse). */
export function buildQuickActionItems(userRole: string, showFamilyNav: boolean): NavItem[] {
  return itemsExcludingHeaderAndPrimary(userRole, showFamilyNav).slice(0, 4);
}

/**
 * Tout ce qui ne tient pas dans la barre basse ni dans les blocs "actions rapides" du dashboard
 * — regroupé dans la feuille "Plus". Notifications exclu : déjà accessible via la cloche du header.
 */
export function buildSecondaryNavItems(userRole: string, showFamilyNav: boolean): NavItem[] {
  const quickHrefs = new Set(buildQuickActionItems(userRole, showFamilyNav).map((item) => item.href));
  return itemsExcludingHeaderAndPrimary(userRole, showFamilyNav).filter(
    (item) => !quickHrefs.has(item.href)
  );
}
