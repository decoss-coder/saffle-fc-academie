"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function savePreferences(formData: FormData): Promise<void> {
  const { user } = await requireUser();
  const supabase = await createClient();
  const time = (key: string) => {
    const v = String(formData.get(key) ?? "").trim();
    return /^\d{2}:\d{2}$/.test(v) ? v : null;
  };
  await supabase.from("notification_preferences").upsert({
    user_id: user.id,
    push_enabled: formData.get("push") === "on",
    sms_enabled: formData.get("sms") === "on",
    whatsapp_enabled: formData.get("whatsapp") === "on",
    quiet_start: time("quiet_start"),
    quiet_end: time("quiet_end"),
    updated_at: new Date().toISOString(),
  });
  revalidateDashboard("/dashboard/notifications/preferences");
}
