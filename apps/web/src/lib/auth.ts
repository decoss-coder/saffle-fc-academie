import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isSuperAdminIdentity } from "@/lib/super-admin";
import { getLinkedPlayerIds } from "@/lib/guardians";

export { getLinkedPlayerIds };
export { DashboardShell } from "@/components/dashboard-shell";

export type UserProfile = {
  full_name: string | null;
  role: string;
  phone?: string | null;
  isSuperAdmin?: boolean;
};

/**
 * Dedupes auth lookups within a single RSC request (page + shell).
 *
 * Middleware is responsible for refreshing the session. Here we avoid turning a
 * lost refresh-token race into redirect("/login"), which Next.js then caches on
 * soft navigations and makes every later click look like a logout.
 */
export const getAuthUser = cache(async () => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    return user;
  }

  // Fresh client re-reads cookies. A failed getUser() may have wiped in-memory
  // storage even though the Cookie header (and browser) still hold a session.
  const retry = await createClient();
  const {
    data: { session },
  } = await retry.auth.getSession();

  if (!session?.user?.id || !session.access_token) {
    return null;
  }

  const expiresAtMs = (session.expires_at ?? 0) * 1000;
  if (expiresAtMs > 0 && expiresAtMs <= Date.now()) {
    return null;
  }

  return session.user;
});

export const requireUser = cache(async () => {
  const user = await getAuthUser();

  if (!user) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, phone")
    .eq("id", user.id)
    .maybeSingle();

  const base = (profile ?? { full_name: null, role: "parent", phone: null }) as UserProfile;
  const isSuperAdmin = isSuperAdminIdentity(base.phone, base.full_name);

  return {
    user,
    profile: {
      ...base,
      role: isSuperAdmin ? "admin" : base.role,
      isSuperAdmin,
    },
  };
});

function elevated(role: string, isSuperAdmin?: boolean) {
  return isSuperAdmin || role === "admin";
}

const MANAGE_PLAYERS_ROLES = new Set(["admin", "president", "coach"]);
const ADMIN_ROLES = new Set(["admin", "president"]);
const TREASURER_ROLES = new Set(["admin", "president", "treasurer"]);
const CONVOCATION_ROLES = new Set(["admin", "president", "coach"]);
const COMMITTEE_ROLES = new Set([
  "admin",
  "president",
  "board",
  "treasurer",
  "communication",
  "logistics",
]);
const PARENT_ROLES = new Set(["parent"]);
const PLAYER_ACCOUNT_ROLES = new Set(["player_formation", "player_team_a"]);

export function canManagePlayers(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || MANAGE_PLAYERS_ROLES.has(role);
}

export function isCommitteeRole(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || COMMITTEE_ROLES.has(role);
}

export function canViewClubOperations(role: string, isSuperAdmin?: boolean) {
  return (
    elevated(role, isSuperAdmin) ||
    MANAGE_PLAYERS_ROLES.has(role) ||
    TREASURER_ROLES.has(role) ||
    COMMITTEE_ROLES.has(role)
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

export function canViewBudget(role: string, isSuperAdmin?: boolean) {
  return (
    elevated(role, isSuperAdmin) ||
    ["admin", "president", "treasurer", "board"].includes(role)
  );
}

export function canManageBudget(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || TREASURER_ROLES.has(role);
}

export function canApproveWelfare(role: string, isSuperAdmin?: boolean) {
  return elevated(role, isSuperAdmin) || ADMIN_ROLES.has(role);
}

export function isParentRole(role: string) {
  return PARENT_ROLES.has(role);
}

export function isPlayerAccountRole(role: string) {
  return PLAYER_ACCOUNT_ROLES.has(role);
}

export async function canAccessFamilyPortal(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  role: string,
) {
  if (isParentRole(role) || isPlayerAccountRole(role)) {
    return true;
  }
  const linkedIds = await getLinkedPlayerIds(supabase, userId);
  return linkedIds.length > 0;
}

export function canUploadDocuments(role: string) {
  return isParentRole(role) || isPlayerAccountRole(role);
}

export async function requireDocumentUploader() {
  const session = await requireUser();
  if (!canUploadDocuments(session.profile.role)) {
    redirect("/dashboard");
  }
  return session;
}

export async function requireAdmin() {
  const session = await requireUser();
  if (!canManagePhones(session.profile.role, session.profile.isSuperAdmin)) {
    redirect("/dashboard");
  }
  return session;
}

export async function requireStaff() {
  const session = await requireUser();
  if (!canManagePlayers(session.profile.role, session.profile.isSuperAdmin)) {
    redirect("/dashboard");
  }
  return session;
}

export async function requireClubViewer() {
  const session = await requireUser();
  if (!canViewClubOperations(session.profile.role, session.profile.isSuperAdmin)) {
    redirect("/dashboard");
  }
  return session;
}

export async function requireCommitteeViewer() {
  const session = await requireUser();
  if (!isCommitteeRole(session.profile.role, session.profile.isSuperAdmin)) {
    redirect("/dashboard");
  }
  return session;
}

export async function requireTreasurer() {
  const session = await requireUser();
  if (!canManagePayments(session.profile.role, session.profile.isSuperAdmin)) {
    redirect("/dashboard");
  }
  return session;
}

export async function requireConvocationStaff() {
  const session = await requireUser();
  if (
    !canManageConvocations(session.profile.role, session.profile.isSuperAdmin)
  ) {
    redirect("/dashboard");
  }
  return session;
}
