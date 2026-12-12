"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function bookResource(formData: FormData): Promise<void> {
  const { user } = await requireUser();
  const supabase = await createClient();
  const resourceId = String(formData.get("resource_id") ?? "");
  const starts = String(formData.get("starts_at") ?? "");
  const ends = String(formData.get("ends_at") ?? "");
  const purpose = String(formData.get("purpose") ?? "").trim();
  const back = "/dashboard/club/ressources";

  if (!resourceId || !starts || !ends || !purpose) redirect(`${back}?error=${encodeURIComponent("Ressource, créneau et motif requis.")}`);
  const startsAt = new Date(starts);
  const endsAt = new Date(ends);
  if (!(endsAt > startsAt)) redirect(`${back}?error=${encodeURIComponent("La fin doit suivre le début.")}`);

  const { error } = await supabase.from("resource_bookings").insert({
    resource_id: resourceId,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    purpose,
    transport_request_id: String(formData.get("transport_request_id") ?? "") || null,
    booked_by: user.id,
  });
  if (error) {
    const clash = error.code === "23P01"; // exclusion_violation : créneau déjà pris
    redirect(`${back}?error=${encodeURIComponent(clash ? "Ce créneau est déjà réservé." : "Réservation refusée.")}`);
  }
  revalidateDashboard(back);
  redirect(back);
}

export async function cancelBooking(formData: FormData): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("resource_bookings").delete().eq("id", String(formData.get("id") ?? ""));
  revalidateDashboard("/dashboard/club/ressources");
}
