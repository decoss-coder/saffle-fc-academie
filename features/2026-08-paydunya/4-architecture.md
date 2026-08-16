# Architecture — Unifier les paiements sur PayDunya

Date : 2026-08-11 · Statut : validé — GO (révision 2)

Compléments d'acceptation IPN (sans nouvelle porte) portés au backlog :
- erreur technique de lookup ≠ absence → 502/503, jamais 404 ni 200 orphelin ;
- 200 orphelin uniquement après écriture durable de `payment_reconciliation_alerts`.

Entrées : cadrage, retour d'expérience Aviaschoolpay, faisabilité, parcours (GO).

## Approche retenue

PayDunya devient le **seul chemin de paiement en ligne actif**. Wave direct
reste dans le code, masqué derrière un flag lu **en base à l'exécution**
(`app_settings`), réactivable par un admin **sans redéploiement**.

Schéma **généralisé maintenant** (pré-lancement) : référence métier interne +
provider + token + URL + canal, aligné joueurs / comité. L'initiation crée
d'abord la ligne locale, puis la facture PayDunya (référence dans
`custom_data`), puis attache le jeton — modèle Aviaschoolpay, pour qu'un
timeout ou une facture « orpheline » ne fasse pas disparaître un encaissement.

Confirmation automatique via IPN par une **RPC système** distincte des RPC
humaines `confirm_*`, appelée uniquement depuis la route Next.js avec
`createAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`).

Invariants :
- comparer le montant **brut** (`invoice.total_amount`) au montant **de ce
  paiement** (`payments.amount` / équivalent comité), **pas** au total de la
  cotisation — les acomptes sont légitimes ;
- ne jamais faire confiance au body IPN sans re-vérif serveur quand un paiement local est en jeu ;
- idempotence par jeton fournisseur **et** rattachement par référence métier ;
- frais PayDunya absorbés par le club ;
- partial en ligne autorisé ; multi-pending légitime ;
- anti-trop-perçu : **refus** si confirmation ferait dépasser `amount_due` ;
- protection anti-abus IPN : rejet local (forme + lookup indexé) **avant** tout appel sortant — pas de rate-limit distribué inventé sans magasin.

## Décisions tranchées ici

| Sujet | Décision |
|---|---|
| Feature flag Wave | Table `app_settings`, clés `wave_direct_enabled` et `paydunya_enabled` (`true`/`false`). Absente ⇒ **off**. Lecture runtime web + mobile. Écriture admin uniquement. Cache serveur court + invalidation à l'écriture. Pendant le développement : `paydunya_enabled = false` jusqu'à la recette T13 ; `wave_direct_enabled = false`. |
| Référence métier | Colonne `client_reference text not null` (unique), générée **avant** l'appel PayDunya, passée dans `custom_data.reference` (+ `custom_data.kind` = `player` \| `committee`). |
| Ordre d'initiation | (1) insert local `pending` + `client_reference` ; (2) créer facture PayDunya ; (3) update `provider_token` + `checkout_url`. Si (2) timeout après succès côté PayDunya : la ligne existe → l'IPN rattache. |
| Résolution IPN | D'abord `client_reference` (custom_data), puis `provider_token`. |
| Facture orpheline | Pas de 404 muet : audit + alerte trésorier (voir IPN). |
| Confirmation système | RPC `confirm_*_from_provider`, `SECURITY DEFINER`, `GRANT … TO service_role` only. |
| Validateur auto | `validation_source = 'paydunya_ipn'`, `validated_by = null` ; reçu : « Confirmé automatiquement (PayDunya) ». Comité aligné (`validated_by` + `validation_source`). |
| Trop-perçu | **Refus** ; pending conservé ; audit `confirm_rejected_overpay`. |
| Notification IPN | Même effet que confirm manuelle, uniquement sur 1ʳᵉ transition. |
| UI flag Wave | Flag on → deux CTA ; flag off → PayDunya seul. |
| Rate limit distribué | **Non retenu** pour cette itération (pas de magasin partagé). Protection = rejet local avant outbound. |

## Feature flag Wave — conception

### Table `app_settings`

| Colonne | Type | Contrainte |
|---|---|---|
| `key` | `text` | PK |
| `value` | `text` | not null |
| `updated_at` | `timestamptz` | default now() |
| `updated_by` | `uuid` | FK `profiles`, nullable |

