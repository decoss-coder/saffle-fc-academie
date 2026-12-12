# Cadrage — L1 : affectation des coachs aux équipes

Branche : `feature/coach-equipes` · Statut : **en attente de validation (porte 1)** · Source : `docs/cahier-des-charges-v2-parcours-acteurs.md` (lot L1)

## Problème

Un coach voit et modifie **tous** les joueurs du club, quelle que soit son équipe. Les RLS autorisent le rôle
`coach` globalement (`get_my_role() in ('admin','president','coach')` sur `players`, `convocations`, documents,
photos, `can_access_player`). Il n'existe aucun lien coach ↔ équipe. Pour un club qui gère des mineurs, un
entraîneur de l'U12 n'a pas à lire les dossiers médicaux, documents et coordonnées de l'Équipe A.

Constat vérifié dans `supabase/migrations/` (20250629210000, 20250630230000, 20250630250000, 20250630280000).

## Résultat attendu

Un coach ne voit et ne modifie que les joueurs des équipes auxquelles l'administrateur l'a affecté, **garanti par les RLS**,
pas seulement par l'interface.

## Mesure de succès

- Un coach affecté à l'U12 qui interroge directement un joueur de l'Équipe A reçoit zéro ligne.
- Un coach sans affectation ne voit aucun joueur.
- L'admin et le président voient tout, comme aujourd'hui.

## Dans le périmètre

- Table d'affectation coach ↔ équipe, écran admin pour la gérer.
- RLS filtrées par équipe sur `players`, `player_documents`, photos, `convocations`, `convocation_entries`, `can_access_player`.
- Reprise des affectations des 5 coachs déjà dans `phone_registry` (à confirmer par le club).

## Hors périmètre

- Séances et feuille de présence (L2), notifications (L4), messagerie (L5).
- Refonte des catégories : on réutilise les groupes existants (U12, U16, Équipe A, Équipe B).

## Questions pour le club (bloquantes)

1. Quelle équipe pour chacun des 5 coachs (Directeur sportif, Entraîneur équipe A, Entraîneur adjoint ×2, Entraîneur académie) ?
2. Le Directeur sportif doit-il voir toutes les équipes ?
3. Un coach peut-il avoir plusieurs équipes ? (le modèle le permet ; à confirmer)
4. Un coach peut-il voir les finances d'un joueur de son équipe (cotisations) ? Aujourd'hui `payments` l'autorise globalement.
