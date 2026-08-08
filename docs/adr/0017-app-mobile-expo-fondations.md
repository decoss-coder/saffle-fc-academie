# ADR-0017 — App mobile Expo : fondations, authentification téléphone et premiers écrans

**Statut :** Accepté
**Date :** 2026-08-08

## Contexte

`apps/mobile` existait dans le monorepo mais se limitait à un écran d'accueil statique (logo + nom du club), sans navigation, sans authentification, sans aucun écran connecté aux données réelles. Aucune app mobile n'était donc réellement utilisable.

Le web (`apps/web`) dispose déjà d'un modèle complet : authentification par numéro de téléphone (voir [ADR-0014](./0014-identifiants-stables-telephone-reinitialisation.md)), permissions par rôle (`lib/auth.ts`), navigation groupée par section (`lib/dashboard/nav.ts`), et un dashboard avec KPI et alertes calculés côté serveur (`lib/dashboard/snapshot.ts`, `lib/dashboard/alerts.ts`).

Objectif : donner à l'app mobile une base fonctionnelle qui **réutilise exactement les mêmes règles métier** que le web (rôles, permissions, structure de menu, calculs de KPI), plutôt que de réinventer une logique parallèle.

## Décision

### 1. Navigation par fichiers avec `expo-router`

- Ajout de `expo-router`, `expo-linking`, `expo-constants`, `react-native-screens`, `react-native-safe-area-context`.
- `index.ts` simplifié à `import "expo-router/entry"` ; `App.tsx` supprimé (remplacé par le dossier `app/`).
- Structure : `app/_layout.tsx` (racine, `SessionProvider` + `Stack`), `app/index.tsx` (redirection selon session), `app/login.tsx`, `app/activer.tsx`, `app/(app)/*` (zone protégée).

### 2. Correctif d'infrastructure — conflit de versions React

`react-native` (hissé à la racine du monorepo npm workspaces) résolvait une copie de React différente (`19.2.8`, hissée par une autre dépendance) de celle exigée par Expo SDK 56 (`19.2.3`), causant des erreurs de typage JSX (`View`/`Text` non reconnus comme composants JSX valides).

Correctif ciblé dans `package.json` racine :

```json
"overrides": {
  "react-native": { "react": "19.2.3" },
  "expo": { "react": "19.2.3" }
}
```

Force React `19.2.3` uniquement pour la résolution interne de `react-native`/`expo`, sans toucher à la version utilisée par `apps/web` (`19.2.4`, inchangée).

### 3. Authentification par téléphone (miroir du web)

- `lib/phone.ts` — même logique de normalisation que `apps/web/src/lib/phone.ts` (`libphonenumber-js`, repli local `CI`).
- `lib/auth.ts` — `signInWithPhone()` appelle `check_phone_auth` puis `supabase.auth.signInWithPassword()`, directement depuis le client mobile (RPC accordée à `anon`/`authenticated`).
- **Activation de compte** : `auth.admin.createUser()` exige la clé `service_role`, qui ne doit jamais être embarquée dans une app mobile. Nouvel endpoint public `POST /api/mobile-activate` côté `apps/web` (`app/api/mobile-activate/route.ts`) qui reproduit `activateAccount()` côté serveur et renvoie un JSON `{ success }` ou `{ error }` ; le mobile appelle ensuite `signInWithPassword()` lui-même pour obtenir sa propre session.

### 4. Permissions et navigation groupée, miroir exact du web

- `lib/permissions.ts` — port direct des fonctions pures de `apps/web/src/lib/auth.ts` (`canManagePlayers`, `canViewClubOperations`, `canManagePayments`, `isCommitteeRole`, etc.).
- `lib/nav.ts` — port de `buildNavItems`/`groupNavItems`/`NAV_GROUP_ORDER` (`Pilotage`, `Parent`, `Club`, `Finance`, `Administration`), routes adaptées au format `expo-router`.
- `app/(app)/menu.tsx` — liste groupée identique au sidebar web ; chaque item non encore construit pointe vers un composant `ComingSoon` générique plutôt que de casser la navigation.

### 5. Dashboard staff — mêmes KPI que le web

`lib/dashboardData.ts` porte une version simplifiée de `fetchRawCounts`/`buildStaffKpis`/`buildStaffAlerts` (profil staff uniquement) : joueurs actifs, alertes ouvertes (calcul identique — Wave en attente, docs à valider, cotisations en retard, certificats médicaux expirants, parents/agents non activés, notifications non lues), Wave en attente, docs à valider, parents non activés, agents non activés.

Piège relevé et corrigé : le filtre « agents non activés » doit exclure `parent` **et** tous les rôles du comité (`COMMITTEE_ROLES`), sinon le comptage inclut à tort les membres du comité (11 au lieu de 4 lors du test initial).

### 6. Écrans réels connectés aux vraies données

- `app/(app)/joueurs.tsx` — liste des 40 joueurs actifs, recherche par nom/matricule.
- `app/(app)/paiements.tsx` — deux onglets : **Suivi** (cotisations ouvertes, badge de statut coloré) et **Wave** (paiements `pending` avec bouton « Confirmer l'encaissement » appelant directement `confirm_payment` en RPC).

## Conséquences

### Positives

- Un seul modèle de permissions/navigation/KPI à maintenir conceptuellement, dupliqué en TypeScript mais **fonctionnellement identique** entre web et mobile — vérifié en conditions réelles (les 6 KPI mobile correspondent exactement aux chiffres du dashboard web : 40 / 2 / 0 / 0 / 37 / 4).
- Authentification et confirmation de paiement testées de bout en bout contre la vraie base de production (connexion réussie, `confirm_payment` change bien `payments.status` et `player_dues.status`, reçu généré).
- Aucune régression sur `apps/web` (`tsc --noEmit` propre avant/après).

### Négatives / limites

- La logique de permissions/nav/KPI est **dupliquée** (TypeScript côté web via imports directs, réécrite à la main côté mobile) plutôt que partagée via `packages/`. Un écart futur entre les deux est possible si l'un est modifié sans l'autre.
- 15 des 17 destinations du menu mobile sont des écrans `ComingSoon` (accueil, joueurs, paiements construits ; le reste — parents, documents, convocations, budget, salaires, comité, agents — reste à faire).
- Pas de notifications push (seule la table `notifications` in-app existe, cf. limite déjà connue côté web).
- Deux copies de la clé anon Supabase (`.env.local` mobile, `.env` web) à garder synchronisées manuellement.

### Suites possibles

- Extraire la logique partagée (`permissions.ts`, `nav.ts`, calcul des KPI) dans `packages/` pour éliminer la duplication.
- Construire les écrans restants du menu (Convocations et Documents en priorité, car ce sont les modules avec le plus d'alertes actives).
- Notifications push (tokens Expo + Edge Function ou trigger Postgres).
- Tests e2e mobile (actuellement validé manuellement via simulateur iOS).

## Références

- Complète [ADR-0014](./0014-identifiants-stables-telephone-reinitialisation.md) (authentification téléphone) côté mobile.
- Code : `apps/mobile/lib/`, `apps/mobile/app/`, `apps/web/src/app/api/mobile-activate/route.ts`.
- Correctif dépendances : `package.json` (racine), champ `overrides`.
