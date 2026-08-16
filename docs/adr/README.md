# Architecture Decision Records (ADR)

Ce dossier recense les décisions d'architecture importantes du projet **SAFFLE FF Académie CI**.

## Format

Chaque ADR suit la structure :

1. **Statut** — Proposé, Accepté, Déprécié, Remplacé
2. **Contexte** — Problème ou besoin métier
3. **Décision** — Ce qui a été choisi
4. **Conséquences** — Avantages, inconvénients, suites possibles

## Index

| ADR | Titre | Statut |
|-----|-------|--------|
| [0001](./0001-donnees-joueurs-storage-notifications.md) | Données joueurs, Storage Supabase et notifications in-app | Accepté |
| [0002](./0002-modules-vie-du-club.md) | Modules « Vie du club » (planning, équipement, discipline, médical, matchs, intéressement, aides, logistique, transport) | Accepté |
| [0003](./0003-budget-comite-directeur.md) | Budget prévisionnel (SG + Président + TG) et cotisations comité directeur | Accepté |
| [0004](./0004-audit-ux-dashboard.md) | Audit UX dashboard — composants partagés, 22 pistes, import RPC sécurisé | Accepté |
| [0005](./0005-accueil-pilotage-operational.md) | Accueil pilotage opérationnel — inbox alertes, événements, rythme club live | Accepté |
| [0006](./0006-convocations-onglets.md) | Convocations en onglets Liste / Créer, stats de réponse | Accepté |
| [0007](./0007-modules-vie-du-club-onglets.md) | Modules Vie du club en onglets (équipement, discipline, planning, etc.) | Accepté |
| [0008](./0008-finance-admin-onglets.md) | Finance & Administration en onglets (comité, membres, budget, mes cotisations) | Accepté |
| [0009](./0009-crud-complet-super-admin.md) | CRUD complet (membres, cotisations, budget, planning, convocations) + super admin Boty Dia Armel | Accepté |
| [0010](./0010-parcours-ux-une-intention.md) | Parcours UX — une intention par écran, section Parent, onglets phase 1 | Accepté |
| [0011](./0011-resolve-club-tab-serveur.md) | `resolveClubTab` extrait en utilitaire serveur (fix crash Membres & accès) | Accepté |
| [0012](./0012-annuaire-administration-parents-comite-agents.md) | Annuaire administration — Parents (Club), Comité + Agents, fiche éditable | Accepté |
| [0013](./0013-acces-comite-sidebar-admin-restreint.md) | Accès comité au périmètre admin avec restrictions par poste | Accepté |
| [0014](./0014-identifiants-stables-telephone-reinitialisation.md) | Identifiants stables staff, normalisation téléphone et réinitialisation d'activation | Accepté |
| [0015](./0015-lecture-comite-rls-rafraichissement-cache.md) | Lecture comité en base (RLS) et rafraîchissement cache dashboard | Accepté |
| [0016](./0016-can-access-player-lecture-comite.md) | `can_access_player()` aligné sur la lecture comité (documents, photos, modules club) | Accepté |
| [0017](./0017-app-mobile-expo-fondations.md) | App mobile Expo — fondations, auth téléphone, navigation miroir du web, dashboard KPI, écrans Joueurs/Paiements | Accepté |
| [0018](./0018-durcissement-securite-supabase.md) | Durcissement sécurité Supabase — `search_path` fixé, policy manquante sur l'audit des paiements | Accepté |
| [0019](./0019-reinitialisation-manuelle-mot-de-passe-super-admin.md) | Réinitialisation manuelle du mot de passe super-admin (contournement SQL) | Accepté (mesure ponctuelle) |
| [0020](./0020-ecrans-mobile-complets-pont-wave.md) | Écrans mobile complets pour tous les rôles + pont de paiement Wave | Accepté |
| [0021](./0021-paiements-paydunya-ipn-flag-base.md) | Paiements unifiés sur PayDunya (IPN, référence métier, flag en base) | Accepté |

## Créer un nouvel ADR

1. Copier le modèle ci-dessous dans `docs/adr/NNNN-titre-court.md`
2. Incrémenter le numéro (`0002`, `0003`, …)
3. Mettre à jour cet index

### Modèle

```markdown
# ADR-NNNN — Titre

**Statut :** Proposé  
**Date :** AAAA-MM-JJ

## Contexte

…

## Décision

…

## Conséquences

### Positives

- …

### Négatives / limites

- …

### Suites possibles

- …
```
