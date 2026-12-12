"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { COACH_TEAM_OPTIONS } from "@/lib/teams";

export async function publishAnnouncement(formData: FormData): Promise<void> {
  const { user } = await requireUser();
  const supabase = await createClient();

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const audience = String(formData.get("audience") ?? "club");
  const team = String(formData.get("team") ?? "");
  const validTeams = COACH_TEAM_OPTIONS.filter((o) => o.value !== "*").map((o) => o.value as string);

  if (!title || !body || (audience !== "club" && audience !== "team")) {
    redirect("/dashboard/annonces?error=" + encodeURIComponent("Titre, message et audience requis."));
  }
  if (audience === "team" && !validTeams.includes(team)) {
    redirect("/dashboard/annonces?error=" + encodeURIComponent("Choisissez une équipe."));
  }

  // Les RLS décident qui peut publier ; une erreur = refus.
  const { error } = await supabase.from("announcements").insert({
    title,
    body,
    audience,
    team: audience === "team" ? team : null,
    is_important: formData.get("important") === "on",
    author_id: user.id,
  });
  if (error) {
    redirect("/dashboard/annonces?error=" + encodeURIComponent("Publication refusée pour votre rôle ou cette équipe."));
  }
  revalidateDashboard("/dashboard/annonces");
  redirect("/dashboard/annonces");
}

export async function deleteAnnouncement(formData: FormData): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("announcements").delete().eq("id", String(formData.get("id") ?? ""));
  revalidateDashboard("/dashboard/annonces");
}
