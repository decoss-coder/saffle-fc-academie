// Miroir de apps/web/src/lib/auth.ts (fonctions pures de permission par rôle)
import type { UserRole } from "./session";

export const COMMITTEE_ROLES = [
  "admin",
  "president",
  "board",
  "treasurer",
  "communication",
  "logistics",
] as const;

const COMMITTEE_ROLES_SET = new Set<string>(COMMITTEE_ROLES);

const MANAGE_PLAYERS_ROLES = new Set(["admin", "president", "coach"]);
const ADMIN_ROLES = new Set(["admin", "president"]);
const TREASURER_ROLES = new Set(["admin", "president", "treasurer"]);
const CONVOCATION_ROLES = new Set(["admin", "president", "coach"]);
const FINANCE_VIEWER_ROLES = new Set([
  "admin",
  "president",
  "treasurer",
  "board",
  "communication",
  "logistics",
]);
const SALARY_VIEWER_ROLES = new Set(["admin", "president", "treasurer"]);

function elevated(role: string, isSuperAdmin?: boolean) {
  return isSuperAdmin || role === "admin";
}

export function canManagePlayers(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || MANAGE_PLAYERS_ROLES.has(role);
}

export function isCommitteeRole(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || COMMITTEE_ROLES_SET.has(role);
}

export function canViewClubOperations(role: string, isSuperAdmin?: boolean) {
  return (
    elevated(role, isSuperAdmin) ||
    MANAGE_PLAYERS_ROLES.has(role) ||
    TREASURER_ROLES.has(role) ||
    COMMITTEE_ROLES_SET.has(role)
  );
}

export function canManagePhones(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || ADMIN_ROLES.has(role);
}

export function canManagePayments(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || TREASURER_ROLES.has(role);
}

export function canManageConvocations(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || CONVOCATION_ROLES.has(role);
}

export function canManageClub(role: string, isSuperAdmin?: boolean) {
  return (
    elevated(role, isSuperAdmin) ||
    MANAGE_PLAYERS_ROLES.has(role) ||
    TREASURER_ROLES.has(role)
  );
}

export function canManageBudget(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || TREASURER_ROLES.has(role);
}

const BUDGET_VIEWER_ROLES = new Set(["admin", "president", "treasurer", "board"]);

export function canViewBudget(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || BUDGET_VIEWER_ROLES.has(role);
}

export function canApproveWelfare(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || ADMIN_ROLES.has(role);
}

export function canViewFinance(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || FINANCE_VIEWER_ROLES.has(role);
}

/** Alias de canManagePayments — même périmètre (admin/président/trésorier) côté finance générale. */
export function canManageFinance(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || TREASURER_ROLES.has(role);
}

export function canManageSalaries(role: string, isSuperAdmin?: boolean) {
  return canManageFinance(role, isSuperAdmin);
}

export function canViewSalaries(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || SALARY_VIEWER_ROLES.has(role);
}

export function isCommitteeRegistryRole(role: string) {
  return COMMITTEE_ROLES_SET.has(role);
}

/** Rôle "agent" = ni parent, ni membre du comité (utilisé pour l'écran Agents). */
export function isAgentRole(role: string) {
  return role !== "parent" && !COMMITTEE_ROLES_SET.has(role);
}

export function isParentRole(role: string) {
  return role === "parent";
}

export function isPlayerAccountRole(role: string) {
  return role === "player_formation" || role === "player_team_a";
}

export function canUploadDocuments(role: string) {
  return isParentRole(role) || isPlayerAccountRole(role);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrateur",
  president: "Président",
  board: "Comité directeur",
  treasurer: "Trésorier",
  coach: "Entraîneur",
  parent: "Parent",
  player_formation: "Joueur (formation)",
  player_team_a: "Joueur (Équipe A)",
  communication: "Communication",
  logistics: "Logistique",
};
