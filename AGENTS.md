# AGENTS.md — SAFFLE FF Académie CI

Instructions pour tout agent de codage travaillant sur ce dépôt.

## À lire avant toute chose

- `contexte/produit.md` — ce que fait la plateforme, pour qui, sur quelles plateformes
- `contexte/architecture.md` — structure, points sensibles, où sont les sources de vérité
- `contexte/conventions.md` — comment on écrit le code ici
- `docs/adr/README.md` — index des 20 décisions d'architecture déjà prises

Les fichiers `apps/web/AGENTS.md` et `apps/mobile/AGENTS.md` portent les contraintes propres à Next.js 16 et Expo SDK 56. Les lire avant d'écrire du code dans l'app concernée.

## Méthode de travail

Toute nouvelle fonctionnalité suit le pipeline de `~/dev-process/processus/`.

| Étape | Artefact | Porte |
|---|---|---|
| 1 · Cadrage | `features/<slug>/1-cadrage.md` | oui |
| 1b · Retour d'expérience | `features/<slug>/0-retour-experience-*.md` | si précédent |
| 2 · Faisabilité | `features/<slug>/2-faisabilite.md` | oui |
| 3 · Parcours client | `features/<slug>/3-parcours-client.md` | non |
| 4 · Architecture | `features/<slug>/4-architecture.md` | oui |
| 5 · Backlog | `features/<slug>/5-backlog.md` | non |
| 6 · Livraison | `features/<slug>/6-livraison.md` | oui |

Aux portes : s'arrêter, présenter, attendre l'accord explicite. Pas de code de production avant le backlog validé.

Démarrage : `/nouvelle-fonctionnalite <l'idée en une phrase>`

L'étape 1b est conditionnelle : consulter `~/dev-process/projets.md` et la dérouler si le sujet a déjà été traité dans une autre application. Le paiement, l'authentification par téléphone et les notifications ont déjà été résolus sur `~/Desktop/Aviaschoolpay` — ne jamais repartir de zéro sur ces sujets.

## Branches

**Ne jamais committer directement sur `main`.** Créer une branche par fonctionnalité, nommée `feature/<slug>` — le même slug que le dossier `features/`.

```bash
git switch -c feature/paiement-paydunya
```

Cela vaut pour les agents comme pour les humains. `main` est déployé automatiquement sur Vercel : un commit direct sur `main` part en production sans qu'aucune relecture soit possible. Sur une application qui manipule de l'argent et des données de mineurs, ce n'est pas acceptable.

Les artefacts du pipeline (`features/<slug>/*.md`) sont committés sur la branche de la fonctionnalité, au même titre que le code.

## Règles dures

- **Phase actuelle : pré-lancement, aucun utilisateur installé.** Les changements cassants sont encore gratuits — voir `contexte/produit.md`. Un changement structurel souhaitable se fait **maintenant**, pas après le lancement. Dès la première installation réelle, la règle bascule sur *schéma et RLS additifs uniquement*, et ce fichier doit être mis à jour.
- **Il n'y a pas de backend intermédiaire.** Les politiques RLS sont la sécurité du produit, et il s'agit de données de mineurs.
- **Aucune migration sans chemin de retour arrière écrit.**
- **Aucun test automatisé n'existe** — toute zone touchée est non couverte, le plan de vérification manuelle doit être explicite.
- Une décision structurante donne lieu à une ADR dans `docs/adr/`.

## Commandes

```
Développement web     : npm run dev
Développement mobile  : npm run dev:mobile
Build web             : npm run build
Lint                  : npm run lint
Vérification de types : npm run typecheck
Scan anti-secrets     : npm run ci:scan-secrets
```

**Lancer `npm run ci:scan-secrets` avant tout commit** touchant à la configuration, aux variables d'environnement ou à un service tiers. Il analyse les fichiers suivis par git et échoue si une clé, un jeton ou une URL de base de données a une valeur réelle plutôt qu'un placeholder.

Le dépôt n'a pas encore d'intégration continue : cette vérification est manuelle. Adapté de `~/Desktop/TECFEE PRO/tecfee-coach`, qui dispose de six garde-fous du même type — c'est la référence à consulter pour outiller ce projet.

## Une page, un objectif

Une fonctionnalité utilisateur se découpe en **écrans ou étapes séquentielles**, pas en une page-fourre-tout d'accordéons (`<details>`, collapse, onglets empilés).

- **Un écran = un objectif** (un verbe, un résultat). Si la phrase contient « et aussi », c'est une autre étape.
- **L'accordéon n'est pas un parcours.** Il ne sert que pour un détail secondaire optionnel.
- Hors pages : barre de progression, « Étape 2/4 », bouton Continuer.
