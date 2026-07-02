# ADR-0015 — Lecture comité en base (RLS) et rafraîchissement cache dashboard

**Statut :** Accepté  
**Date :** 2026-07-02

## Contexte

Deux problèmes en production pour les membres du comité directeur (`board`, `communication`, `logistics`, `treasurer`) :

1. **Listes vides / compteurs à 0** — Après [ADR-0013](./0013-acces-comite-sidebar-admin-restreint.md), l’app autorisait la navigation vers Comité directeur et Parents, mais les requêtes Supabase renvoyaient 0 ligne : les politiques RLS ne couvraient que `admin`, `president`, `coach` et parfois `treasurer`, pas l’ensemble des rôles bureau.
2. **Données périmées après modification** — Les server actions appelaient `revalidatePath` sur des routes ciblées, sans invalider le layout dashboard ni rafraîchir le client ; badges, listes et compteurs restaient obsolètes jusqu’à un rechargement manuel.

## Décision

### 1. Fonctions RLS alignées sur l’app

Migration `20250702140000_committee_viewer_rls.sql` :

| Fonction SQL | Équivalent app |
|--------------|----------------|
| `is_club_operations_viewer()` | `canViewClubOperations` — admin, president, coach, treasurer, board, communication, logistics |
| `is_finance_viewer()` | `canViewFinance` — admin, president, treasurer, board, communication, logistics |

Politiques `SELECT` étendues sur :

- `phone_registry`, `profiles`, `players`, `player_guardians`
- `committee_dues`, `committee_due_payments`
- `convocations`, `convocation_entries`

Les écritures restent inchangées (trésorier / admin selon les modules).

### 2. Invalidation cache serveur

`lib/revalidate.ts` — `revalidateDashboard(...paths)` :

- invalide toujours `revalidatePath("/dashboard", "layout")`
- puis les routes passées en argument

Remplace les appels dispersés à `revalidatePath` dans les server actions dashboard.

### 3. Rafraîchissement client après mutation

`lib/use-action-refresh.ts` — hook `useActionRefresh(state, pending)` :

- détecte la fin d’une server action (`pending` true → false)
- appelle `router.refresh()` (et `router.push` si `redirectTo`)

Intégré dans `ClubFormMessages` (prop `pending`) et les formulaires/actions client du dashboard.

## Conséquences

### Positives

- Le comité voit les vraies listes Parents et Comité (plus de 0 fantôme).
- Cohérence RLS ↔ garde-fous Next.js documentée dans [ADR-0013](./0013-acces-comite-sidebar-admin-restreint.md).
- UI à jour immédiatement après enregistrement, reset activation, cotisation, etc.

### Négatives / limites

- Migration Supabase obligatoire en prod (déjà appliquée manuellement).
- Plus de données visibles pour les postes bureau (volume d’information ↑, lecture seule côté UI).
- `revalidateDashboard` sur le layout peut regénérer plus de segments RSC qu’avant (coût acceptable).

### Suites possibles

- Factoriser `revalidateStaffPaths()` côté agents pour éviter les appels `revalidateDashboard` répétés.
- ADR base de données unique listant toutes les politiques RLS par rôle.
- Tests e2e par rôle comité sur Parents et Comité.

## Références

- Complète [ADR-0013](./0013-acces-comite-sidebar-admin-restreint.md).
- Migration : `supabase/migrations/20250702140000_committee_viewer_rls.sql`.
- Code : `apps/web/src/lib/revalidate.ts`, `apps/web/src/lib/use-action-refresh.ts`, `apps/web/src/components/club-ui.tsx`.