Clés :
- `wave_direct_enabled` → `'true'` \| `'false'` (secours Wave direct)
- `paydunya_enabled` → `'true'` \| `'false'` (CTA / initiation PayDunya)

Absente ⇒ **off** pour les deux. Seed de développement : les deux à `'false'`
(PayDunya activé seulement à la recette T13 ; Wave off par défaut).

Si PayDunya est en panne : passer `paydunya_enabled` à false **et**
`wave_direct_enabled` à true — sans redéploiement — pour retirer le CTA cassé
et proposer Wave.

### RLS

| Opération | Qui |
|---|---|
| `SELECT` | `authenticated` (lecture large : tout utilisateur connecté peut savoir si Wave est proposé) |
| `INSERT` / `UPDATE` / `DELETE` | rôles admin seulement (`admin` / `super-admin` via `get_my_role()` — aligner sur le vocabulaire réel des rôles du projet) |

Pas d'accès anon : les écrans de paiement sont derrière auth.

### Cache et invalidation

**Web (serveur)** : helper `getAppSetting(key)` avec cache mémoire de processus
(TTL ≈ 15–30 s) ou `unstable_cache` tagué `app_settings`. À l'écriture admin :
invalider le tag / vider le cache du helper. Effet : au pire quelques secondes
de latence, **sans redéploiement**.

**Mobile** : lecture directe Supabase `from('app_settings').select('value').eq('key', 'wave_direct_enabled').maybeSingle()` au chargement de l'écran paiement (et éventuellement au focus). Pas de `NEXT_PUBLIC_*`. Optionnel : garder en state React le temps de la session écran ; pull-to-refresh / refetch au `useFocusEffect` pour voir un basculement admin sans relancer l'app.

**UI admin** : toggle simple (page réglages finance ou super-admin) qui upsert la clé — hors parcours payeur, dans le backlog.

### Pourquoi pas une variable d'environnement Vercel

Documenté dans *Alternatives écartées* : une env Vercel ne s'applique qu'au
déploiement suivant ; `NEXT_PUBLIC_*` est figé au build. Cela **contredit**
l'exigence cadrage « réactivable sans redéploiement ».

## Contrat d'API

### Ordre d'initiation (web actions + pont mobile) — obligatoire

```
1. Générer client_reference (ex. pay-{kind}-{dueId}-{ulid})
2. RPC prepare_paydunya_payment → insert pending (method=paydunya, token null)
3. POST PayDunya checkout-invoice/create
     custom_data: { reference, kind, due_id, payment_id }
     total_amount: montant saisi (brut)
4a. Succès → RPC attach_paydunya_checkout(payment_id, token, url) → redirect
4b. Échec définitif fournisseur → marquer paiement failed/cancelled + message user
4c. Timeout / outcome unknown → laisser pending sans token ;
    message : « Vérification en cours » ;
    l'IPN ou une reprise ultérieure pourra rattacher le jeton via reference
```

Le payeur n'est redirigé vers PayDunya **que** si l'URL de checkout est
obtenue. En cas de timeout après création réelle chez PayDunya, une facture
payable peut exister : la ligne locale `pending` + `client_reference` permet
à l'IPN de rattacher dès qu'une notification arrive (après attach du token
lors d'une vérif, ou via `custom_data.reference` même si token pas encore
stocké — l'IPN fournit le token : on l'écrit alors).

### POST `/api/paydunya/ipn` — remplace le stub 503

Appelant : PayDunya (public). **Pas de rate-limit applicatif** (pas de magasin
partagé sur Fluid Compute). Protection anti-amplification :

1. Parser body (local).
2. Extraire `token` + `custom_data.reference` (et `kind` si présent).
3. Rejet **400** si token absent ou **forme invalide** (charset/longueur) — **aucun appel sortant**.
4. Lookup admin indexé, **dans cet ordre** :
   - par `client_reference` = reference custom_data ;
   - sinon par `provider_token` = token.
5. **Paiement trouvé** :
   - déjà `completed` → 200 idempotent ;
   - sinon → **un** `GET checkout-invoice/confirm/{token}` ;
   - timeout vérif → **502** (retry PayDunya) ;
   - `completed` → RPC système (montant brut, canal) ; si 1ʳᵉ confirm → notify ;
   - si token local encore null → l'attacher ;
   - overpay / mismatch → 422 + audit ;
   - `cancelled`/`failed` fournisseur → statut local failed/cancelled sans imputation.
