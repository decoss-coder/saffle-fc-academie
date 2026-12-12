import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";
import { canViewFinance } from "@/lib/permissions";

export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Non connecté", { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
  if (!profile || !canViewFinance(profile.role)) return new NextResponse("Accès refusé", { status: 403 });

  const { data: dues } = await supabase
    .from("player_dues")
    .select("label, amount_due, amount_paid, remaining_amount, due_date, status, players ( matricule, first_name, last_name, team )")
    .order("due_date", { ascending: true, nullsFirst: false });

  const rows = (dues ?? []).map((d) => {
    const p = Array.isArray(d.players) ? d.players[0] : d.players;
    return [p?.matricule, p?.last_name, p?.first_name, p?.team, d.label, d.amount_due, d.amount_paid, d.remaining_amount, d.due_date, d.status];
  });

  return new NextResponse(
    toCsv(["Matricule", "Nom", "Prénom", "Équipe", "Libellé", "Dû", "Payé", "Reste", "Échéance", "Statut"], rows),
    { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="cotisations.csv"' } },
  );
}
