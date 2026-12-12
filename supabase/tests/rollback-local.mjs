import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
// Réutilise run.mjs pour l'initialisation : on copie ses stubs en important le texte.
const src = fs.readFileSync(new URL("./run-local.mjs", import.meta.url), "utf8");
const stubs = src.match(/await db\.exec\(`([\s\S]*?)`\);/)[1];
const dir = process.argv[2];
const db = new PGlite({ extensions: { btree_gist } });
await db.exec(stubs);
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
for (const f of files) await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
console.log(`${files.length} migrations appliquées`);

const mine = fs.readdirSync(dir).filter((f) => f.endsWith(".ROLLBACK.md") && f.startsWith("20261212")).sort().reverse();
for (const f of mine) {
  const md = fs.readFileSync(path.join(dir, f), "utf8");
  const blocks = [...md.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
  try {
    for (const b of blocks) await db.exec(b);
    console.log(`retour arrière OK : ${f}`);
  } catch (e) {
    console.log(`retour arrière ÉCHEC : ${f} — ${String(e.message).split("\n")[0]}`);
  }
}
const left = await db.query(`select table_name from information_schema.tables where table_schema='public' and table_name in ('coach_team_assignments','attendance_history','notification_outbox','announcements','player_consents','match_events','resource_bookings','messages','message_threads')`);
console.log("tables restantes après retours arrière :", left.rows.map((r) => r.table_name).join(", ") || "aucune");
const pol = await db.query(`select policyname from pg_policies where tablename='players' order by 1`);
console.log("policies players :", pol.rows.map((r) => r.policyname).join(" | "));