6. **Aucun paiement local** (facture potentiellement orpheline) :
   - si la reference ne ressemble pas à nos préfixes **et** le token échoue le filtre de forme → **404** (abus) — toujours sans outbound ;
   - sinon : **un** confirm outbound ; si statut `completed`, écrire une ligne dans `payment_reconciliation_alerts` (token, reference, montant brut, payload résumé borné, `status = open`) + `payment_audit_logs` / log serveur ; **répondre 200** après journalisation pour que PayDunya cesse de réessayer tout en **ne confirmant aucun dû** automatiquement. Le trésorier voit l'alerte dans la file finance (« Encaissement non rattaché ») et rattache ou ignore manuellement.

Réponse 200 :
```json
{ "status": "ok" }
```

Erreurs : `400` forme ; `404` abus / non reconnu sans signal d'encaissement ; `422` métier ; `502` vérif indisponible ; `503` clés absentes.

**Vérification de rétrocompatibilité**
- [x] Endpoint déjà réservé
- [x] Aucun contrat mobile cassé

### POST `/api/mobile-paydunya-checkout` — nouveau

Auth Bearer (anon + token user), même pattern que Wave. Exécute **le même ordre
d'initiation** (prepare → create invoice → attach).

Requête :
```json
{
  "kind": "player" | "committee",
  "due_id": "uuid",
  "amount": 5000,
  "return_path": "parent-paiements"
}
```

Réponse 200 :
```json
{ "success": true, "checkoutUrl": "https://…" }
```

