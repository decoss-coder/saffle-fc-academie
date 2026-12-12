"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { requireCommitteeViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const STATUSES = new Set(["todo", "doing", "done"]);

export async function addProject(formData: FormData): Promise<void> {
  const { user } = await requireCommitteeViewer();
  const supabase = await createClient();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  await supabase.from("club_projects").insert({
    title,
    owner_name: String(formData.get("owner_name") ?? "").trim() || null,
    due_date: String(formData.get("due_date") ?? "") || null,
    created_by: user.id,
  });
  revalidateDashboard("/dashboard/comite/projets");
}

export async function setProjectStatus(formData: FormData): Promise<void> {
  await requireCommitteeViewer();
  const supabase = await createClient();
  const status = String(formData.get("status") ?? "");
  if (!STATUSES.has(status)) return;
  await supabase.from("club_projects").update({ status }).eq("id", String(formData.get("id") ?? ""));
  revalidateDashboard("/dashboard/comite/projets");
}
