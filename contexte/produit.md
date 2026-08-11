# Contexte produit — SAFFLE FF Académie CI

Document lu par les agents à chaque nouvelle fonctionnalité.
Les mentions `<à confirmer>` doivent être complétées par le responsable du produit.

## En une phrase

Plateforme de gestion du SAFFLE FF Académie CI, centre de formation de football à Sinfra (Côte d'Ivoire). Elle centralise la vie du club — web, iOS et Android — pour les dirigeants, coaches, parents et joueurs.

## Utilisateurs

Dix rôles définis, avec application du principe de moindre privilège
(source : `docs/SAFFLE_Volume1_Markdown/06-Roles-et-permissions.md`).

| Segment | Besoin principal |
|---|---|
| Parents | Suivre leur enfant, payer les cotisations |
| Joueurs (formation et Équipe A) | Convocations, présences, performances |
| Coaches | Entraînements, convocations, présences |
| Comité directeur / Président | Pilotage, finances, rapports |
| Trésorier | Trésorerie, cotisations |
| Administrateur / Super-admin | Gestion complète, comptes |
| Responsables communication et logistique | Modules dédiés |

## Phase du produit — pré-lancement

**Aucun utilisateur final n'a encore accès au produit.** État au 2026-08-11 :

| Plateforme | Statut |
|---|---|
| Web | fonctionne, déployé, mais **accès pas encore ouvert aux utilisateurs** |
| Android | en attente de validation Google Play |
| iOS | pas encore soumis — fiche et captures d'écran non finalisées |

### Ce que cette phase autorise, et pour combien de temps

Tant qu'aucune version n'est installée chez un utilisateur, **les changements cassants sont gratuits** : renommer une colonne, restructurer une réponse, durcir une RLS, revoir un nommage. Rien ne dépend d'un client déployé.

Cette fenêtre se ferme **le jour de la première installation réelle**. À partir de là, une version mobile installée continue d'appeler Supabase avec son ancien code, sans que vous contrôliez la date de sa mise à jour. La règle devient alors : **schéma et RLS additifs uniquement**.

Conséquence pratique pour le pipeline : à l'étape 2, tout changement structurel qu'on sait souhaitable doit être **fait maintenant plutôt que reporté**. Un report a un coût qui devient irréversible au lancement.

Mettre ce tableau à jour dès la première mise en ligne effective.

## Stack

- Web : Next.js 16 (App Router), déployé sur Vercel
- Mobile : Expo / React Native (SDK 56), iOS et Android
- Backend : Supabase — Auth, PostgreSQL, Storage, Realtime
- Monorepo : npm workspaces, types partagés dans `packages/supabase`

Il n'y a pas de backend applicatif intermédiaire : les clients parlent directement à Supabase. **La sécurité repose donc entièrement sur les politiques RLS** — toute fonctionnalité touchant aux données doit traiter les RLS comme du code de production critique.

## Modules fonctionnels

Administration · Joueurs · Parents · Compte Joueur · Coach · Documents · Présences · Matchs · Entraînements · Performances · Trésorerie · Comité directeur · Logistique · Communication · Gestion de projet · Rapports · Intelligence artificielle

Source : `docs/SAFFLE_Volume1_Markdown/08-Modules.md`. Tous ne sont pas implémentés — vérifier dans le code avant de conclure.

## Règles produit non négociables

- Moindre privilège sur les dix rôles : aucune fonctionnalité n'élargit un accès sans décision explicite
- Données de mineurs : le produit gère des joueurs en formation, donc des mineurs. Toute collecte ou tout partage de données nouvelles doit être justifié et déclaré aux stores
- La page `/confidentialite` et la section de suppression de compte doivent rester exactes après chaque évolution touchant les données

## Glossaire

| Terme | Signification ici |
|---|---|
| Équipe A | Équipe senior, distincte des catégories de formation |
| Convocation | Sélection d'un joueur pour un match ou un événement |
| Comité directeur | Instance dirigeante, avec un accès en lecture spécifique (ADR 0015, 0016) |
| Activation | Parcours `/activer` d'ouverture de compte |

## Hors périmètre

`<à confirmer — ce que le produit ne fera jamais>`
