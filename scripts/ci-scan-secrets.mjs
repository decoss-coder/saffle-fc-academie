#!/usr/bin/env node
/**
 * Scan anti-secrets — version canonique, sans dépendance externe.
 *
 * Source de vérité : ~/dev-process/outils/ci-scan-secrets.mjs
 * Copié dans chaque dépôt sous scripts/ci-scan-secrets.mjs.
 * Toute correction se fait ICI d'abord, puis se recopie dans les projets.
 *
 * PRINCIPE : le scan interroge `git ls-files`, il ne parcourt pas le disque.
 * Le risque à couvrir est de committer un secret, pas d'en avoir un en local.
 *   - un .env.local non suivi par git est ignoré, sans exception à maintenir
 *   - un .env suivi par accident EST scanné
 *   - node_modules, build et artefacts ne sont jamais parcourus
 *
 * Couvre les stacks utilisées : Supabase, Laravel, Expo, Capacitor, Flutter,
 * PayDunya, Wave, Firebase.
 *
 * Sortie : fichier:ligne + type + extrait MASQUÉ. La valeur complète d'un
 * secret suspect n'est jamais affichée.
 *
 * Usage : node scripts/ci-scan-secrets.mjs
 * Sortie : 0 = propre, 1 = secret probable, 2 = erreur technique.
 */

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..");

// ── Configuration par projet ─────────────────────────────────────────────────

/**
 * Exceptions assumées, chargées depuis `scripts/ci-scan-secrets.exceptions.json`
 * s'il existe. Elles vivent HORS de ce fichier : ce script est une copie de la
 * version canonique et sera réécrit à chaque mise à jour — des exceptions
 * inscrites ici disparaîtraient silencieusement, et le scan repasserait au
 * rouge sans que personne comprenne pourquoi.
 *
 * Format attendu :
 * [
 *   { "file": "android/app/google-services.json",
 *     "label": "*",
 *     "raison": "…",
 *     "decide_par": "…", "decide_le": "AAAA-MM-JJ" }
 * ]
 *
 * `label` : libellé exact du patron, ou "*" pour tous.
 * `raison` est obligatoire : une exception sans justification écrite est une
 * faille qu'on a oubliée.
 */
function loadExceptions() {
  const file = path.join(path.dirname(__filename), "ci-scan-secrets.exceptions.json");
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    return [];
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error(`[ci-scan-secrets] Exceptions illisibles (${file}) : ${err.message}`);
    process.exit(2);
  }
  if (!Array.isArray(parsed)) {
    console.error("[ci-scan-secrets] Le fichier d'exceptions doit contenir un tableau.");
    process.exit(2);
  }
  for (const entry of parsed) {
    if (!entry?.file || !entry?.label || !String(entry?.raison ?? "").trim()) {
      console.error(
        "[ci-scan-secrets] Exception invalide — `file`, `label` et `raison` sont " +
          `obligatoires : ${JSON.stringify(entry)}`,
      );
      process.exit(2);
    }
  }
  return parsed;
}

const EXCEPTIONS = loadExceptions();

/**
 * Fichiers dont la seule présence dans git est une alerte.
 * Retirer une entrée est une décision à documenter, pas un contournement.
 */
const FORBIDDEN_BASENAMES = new Set([
  "GoogleService-Info.plist",
  "google-services.json",
  ".env",
  ".env.local",
  ".env.production",
]);

// ── Configuration commune ────────────────────────────────────────────────────

const SCANNED_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
  ".dart", ".php", ".kt", ".java", ".swift", ".m",
  ".json", ".md", ".yml", ".yaml", ".sql", ".sh",
  ".env", ".example", ".plist", ".gradle", ".properties", ".xml",
]);

const FORBIDDEN_EXTENSIONS = new Set([
  ".p8", ".p12", ".pem", ".key", ".keystore", ".jks", ".mobileprovision",
]);

/**
 * Noms de fichiers interdits par motif.
 *
 * Les clés de compte de service Google / Firebase Admin sont des .json au nom
 * variable — `jla-client-firebase-adminsdk-fbsvc-2c0f9d9ea8.json` par exemple.
 * Ni l'extension ni le nom exact ne permettaient de les repérer, alors qu'elles
 * contiennent une `private_key` donnant un accès administrateur complet.
 */
const FORBIDDEN_NAME_PATTERNS = [
  /adminsdk.*\.json$/i,
  /service[-_]?account.*\.json$/i,
  /^serviceAccountKey\.json$/i,
];

/**
 * Contenus interdits, quel que soit le nom du fichier. Dernier filet quand le
 * fichier a été renommé.
 */
