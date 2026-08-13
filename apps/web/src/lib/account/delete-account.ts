import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { isProtectedMemberPhone } from "@/lib/super-admin";

export type DeleteOwnAccountResult =
  | { ok: true }
  | { ok: false; error: string; status: number };

/**
 * Suppression du compte Auth de l'utilisateur connecté (App Store 5.1.1).
 * - Supprime auth.users (profiles cascade).
 * - Délie phone_registry + players.user_id (l'inscription club reste).
 * - Le numéro protégé super-admin ne peut pas s'auto-supprimer.
 */
export async function deleteOwnAccount(params: {
  userId: string;
}): Promise<DeleteOwnAccountResult> {
  const admin = createAdminClient();
  if (!admin) {
    return {
      ok: false,
      error: "Suppression temporairement indisponible.",
      status: 503,
    };
  }

  // Lecture via service_role : un parent n'a souvent pas de SELECT RLS sur phone_registry.
  const { data: registryRows } = await admin
    .from("phone_registry")
    .select("phone_normalized")
    .eq("linked_user_id", params.userId);

  const { data: profileRow } = await admin
    .from("profiles")
    .select("phone")
    .eq("id", params.userId)
    .maybeSingle();

  const phones = [
    ...(registryRows ?? []).map((r) => r.phone_normalized),
    profileRow?.phone,
  ].filter(Boolean) as string[];

  if (phones.some((p) => isProtectedMemberPhone(p))) {
    return {
      ok: false,
      error:
        "Ce compte administrateur principal ne peut pas être supprimé depuis l'application. Contactez le support du club.",
      status: 403,
    };
  }

  // Délier avant deleteUser pour éviter orphelins si un trigger échoue.
  await admin
    .from("phone_registry")
    .update({ linked_user_id: null })
    .eq("linked_user_id", params.userId);

  await admin
    .from("players")
    .update({ user_id: null })
    .eq("user_id", params.userId);

  const { error: authError } = await admin.auth.admin.deleteUser(params.userId);
  if (authError) {
    return {
      ok: false,
      error: "Impossible de supprimer le compte. Réessayez ou contactez le club.",
      status: 500,
    };
  }

  return { ok: true };
}
