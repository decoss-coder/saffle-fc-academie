# Tests de base de données (locaux, sans Supabase ni Docker)

Ces scripts rejouent **toutes les migrations** sur un Postgres en mémoire ([PGlite](https://pglite.dev)) avec des
simulacres minimaux des schémas Supabase `auth` et `storage`. Ils ne touchent **jamais** une vraie base.

Limite : c'est Postgres, pas Supabase. Les privilèges par défaut sont simulés et les politiques réelles de
production peuvent différer des migrations. Ce banc valide les migrations ; il ne remplace pas une relecture de `pg_policies` en production.

```bash
# une fois, dans un dossier hors du dépôt :
npm install @electric-sql/pglite

# migrations + tests de cloisonnement (depuis ce dossier, en pointant vers le module installé) :
TEST=supabase/tests/cloisonnement.sql node supabase/tests/run-local.mjs supabase/migrations

# migrations puis retours arrière (ordre inverse) :
node supabase/tests/rollback-local.mjs supabase/migrations
```

`cloisonnement.sql` vérifie : coach limité à ses équipes, coach sans équipe, parent limité à ses enfants, messagerie,
annonces par équipe, consentements, réservations sans chevauchement, résultats sans primes, historique de présence, rappels dédoublonnés.
