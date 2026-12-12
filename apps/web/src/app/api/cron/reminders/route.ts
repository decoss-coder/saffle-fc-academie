import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Remplit la file d'envoi avec les rappels de cotisation (J-7, J-1, J+3, J+15).
 * Appelé par une tâche planifiée avec l'en-tête `Authorization: Bearer <CRON_SECRET>`.
 * L'envoi réel (SMS / WhatsApp) n'est pas branché : aucun fournisseur n'est choisi.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Clé de service absente" }, { status: 500 });
  }
  const { data, error } = await admin.rpc("queue_due_reminders");
  if (error) {
    return NextResponse.json({ error: "Échec de la mise en file" }, { status: 500 });
  }
  return NextResponse.json({ queued: data });
}
