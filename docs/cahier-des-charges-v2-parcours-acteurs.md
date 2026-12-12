# Cahier des charges — V2 : compléter les parcours par acteur

Projet : SAFFLE FF Académie CI · Statut : **brouillon à valider** · Origine : audit du code du 2026-12-12

> Ce document ne remplace pas `docs/SAFFLE_Volume1_Markdown/`. Il liste ce qui manque aujourd'hui,
> acteur par acteur, et le découpe en lots livrables. Chaque lot suivra ensuite le pipeline
> de `AGENTS.md` (cadrage → faisabilité → parcours → architecture → backlog → livraison).

---

## 1. Contexte et objectif

Le produit couvre bien la gestion administrative et financière (joueurs, convocations, paiements
Wave et PayDunya, budget, salaires, comité). Il couvre mal l'**usage quotidien du terrain** (coach, joueur)
et la **communication** (parents, joueurs). Plusieurs modules du Volume 1 ne sont pas livrés :
Entraînements, Performances, Communication, Rapports, Gestion de projet, IA.

**Objectif de la V2 :** que chaque acteur accomplisse sa tâche principale, sans passer par WhatsApp
ou le papier. Mesure de succès, à confirmer avec le club : présences saisies dans l'application pour
100 % des séances ; rappels de convocation envoyés sans action manuelle ; taux d'impayés suivi sans fichier externe.

## 2. Contraintes

- **Phase pré-lancement** : les changements de schéma et de RLS cassants sont encore possibles. Les lots L1 et L2 (schéma) doivent être faits **avant** la première installation réelle.
- **Pas de backend intermédiaire** : la sécurité repose sur les RLS (données de mineurs). Toute nouvelle table a ses RLS écrites et testées avant livraison.
- **Moindre privilège** sur les dix rôles ; aucun élargissement d'accès sans ADR.
- **Une page, un objectif** : un écran = un résultat ; pas d'accordéon pour un parcours obligatoire.
- Toute migration a un retour arrière écrit. Toute décision structurante donne une ADR.
- Web (Next.js 16) et mobile (Expo) restent alignés ; logique partagée dans `packages/supabase`.
- Connexion faible en Côte d'Ivoire : écrans légers, saisie terrain tolérante au hors-ligne (L3).

## 3. Acteurs concernés

Parent · Joueur (formation, Équipe A) · Coach · Trésorier · Comité directeur / Président · Administrateur · Communication · Logistique.

## 4. Lots, par ordre de priorité

| Lot | Titre | Acteurs | Priorité | Touche le schéma |
|---|---|---|---|---|
| L1 | Affectation des coachs aux équipes | Coach, Admin | Critique | Oui |
| L2 | Séances et feuille de présence | Coach, Joueur, Parent | Critique | Oui |
| L3 | Codé (non testé sur appareil) | File hors-ligne, écrans « Pointage » et « Feuille de présence », resynchronisation automatique toutes les 15 s tant qu'il reste des saisies | Détection réseau native (`netinfo`), test sur appareil |
| L4 | Codé (non testé) | Préférences, file d'envoi, rappels J-7/J-1/J+3/J+15, envoi SMS/WhatsApp via une URL de fournisseur configurable (`MESSAGING_WEBHOOK_URL`), heures silencieuses | Choisir et brancher un fournisseur réel, push mobile, plafond de coût mensuel |
| L5 | Codé (règle par défaut) | Annonces + accusé de lecture ; messagerie parent ↔ coach de l'équipe de l'enfant, modération admin | Règle de protection à valider par le club, pièces jointes (volontairement exclues) |
| L6 | Espace joueur enrichi | Joueur | Moyenne | Léger |
| L7 | Espace parent enrichi | Parent | Moyenne | Léger |
| L8 | Codé (PDF par impression) | Impayés par équipe, export CSV, relance en un clic, rapport mensuel imprimable | Génération PDF automatique côté serveur |
| L9 | Codé (PDF par impression) | Synthèse, rapport mensuel, procès-verbaux, projets | Recettes/dépenses du budget dans la synthèse |
| L10 | Codé | Saisons, journal d'activité, export joueurs CSV, import en masse (CSV collé, vérification puis import, 500 lignes max, admin/président) | Sauvegarde complète, gestion des catégories |
| L11 | Codé | Composition, événements, classement buteurs/passeurs filtrable par saison, statistiques joueur | Lien avec les primes de match |
| L12 | Codé | Réservations sans chevauchement (contrainte en base), lien optionnel avec une demande de transport approuvée | — |

---

## 5. Exigences détaillées

