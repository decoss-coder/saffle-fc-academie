#!/usr/bin/env node
/**
 * Scan anti-secrets — sans dépendance externe.
 *
 * Adapté de `~/Desktop/TECFEE PRO/tecfee-coach/scripts/ci-scan-secrets.mjs`
 * (projet Wahami, même auteur, même famille Next.js + Supabase).
 *
 * DIFFÉRENCE PRINCIPALE AVEC L'ORIGINAL : ce scan ne parcourt pas le disque,
 * il interroge `git ls-files`. Le risque à couvrir n'est pas d'avoir un secret
 * sur sa machine — c'est d'en committer un. Conséquences :
 *   - un `.env.local` non suivi par git est ignoré, sans exception à maintenir
 *   - un `.env` suivi par accident EST scanné, alors que l'original l'excluait
 *   - node_modules, .expo et ios/build ne sont jamais parcourus (rapide)
 *
 * Secrets surveillés dans ce dépôt : Supabase (service role, anon),
 * PayDunya, Wave, URLs Postgres, JWT, plus une règle générique sur les
 * constantes en majuscules se terminant par SECRET / TOKEN / API_KEY /
 * PRIVATE_KEY.
 *
 * Sortie : fichier:ligne + type + extrait MASQUÉ. La valeur complète d'un
 * secret suspect n'est jamais affichée.
 *
 * Usage : npm run ci:scan-secrets
 * Sortie : 0 = propre, 1 = secret probable, 2 = erreur technique.
 */

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..");

// ── Configuration ────────────────────────────────────────────────────────────

const SCANNED_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
  ".json", ".md", ".yml", ".yaml", ".sql", ".sh",
  ".env", ".example", ".plist", ".gradle", ".properties",
]);

/** Fichiers dont la seule présence dans git est une alerte. */
const FORBIDDEN_BASENAMES = new Set([
  "GoogleService-Info.plist",
  "google-services.json",
  ".env",
  ".env.local",
  ".env.production",
]);

const FORBIDDEN_EXTENSIONS = new Set([
  ".p8", ".p12", ".pem", ".key", ".keystore", ".jks", ".mobileprovision",
]);

/** Ce script contient des patrons en clair par nécessité. */
const SELF = "scripts/ci-scan-secrets.mjs";

/**
 * Patrons surveillés.
 * `capture` : indice du groupe contenant la valeur à évaluer.
 */
