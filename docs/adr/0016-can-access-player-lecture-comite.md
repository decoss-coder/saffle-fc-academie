# ADR-0016 — `can_access_player()` aligné sur la lecture comité

**Statut :** Accepté  
**Date :** 2026-07-09

## Contexte

Après [ADR-0015](./0015-lecture-comite-rls-rafraichissement-cache.md), les membres du comité directeur (`board`, `communication`, `logistics`) peuvent consulter les listes **Joueurs**, **Parents** et **Comité** en base via `is_club_operations_viewer()`.

Un audit RLS (juillet 2026) a révélé un écart résiduel : la fonction `can_access_player()` — utilisée par les documents, photos et plusieurs modules « Vie du club » — n'autorisait que `admin`, `president`, `coach`, `treasurer` (+ liens familiaux).

Résultat : l'app ouvrait `/dashboard/documents` au comité ([ADR-0013](./0013-acces-comite-sidebar-admin-restreint.md)), mais les requêtes Supabase renvoyaient **0 ligne**.

Le script `supabase/scripts/repair_policies.sql` était également obsolète : une ré-exécution aurait **régressé** les droits comité introduits par ADR-0015.

## Décision

### 1. Migration `20250709100000_align_can_access_player_club_viewers.sql`

Remplacer dans `can_access_player()` la clause staff :

```sql
-- Avant
or public.get_my_role() in ('admin', 'president', 'coach', 'treasurer')

-- Après
or public.is_club_operations_viewer()
```

La fonction couvre désormais les mêmes rôles que `canViewClubOperations` côté app, pour tout accès **lecture** conditionné par joueur :

- `player_documents` (+ storage `player-documents`)
- storage `player-photos`
- `player_equipment`, `player_discipline_records`, `welfare_requests`, `transport_requests` (policies « guardians view » / upload familial)

Les **écritures** restent inchangées : validation de documents (`can_review_documents`), upload photo, gestion staff (`is_club_staff()`), etc.

### 2. Mise à jour de `repair_policies.sql`

Le script de réparation est réaligné sur l'état des migrations jusqu'à `20250709100000`, incluant :

- helpers `is_super_admin`, `is_club_operations_viewer`, `is_finance_viewer`, `can_access_player`
- policies lecture/écriture joueurs, parents, finance et comité
- avertissement : ne pas substituer `supabase db push` en routine

## Conséquences

### Positives

- Le comité voit les documents joueurs et les assets liés (photos, discipline, équipement…) en lecture seule, conformément à ADR-0013.
- Une seule source de vérité pour la lecture opérationnelle : `is_club_operations_viewer()`.
- Le script de réparation ne peut plus effacer les droits comité par inadvertance.

### Négatives / limites

- Migration Supabase obligatoire en prod (`supabase db push` ou SQL Editor).
- Les modules club gérés par `is_club_staff()` (écriture planning, logistique…) restent réservés admin/président/coach/trésorier ; le comité bureau y accède en lecture via `can_access_player` uniquement quand une policy SELECT l'utilise.
- `can_access_player` accorde la lecture sur **tous** les joueurs aux viewers club (cohérent avec la policy `players` SELECT existante).

### Suites possibles

- Factoriser `is_finance_viewer()` dans les policies `player_dues` / `payments` (au lieu de listes de rôles en dur).
- Tests e2e par rôle comité sur `/dashboard/documents` et fiche joueur.
- Matrice RLS complète par rôle dans un ADR base de données dédié.

## Références

- Complète [ADR-0013](./0013-acces-comite-sidebar-admin-restreint.md) et [ADR-0015](./0015-lecture-comite-rls-rafraichissement-cache.md).
- Migration : `supabase/migrations/20250709100000_align_can_access_player_club_viewers.sql`.
- Script : `supabase/scripts/repair_policies.sql`.
