import { PLAYER_GROUPS } from "@/lib/players/constants";

export type ImportRow = {
  line: number;
  last_name: string;
  first_name: string;
  birth_date: string;
  gender: "M" | "F";
  team: string;
  category: string;
  phone: string | null;
};

export type ImportResult = { rows: ImportRow[]; errors: string[] };

const HEADERS = ["nom", "prenom", "naissance", "sexe", "equipe", "telephone"];
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/** Date AAAA-MM-JJ ou JJ/MM/AAAA → AAAA-MM-JJ (ou null). */
export function parseDate(raw: string): string | null {
  const v = raw.trim();
  let y: string, m: string, d: string;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (iso) [, y, m, d] = iso;
  else if (fr) [, d, m, y] = fr;
  else return null;
  const date = new Date(`${y}-${m}-${d}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== `${y}-${m}-${d}`) return null;
  if (date.getTime() > Date.now()) return null;
  return `${y}-${m}-${d}`;
}

/**
 * CSV séparé par « ; » ou « , » ou tabulation. En-tête obligatoire :
 * nom;prenom;naissance;sexe;equipe;telephone (téléphone facultatif).
 */
export function parsePlayersCsv(text: string): ImportResult {
  const errors: string[] = [];
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length < 2) return { rows: [], errors: ["Le fichier doit contenir un en-tête et au moins une ligne."] };

  const sep = [";", "\t", ","].find((s) => lines[0].includes(s)) ?? ";";
  const header = lines[0].split(sep).map(norm);
  const idx = Object.fromEntries(HEADERS.map((h) => [h, header.indexOf(h)]));
  const missing = HEADERS.filter((h) => h !== "telephone" && idx[h] === -1);
  if (missing.length) return { rows: [], errors: [`Colonnes manquantes : ${missing.join(", ")}.`] };
  if (lines.length > 501) return { rows: [], errors: ["500 joueurs maximum par import."] };

  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  lines.slice(1).forEach((line, i) => {
    const n = i + 2;
    const c = line.split(sep).map((x) => x.trim().replace(/^"|"$/g, ""));
    const last = c[idx.nom] ?? "";
    const first = c[idx.prenom] ?? "";
    const birth = parseDate(c[idx.naissance] ?? "");
    const sex = norm(c[idx.sexe] ?? "").charAt(0).toUpperCase();
    const group = PLAYER_GROUPS.find((g) => norm(g.team) === norm(c[idx.equipe] ?? ""));
    const phone = idx.telephone >= 0 ? (c[idx.telephone] || null) : null;

    const problems: string[] = [];
    if (!last) problems.push("nom manquant");
    if (!first) problems.push("prénom manquant");
    if (!birth) problems.push("date de naissance invalide (AAAA-MM-JJ ou JJ/MM/AAAA)");
    if (sex !== "M" && sex !== "F") problems.push("sexe : M ou F");
    if (!group) problems.push(`équipe inconnue (${PLAYER_GROUPS.map((g) => g.team).join(", ")})`);
    const key = `${norm(last)}|${norm(first)}|${birth}`;
    if (seen.has(key)) problems.push("doublon dans le fichier");
    seen.add(key);

    if (problems.length || !birth || !group) errors.push(`Ligne ${n} : ${problems.join(", ")}.`);
    else rows.push({ line: n, last_name: last, first_name: first, birth_date: birth, gender: sex as "M" | "F", team: group.team, category: group.category, phone });
  });
  return { rows, errors };
}
