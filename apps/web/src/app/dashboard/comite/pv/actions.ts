"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { redirect } from "next/navigation";
import { requireCommitteeViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function addMinutes(formData: FormData): Promise<void> {
  const { user } = await requireCommitteeViewer();
  const supabase = await createClient();
  const title = String(formData.get("title") ?? "").trim();
  const decisions = String(formData.get("decisions") ?? "").trim();
  const meetingDate = String(formData.get("meeting_date") ?? "");
  if (!title || !decisions || !meetingDate) redirect("/dashboard/comite/pv?error=" + encodeURIComponent("Date, titre et décisions requis."));

  const { error } = await supabase.from("meeting_minutes").insert({
    meeting_date: meetingDate,
    title,
    decisions,
    attendees: String(formData.get("attendees") ?? "").trim() || null,
    responsible: String(formData.get("responsible") ?? "").trim() || null,
    created_by: user.id,
  });
  if (error) redirect("/dashboard/comite/pv?error=" + encodeURIComponent("Enregistrement refusé pour votre rôle."));
  revalidateDashboard("/dashboard/comite/pv");
  redirect("/dashboard/comite/pv");
}
