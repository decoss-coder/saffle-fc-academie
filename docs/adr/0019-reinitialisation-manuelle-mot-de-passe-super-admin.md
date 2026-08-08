# ADR-0019 — Réinitialisation manuelle du mot de passe super-admin (contournement SQL)

**Statut :** Accepté (mesure ponctuelle, pas un flux permanent)
**Date :** 2026-08-08

## Contexte

[ADR-0014](./0014-identifiants-stables-telephone-reinitialisation.md) a introduit `resetMemberActivation`/`resetParentActivation`, un flux self-service qui supprime le compte Supabase Auth pour forcer un repassage par `/activer`. Cette même ADR **protège explicitement le compte super-admin** (`+2250707189702`) contre ce flux, pour éviter qu'un autre profil administrateur ne puisse le réinitialiser depuis l'interface.

Conséquence directe, déjà anticipée dans les « suites possibles » d'ADR-0014 (*« Flux mot de passe oublié sans suppression du compte auth »*, jamais implémenté) : le titulaire du compte super-admin n'a **aucun moyen self-service** de récupérer l'accès en cas de mot de passe oublié — ni via `/activer` (bloqué), ni via le bouton de réinitialisation (protégé).

C'est exactement la situation rencontrée : le mot de passe du compte super-admin était perdu, sans autre solution que d'agir directement en base.

## Décision

Réinitialisation du mot de passe via SQL direct sur `auth.users`, en utilisant `pgcrypto` (déjà activé sur le projet) pour reproduire exactement le hachage bcrypt attendu par GoTrue (Supabase Auth) :

```sql
update auth.users
set encrypted_password = crypt('<nouveau mot de passe>', gen_salt('bf')),
    updated_at = now()
where id = '<uuid du compte super-admin>';
```

Le mot de passe a été choisi et communiqué directement par le titulaire du compte (jamais généré ni stocké par l'agent IA). Testé et confirmé fonctionnel via connexion réelle (web et mobile).

## Conséquences

### Positives

- Accès restauré sans contourner la protection du compte super-admin ni modifier son statut protégé.
- Aucune donnée de session ni compte tiers affectés — action strictement scopée à un seul `auth.users.id`.

### Négatives / limites

- **Ce n'est pas un flux self-service** : nécessite un accès direct à la base (SQL Editor / service role), donc en pratique une intervention technique à chaque oubli.
- Contourne le mécanisme normal de GoTrue (pas d'e-mail de confirmation, pas d'invalidation des sessions existantes ailleurs) — acceptable en usage ponctuel, pas comme pratique récurrente.
- Le gap identifié dans ADR-0014 (« pas de flux mot de passe oublié sans suppression de compte ») reste entier pour tout autre profil non-super-admin bloqué de la même façon dans un scénario où la réinitialisation standard ne convient pas.

### Suites possibles

- Implémenter un vrai flux « mot de passe oublié » (OTP SMS ou lien e-mail) qui ne nécessite pas de suppression de compte, y compris pour le super-admin — reprend directement la suite déjà notée dans ADR-0014.
- Documenter une procédure d'urgence officielle (qui peut exécuter ce type de requête, dans quelles conditions) plutôt que de s'appuyer sur un accès SQL ad hoc.

## Références

- Étend [ADR-0014](./0014-identifiants-stables-telephone-reinitialisation.md) (limite explicitement identifiée, jamais traitée jusqu'ici).
- Projet Supabase : `rfmilqrkpairxyaluzni`, table `auth.users`.
