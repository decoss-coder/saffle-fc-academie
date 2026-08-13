# Livraison — PayDunya (T13 + builds mobile)

Date : 2026-08-13 · Branche : `feature/paiement-paydunya`

## Ce qui est livré dans le code (T5–T12)

| Tâche | Contenu |
|---|---|
| T5 | Notif IPN joueur via `service_role` + `lib/notifications/system.ts` |
| T6 | Champ montant partiel web + banners + flags CTA |
| T7 | Initiation comité PayDunya + notif IPN membre |
| T8 | `/api/mobile-paydunya-checkout` + `apps/mobile/lib/paydunya.ts` |
| T9 | Admin `/dashboard/admin/paiements` (toggles) |
| T10 | File alertes orphelins dans onglet « En ligne » |
| T11 | Labels, KPI, confidentialité, attach sans miroir Wave |
| T12 | Mobile parent : montant, flags, deep links `paydunya=` |

## Migrations à appliquer (Supabase SQL Editor), dans l’ordre

1. Déjà faites si T1/T5 OK : `2026081112*` + `20260813120000_notify_ipn_service_role`
2. **Nouvelle** : `20260813130000_paydunya_attach_no_wave_mirror.sql`

## Builds de recette mobile (point 2)

Prérequis : compte Expo (`eas`), Apple Developer (iOS), Play Console (Android).

```bash
cd apps/mobile
# APK interne (preview)
npx eas build --platform android --profile preview
# iOS TestFlight (production profile ou preview selon eas.json)
npx eas build --platform ios --profile production
```

Après build iOS : soumettre à TestFlight via `eas submit` ou App Store Connect.
Deep links `safflefc://` nécessitent un **dev client / build EAS** (pas Expo Go seul).

Variables mobile : `EXPO_PUBLIC_SUPABASE_*`, `EXPO_PUBLIC_APP_URL` (URL Vercel du web).

## Checklist T13 (recette sandbox — manuelle)

**Ne pas activer l’IPN marchand avant** que le code IPN soit déployé sur Vercel.

1. Clients fictifs PayDunya configurés (tableau de bord marchand, mode test).
2. Déployer la branche sur Vercel (Preview ou Production).
3. Appliquer les migrations manquantes sur le projet Supabase de prod/recette.
4. Admin web → `/dashboard/admin/paiements` → activer `paydunya_enabled`.
5. Cotisation joueur web : acompte + solde ; IPN confirme + notification.
6. Cotisation comité : idem.
7. Overpay refusé (422 / message).
8. Sans redeploy : désactiver PayDunya + activer Wave → CTA bascule.
9. Scénarios A/B T4 (mock **uniquement en local** ; en prod mock inerte).
10. **Ne jamais** définir `PAYDUNYA_IPN_ALLOW_MOCK` sur Vercel Production.
11. Activer l’IPN côté PayDunya **seulement maintenant**.
12. `npm run ci:scan-secrets` avant commit de config.

## Limites assumées

- Écrans mobile `player-paiements` / `comite-cotisations` : brancher sur le même
  pattern que `parent-paiements` si besoin d’une parité totale immédiate.
- T13 n’est **pas** automatisable ici (actions marchand PayDunya + TestFlight
  Apple / Play).
