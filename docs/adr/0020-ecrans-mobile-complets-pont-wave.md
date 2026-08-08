# ADR-0020 — Écrans mobile complets pour tous les rôles + pont de paiement Wave

**Statut :** Accepté
**Date :** 2026-08-08

## Contexte

[ADR-0017](./0017-app-mobile-expo-fondations.md) posait les fondations de l'app mobile (auth téléphone, navigation, dashboard KPI) mais ne construisait que 2 écrans réels (Joueurs, Paiements staff) ; les 15 autres destinations du menu (Notifications, Convocations, Documents, Vie du club, Salaires, Budget, Comité directeur + mes cotisations, Agents, Parents, et tout le portail famille — Mes enfants, Convocations/Paiements/Documents parent, Mes paiements joueur) restaient des écrans `ComingSoon` génériques, alors que leurs équivalents web étaient déjà pleinement fonctionnels.

Deux écarts fonctionnels supplémentaires ont été identifiés côté mobile pendant la mise en cohérence UI (thème vert/blanc/or, police DM Sans, navigation à icônes façon TecFee Pro) :

1. Aucune des fonctions de portail famille (`getLinkedPlayerIds`, `canAccessFamilyPortal`) n'existait côté mobile — seul le web les avait (`apps/web/src/lib/guardians.ts`, `lib/auth.ts`).
2. Le bouton « Payer avec Wave » ne pouvait pas être porté tel quel : `createWaveCheckout()` dépend de `WAVE_API_KEY`, un secret serveur qui ne doit jamais être embarqué dans le client mobile — même contrainte que celle déjà résolue pour l'activation de compte via `/api/mobile-activate` ([ADR-0017](./0017-app-mobile-expo-fondations.md)).

## Décision

### 1. Port des 15 écrans, requêtes Supabase identiques au web

Chaque écran reproduit exactement les tables/colonnes/RPC de son équivalent web (relevé exhaustif fait avant implémentation) :