Erreurs : `401` ; `400` ; `502` `paydunya_unavailable` / `paydunya_unknown` (timeout : pending local créé, pas d'URL).

Deep links : `safflefc://{return_path}?paydunya=success|cancel`.

### Server actions web

- Initiation PayDunya : même ordre ; montant saisi (défaut = reste).
- Wave : uniquement si `getWaveDirectEnabled()` lit `true` en base.
- PayDunya : initiation / CTA seulement si `getPaydunyaEnabled()` lit `true`.
- `confirm_*` humaines : + garde overpay (comme la voie système).

Query retour : `?paydunya=success|cancel|error`.

### Lecture flag (contrat interne)

- Web serveur : `getPaydunyaEnabled()` / `getWaveDirectEnabled(): Promise<boolean>`
- Web admin : `setAppSetting(key, value)` (role check + invalidate cache)
- Mobile : select `app_settings` ; défaut `false` si aucune ligne
- CTA PayDunya seulement si `paydunya_enabled` ; CTA Wave seulement si `wave_direct_enabled`

## Modèle de données — delta

| Table | Changement | Nullable / défaut | Index |
|---|---|---|---|
| `app_settings` | **Nouvelle** table clé/valeur | — | PK `key` |
| `payment_method` enum | `+ paydunya` | — | — |
| `payments` | `client_reference text` | not null pour nouvelles lignes paydunya ; backfill wave possible nullable puis resserrer | **UNIQUE** |
| `payments` | `provider_token`, `checkout_url` (généraliser wave_*), `payment_channel`, `validation_source` | token/url/channel nullable jusqu'à attach ; source défaut `manual` | UNIQUE partiel `provider_token WHERE NOT NULL` |
| `committee_due_payments` | Même modèle + `validated_by`, `validation_source` | idem | UNIQUE `client_reference` ; UNIQUE partiel token |
| `payment_reconciliation_alerts` | **Nouvelle** : encaissements IPN non rattachés | `status` default `open` | index `status`, `created_at` |

### Transition colonnes Wave → provider-agnostique (reportée à T11)

Pendant T1–T10, `attach_*` **peut encore** miroir-écrire vers `wave_checkout_url`
/ `reference` / `external_reference` (et `wave_session_id` côté comité) pour ne
pas casser les lecteurs UI existants. C'est une dette **acceptée et bornée**.

**Fermeture obligatoire en T11** (critères d'acceptation backlog) :

1. Tous les lecteurs (web, mobile, KPI, historique, reçus) lisent `checkout_url`
   et `provider_token`.
2. Retirer les écritures de compatibilité Wave depuis `attach_*`.
3. Le chemin PayDunya n'alimente plus les colonnes Wave.

Sans T11, la généralisation du schéma resterait théorique.

RPC :
- `prepare_paydunya_payment` / `prepare_committee_paydunya_payment` — insert pending + `client_reference`, auth user.
- `attach_paydunya_checkout` / comité — set token + url (owner ou service_role) ;
  refuse `token_already_attached` si un jeton différent est déjà présent ;
  idempotent si le même jeton est renvoyé.
- `confirm_payment_from_provider` / comité — service_role only.
- `confirm_payment` / `confirm_committee_payment` — + garde overpay.

RLS payments : pas d'insert client libre de `completed` ; initiation via RPC.

## Migration

1. SQL : `app_settings`, colonnes paiement, `payment_reconciliation_alerts`, RPC, RLS, grants.
2. Code web : client PayDunya, ordre initiate, IPN, pont, UI montant, lecture flag, admin toggle, labels, notify IPN, file alertes.
3. Build mobile : pont, montant, deep link, lecture `app_settings`.
4. Recette sandbox + clients fictifs ; **puis** activer IPN PayDunya.
5. Clés live → étape 6.

Retour arrière :
- IPN → stub 503 + désactiver IPN marchand.
- Upsert `wave_direct_enabled = true` (secours immédiat, **sans** deploy).
- Notes `_down` dans la migration (enum PostgreSQL, drop tables alertes/settings si besoin). Pré-lancement : restore backup acceptable.

## Découpage du code

| Module | Responsabilité |
|---|---|
| `apps/web/src/lib/paydunya/client.ts` | create invoice, confirm token |
| `apps/web/src/lib/paydunya/amounts.ts` | normalisation XOF |
| `apps/web/src/lib/paydunya/initiate.ts` | **séquence** prepare → create → attach |
| `apps/web/src/lib/settings/app-settings.ts` | get/set + cache + invalidation |
| `apps/web/src/app/api/paydunya/ipn/route.ts` | IPN (référence → token → orphelin) |
| `apps/web/src/app/api/mobile-paydunya-checkout/route.ts` | pont mobile |
| File trésorier alertes | UI liste `payment_reconciliation_alerts` |
| Toggle admin Wave | écriture `app_settings` |
| `apps/mobile/lib/paydunya.ts` + settings read | pont + flag |
| Migration + ADR `0021` | schéma et décisions |

## Alternatives écartées

| Option | Pourquoi écartée |
|---|---|
| **Variable d'env Vercel / `NEXT_PUBLIC_*` pour le flag Wave** | Une env Vercel ne prend effet qu'au **déploiement suivant** (message explicite de la plateforme). `NEXT_PUBLIC_*` est **figé dans le bundle** au build. Cela ne satisfait pas l'exigence cadrage « réactivable sans redéploiement ». |
| Rate limit IP en mémoire de fonction | Pas de mémoire partagée entre invocations Fluid Compute — protection illusoire. |
| Introduire Vercel KV / Upstash uniquement pour ce rate limit | Coût et dépendance hors besoin immédiat ; le rejet local (forme + index) suffit pour cette itération. Réévaluable plus tard. |
| Lookup IPN uniquement par `provider_token` + 404 muet | Perte d'argent si facture créée sans ligne locale, ou ligne sans token après timeout. |
| Créer la facture PayDunya avant la ligne locale | Inverse de Aviaschoolpay ; orphelin insoluble côté métier. |
| Réutiliser `confirm_payment` en usurpant un admin | Validateur menteur ; rejeté en faisabilité. |
| Un seul pending par cotisation | Contredit le partial. |
| Accepter le trop-perçu | Refus + file staff plus sûr en pré-lancement. |
| Supprimer le code Wave | Contredit le cadrage. |

## Plan de vérification manuelle (aperçu)

Recette cadrage/parcours + : bascule flag Wave **sans** redeploy ; scénario timeout après create (ligne pending, IPN rattache) ; alerte orphelin visible trésorier ; notification IPN ; partial ; overpay refusé.

## ADR

ADR `0021` après validation : flag `app_settings`, ordre référence-first, voie système IPN, `validation_source`, refus overpay, alertes de réconciliation.
