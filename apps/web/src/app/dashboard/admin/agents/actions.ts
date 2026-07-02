"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone, phoneToAuthEmail, phoneToPathSegment } from "@/lib/phone";
import { STAFF_ROLES } from "@/lib/roles";
import { isProtectedMemberPhone } from "@/lib/super-admin";

export type PhoneRegistryState = {
  error?: string;
  success?: string;
  redirectTo?: string;
};

const STAFF_ROLE_VALUES = STAFF_ROLES.map((r) => r.value);

export async function importMembers(
  _prevState: PhoneRegistryState,
): Promise<PhoneRegistryState> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("import_saffle_members");

  if (error) {
    return { error: "Import impossible. Vérifiez vos droits administrateur." };
  }

  const result = data as {
    staff_upserted?: number;
    players_created?: number;
    players_skipped?: number;
  };

  revalidateDashboard("/dashboard/admin/agents");
  revalidateDashboard("/dashboard/admin/telephones");
  revalidateDashboard("/dashboard/comite");
  revalidateDashboard("/dashboard/joueurs");

  return {
    success: `Import terminé : ${result.staff_upserted ?? 0} membre(s) bureau, ${result.players_created ?? 0} joueur(s) créé(s), ${result.players_skipped ?? 0} déjà présent(s).`,
  };
}

export async function resendActivationHint(
  _phoneNormalized: string,
): Promise<PhoneRegistryState> {
  await requireAdmin();
  return { success: "ok" };
}

export async function deactivateMember(
  phoneNormalized: string,
): Promise<PhoneRegistryState> {
  return resetMemberActivation(phoneNormalized, {
    successMessage: "Compte désactivé.",
    missingAccountError: "Aucun compte actif à désactiver.",
  });
}

