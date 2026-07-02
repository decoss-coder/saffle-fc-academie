# ADR-0014 — Identifiants stables staff, normalisation téléphone et réinitialisation d'activation

**Statut :** Accepté  
**Date :** 2026-07-02

## Contexte

Trois problèmes bloquaient la gestion fiable des membres staff et comité :

1. **URLs fragiles** — les fiches agents/comité utilisaient le téléphone dans la route (`/dashboard/admin/agents/[phone]`). Les numéros internationaux (`+46…`, `0046…`) et l'encodage URL (`%2B`) provoquaient des 404. Un changement de numéro cassait aussi les liens partagés.
2. **Normalisation incohérente** — la logique JS maison ne traitait pas uniformément `0046729616300`, `46729616300` et `+46729616300`. La base contenait parfois des numéros sans préfixe `+`.
3. **Mot de passe oublié côté staff** — un membre activé ne pouvait pas repasser par `/activer` sans action admin explicite. Le bouton « Désactiver le compte » existait mais ne correspondait pas au besoin métier (« remettre à zéro pour réactiver »).

Complète [ADR-0012](./0012-annuaire-administration-parents-comite-agents.md) (fiches staff) et corrige les limites liées au téléphone comme identifiant de route.

## Décision

### 1. Identifiant stable `phone_registry.id`

- Ajout d'une colonne `id uuid` (unique, non null) sur `phone_registry`.
- Les liens staff/comité utilisent `/dashboard/admin/agents/[memberId]` avec cet UUID.
- Helper `staffMemberHref(id)` dans `lib/staff/registry.ts`.
- La route `[memberId]` accepte encore temporairement un segment téléphone legacy pour compatibilité (`phoneFromPathSegment`).

Migration : `20250702010000_normalize_phone_registry_numbers.sql`.

### 2. Normalisation téléphone unifiée (JS)

- `lib/phone.ts` s'appuie sur `libphonenumber-js`.
- Formats internationaux (`+…`, `00…`, chiffres seuls ≥ 11) normalisés vers E.164 (`+46729616300`).
- Repli local Côte d'Ivoire (`"CI"`) pour les numéros nationaux (`07…`).
- `phoneToPathSegment` / `phoneFromPathSegment` conservés pour les anciennes URLs et les parents (`p-{digits}`).

### 3. Normalisation et intégrité en base

La migration Postgres :

- remplit `phone_registry.id` pour les lignes existantes ;
- normalise les anciens `phone_normalized` sans `+` via `normalize_phone()` SQL ;
- met à jour les tables liées (`committee_dues`, `staff_salary_lines`, `profiles`) ;
- ajoute `ON UPDATE CASCADE` sur les FK téléphone pour qu'un changement de numéro ne casse pas cotisations ni salaires.

**Ordre de déploiement :** appliquer la migration Supabase avant ou en même temps que le code qui lit `phone_registry.id`.

### 4. Réinitialisation d'activation

Nouvelle action admin `resetMemberActivation` / `resetParentActivation` :

1. supprime le compte Supabase Auth (mot de passe effacé) ;
2. remet `phone_registry.linked_user_id` à `null` ;
3. permet au membre de repasser par `/activer` pour choisir un nouveau mot de passe ;
4. copie automatiquement le message d'invitation (lien + numéro) pour envoi WhatsApp.

Bouton **« Réinitialiser l'activation »** sur les fiches agents/comité et parents. Le compte super-admin (`+2250707189702`) est protégé.

`deactivateMember` / `deactivateParent` délèguent à la même logique avec un libellé de succès différent.

## Conséquences

### Positives

- URLs staff stables même si le téléphone change.
- Numéros internationaux gérés de façon cohérente côté app.
- Réactivation self-service possible après action admin claire.
- Anciennes URLs téléphone encore résolues pendant la transition.

### Négatives / limites

- Deux fonctions de normalisation coexistent (SQL CI-orientée vs JS `libphonenumber-js`) ; les nouveaux enregistrements passent par le JS.
- La réinitialisation supprime le compte auth : l'utilisateur doit refaire `/activer` (pas de reset mot de passe in-place).
- Migration obligatoire en prod avant déploiement du code UUID.

### Suites possibles

- Retirer la résolution legacy par téléphone une fois les anciens liens expirés.
- Aligner `normalize_phone()` SQL sur `libphonenumber-js` pour les RPC/imports.
- Flux « mot de passe oublié » sans suppression du compte auth.

## Références

- Met à jour la section « Fiche staff » de [ADR-0012](./0012-annuaire-administration-parents-comite-agents.md) : route `[memberId]` au lieu de `[phone]`.
- Migration : `supabase/migrations/20250702010000_normalize_phone_registry_numbers.sql`.
- Code : `apps/web/src/lib/phone.ts`, `apps/web/src/app/dashboard/admin/agents/`, `apps/web/src/app/dashboard/parents/`.