const PATTERNS = [
  {
    label: "SUPABASE_SERVICE_ROLE_KEY=",
    regex: /\bSUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
    capture: 2,
  },
  {
    label: "SUPABASE_ANON_KEY=",
    regex: /\b(?:NEXT_PUBLIC_|EXPO_PUBLIC_)?SUPABASE_ANON_KEY\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
    capture: 2,
  },
  {
    label: "PAYDUNYA_*_KEY / TOKEN=",
    regex: /\bPAYDUNYA_(?:MASTER_KEY|PRIVATE_KEY|PUBLIC_KEY|TOKEN|CALLBACK_SECRET)\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
    capture: 2,
  },
  {
    label: "WAVE_API_KEY=",
    regex: /\bWAVE_API_KEY\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
    capture: 2,
  },
  {
    label: "DATABASE_URL=",
    regex: /\bDATABASE_URL\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
    capture: 2,
  },
  {
    label: "constante SECRET / TOKEN / API_KEY en majuscules",
    regex: /\b[A-Z][A-Z0-9_]*(?:SECRET|TOKEN|API_KEY|PRIVATE_KEY)\s*[:=]\s*(['"])([^'"\s]{12,})\1/,
    capture: 2,
  },
  {
    label: "postgresql://USER:PASS@HOST",
    regex: /\bpostgresql:\/\/([^\s'"`]+)/,
    capture: 1,
  },
  {
    label: "postgres://USER:PASS@HOST",
    regex: /\bpostgres:\/\/([^\s'"`]+)/,
    capture: 1,
  },
  {
    label: "eyJ... (JWT — clé Supabase probable)",
    regex: /\beyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/,
    capture: 0,
  },
  {
    label: "sk-ant-... (clé Anthropic)",
    regex: /\bsk-ant-[a-zA-Z0-9_-]{20,}/,
    capture: 0,
  },
  {
    label: "sk-proj-... / sk-... (clé OpenAI)",
    regex: /\bsk-(?:proj-)?[a-zA-Z0-9]{32,}/,
    capture: 0,
  },
];

/**
 * Placeholders structurels — ils l'emportent toujours, quelle que soit la
 * forme de la valeur.
 */
const PLACEHOLDER_PATTERNS = [
  /^<[^>]*>$/,                     // <votre-cle>
  /^\[[^\]]*\]$/,                  // [REDACTED]
  /\[[A-Z_]+\]/,                   // …[PASSWORD]…
  /^\$\{?[A-Z_][A-Z0-9_]*\}?$/,    // $VAR, ${VAR}
  /^process\.env/i,                // process.env.X
  /^Deno\.env/i,
  /your[_-]?(key|secret|token|url|password|host)/i,
  /votre[_-]?(cle|secret|jeton|mot)/i,
  /\b(placeholder|exemple|dummy|fake|sample|redacted|hidden|fictif|fictive)\b/i,
  /^x{3,}$/i,
  /xxxxxxxx/i,
  /\.\.\.$/,                       // valeur tronquée : sk-proj-…
  /^\.\.\./,
  /^(changeme|tochange|a_remplir|to_fill)$/i,
];

/**
 * Identifiant simple — typiquement `TOKEN = value` dans du code, pas un secret.
 *
 * ATTENTION : cette règle est volontairement neutralisée sur les valeurs à
 * forte entropie. Un vrai secret est presque toujours alphanumérique, donc il
 * satisfait cette expression : appliquée sans garde-fou, elle laissait passer
 * `PAYDUNYA_PRIVATE_KEY=live_private_aX9k2Lm4Qz8vBn6TrE0wYs`. C'est le défaut
 * le plus dangereux d'un scanner — un faux négatif silencieux.
 */
const LOOSE_IDENTIFIER = /^[a-z_][a-z0-9_]*$/i;

/**
 * Vrai si la valeur a la forme d'un secret réel : assez longue et mélangeant
 * au moins deux classes de caractères (minuscules, majuscules, chiffres).
 */
function looksHighEntropy(value) {
  if (value.length < 16) return false;
  const classes =
    Number(/[a-z]/.test(value)) +
    Number(/[A-Z]/.test(value)) +
    Number(/[0-9]/.test(value));
  return classes >= 2;
}

/** Lignes explicitement marquées comme exemple. */
const LINE_IGNORE_PATTERNS = [
  /\/\/\s*(EXAMPLE|EXEMPLE)\b/i,
  /\/\*\s*(EXAMPLE|EXEMPLE)\b/i,
  /#\s*(EXAMPLE|EXEMPLE)\b/i,
  /<!--\s*(EXAMPLE|EXEMPLE)\b/i,
];

// ── Logique ──────────────────────────────────────────────────────────────────

/** Liste des fichiers suivis par git. Source de vérité du scan. */
function trackedFiles() {
  const out = execFileSync("git", ["ls-files", "-z"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  return out.split("\0").filter(Boolean);
}

function isScanned(relPath) {
  const base = path.basename(relPath);
  if (relPath === SELF) return false;
  if (base.startsWith(".env")) return true;
  return SCANNED_EXTENSIONS.has(path.extname(relPath));
}

function isForbidden(relPath) {
  const base = path.basename(relPath);
  if (base === ".env.example") return false;
  return (
    FORBIDDEN_BASENAMES.has(base) ||
    FORBIDDEN_EXTENSIONS.has(path.extname(relPath).toLowerCase())
  );
}

function isPlaceholder(value) {
  if (!value) return true;
  const trimmed = value.trim().replace(/[,;]$/, "");
  if (!trimmed) return true;
  if (PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed))) return true;
  // Règle large : seulement sur les valeurs qui n'ont pas la forme d'un secret.
  if (!looksHighEntropy(trimmed) && LOOSE_IDENTIFIER.test(trimmed)) return true;
  return false;
}

/** Vrai si le mot de passe d'une URL Postgres est masqué (faux positif docs). */
function isPostgresUrlMasked(value) {
  const m = /^[^@:/]*:([^@/]+)@/.exec(value);
  if (!m) return false;
  const pwd = m[1];
  if (/^\*+$/.test(pwd)) return true;
  if (/^…+$/.test(pwd)) return true;
  if (/^\[[A-Z_]+\]$/.test(pwd)) return true;
  if (/^<[^>]*>$/.test(pwd)) return true;
  if (/^x{3,}$/i.test(pwd)) return true;
  return /^(pass|password|pwd|user|host|port|db|database|secret|placeholder|dummy|fake|example)$/i.test(pwd);
}

function mask(value) {
  if (!value) return "(vide)";
  const t = value.trim();
  if (t.length <= 8) return "***";
  return `${t.slice(0, 4)}***${t.slice(-2)}`;
}

function scanFile(relPath) {
  let content;
  try {
    content = readFileSync(path.join(ROOT, relPath), "utf8");
  } catch {
    return [];
  }
  const findings = [];
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (LINE_IGNORE_PATTERNS.some((re) => re.test(line))) continue;

    for (const pattern of PATTERNS) {
      const match = pattern.regex.exec(line);
      if (!match) continue;

      const captured = match[pattern.capture];
      if (isPlaceholder(captured)) continue;
      // Le test d'URL Postgres masquée porte sur la FORME de la valeur, pas sur
      // le libellé du patron : `DATABASE_URL=postgresql://USER:PASS@HOST` était
      // signalé à tort parce que le patron s'appelait « DATABASE_URL= ».
      const withoutScheme = captured.replace(/^postgres(?:ql)?:\/\//, "");
      const isPgUrl =
        withoutScheme !== captured || pattern.label.startsWith("postgres");
      if (isPgUrl && isPostgresUrlMasked(withoutScheme)) continue;

      findings.push({
        file: relPath,
        line: i + 1,
        label: pattern.label,
        masked: mask(captured),
      });
    }
  }
  return findings;
}

// ── Entrée principale ────────────────────────────────────────────────────────

function main() {
  const files = trackedFiles();
  const forbidden = files.filter(isForbidden);
  const findings = [];
  let scanned = 0;

  for (const relPath of files) {
    if (!isScanned(relPath)) continue;
    scanned += 1;
    findings.push(...scanFile(relPath));
  }

  console.log(`[ci-scan-secrets] ${scanned} fichier(s) suivi(s) par git scanné(s).`);

  if (forbidden.length > 0) {
    console.error(
      `[ci-scan-secrets] ALERTE — ${forbidden.length} fichier(s) sensible(s) suivi(s) par git :`,
    );
    for (const f of forbidden) console.error(`  - ${f}`);
    console.error("\nCes fichiers ne doivent jamais être versionnés. Les retirer de l'index et les ajouter au .gitignore.");
    process.exit(1);
  }

  if (findings.length === 0) {
    console.log("[ci-scan-secrets] OK — aucun secret probable détecté.");
    process.exit(0);
  }

  console.error(`[ci-scan-secrets] ALERTE — ${findings.length} occurrence(s) suspecte(s) :`);
  for (const f of findings) {
    console.error(`  - ${f.file}:${f.line}  [${f.label}]  valeur masquée : ${f.masked}`);
  }
  console.error(
    "\nSi c'est un faux positif documentaire, remplacer la valeur par " +
      "<votre-cle>, [REDACTED], process.env.X ou un placeholder explicite.\n" +
      "Si c'est un vrai secret : le révoquer et le régénérer chez le fournisseur " +
      "AVANT de nettoyer l'historique git. Un secret poussé est un secret compromis.",
  );
  process.exit(1);
}

try {
  main();
} catch (err) {
  console.error("[ci-scan-secrets] Erreur technique :", err?.message || err);
  process.exit(2);
}