Format : **ID** — exigence. *Critère d'acceptation* entre parenthèses.

### L1 — Affectation des coachs aux équipes

Constat : aucun lien coach ↔ équipe trouvé dans le code ni les migrations ; un coach semble voir tous les joueurs
(`canManagePlayers` ne filtre pas par équipe). **À vérifier dans les RLS avant de cadrer.**

- **L1-1** — Un coach est rattaché à une ou plusieurs équipes/catégories par l'administrateur. *(Un coach sans équipe ne voit aucun joueur.)*
- **L1-2** — Un coach ne voit et ne modifie que les joueurs de ses équipes, via RLS et non seulement via l'interface. *(Test : requête directe sur un joueur d'une autre équipe → refusée.)*
- **L1-3** — L'admin et le président conservent la vue sur toutes les équipes.
- **L1-4** — Écran admin « Équipes » : liste des équipes, coach responsable, effectif. *(Un seul objectif : affecter.)*
- **L1-5** — Les convocations d'un coach sont limitées à ses équipes.

### L2 — Séances et feuille de présence

Constat corrigé après relecture du code : le coach **peut** déjà pointer les présences d'un entraînement (formulaire sur la convocation, notifications d'absence/retard, avertissement après 3 absences en 30 jours). Mais le pointage **écrase** la réponse annoncée par la famille (même colonne `response`), sans historique ni taux de présence. L2 consiste donc à les séparer, pas à créer la feuille de présence.

- **L2-1** — Le coach crée une séance d'entraînement (équipe, date, heure, lieu), ponctuelle ou récurrente, à partir du planning existant.
- **L2-2** — Feuille de présence : pour chaque joueur convoqué, le coach marque présent, absent, en retard ou excusé, avec commentaire optionnel. *(Saisie de 20 joueurs en moins de 2 minutes sur téléphone.)*
- **L2-3** — Distinction explicite entre « réponse annoncée » (joueur/parent) et « présence constatée » (coach).
- **L2-4** — Le coach peut corriger une feuille après coup ; chaque correction est historisée (qui, quand).
- **L2-5** — Taux de présence par joueur et par équipe, sur une période choisie.
- **L2-6** — Le parent et le joueur voient la présence constatée, pas les commentaires internes du coach.
- **L2-7** — Alerte au coach et au parent après N absences consécutives (N paramétrable).

### L3 — Saisie terrain hors-ligne (mobile)

- **L3-1** — La feuille de présence se remplit sans connexion ; elle se synchronise au retour du réseau.
- **L3-2** — Indicateur visible « en attente de synchronisation ».
- **L3-3** — Résolution de conflit documentée : en cas de double saisie, la plus récente l'emporte et une trace est gardée.

### L4 — Rappels et notifications

Constat : aucune notification push trouvée côté mobile, ni SMS ni WhatsApp ; seules des notifications internes existent.

- **L4-1** — Notifications push mobile (convocation créée, convocation modifiée, rappel veille de séance ou de match, paiement confirmé).
- **L4-2** — Canal de secours SMS ou WhatsApp pour les parents sans l'application. *(Fournisseur à choisir ; coût par message à chiffrer.)*
- **L4-3** — Préférences par utilisateur : canaux acceptés, heures silencieuses.
- **L4-4** — Rappels de cotisation avant et après l'échéance (J-7, J-1, J+3, J+15, paramétrables).
- **L4-5** — Journal d'envoi : qui a reçu quoi, quand, avec quel résultat.
- **L4-6** — Aucun message marketing ; les contenus liés aux mineurs sont adressés aux parents ou tuteurs.

### L5 — Annonces et messagerie

