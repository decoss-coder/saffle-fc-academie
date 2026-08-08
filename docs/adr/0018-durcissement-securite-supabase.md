# ADR-0018 — Durcissement sécurité Supabase : `search_path` fixé et policy manquante sur l'audit des paiements

**Statut :** Accepté
**Date :** 2026-08-08

## Contexte

Un audit du linter de sécurité Supabase (`get_advisors`) sur le projet de production (`rfmilqrkpairxyaluzni`) a révélé deux problèmes réels, distincts du bruit habituel des fonctions `SECURITY DEFINER` accessibles à `anon`/`authenticated` (attendu et volontaire pour la plupart, chaque fonction faisant ses propres vérifications de rôle en interne) :

1. **`rls_enabled_no_policy` sur `public.payment_audit_logs`** — la table a RLS activée mais **aucune policy**. Les insertions fonctionnent (faites depuis des fonctions `SECURITY DEFINER` comme `confirm_payment`, qui contournent RLS), mais **aucun rôle, y compris admin, ne peut lire la table** depuis le client. L'audit des paiements est donc enregistré mais invisible dans l'app.
2. **`function_search_path_mutable`** sur trois fonctions (`set_updated_at`, `normalize_phone`, `is_committee_registry_role`) — `search_path` non fixé, exposant (en théorie) à un détournement de `search_path` si un rôle malveillant pouvait créer des objets dans un schéma antérieur dans le chemin de résolution.

Par ailleurs, `list_migrations` renvoyait une liste vide côté Supabase alors que 23 migrations existent dans `supabase/migrations/` : le schéma a été appliqué sans passer par le suivi de migrations de la CLI Supabase (probablement via l'éditeur SQL ou `db push` sans historique synchronisé), ce qui n'est pas corrigé ici mais reste un risque pour de futures migrations.

## Décision

Nouvelle migration `20260808000000_security_hardening.sql` (créée dans le dépôt **et** appliquée directement sur le projet Supabase de production via `apply_migration`) :

```sql
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$ ... $$;

create or replace function public.normalize_phone(raw text)
returns text language plpgsql immutable set search_path = public as $$ ... $$;

create or replace function public.is_committee_registry_role(r public.user_role)
returns boolean language sql immutable set search_path = public as $$ ... $$;

create policy "Staff view payment audit logs"
  on public.payment_audit_logs for select
  using (public.get_my_role() in ('admin', 'treasurer', 'president'));
```

Les trois fonctions sont recréées à l'identique (même logique), avec uniquement l'ajout de `set search_path = public`. La nouvelle policy restreint la lecture de l'audit des paiements au même périmètre que les autres tables financières (`admin`, `treasurer`, `president`).

## Conséquences

### Positives

- Vérifié après coup via `get_advisors` : les 4 avertissements ciblés ont disparu (61 → 57 avertissements restants, tous du bruit `SECURITY DEFINER` déjà connu et volontaire).
- L'audit des paiements (`payment_audit_logs`) est désormais consultable par le staff financier, sans changer le comportement d'écriture (toujours via les fonctions `SECURITY DEFINER`).

### Négatives / limites

- Le suivi des migrations Supabase (`list_migrations`) reste désynchronisé de l'historique réel du dossier `supabase/migrations/` — non corrigé par cette migration, à traiter séparément.
- Deux avertissements restants non traités dans cette passe : `auth_leaked_password_protection` (à activer dans les réglages Auth du dashboard, pas via migration SQL) et l'ensemble des avertissements `SECURITY DEFINER` accessibles à `anon`/`authenticated` (attendus, chaque fonction fait sa propre vérification de rôle — non actionnable sans revoir l'architecture des RPC).

### Suites possibles

- Activer la protection « mots de passe compromis » (HaveIBeenPwned) dans les réglages Auth Supabase.
- Réconcilier `supabase migration list` / `supabase db push` avec l'historique réel pour éviter un conflit lors d'une prochaine migration locale.
- Étendre `search_path` fixé aux autres fonctions `SECURITY DEFINER` du projet par mesure de cohérence, même si non signalées par le linter actuel.

## Références

- Migration : `supabase/migrations/20260808000000_security_hardening.sql`.
- Projet Supabase : `rfmilqrkpairxyaluzni`.
