"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  setAppSettingBool,
  getPaydunyaEnabled,
  getWaveDirectEnabled,
} from "@/lib/settings/app-settings";

export async function togglePaymentFlag(formData: FormData) {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") {
    return;
  }

  const key = String(formData.get("key") ?? "");
  const next = String(formData.get("value") ?? "") === "true";

  if (key !== "paydunya_enabled" && key !== "wave_direct_enabled") {
    return;
  }

  await setAppSettingBool(key, next, user.id);
  revalidatePath("/dashboard/admin/paiements");
  revalidatePath("/dashboard/parent/paiements");
  revalidatePath("/dashboard/player/paiements");
  revalidatePath("/dashboard/comite/mes-cotisations");
}

export async function readPaymentFlagsForAdmin() {
  const { profile } = await requireUser();
  if (profile.role !== "admin") {
    return { paydunya: false, wave: false };
  }
  const [paydunya, wave] = await Promise.all([
    getPaydunyaEnabled(),
    getWaveDirectEnabled(),
  ]);
  return { paydunya, wave };
}
