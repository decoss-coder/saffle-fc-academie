# Conventions — SAFFLE FF Académie CI

Constaté dans le code au 2026-08-11. Ne contient que ce qui pourrait être tranché différemment.

## Langue

- Code, noms de variables, de composants et de fichiers : **anglais**
- Textes affichés à l'utilisateur : **français**
- Documentation (`README`, ADR, `docs/`) : **français**
- Messages de commit : **anglais**, à l'impératif — ex. `Fix session loss by moving login cookies to the browser client`

## Nommage

| Élément | Convention | Exemple observé |
|---|---|---|
| Fichiers de composants | kebab-case | `convocation-attendance-form.tsx` |
| Routes web | App Router, dossier par route | `src/app/dashboard/` |
| Routes mobile | routage par fichiers Expo | `app/(app)/`, `app/login.tsx` |
| Migrations | `AAAAMMJJHHMMSS_description_en_snake_case.sql` | `20260808000000_security_hardening.sql` |
| ADR | `NNNN-titre-en-francais-kebab.md` | `0018-durcissement-securite-supabase.md` |

## Commandes

```
Développement web     : npm run dev
Développement mobile  : npm run dev:mobile
Build web             : npm run build
Lint (web uniquement) : npm run lint
Vérification de types : npm run typecheck
```

## Tests — état réel

**Il n'existe aujourd'hui aucun test automatisé dans ce dépôt.** Aucun fichier de test, aucun runner configuré.

Conséquence pour toute fonctionnalité : le filet de sécurité est la vérification de types et la relecture. À l'étape 2 du pipeline, toute zone touchée doit être considérée comme non couverte, et le plan de vérification manuelle doit être explicite dans le backlog.

Si une fonctionnalité touche l'authentification, les RLS ou les paiements, poser la question d'introduire au moins un test sur cette zone — ce sont les trois endroits où une régression est à la fois probable et coûteuse.

**Il existe un précédent directement réutilisable.** `~/Desktop/TECFEE PRO/tecfee-coach` (Wahami) est un projet Next.js + Supabase du même auteur, doté de 210 fichiers de test (Vitest + Playwright) et de six garde-fous d'intégration continue, dont `ci:scan-secrets` et `ci:guard-client-actions`. Même famille technique, mêmes risques. Avant d'inventer une stratégie de tests ici, aller lire celle-là.

## Base de données

- Toute évolution passe par une migration versionnée dans `supabase/migrations/`, jamais par une modification manuelle dans le tableau de bord Supabase
- Les politiques RLS sont modifiées dans une migration, avec la justification en commentaire SQL
- Nouvelle colonne : nullable ou avec valeur par défaut, sinon la migration échoue sur les lignes existantes

## Interdits

- Modifier une dépendance native isolément sans vérifier l'alignement avec le SDK Expo — a déjà cassé le build Android
- Toucher aux cookies de session, au middleware ou aux gardes de route sans tester web **et** mobile
- Dupliquer de la logique entre `apps/web` et `apps/mobile` : elle va dans `packages/supabase`
