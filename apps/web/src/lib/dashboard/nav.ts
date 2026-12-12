import { COMMITTEE_ROLES } from "@/lib/budget/constants";
import {
  canManageBudget,
  canManageClub,
  canManagePhones,
  canViewClubOperations,
  canUploadDocuments,
  isCommitteeRole,
  isParentRole,
  isPlayerAccountRole,
} from "@/lib/auth";
import type { MobileTab } from "@/lib/dashboard/nav-mobile";

export type { MobileTab } from "@/lib/dashboard/nav-mobile";

const FINANCE_VIEWER_ROLES = new Set([
  "admin",
  "president",
  "treasurer",
  "board",
  "communication",
  "logistics",
]);

const SALARY_VIEWER_ROLES = new Set(["admin", "president", "treasurer"]);

function canViewFinance(role: string) {
  return FINANCE_VIEWER_ROLES.has(role);
}

function canViewSalaries(role: string) {
  return SALARY_VIEWER_ROLES.has(role);
}

function isCommitteeRegistryRole(role: string) {
  return (COMMITTEE_ROLES as readonly string[]).includes(role);
}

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
    { href: "/dashboard", label: "Accueil", group: "Pilotage" },
    {
      href: "/dashboard/notifications",
      label: "Notifications",
      group: "Pilotage",
    },
    { href: "/dashboard/annonces", label: "Annonces", group: "Pilotage" },
    { href: "/dashboard/messages", label: "Messages", group: "Pilotage" },
  ];

  if (showFamilyNav) {
    items.push(
      { href: "/dashboard/parent", label: "Mes enfants", group: "Parent" },
      {
        href: "/dashboard/parent/convocations",
        label: "Convocations",
        group: "Parent",
      },
      {
        href: "/dashboard/parent/paiements",
        label: "Paiements",
        group: "Parent",
      },
      { href: "/dashboard/parent/resultats", label: "Résultats", group: "Parent" },
      { href: "/dashboard/parent/echeancier", label: "Échéancier", group: "Parent" },
      { href: "/dashboard/parent/consentements", label: "Autorisations", group: "Parent" },
      { href: "/dashboard/mes-documents", label: "Documents", group: "Parent" },
    );
  } else if (canUploadDocuments(userRole)) {
    items.push({
      href: "/dashboard/mes-documents",
      label: "Documents",
      group: "Parent",
    });
  }

  if (isPlayerAccountRole(userRole)) {
    items.push(
      { href: "/dashboard/player/planning", label: "Mon planning", group: "Parent" },
      { href: "/dashboard/player/statistiques", label: "Mes statistiques", group: "Parent" },
      { href: "/dashboard/player/paiements", label: "Mes paiements", group: "Parent" },
    );
  }

  if (canViewClubOperations(userRole)) {
    items.push(
      { href: "/dashboard/joueurs", label: "Joueurs", group: "Club" },
      { href: "/dashboard/parents", label: "Parents", group: "Club" },
      { href: "/dashboard/documents", label: "Documents", group: "Club" },
    );
  }

  if (canViewClubOperations(userRole)) {
    items.push({
      href: "/dashboard/convocations",
      label: "Convocations",
      group: "Club",
    });
  }

  if (canViewClubOperations(userRole) || canManageClub(userRole)) {
    items.push(
      { href: "/dashboard/club", label: "Vie du club", group: "Club" },
      { href: "/dashboard/club/ressources", label: "Réservations", group: "Club" },
      { href: "/dashboard/club/classement", label: "Buteurs et passeurs", group: "Club" },
    );
  }

  if (canViewFinance(userRole)) {
    items.push({
      href: "/dashboard/paiements",
      label: "Paiements",
      group: "Finance",
    });
  }

  if (canViewFinance(userRole)) {
    items.push({ href: "/dashboard/paiements/impayes", label: "Impayés", group: "Finance" });
  }

  if (canViewSalaries(userRole)) {
    items.push({
      href: "/dashboard/salaires",
      label: "Salaires",
      group: "Finance",
    });
  }

  if (isCommitteeRegistryRole(userRole)) {
    items.push({
      href: "/dashboard/comite/mes-cotisations",
      label: "Mes cotisations comité",
      group: "Finance",
    });
  }

  if (canManageBudget(userRole) || userRole === "board") {
    items.push({
      href: "/dashboard/budget",
      label: "Budget",
      group: "Finance",
    });
  }

  if (canViewFinance(userRole)) {
    items.push(
      { href: "/dashboard/comite", label: "Comité directeur", group: "Administration" },
      { href: "/dashboard/comite/synthese", label: "Synthèse du club", group: "Administration" },
      { href: "/dashboard/comite/rapport", label: "Rapport mensuel", group: "Administration" },
      { href: "/dashboard/comite/pv", label: "Procès-verbaux", group: "Administration" },
      { href: "/dashboard/comite/projets", label: "Projets", group: "Administration" },
    );
  }

  if (canManagePhones(userRole) || isCommitteeRole(userRole)) {
    items.push({
      href: "/dashboard/admin/agents",
      label: "Agents",
      group: "Administration",
    });
  }

  if (canManagePhones(userRole)) {
    items.push({
      href: "/dashboard/admin/equipes",
      label: "Équipes des coachs",
      group: "Administration",
    });
    items.push(
      { href: "/dashboard/admin/saisons", label: "Saisons", group: "Administration" },
      { href: "/dashboard/admin/journal", label: "Journal d'activité", group: "Administration" },
    );
  }

  return items;
}

