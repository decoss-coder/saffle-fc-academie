# ADR-0021 — Paiements unifiés sur PayDunya (IPN, référence métier, flag en base)

**Statut :** Accepté  
**Date :** 2026-08-11

## Contexte

Le chemin de paiement en ligne reposait uniquement sur Wave (lien marchand
statique ou API Checkout), avec confirmation **manuelle** par le trésorier
([ADR-0020](./0020-ecrans-mobile-complets-pont-wave.md)). Wave CI est activé
dans le compte marchand PayDunya du club : unifier les encaissements sur
PayDunya apporte la couverture multi-moyens (Orange Money, MTN, Moov, Wave,
Djamo) et la confirmation automatique via IPN.

Les RPC existantes `confirm_payment` / `confirm_committee_payment` exigent un
rôle humain (`admin` / `treasurer` / `president`) et écrivent `validated_by =
auth.uid()`. Un IPN sans session utilisateur ne peut pas les appeler.

Le cadrage exige aussi que le chemin Wave direct reste intact mais masqué, et
soit **réactivable sans redéploiement** en cas d'indisponibilité PayDunya.

Pipeline produit : `features/2026-08-paydunya/` (cadrage → architecture validée).

## Décision

### 1. Voie système de confirmation

- Nouvelles RPC `confirm_payment_from_provider` et
  `confirm_committee_payment_from_provider`, `SECURITY DEFINER`.
- `GRANT EXECUTE` **uniquement** à `service_role` (pas `authenticated`).
- L'IPN Next.js (`/api/paydunya/ipn`) utilise `createAdminClient()`
  (`SUPABASE_SERVICE_ROLE_KEY`).
- Les RPC humaines `confirm_*` restent le filet staff ; elles gagnent la même
  garde anti-trop-perçu que la voie système.

### 2. `validation_source`

- Colonne `validation_source text not null default 'manual'`
  (`manual` | `paydunya_ipn`) sur `payments` et `committee_due_payments`.
- Confirmation IPN : `validated_by = null`, `validation_source = 'paydunya_ipn'`.
- Affichage reçu : « Confirmé automatiquement (PayDunya) » — jamais un
  validateur humain inventé.

### 3. Refus du trop-perçu

- Le paiement partiel en ligne est autorisé ; plusieurs `pending` sur une même
  cotisation sont légitimes.
- À la confirmation (système ou humaine), si
  `amount_paid + payment.amount > amount_due` après `FOR UPDATE` : **refus**,
  pas d'imputation, audit `confirm_rejected_overpay`, paiement laissé `pending`
  pour arbitrage trésorier.
- Deux acomptes qui soldent ensemble sans dépasser le dû → `paid` normalement.

### 4. Schéma provider-agnostique

En pré-lancement (changements cassants encore gratuits) :

- enum / CHECK : valeur `paydunya` ;
- `client_reference` (unique), `provider_token` (unique partiel), `checkout_url`,
  `payment_channel` (nullable) — alignés joueurs et comité ;
- généralisation des colonnes `wave_*` asymétriques.

### 5. Séquence prepare / create / attach + référence métier

Ordre imposé (modèle Aviaschoolpay / `custom_data.reference`) :

1. Générer `client_reference` ; insert local `pending` (**prepare**).
2. Créer la facture PayDunya avec `custom_data.reference` (+ `kind`, ids).
3. Enregistrer jeton + URL (**attach**).

Résolution IPN : **référence métier d'abord**, puis `provider_token`.  
Facture orpheline : pas de 404 muet — alerte `payment_reconciliation_alerts` +
acquittement seulement après écriture durable (détail d'implémentation dans le
backlog).  
Erreur technique de lookup ≠ absence : réponse 5xx, pas chemin orphelin.

Comparaison de montant : toujours le **brut** (`invoice.total_amount`), jamais
le net crédité (frais PayDunya absorbés par le club).

### 6. Flags PayDunya et Wave en base, pas en variable d'environnement

- Table `app_settings`, clés `paydunya_enabled` et `wave_direct_enabled`
  (`true` / `false`).