export async function resetMemberActivation(
  phoneNormalized: string,
  options?: {
    successMessage?: string;
    missingAccountError?: string;
  },
): Promise<PhoneRegistryState> {
  await requireAdmin();

  if (isProtectedMemberPhone(phoneNormalized)) {
    return { error: "Le compte administrateur principal ne peut pas être réinitialisé." };
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  if (!admin) {
    return { error: "Configuration serveur incomplète." };
  }

  const { data: entry } = await supabase
    .from("phone_registry")
    .select("id, linked_user_id, full_name")
    .eq("phone_normalized", phoneNormalized)
    .maybeSingle();

  if (!entry?.linked_user_id) {
    return {
      error: options?.missingAccountError ?? "Aucun compte actif à réinitialiser.",
    };
  }

  const { error: authError } = await admin.auth.admin.deleteUser(
    entry.linked_user_id,
  );

  if (authError) {
    return { error: "Impossible de réinitialiser le compte." };
  }

  const { error } = await supabase
    .from("phone_registry")
    .update({ linked_user_id: null })
    .eq("phone_normalized", phoneNormalized);

  if (error) {
    return { error: "Compte supprimé mais registre non mis à jour." };
  }

  revalidateDashboard("/dashboard/admin/agents");
  revalidateDashboard("/dashboard/admin/telephones");
  revalidateDashboard("/dashboard/comite");
  revalidateDashboard(`/dashboard/admin/agents/${entry.id}`);
  revalidateDashboard(`/dashboard/admin/agents/${phoneToPathSegment(phoneNormalized)}`);

  const name = entry.full_name ?? "Membre";
  return {
    success:
      options?.successMessage ??
      `${name} peut choisir un nouveau mot de passe sur /activer.`,
  };
}

export async function registerStaffPhone(
  _prevState: PhoneRegistryState,
  formData: FormData,
): Promise<PhoneRegistryState> {
  await requireAdmin();
  const supabase = await createClient();

  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  const fullName = String(formData.get("full_name") ?? "").trim();
  const positionTitle = String(formData.get("position_title") ?? "").trim() || null;
  const role = String(formData.get("role") ?? "");

  if (
    !phone ||
    !fullName ||
    !STAFF_ROLE_VALUES.includes(role as (typeof STAFF_ROLE_VALUES)[number])
  ) {
    return { error: "Remplissez tous les champs obligatoires." };
  }

  const { error } = await supabase.from("phone_registry").upsert(
    {
      phone_normalized: phone,
      role,
      full_name: fullName,
      position_title: positionTitle,
      player_id: null,
    },
    { onConflict: "phone_normalized" },
  );

  if (error) {
    return { error: "Impossible d'enregistrer ce numéro." };
  }

  revalidateDashboard("/dashboard/admin/agents");
  revalidateDashboard("/dashboard/admin/telephones");
  revalidateDashboard("/dashboard/comite");
  return { success: `Numéro enregistré pour ${fullName}.` };
}

export async function updateMember(
  _prevState: PhoneRegistryState,
  formData: FormData,
): Promise<PhoneRegistryState> {
  await requireAdmin();
  const supabase = await createClient();
  const admin = createAdminClient();

  const oldPhone = String(formData.get("phone_normalized") ?? "").trim();
  const newPhone = normalizePhone(String(formData.get("phone") ?? ""));
  const fullName = String(formData.get("full_name") ?? "").trim();
  const positionTitle =
    String(formData.get("position_title") ?? "").trim() || null;
  const role = String(formData.get("role") ?? "");

  if (
    !oldPhone ||
    !newPhone ||
    !fullName ||
    !STAFF_ROLE_VALUES.includes(role as (typeof STAFF_ROLE_VALUES)[number])
  ) {
    return { error: "Remplissez tous les champs obligatoires." };
  }

  const { data: existing } = await supabase
    .from("phone_registry")
    .select(
      "id, phone_normalized, linked_user_id, role, full_name, position_title, player_id",
    )
    .eq("phone_normalized", oldPhone)
    .maybeSingle();

  if (!existing) {
    return { error: "Membre introuvable." };
  }

  const revalidateStaff = () => {
    revalidateDashboard("/dashboard/admin/agents");
    revalidateDashboard("/dashboard/admin/telephones");
    revalidateDashboard("/dashboard/comite");
    revalidateDashboard(`/dashboard/admin/agents/${existing.id}`);
    revalidateDashboard(`/dashboard/admin/agents/${phoneToPathSegment(oldPhone)}`);
    if (newPhone !== oldPhone) {
      revalidateDashboard(`/dashboard/admin/agents/${phoneToPathSegment(newPhone)}`);
    }
  };

  if (newPhone === oldPhone) {
    const { error } = await supabase
      .from("phone_registry")
      .update({
        full_name: fullName,
        position_title: positionTitle,
        role,
      })
      .eq("phone_normalized", oldPhone);

    if (error) {
      return { error: "Impossible de modifier ce membre." };
    }

    if (existing.linked_user_id) {
      await supabase
        .from("profiles")
        .update({
          full_name: fullName,
          role,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.linked_user_id);
    }

    revalidateStaff();
    return { success: `${fullName} mis à jour.` };
  }

  if (isProtectedMemberPhone(oldPhone)) {
    return {
      error: "Le numéro de ce compte administrateur ne peut pas être modifié.",
    };
  }

  const { data: conflict } = await supabase
    .from("phone_registry")
    .select("phone_normalized")
    .eq("phone_normalized", newPhone)
    .maybeSingle();

  if (conflict) {
    return { error: "Ce numéro de téléphone est déjà utilisé." };
  }

  const { error: updateError } = await supabase
    .from("phone_registry")
    .update({
      phone_normalized: newPhone,
      role,
      full_name: fullName,
      position_title: positionTitle,
    })
    .eq("phone_normalized", oldPhone);

  if (updateError) {
    return { error: "Impossible de mettre à jour le numéro de téléphone." };
  }

  if (existing.linked_user_id) {
    await supabase
      .from("profiles")
      .update({
        full_name: fullName,
        role,
        phone: newPhone,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.linked_user_id);

    if (admin) {
      await admin.auth.admin.updateUserById(existing.linked_user_id, {
        email: phoneToAuthEmail(newPhone),
        phone: newPhone,
      });
    }
  }

  revalidateStaff();

  const from = String(formData.get("from") ?? "");
  const query = from === "comite" ? "?from=comite" : "";

  return {
    success: `${fullName} mis à jour avec le nouveau numéro.`,
    redirectTo: `/dashboard/admin/agents/${existing.id}${query}`,
  };
}

export async function deleteMember(
  phoneNormalized: string,
): Promise<PhoneRegistryState> {
  await requireAdmin();

  if (isProtectedMemberPhone(phoneNormalized)) {
    return { error: "Ce compte administrateur ne peut pas être supprimé." };
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: entry } = await supabase
    .from("phone_registry")
    .select("linked_user_id, full_name")
    .eq("phone_normalized", phoneNormalized)
    .maybeSingle();

  if (!entry) {
    return { error: "Membre introuvable." };
  }

  const { count: paidDues } = await supabase
    .from("committee_dues")
    .select("*", { count: "exact", head: true })
    .eq("member_phone", phoneNormalized)
    .gt("amount_paid", 0);

  if ((paidDues ?? 0) > 0) {
    return {
      error: "Impossible de supprimer : cotisations comité déjà encaissées.",
    };
  }

  if (entry.linked_user_id && admin) {
    await admin.auth.admin.deleteUser(entry.linked_user_id);
  }

  const { error } = await supabase
    .from("phone_registry")
    .delete()
    .eq("phone_normalized", phoneNormalized);

  if (error) {
    return { error: "Suppression impossible." };
  }

  revalidateDashboard("/dashboard/admin/agents");
  revalidateDashboard("/dashboard/admin/telephones");
  revalidateDashboard("/dashboard/comite");
  return { success: `${entry.full_name ?? "Membre"} supprimé du registre.` };
}
