# Contexte architecture — SAFFLE FF Académie CI

Ce fichier ne recopie pas la documentation existante, il y renvoie.

## Sources de vérité

| Sujet | Où |
|---|---|
| Stack, installation, lancement | `README.md` (racine) |
| Décisions d'architecture | `docs/adr/` — 20 ADR numérotées |
| Cahier des charges fonctionnel | `docs/SAFFLE_Volume1_Markdown/` |
| Schéma de la base | `supabase/migrations/` |
| Contraintes framework | `apps/web/AGENTS.md`, `apps/mobile/AGENTS.md` |

Avant toute conception, lire l'index `docs/adr/README.md` et les ADR touchant la zone concernée.

## Structure

```
apps/web/        Next.js 16 — App Router (src/app), middleware.ts pour l'auth
apps/mobile/     Expo SDK 56 — routage par fichiers dans app/
packages/supabase/   types et helpers partagés entre web et mobile
supabase/migrations/ schéma et politiques RLS
docs/adr/        décisions d'architecture
```

## Règles de dépendance

| Depuis | Peut dépendre de | Ne doit jamais dépendre de |
|---|---|---|
| `apps/web` | `packages/supabase` | `apps/mobile` |
| `apps/mobile` | `packages/supabase` | `apps/web` |
| `packages/supabase` | — | les apps |

Toute logique partagée entre web et mobile passe par `packages/supabase`, jamais par duplication.

## Points sensibles connus

Ces zones ont déjà causé des correctifs. Les traiter avec prudence.

- **Authentification et rafraîchissement de session.** Plusieurs correctifs successifs sur les redirections parasites et les courses au rafraîchissement de jeton (commits `31de6dd`, `885ff67`, `e624cf8`, `08f598b`). Toute modification touchant `middleware.ts`, les cookies de session ou les gardes de route doit être testée sur les deux plateformes.
- **Politiques RLS.** Il n'y a pas de backend intermédiaire : les RLS *sont* la sécurité. Voir ADR 0015, 0016, 0018. Une RLS trop permissive expose des données de mineurs.
- **Accès en lecture du comité directeur.** Comportement spécifique, plusieurs fois ajusté (ADR 0013, 0015, 0016).
- **Versions de dépendances natives.** Le build Android a déjà cassé sur des versions non alignées avec le SDK Expo (`55baa82`). Ne pas mettre à jour une dépendance native isolément.

## Règles dures

- **Avant le lancement** (phase actuelle) : les changements cassants de schéma sont autorisés et même encouragés s'ils corrigent une erreur de conception. **Après la première installation utilisateur** : schéma et RLS **additifs uniquement**, une colonne supprimée ou une RLS restreinte casse les versions mobiles déjà installées. Voir `contexte/produit.md` pour la phase en cours.
- Toute migration a un chemin de retour arrière écrit avant d'être appliquée.
- Une décision structurante donne lieu à une nouvelle ADR dans `docs/adr/`.
