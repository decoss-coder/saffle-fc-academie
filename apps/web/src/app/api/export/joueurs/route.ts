import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";

/** Export des joueurs visibles pour le compte connecté (les RLS limitent déjà par équipe pour un coach). */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Non connecté", { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
  if (!profile || !["admin", "president", "coach"].includes(profile.role)) {
    return new NextResponse("Accès refusé", { status: 403 });
  }

  const { data: players } = await supabase
    .from("players")
    .select("matricule, last_name, first_name, birth_date, gender, category, team, phone, is_archived")
    .order("last_name");

  const rows = (players ?? []).map((p) => [p.matricule, p.last_name, p.first_name, p.birth_date, p.gender, p.category, p.team, p.phone, p.is_archived ? "archivé" : "actif"]);
  return new NextResponse(
    toCsv(["Matricule", "Nom", "Prénom", "Naissance", "Sexe", "Catégorie", "Équipe", "Téléphone", "Statut"], rows),
    { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="joueurs.csv"' } },
  );
}
