"use server";

import { revalidateDashboard } from "@/lib/revalidate";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parsePlayersCsv } from "@/lib/players/import-csv";

export type ImportState = { mode?: "check" | "import"; ok?: number; errors?: string[]; message?: string };

async function nextMatricules(supabase: Awaited<ReturnType<typeof createClient>>, count: number) {
  const prefix = `SFA-${new Date().getFullYear()}-`;
  const { data: last } = await supabase.from("players").select("matricule").like("matricule", `${prefix}%`).order("matricule", { ascending: false }).limit(1).maybeSingle();
  const parsed = last?.matricule ? Number.parseInt(last.matricule.slice(prefix.length), 10) : 0;
  const start = Number.isFinite(parsed) ? parsed + 1 : 1;
  return Array.from({ length: count }, (_, i) => `${prefix}${String(start + i).padStart(3, "0")}`);
}

/** Étape 1 « check » : valide sans rien écrire. Étape 2 « import » : insère les lignes valides, ligne par ligne. */
export async function importPlayers(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const { profile } = await requireUser();
  const allowed = profile.isSuperAdmin || ["admin", "president"].includes(profile.role);
  if (!allowed) {
    return { errors: ["L'import en masse est réservé à l'administrateur et au président."] };
  }
  const mode = formData.get("mode") === "import" ? "import" : "check";
  const text = String(formData.get("csv") ?? "");
  const { rows, errors } = parsePlayersCsv(text);

  if (mode === "check" || rows.length === 0) {
    return { mode: "check", ok: rows.length, errors, message: rows.length ? `${rows.length} ligne(s) valide(s).` : undefined };
  }

  const supabase = await createClient();
  const matricules = await nextMatricules(supabase, rows.length);
  const failures = [...errors];
  let inserted = 0;
  for (const [i, r] of rows.entries()) {
    const { error } = await supabase.from("players").insert({
      matricule: matricules[i], first_name: r.first_name, last_name: r.last_name, birth_date: r.birth_date,
      gender: r.gender, category: r.category, team: r.team, phone: r.phone,
    });
    if (error) failures.push(`Ligne ${r.line} : ${error.message.slice(0, 120)}`);
    else inserted += 1;
  }
  revalidateDashboard("/dashboard/joueurs");
  return { mode: "import", ok: inserted, errors: failures, message: `${inserted} joueur(s) importé(s).` };
}