const FORBIDDEN_CONTENT_PATTERNS = [
  {
    label: "clé privée PEM",
    // Exiger de la MATIÈRE après l'en-tête, pas seulement le marqueur : un
    // `.env.example` contient légitimement
    // `-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----`
    // comme gabarit. Sans ce garde-fou, le scan criait au loup sur un fichier
    // d'exemple — et une alerte fausse détruit la confiance dans le garde-fou
    // aussi sûrement qu'une alerte manquée.
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----[\s"']*[A-Za-z0-9+/=]{64,}/,
  },
  {
    label: "compte de service Google / Firebase (private_key)",
    regex: /"type"\s*:\s*"service_account"/,
  },
];

/** Ce script contient des patrons en clair par nécessité. */
const SELF_BASENAME = "ci-scan-secrets.mjs";

const PATTERNS = [
  // ── Supabase
  {
    label: "SUPABASE_SERVICE_ROLE_KEY=",
    regex: /\bSUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
    capture: 2,
  },
  {
    label: "SUPABASE_ANON_KEY=",
    regex: /\b(?:NEXT_PUBLIC_|EXPO_PUBLIC_|VITE_)?SUPABASE_ANON_KEY\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
    capture: 2,
  },
  // ── Laravel
  {
    label: "APP_KEY=base64:… (clé applicative Laravel)",
    regex: /\bAPP_KEY\s*[:=]\s*(['"]?)(base64:[A-Za-z0-9+/=]{20,})/,
    capture: 2,
  },
  {
    label: "DB_PASSWORD=",
    regex: /\bDB_PASSWORD\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
    capture: 2,
  },
  // ── Paiement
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
  // ── Base de données
  {
    label: "DATABASE_URL=",
    regex: /\bDATABASE_URL\s*[:=]\s*(['"]?)([^'"\s,;$#]+)/,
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
    label: "mysql://USER:PASS@HOST",
    regex: /\bmysql:\/\/([^\s'"`]+)/,
    capture: 1,
  },
  // ── Générique
  {
    label: "constante SECRET / TOKEN / API_KEY / PASSWORD",
    regex: /\b[A-Z][A-Z0-9_]*(?:SECRET|TOKEN|API_KEY|PRIVATE_KEY|PASSWORD)\s*[:=]\s*(['"])([^'"\s]{12,})\1/,
    capture: 2,
  },
  {
    label: "eyJ… (JWT — clé Supabase probable)",
    regex: /\beyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/,
    capture: 0,
  },
  {
    label: "sk-ant-… / sk_ant_… (clé Anthropic)",
    regex: /\bsk[-_]ant[-_][a-zA-Z0-9_-]{16,}/,
    capture: 0,
  },
  {
    label: "sk-proj-… / sk_… (clé OpenAI)",
    regex: /\bsk[-_](?:proj[-_])?[a-zA-Z0-9]{24,}/,
    capture: 0,
  },
  {
    label: "AIza… (clé API Google)",
    regex: /\bAIza[0-9A-Za-z_-]{30,}/,
    capture: 0,
  },
];

/** Placeholders structurels — ils l'emportent toujours. */
const PLACEHOLDER_PATTERNS = [
  /^<[^>]*>$/,
  /^\[[^\]]*\]$/,
  /\[[A-Z_]+\]/,
  /^\$\{?[A-Z_][A-Z0-9_]*\}?$/,
  /^process\.env/i,
  /^Deno\.env/i,
  /^env\(/i,                       // Laravel : env('DB_PASSWORD')
  /^String\.fromEnvironment/i,     // Dart
  /your[_-]?(key|secret|token|url|password|host)/i,
  /votre[_-]?(cle|secret|jeton|mot)/i,
  /\b(placeholder|exemple|dummy|fake|sample|redacted|hidden|fictif|fictive)\b/i,
  /^x{3,}$/i,
  /xxxxxxxx/i,
  /\.\.\.$/,
  /^\.\.\./,
  // Points de suspension typographiques (U+2026), courants dans la
  // documentation française : `SUPABASE_SERVICE_ROLE_KEY=…`
  /^…+$/,
  /…$/,
  /^…/,
  /^(changeme|tochange|a_remplir|to_fill|null|none|secret)$/i,
];

/**
 * Variable simple (`TOKEN = value`) — souvent une affectation, pas un secret.
 *
 * ATTENTION : neutralisée sur les valeurs à forte entropie. Un vrai secret est
 * presque toujours alphanumérique, donc satisfait cette expression. Sans ce
 * garde-fou, PAYDUNYA_PRIVATE_KEY=live_private_aX9k… passait sans alerte —
 * le faux négatif le plus dangereux, car il produit un « OK » rassurant.
 *
 * Les tirets sont acceptés pour couvrir les fixtures de test du type
 * `test-service-role-key` ou `test-signing-key-not-a-real-secret` : minuscules,
 * sans chiffre, donc entropie faible. Le mot « test » n'est délibérément PAS
 * traité comme placeholder — les clés sandbox PayDunya commencent littéralement
 * par `test_` et restent de vrais identifiants, à forte entropie, donc
 * signalés.
 */
const LOOSE_IDENTIFIER = /^[a-z_][a-z0-9_-]*$/i;

function looksHighEntropy(value) {
  if (value.length < 16) return false;
  const classes =
    Number(/[a-z]/.test(value)) +
    Number(/[A-Z]/.test(value)) +
    Number(/[0-9]/.test(value));
  return classes >= 2;
}

const LINE_IGNORE_PATTERNS = [
  /\/\/\s*(EXAMPLE|EXEMPLE)\b/i,
  /\/\*\s*(EXAMPLE|EXEMPLE)\b/i,
  /#\s*(EXAMPLE|EXEMPLE)\b/i,
  /<!--\s*(EXAMPLE|EXEMPLE)\b/i,
];

// ── Logique ──────────────────────────────────────────────────────────────────

function trackedFiles() {
  const out = execFileSync("git", ["ls-files", "-z"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split("\0").filter(Boolean);
}

function isScanned(relPath) {
  const base = path.basename(relPath);
  if (base === SELF_BASENAME) return false;
  if (base.startsWith(".env")) return true;
  return SCANNED_EXTENSIONS.has(path.extname(relPath));
}

function isForbidden(relPath) {
  const base = path.basename(relPath);
  if (base === ".env.example") return false;
  if (FORBIDDEN_BASENAMES.has(base)) return true;
  if (FORBIDDEN_EXTENSIONS.has(path.extname(relPath).toLowerCase())) return true;
  if (FORBIDDEN_NAME_PATTERNS.some((re) => re.test(base))) return true;
  return false;
}

/** Contenu interdit : clé privée PEM, compte de service Google. */
function forbiddenContent(relPath) {
  // `.env.example` est un gabarit par définition : l'exemption décidée dans
  // isForbidden() doit valoir ici aussi, sinon le contrôle de contenu la
  // court-circuite.
  if (path.basename(relPath) === ".env.example") return null;
  let content;
  try {
    content = readFileSync(path.join(ROOT, relPath), "utf8");
  } catch {
    return null;
  }
  const hit = FORBIDDEN_CONTENT_PATTERNS.find((p) => p.regex.test(content));
  return hit ? hit.label : null;
}

function isExcepted(relPath, label) {
  return EXCEPTIONS.some(
    (e) => e.file === relPath && (e.label === "*" || e.label === label),
  );
}

function isPlaceholder(value) {
  if (!value) return true;
  const trimmed = value.trim().replace(/[,;]$/, "");
  if (!trimmed) return true;
  if (PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed))) return true;
  if (!looksHighEntropy(trimmed) && LOOSE_IDENTIFIER.test(trimmed)) return true;
  return false;
}

function isDbUrlMasked(value) {
  const m = /^[^@:/]*:([^@/]+)@/.exec(value);
  if (!m) return false;
  const pwd = m[1];
  if (/^\*+$/.test(pwd)) return true;
  if (/^…+$/.test(pwd)) return true;
  if (/^\[[A-Z_]+\]$/.test(pwd)) return true;
  if (/^<[^>]*>$/.test(pwd)) return true;
  if (/^x{3,}$/i.test(pwd)) return true;
  return /^(pass|password|pwd|user|host|port|db|database|secret|placeholder|dummy|fake|example|motdepasse)$/i.test(pwd);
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
      if (isExcepted(relPath, pattern.label)) continue;

      // Le test d'URL masquée porte sur la FORME de la valeur, pas sur le
      // libellé du patron : DATABASE_URL=postgresql://USER:PASS@HOST était
      // signalé à tort parce que le patron s'appelle « DATABASE_URL= ».
      const withoutScheme = captured.replace(/^(?:postgres(?:ql)?|mysql):\/\//, "");
      const isDbUrl =
        withoutScheme !== captured || /:\/\/USER:PASS@/i.test(pattern.label);
      if (isDbUrl && isDbUrlMasked(withoutScheme)) continue;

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
  const forbidden = files
    .filter((f) => !isExcepted(f, "*"))
    .filter((f) => (isForbidden(f) ? true : Boolean(forbiddenContent(f))))
    .map((f) => ({ file: f, raison: isForbidden(f) ? "nom de fichier" : forbiddenContent(f) }));
  const findings = [];
  let scanned = 0;

  for (const relPath of files) {
    if (!isScanned(relPath)) continue;
    scanned += 1;
    findings.push(...scanFile(relPath));
  }

  console.log(`[ci-scan-secrets] ${scanned} fichier(s) suivi(s) par git scanné(s).`);
  if (EXCEPTIONS.length > 0) {
    console.log(
      `[ci-scan-secrets] ${EXCEPTIONS.length} exception(s) assumée(s) — voir ` +
        "scripts/ci-scan-secrets.exceptions.json :",
    );
    for (const e of EXCEPTIONS) {
      console.log(`  - ${e.file} [${e.label}] : ${e.raison}`);
    }
  }

  if (forbidden.length > 0) {
    console.error(
      `[ci-scan-secrets] ALERTE — ${forbidden.length} fichier(s) sensible(s) suivi(s) par git :`,
    );
    for (const f of forbidden) console.error(`  - ${f.file}  (${f.raison})`);
    console.error(
      "\nCes fichiers ne doivent pas être versionnés. Les retirer de l'index et " +
        "les ajouter au .gitignore — ou, si le versionnement est assumé, ajouter " +
        "une entrée dans EXCEPTIONS avec sa justification écrite.",
    );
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
