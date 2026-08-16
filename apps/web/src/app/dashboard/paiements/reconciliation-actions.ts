"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireFinanceManager } from "@/lib/permissions";

export async function resolveReconciliationAlert(formData: FormData) {
  const { user } = await requireFinanceManager();
  const supabase = await createClient();
  const id = String(formData.get("alert_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || (status !== "resolved" && status !== "ignored")) return;

  await supabase
    .from("payment_reconciliation_alerts")
    .update({
      status,
      resolved_at: new Date().toISOString(),
      resolved_by: user.id,
    })
    .eq("id", id)
    .eq("status", "open");

  revalidatePath("/dashboard/paiements");
}
