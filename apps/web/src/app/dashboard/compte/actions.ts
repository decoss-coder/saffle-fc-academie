"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { deleteOwnAccount } from "@/lib/account/delete-account";

export type DeleteAccountState = { error?: string };

export async function deleteMyAccount(
  _prev: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  const confirm = String(formData.get("confirm") ?? "").trim().toUpperCase();
  if (confirm !== "SUPPRIMER") {
    return { error: 'Tapez SUPPRIMER pour confirmer.' };
  }

  const { user } = await requireUser();
  const supabase = await createClient();

  const result = await deleteOwnAccount({
    userId: user.id,
  });

  if (!result.ok) {
    return { error: result.error };
  }

  await supabase.auth.signOut();
  redirect("/login?deleted=1");
}
