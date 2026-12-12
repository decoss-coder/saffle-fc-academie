"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function startThread(formData: FormData): Promise<void> {
  const { user } = await requireUser();
  const supabase = await createClient();
  const playerId = String(formData.get("player_id") ?? "");
  const coachId = String(formData.get("coach_id") ?? "");
  if (!playerId || !coachId) redirect("/dashboard/messages?error=" + encodeURIComponent("Choisissez un enfant et un coach."));

  const { data: existing } = await supabase
    .from("message_threads").select("id")
    .eq("player_id", playerId).eq("guardian_id", user.id).eq("coach_id", coachId).maybeSingle();
  if (existing) redirect(`/dashboard/messages/${existing.id}`);

  const { data: thread, error } = await supabase
    .from("message_threads")
    .insert({ player_id: playerId, guardian_id: user.id, coach_id: coachId })
    .select("id").single();
  if (error || !thread) redirect("/dashboard/messages?error=" + encodeURIComponent("Ce coach n'est pas joignable pour cet enfant."));
  revalidateDashboard("/dashboard/messages");
  redirect(`/dashboard/messages/${thread.id}`);
}

export async function sendMessage(formData: FormData): Promise<void> {
  const { user } = await requireUser();
  const supabase = await createClient();
  const threadId = String(formData.get("thread_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!threadId || !body || body.length > 2000) return;
  await supabase.from("messages").insert({ thread_id: threadId, sender_id: user.id, body });
  revalidateDashboard(`/dashboard/messages/${threadId}`);
}

export async function hideMessage(formData: FormData): Promise<void> {
  const { user } = await requireUser();
  const supabase = await createClient();
  const threadId = String(formData.get("thread_id") ?? "");
  // La RLS réserve cette modification à l'administrateur et au président.
  await supabase.from("messages").update({ is_hidden: true, hidden_by: user.id }).eq("id", String(formData.get("id") ?? ""));
  revalidateDashboard(`/dashboard/messages/${threadId}`);
}
