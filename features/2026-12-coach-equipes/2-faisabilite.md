# Faisabilité — L1 : affectation des coachs aux équipes

Statut : **en attente de validation (porte 2)**

## Constats dans le code

- Les équipes n'ont pas de table : `players.team` est du **texte libre** et `players.category` une énumération. Les groupes réels
  sont `U12`, `U16`, `Équipe A`, `Équipe B` (`apps/web/src/lib/players/constants.ts`), et `team_training_targets.team` / `training_schedules.team` sont aussi du texte.
  Le cahier des charges initial parlait d'U12/U14/U16 : **c'est l'ancien prototype, pas le produit.**
- Le contrôle d'accès coach est dupliqué : RLS SQL (rôle global) **et** helpers TypeScript (`canManagePlayers`, `canManageConvocations`, `canManageClub`).
- `can_access_player()` est la fonction centrale de lecture ; la corriger protège documents et photos d'un coup.
- Un coach est identifié par `phone_registry.role = 'coach'` lié à `profiles.id` (`linked_user_id`).

## Impact

| Zone | Impact |
|---|---|
| Schéma | Nouvelle table `coach_team_assignments(coach_user_id, team, created_at)` ; pas de table `teams` créée (reporter) |
| RLS | Réécriture des politiques coach sur `players`, `player_documents`, storage photos/documents, `convocations`, `convocation_entries`, `can_access_player` |
| Web | Écran admin « Équipes et coachs » ; filtrage des listes coach ; messages « aucune équipe affectée » |
| Mobile | Mêmes listes filtrées ; aucun nouvel écran |
| Données | Backfill des affectations avant d'activer les nouvelles RLS, sinon tous les coachs perdent l'accès |

## Risques

1. **Verrouiller les coachs dehors** si les RLS sont activées avant le backfill. *Mitigation :* migration en deux temps (table + backfill, puis RLS), retour arrière écrit pour chacune.
2. **Régression d'accès** sur des politiques que `20250630230000` a déjà corrigées pour une récursion. *Mitigation :* garder `security definer` + `search_path` fixé (cf. `20260808000000_security_hardening.sql`).
3. **Équipe en texte libre** : une faute de frappe sépare un joueur de son coach. *Mitigation :* normaliser via `resolvePlayerTeam`, valeurs limitées aux 4 groupes.
4. **Aucun test automatisé** : le plan de vérification est manuel (voir ci-dessous).
5. **Production et PayDunya** : `origin/main` ne contient pas PayDunya (6 commits en retard sur `feature/paiement-paydunya`). Cette branche part de `main` ; ses migrations devront être horodatées après celles de PayDunya et appliquées dans l'ordre.

## Effort

Petit à moyen : 1 migration de schéma, 1 migration de RLS, 1 écran admin, ajustements de filtres. Le risque porte sur les RLS, pas sur le volume de code.

## Plan de vérification manuelle (faute de tests)

1. Créer un coach U12 et un coach Équipe A de test ; affecter chacun.
2. Coach U12 : liste joueurs = U12 seulement ; ouverture directe de l'URL d'un joueur Équipe A = 404.
3. Même test en requête REST directe avec son jeton (documents, photos, convocations).
4. Coach sans affectation = listes vides, message explicite.
5. Admin et président : inchangés.
6. Parent et joueur : inchangés.

## Décision demandée

Valider cadrage et faisabilité, et répondre aux 4 questions du cadrage, avant d'écrire la suite (parcours, architecture, backlog).