- **L5-1** — Le rôle Communication publie des annonces ciblées (club, équipe, parents d'une catégorie).
- **L5-2** — Fil d'actualités côté parent et joueur, avec accusé de lecture pour les annonces importantes.
- **L5-3** — Messagerie coach ↔ parent, limitée aux équipes du coach. Pas de messagerie libre entre adultes et mineurs. *(Règle de protection à valider par le club.)*
- **L5-4** — Modération : l'admin peut masquer un message ; tout est journalisé.
- **L5-5** — Pièces jointes limitées (type et taille) ; stockage soumis aux mêmes RLS que les documents.

### L6 — Espace joueur enrichi

Constat : le joueur n'a aujourd'hui que l'accueil, « Mes paiements » et les documents.

- **L6-1** — « Mon planning » : séances et matchs à venir de son équipe.
- **L6-2** — « Mes statistiques » : taux de présence, matchs joués (puis buts et passes avec L11).
- **L6-3** — « Mes objectifs » : objectifs fixés par le coach, avec suivi.
- **L6-4** — « Mon équipement » : matériel prêté et à rendre (données existantes).
- **L6-5** — Les données sensibles (discipline, médical, aides sociales) restent invisibles pour le joueur.

### L7 — Espace parent enrichi

- **L7-1** — Calendrier de l'enfant avec export vers l'agenda du téléphone.
- **L7-2** — Suivi de progression : présence et retours que le coach choisit de partager.
- **L7-3** — Échéancier clair des cotisations de l'année, mois par mois.
- **L7-4** — Consentements numériques : droit à l'image, autorisation de sortie, autorisation médicale, avec date et signataire conservés.
- **L7-5** — Résultats des matchs de l'équipe de l'enfant.
- **L7-6** — Un parent ne voit que ses enfants (déjà vrai ; à couvrir par un test).

### L8 — Relances et exports financiers

- **L8-1** — Tableau des impayés par catégorie et par mois.
- **L8-2** — Relance manuelle en un clic, et relance automatique selon L4-4.
- **L8-3** — Export Excel et PDF : paiements, impayés, budget, dépenses.
- **L8-4** — Rapport mensuel de trésorerie généré automatiquement.
- **L8-5** — Rapprochement des paiements en ligne : conserver les alertes existantes et ajouter un écran de traitement.

### L9 — Rapports et pilotage du comité

- **L9-1** — Tableau de synthèse : effectifs par catégorie, présence moyenne, recettes et dépenses, impayés.
- **L9-2** — Rapports périodiques (mensuel, trimestriel, saison) en PDF.
- **L9-3** — Procès-verbaux de réunion et décisions tracées (date, présents, décisions, responsable).
- **L9-4** — Suivi de projets simple : projet, responsable, échéance, statut. *(Reprend le module « Gestion de projet » du Volume 1, en version minimale.)*

### L10 — Administration

- **L10-1** — Gestion des saisons : ouverture, clôture, report des joueurs.
- **L10-2** — Import en masse des joueurs depuis un fichier, avec rapport d'erreurs.
- **L10-3** — Journal d'activité consultable (qui a fait quoi, quand), sans mot de passe ni donnée sensible.
- **L10-4** — Export et sauvegarde des données du club.
- **L10-5** — Gestion des catégories (U12, U14, U16, Équipe A et autres) depuis l'interface.

### L11 — Feuille de match et statistiques

- **L11-1** — Composition d'équipe : titulaires, remplaçants, convoqués.
- **L11-2** — Événements de match : buts, passes décisives, cartons, remplacements.
- **L11-3** — Statistiques cumulées par joueur et par saison.
- **L11-4** — Lien avec les primes de match existantes (`club_matches`, `match_player_bonuses`).

### L12 — Logistique : planning de ressources

- **L12-1** — Réservation de terrains, véhicules et salles, sans chevauchement.
- **L12-2** — Lien avec les demandes de transport existantes.

---

## 6. Exigences non fonctionnelles

- **Sécurité :** RLS écrites et testées pour chaque nouvelle table ; test automatisé du cloisonnement parent, coach et joueur. Activer la protection contre les mots de passe compromis dans l'authentification.
- **Données de mineurs :** minimisation, consentements, mise à jour de `/confidentialite` et des déclarations Play Store et App Store à chaque évolution.
- **Qualité :** mettre en place une intégration continue (lint, types, scan anti-secrets) et des tests sur le paiement, les RLS et la présence.
- **Performance :** listes paginées ; feuille de présence utilisable sur un téléphone d'entrée de gamme.
- **Accessibilité et mobile d'abord :** boutons larges, textes lisibles, français uniquement.
- **Observabilité :** journal d'erreurs et d'envoi de messages consultable par l'admin.
- **Coût :** SMS et WhatsApp facturés au message ; plafond mensuel paramétrable.

## 7. Hors périmètre de cette V2

Intelligence artificielle, application publique grand public, boutique en ligne, billetterie, multi-clubs, classement fédéral officiel.

## 8. Hypothèses et points à confirmer avec le club

1. Le coach voit-il vraiment tous les joueurs aujourd'hui ? (vérifier les RLS de la base Saffle, non auditées).
2. Quel fournisseur pour SMS ou WhatsApp, et quel budget mensuel ?
3. Les parents ont-ils tous un smartphone ? Sinon, le SMS devient le canal principal.
4. Règle de messagerie coach ↔ parent acceptable pour la protection des mineurs.
5. Combien de séances par semaine et par équipe ? (dimensionne L2).
6. Qui saisit les résultats de match : le coach ou le secrétariat ?
7. Les consentements numériques ont-ils une valeur reconnue pour le club, ou faut-il garder le papier ?

## 9. Dépendances et ordre conseillé

```
L1 ──► L2 ──► L3
        │
        ├──► L6, L7 (présence visible)
        └──► L11 (statistiques)
L4 ──► L5, L8-2 (relances)
L8, L9, L10, L12 : indépendants, après L1–L4
```

1. **Avant le lancement :** L1 et L2, puis les tables de L4 et L5 (changements de schéma).
2. **Ensuite :** L3, L4, L5, puis L6, L7, L8.
3. **Plus tard :** L9, L10, L11, L12.

## 10. Livrables attendus par lot

Pour chaque lot, avant tout code : un dossier `features/AAAA-MM-slug/` avec cadrage, faisabilité,
parcours client, architecture, backlog et livraison, validés aux portes prévues par `AGENTS.md`.
Une branche `feature/<slug>` par lot, jamais de commit direct sur `main`.

---

## 11. Avancement de l'implémentation (2026-12-12, local, rien appliqué ni commité)

| Lot | État | Ce qui est fait | Ce qui reste |
|---|---|---|---|
| L1 | Codé | Migrations (table, backfill « toutes équipes », RLS joueurs/documents/convocations), écran admin | Relecture contre `pg_policies`, tests de cloisonnement, RLS `payments` pour les coachs |
| L2 | Codé | Présence constatée séparée + historique + taux par joueur | Séances récurrentes, taux par équipe, seuil d'alerte paramétrable |
| L3 | Partiel | File d'attente hors-ligne mobile (`apps/mobile/lib/offlineQueue.ts`) | Écran mobile de pointage, indicateur de synchronisation, détection réseau |
| L4 | Partiel | Préférences, file d'envoi, rappels J-7/J-1/J+3/J+15, route cron | Fournisseur SMS/WhatsApp, envoi réel, push mobile, heures silencieuses appliquées |
| L5 | Partiel | Annonces club/équipe + accusé de lecture | Messagerie coach ↔ parent (règle de protection à valider), modération, pièces jointes |
| L6 | Codé | Planning, statistiques (présence, buts, passes), chaussures prêtées | Objectifs fixés par le coach |
| L7 | Codé (hors suivi de progression) | Agenda .ics, échéancier, consentements, résultats de matchs (sans les primes) | Suivi de progression partagé par le coach (L7-2) |
| L8 | Partiel | Impayés par équipe, export CSV, relance en un clic | Rapport mensuel automatique, export PDF |
| L9 | Partiel | Synthèse, procès-verbaux, projets | Rapports PDF périodiques, recettes/dépenses dans la synthèse |
| L10 | Partiel | Saisons, journal d'activité, export joueurs CSV | Import en masse, sauvegarde, gestion des catégories |
| L11 | Partiel | Composition, événements, lien statistiques joueur | Stats cumulées par saison, lien avec les primes |
| L12 | Partiel | Réservations sans chevauchement (contrainte en base) | Lien avec les demandes de transport |

Aucun test automatisé n'existe : toute zone ci-dessus est à vérifier manuellement.

### Vérifications faites (local)

- `tsc` web et mobile : sans erreur ; `eslint` : aucun problème dans les fichiers ajoutés.
- **Base locale en mémoire (PGlite, avec simulacres Supabase `auth`/`storage`)** : les 24 migrations existantes puis les 10 nouvelles s'appliquent (34/34).
- **`supabase/tests/cloisonnement.sql` exécuté et réussi** : coach limité à son équipe, coach sans équipe sans accès, parent limité à ses enfants, messagerie, annonces par équipe, consentements, réservations sans chevauchement, résultats sans primes, historique de présence, rappels dédoublonnés et interdits aux parents.
  Contrôle négatif : sans la migration RLS, le test échoue (« coach U12 : 2 joueurs visibles »). Contrôle par mutation : une assertion modifiée fait bien échouer le test.
- **Retours arrière** : les 10 scripts s'exécutent dans l'ordre inverse. Un défaut a été trouvé et corrigé (le retour arrière de L1 supprimait des fonctions encore utilisées par une politique).
- Tests de logique pure (`node --test`, script jetable) : import CSV, neutralisation des formules CSV, taux de présence — 6/6.

### Non vérifié
Politiques réelles de la base Saffle (le banc local rejoue les migrations, pas la production) ; écrans web et mobiles jamais lancés ; aucun fournisseur SMS/WhatsApp branché ; push mobile absent ; PDF = impression navigateur ; migrations jamais appliquées à Supabase.
