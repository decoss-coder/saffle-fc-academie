import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2];
const upto = process.argv[3] ?? "99999999999999";
const db = new PGlite({ extensions: { btree_gist } });

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, phone text, raw_user_meta_data jsonb default '{}'::jsonb, encrypted_password text, email_confirmed_at timestamptz, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role','anon') $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true),'')::jsonb,'{}'::jsonb) $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name,'/') $$;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
`);

const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().filter((f) => f.slice(0, 14) <= upto);
let ok = 0;
for (const f of files) {
  try {
    await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
    ok++;
  } catch (e) {
    console.log(`ÉCHEC ${f}: ${String(e.message).split("\n")[0]}`);
    if (process.env.STOP) process.exit(1);
  }
}
console.log(`${ok}/${files.length} migrations appliquées`);
// Simule les privilèges par défaut de Supabase (tables seulement : les REVOKE de fonctions des migrations restent en vigueur).
await db.exec("grant all on all tables in schema public to anon, authenticated, service_role; grant all on all sequences in schema public to anon, authenticated, service_role;");
if (process.env.TEST) {
  try {
    await db.exec(fs.readFileSync(process.env.TEST, "utf8"));
    console.log("TEST SQL : terminé sans exception");
  } catch (e) {
    console.log("TEST SQL ÉCHEC:", String(e.message).split("\n")[0]);
  }
}