export function groupNavItems(items: NavItem[]) {
  return items.reduce<Record<string, NavItem[]>>((groups, item) => {
    groups[item.group] = [...(groups[item.group] ?? []), item];
    return groups;
  }, {});
}

export type MobileNavConfig = {
  tabs: MobileTab[];
  plusItems: NavItem[];
};

type MobileProfile = "parent" | "staff" | "player";

function resolveMobileProfile(userRole: string, showFamilyNav: boolean): MobileProfile {
  if (isPlayerAccountRole(userRole)) return "player";
  if (canViewClubOperations(userRole)) return "staff";
  if (showFamilyNav || isParentRole(userRole)) return "parent";
  if (canViewFinance(userRole)) return "staff";
  return "parent";
}

const PARENT_TABS: MobileTab[] = [
  { id: "home", label: "Accueil", href: "/dashboard" },
  {
    id: "convocations",
    label: "Convocations",
    href: "/dashboard/parent/convocations",
    matchPrefixes: ["/dashboard/parent/convocations"],
  },
  {
    id: "paiements",
    label: "Paiements",
    href: "/dashboard/parent/paiements",
    matchPrefixes: ["/dashboard/parent/paiements"],
  },
  { id: "plus", label: "Plus" },
];

const STAFF_TABS: MobileTab[] = [
  { id: "home", label: "Accueil", href: "/dashboard" },
  {
    id: "joueurs",
    label: "Joueurs",
    href: "/dashboard/joueurs",
    matchPrefixes: ["/dashboard/joueurs"],
  },
  {
    id: "finance",
    label: "Finance",
    href: "/dashboard/paiements",
    matchPrefixes: [
      "/dashboard/paiements",
      "/dashboard/salaires",
      "/dashboard/budget",
      "/dashboard/comite",
    ],
  },
  { id: "plus", label: "Plus" },
];

const PLAYER_TABS: MobileTab[] = [
  { id: "home", label: "Accueil", href: "/dashboard" },
  {
    id: "paiements",
    label: "Paiements",
    href: "/dashboard/player/paiements",
    matchPrefixes: ["/dashboard/player/paiements"],
  },
  { id: "plus", label: "Plus" },
];

function tabCoversPath(tab: MobileTab, pathname: string): boolean {
  if (tab.id === "home") return pathname === "/dashboard";
  if (tab.id === "plus" || !tab.href) return false;

  const prefixes = tab.matchPrefixes ?? [tab.href];
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isPrimaryNavHref(href: string, tabs: MobileTab[]): boolean {
  if (href === "/dashboard") return true;
  return tabs.some((tab) => tab.id !== "home" && tab.id !== "plus" && tabCoversPath(tab, href));
}

export function buildMobileNav(
  userRole: string,
  showFamilyNav: boolean,
  allNavItems: NavItem[],
): MobileNavConfig {
  const profile = resolveMobileProfile(userRole, showFamilyNav);
  const tabs =
    profile === "player"
      ? PLAYER_TABS
      : profile === "staff"
        ? STAFF_TABS
        : PARENT_TABS;

  const plusItems = allNavItems.filter(
    (item) => !isPrimaryNavHref(item.href, tabs),
  );

  return { tabs, plusItems };
}