- **Staff/club** : `notifications`, `convocations`/`convocation_entries` (agrégation à venir/passées + compteurs de réponses), `player_documents` (filtre En attente/Tous + Approuver/Rejeter), hub « Vie du club » (9 compteurs `count(*)` en parallèle sur `training_schedules`, `equipment_inventory`, `players.discipline_status`, `players.medical_cert_expires_at`, `club_matches`, `profit_sharing_pools`, `logistics_tasks`, `welfare_requests`, `transport_requests`), `staff_salary_lines`, `budgets`/`seasons`, `committee_dues`/`committee_due_payments` + `phone_registry` (membres + confirmation RPC `confirm_committee_payment`), `phone_registry` filtré `isAgentRole` (Agents), annuaire Parents (agrégation 4 requêtes : registre, joueurs, cotisations ouvertes, convocations en attente).
- **Portail famille** : `lib/guardians.ts` porté sur mobile (`getLinkedPlayerIds`, `canAccessFamilyPortal`), utilisé par Mes enfants (+ bannières d'alerte), Convocations parent (réponse via RPC `respond_convocation`), Paiements parent, Mes documents (lecture seule — l'upload de fichiers reste web pour l'instant, cf. limites), Mes paiements joueur (`players.user_id`, message adapté `player_formation` vs `player_team_a`).
- Fonctions de permission manquantes ajoutées à `apps/mobile/lib/permissions.ts` (`canViewBudget`, `canManageFinance`, `canManageSalaries`, `canApproveWelfare`, `isAgentRole`) pour matcher exactement `apps/web/src/lib/auth.ts`/`lib/permissions.ts`.

### 2. Pont de paiement Wave (`/api/mobile-wave-checkout`)

Nouvelle route publique côté web, sur le modèle de `/api/mobile-activate` :

```ts
const supabase = createClient(supabaseUrl, anonKey, {
  global: { headers: { Authorization: `Bearer ${token}` } },
});
```

Le client Supabase est scopé au token du mobile (pas de `service_role`) : RLS et `auth.uid()` se comportent identiquement à la session par cookie du web. La route reproduit `initiateWavePayment()`/`initiateCommitteeWavePayment()` (`apps/web/src/app/dashboard/paiements/actions.ts`, `dashboard/comite/actions.ts`) — même validation de montant (`MIN_PAYMENT_FCFA`), même appel RPC (`initiate_wave_payment`/`initiate_committee_wave_payment`) — mais renvoie l'URL en JSON plutôt qu'un `redirect()` serveur, et pointe les `success_url`/`error_url` vers le deep link `safflefc://<return_path>` plutôt qu'une page web.

**Solution transitoire sans `WAVE_API_KEY`** : `createWaveCheckout()` (`apps/web/src/lib/wave/client.ts`) utilisait un faux `https://pay.wave.com/c/mock-*` que Wave rejette au chargement (« Un problème est survenu »). Remplacé par le vrai lien marchand statique du club (`https://pay.wave.com/m/M_ci_zhtwEyug04vc/c/ci/`), montant ajouté en paramètre (`?amount=`). Le changement est dans la fonction partagée : web et mobile en bénéficient identiquement.

## Conséquences

### Positives

- Testé de bout en bout en conditions réelles : cotisation de test créée en base, bouton « Payer avec Wave » tapé dans le simulateur, Safari ouvre effectivement `pay.wave.com` avec le bon montant ; requête directe (`curl` + token GoTrue réel) confirmée après déploiement Vercel.
- Plus aucun écran `ComingSoon` pour un rôle qui a un usage réel de l'app (admin, comité, entraîneurs/agents, parents, joueurs).
- Le pont Wave ne duplique aucune logique métier : il appelle les mêmes RPC que le web, donc le flux de confirmation manuelle par le staff (« Confirmer l'encaissement ») reste inchangé et unique.

### Négatives / limites

- **Lien marchand statique = pas de redirection automatique** après paiement (contrairement à l'API Checkout dynamique). La confirmation reste manuelle côté staff — déjà le cas aujourd'hui, donc pas de régression, mais pas d'automatisation gagnée non plus.
- **Mes documents (parent/joueur)** : lecture seule sur mobile. L'upload (sélection de fichier + `supabase.storage.upload` + `registerPlayerDocument`) nécessiterait `expo-document-picker`/`expo-image-picker`, non ajouté dans cette passe pour contenir le risque (nouvelle dépendance native + flux de permissions à tester) — l'utilisateur est redirigé vers le web pour déposer un document.
- **Vie du club** : le hub affiche les 9 compteurs en temps réel, mais les 9 sous-modules (planning, équipement, discipline, médical, matchs, intéressement, logistique, aides, transport) n'ont pas d'écran de détail mobile — juste le chiffre agrégé.
- Toute la logique de permission/nav/requêtes reste dupliquée TypeScript entre web et mobile (limite déjà notée dans [ADR-0017](./0017-app-mobile-expo-fondations.md), non résolue ici).

### Suites possibles

- Configurer une vraie clé `WAVE_API_KEY` (compte Wave Business) dans les variables d'environnement Vercel — bascule automatique vers les sessions Checkout dynamiques avec redirection, sans changement de code mobile.
- Ajouter `expo-document-picker` pour permettre l'upload de documents directement depuis le mobile.
- Construire les écrans de détail des 9 sous-modules « Vie du club ».
- Étendre le pont mobile aux actions d'administration qui nécessitent aujourd'hui `service_role` (ex. réinitialisation d'activation d'un agent) si le besoin mobile se confirme.

## Références

- Étend [ADR-0017](./0017-app-mobile-expo-fondations.md) (fondations mobile, dont le premier pont `/api/mobile-activate`).
- Code : `apps/mobile/app/(app)/*.tsx`, `apps/mobile/lib/*Data.ts`, `apps/mobile/lib/guardians.ts`, `apps/mobile/lib/wave.ts`, `apps/web/src/app/api/mobile-wave-checkout/route.ts`, `apps/web/src/lib/wave/client.ts`.
- Commits : `a044b15` (écrans + pont Wave), `eaab573` (lien marchand statique en solution transitoire).