- Absente ⇒ **off**. Seed de développement : les deux à `false` ; PayDunya
  activé à la recette.
- `SELECT` : `authenticated` ; écriture : admin seulement.
- Cache serveur court + invalidation à l'écriture ; mobile lit Supabase à
  l'exécution.
- En incident : désactiver PayDunya **et** activer Wave direct sans redeploy.

**Pourquoi la variable d'environnement Vercel a été écartée :** une env Vercel
ne prend effet qu'au **déploiement suivant** (comportement plateforme explicite).
`NEXT_PUBLIC_*` est de surcroît **figé dans le bundle** au build. Cela ne
satisfait pas l'exigence « réactivable sans redéploiement ».

Le code Wave (`lib/wave`, pont `/api/mobile-wave-checkout`, RPC Wave) n'est ni
commenté ni supprimé.

### 7. Notifications

Une confirmation IPN (première transition seulement) émet la même notification
in-app que la confirmation manuelle.

### 8. En-têtes de rejeu IPN (dev only) — pas une API publique

Pour accepter T4 sans dépendre du sandbox PayDunya, la route IPN reconnaît des
en-têtes de test documentés dans `features/2026-08-paydunya/5-backlog.md` (T4)
et exercés par `scripts/paydunya-ipn-replay.sh` :

| En-tête | Effet |
|---|---|
| `x-saffle-mock-confirm` | Court-circuite `confirm/{token}` avec un JSON fourni |
| `x-saffle-force-lookup-error` | Force une erreur de lookup local (CRITÈRE A) |
| `x-saffle-force-alert-fail` | Force l'échec d'écriture d'alerte orphelin (CRITÈRE B) |

Ces en-têtes sont une **porte dérobée de confirmation** s'ils sont actifs en
production : un client pourrait confirmer une cotisation sans payer.

**Verrou obligatoire (conjonction — aucune condition ne suffit seule) :**

1. `PAYDUNYA_IPN_ALLOW_MOCK === "true"`
2. `NODE_ENV !== "production"`
3. `VERCEL_ENV !== "production"`
4. `PAYDUNYA_MODE !== "live"`

Si le flag est true alors que l'environnement est production ou le mode live :
les mocks restent **refusés** et une **erreur est journalisée à chaque appel
IPN** (pas de silence). Ne jamais provisionner `PAYDUNYA_IPN_ALLOW_MOCK` sur
Vercel Production (y compris en portée « Production and Preview »).

## Conséquences

### Positives

- Confirmation automatique sans usurper un rôle humain.
- Traçabilité honnête sur les reçus (`validation_source`).
- Secours Wave immédiat via upsert `app_settings`, sans redeploy.
- Réduction du risque de perte d'encaissement (référence avant facture ;
  orphelin journalisé ; 5xx si doute).
- Rejeu IPN local sans sandbox, sans exposer une porte de confirmation en prod.

### Négatives / limites

- Complexité RPC / RLS / route IPN plus élevée que le flux Wave manuel.
- Pas de rate-limit distribué : protection = rejet local avant appel sortant.
- File manuelle pour alertes de réconciliation et trop-perçus refusés.
- Enum PostgreSQL : retirer `paydunya` au rollback reste délicat — chemin de
  retour arrière à écrire dans la migration.
- Les en-têtes de mock existent dans le code : leur verrou multi-conditions et
  la recette T13 doivent rester vérifiés à chaque livraison.

### Suites possibles

- Magasin de rate-limit (KV / Upstash) si abus réel constaté.
- Clés PayDunya live (étape livraison).
- Filet cron « pending trop long » (précédent Aviaschoolpay).

## Références

- `features/2026-08-paydunya/` (1-cadrage … 5-backlog)
- `features/2026-08-paydunya/0-retour-experience-aviaschoolpay.md`
- [ADR-0020](./0020-ecrans-mobile-complets-pont-wave.md)
- Route IPN : `apps/web/src/app/api/paydunya/ipn/route.ts`
- Handler + verrou mock : `apps/web/src/lib/paydunya/ipn.ts`
- Script de rejeu : `scripts/paydunya-ipn-replay.sh`