"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function createSeason(formData: FormData): Promise<void> {
  await requireAdmin();
  const supabase = await createClient();
  const name = String(formData.get("name") ?? "").trim();
  const start = String(formData.get("start_date") ?? "");
  const end = String(formData.get("end_date") ?? "");
  if (!name || !start || !end || end <= start) return;
  await supabase.from("seasons").insert({ name, start_date: start, end_date: end });
  revalidateDashboard("/dashboard/admin/saisons");
}

export async function activateSeason(formData: FormData): Promise<void> {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.rpc("activate_season", { p_season_id: String(formData.get("id") ?? "") });
  revalidateDashboard("/dashboard/admin/saisons");
}
