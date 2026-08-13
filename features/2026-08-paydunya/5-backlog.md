# Backlog — Unifier les paiements sur PayDunya

Date : 2026-08-11 · Statut : à valider

Entrées : artefacts 1–4 validés, [ADR-0021](../../docs/adr/0021-paiements-paydunya-ipn-flag-base.md).

## Prérequis transverses de recette

À traiter **avant** toute recette IPN bout-en-bout (pas une tâche de code) :

1. Configurer les **clients fictifs** et données internes fictives dans le
   tableau de bord PayDunya (mode test).
2. Déployer le traitement IPN réel.
3. **Seulement ensuite** activer l'IPN côté PayDunya.

Tant que (2) n'est pas en prod, l'endpoint reste sûr (503 stub ou 5xx).

**Aucun test automatisé n'existe dans le dépôt.** Chaque tâche porte un plan de
vérification manuelle explicite. Les « Tests » ci-dessous = checklist manuelle.

## Ordre d'exécution

Risque décroissant ; découpage **vertical** (chaque tâche livrable seule).

| # | Titre | Effort | Dépend de |
|---|---|---|---|
| T1 | Migrer le schéma paiements PayDunya + `app_settings` + alertes | 1–2 j | — |
| T2 | Implémenter le client PayDunya et la normalisation XOF | 0,5–1 j | — |
| T3 | Initier un paiement joueur web (prepare → create → attach) | 1–2 j | T1, T2 |
| T4 | Traiter l'IPN (référence, orphelin, 5xx lookup/alerte) | 1–2 j | T1, T2, T3 |
| T5 | Notifier le payeur après confirmation IPN | 0,5 j | T4 |
| T6 | Afficher montant partiel + retours succès/annulation (web joueur/parent) | 1 j | T3, T4, T9 |
| T7 | Couvrir les cotisations comité (init + IPN + notif) | 1 j | T3, T4, T5 |
| T8 | Brancher le pont mobile PayDunya + deep link | 1 j | T3, T4 |
| T9 | Lire/écrire les flags PayDunya et Wave en base (UI admin + CTA) | 0,5–1 j | T1 |
| T10 | Exposer la file d'alertes de réconciliation au trésorier | 0,5–1 j | T4 |
| T11 | Aligner labels, KPI, confidentialité et garde overpay humaine | 0,5–1 j | T1, T6 |
| T12 | Porter montant partiel, flag et retours sur mobile | 1 j | T8, T9 |
| T13 | Recette sandbox bout-en-bout (clients fictifs + IPN activé) | 1–2 j | T1–T12 |

## Tâches

### T1 — Migrer le schéma paiements PayDunya + `app_settings` + alertes

**Pourquoi** : socle sans lequel aucune initiation ni IPN n'est sûr ; window
pré-lancement pour généraliser le modèle.
**Fichiers concernés** : `supabase/migrations/YYYYMMDDHHMMSS_paydunya_payments.sql`
(et notes de rollback associées) ; éventuellement `packages/supabase` types.

**Critères d'acceptation**
- [ ] Enum / CHECK acceptent `paydunya` ; colonnes `client_reference`,
      `provider_token`, `checkout_url`, `payment_channel`, `validation_source`
      présentes sur joueurs et comité (alignées).
- [ ] Unicité sur `client_reference` ; unicité partielle sur `provider_token`.
- [ ] Table `app_settings` + RLS (lecture `authenticated`, écriture admin).
- [ ] Clés seedées `paydunya_enabled = false` et `wave_direct_enabled = false`
      (PayDunya reste off jusqu'à la recette T13 ; Wave off par défaut).
- [ ] Table `payment_reconciliation_alerts` créée.
- [ ] RPC `prepare_*` / `attach_*` / `confirm_*_from_provider` créées ;
      `confirm_*_from_provider` exécutable **uniquement** par `service_role`.
- [ ] RPC `confirm_payment` / `confirm_committee_payment` refusent le trop-perçu.
- [ ] `attach_paydunya_checkout` / `attach_committee_paydunya_checkout` :
      deux attach avec des jetons **différents** échouent (`token_already_attached`) ;
      deux attach avec le **même** jeton réussissent sans effet de bord (idempotents).
- [ ] **Chemin de retour arrière écrit** dans la migration (ou fichier voisin) :
      drop RPC/tables/colonnes ; pour l'enum PostgreSQL, procédure explicite
      (recréer le type / restore backup pré-lancement) — la difficulté de
      retirer une valeur d'enum est documentée, pas laissée implicite.

**Tests (manuel)** : appliquer la migration sur une base de dev ; vérifier grants
(`service_role` oui, `authenticated` non sur les RPC système) ; exécuter le
script de rollback documenté sur une copie ; constater les deux clés à `false` ;
double-attach même jeton / jetons différents.
**Dépend de** : —
**Feature flag** : `paydunya_enabled` et `wave_direct_enabled` (seed `false`).

---

### T2 — Implémenter le client PayDunya et la normalisation XOF

**Pourquoi** : isoler l'API tierce et l'invariant montant brut.
**Fichiers concernés** : `apps/web/src/lib/paydunya/client.ts`,
`apps/web/src/lib/paydunya/amounts.ts` ; `.env.example` (noms `PAYDUNYA_*`
placeholders).

**Critères d'acceptation**
- [ ] Création de facture sandbox avec `custom_data.reference` retourne token + URL
      (clés test déjà sur Vercel).
- [ ] `confirm(token)` renvoie statut + `total_amount`.
- [ ] Timeout / erreur réseau → outcome `unknown` (pas d'échec métier inventé).
- [ ] Normalisation XOF refuse `50000.01` et accepte `50000` / `"50000.00"`.
- [ ] `npm run ci:scan-secrets` OK (pas de secret réel commité).

**Tests (manuel)** : appeler create + confirm depuis un script / action de
dev ; cas timeout simulé (mauvaise URL ou délai).
**Dépend de** : —
**Feature flag** : sans objet.

---

### T3 — Initier un paiement joueur web (prepare → create → attach)

**Pourquoi** : premier parcours vertical payeur ; prouve l'ordre anti-orphelin.
**Fichiers concernés** : `apps/web/src/lib/paydunya/initiate.ts` ;
`apps/web/src/app/dashboard/paiements/actions.ts` ;
pages parent/player/staff cotisations (CTA minimal possible, montant fixe = reste
OK si T6 affine).

**Critères d'acceptation**
- [ ] Ordre observable en base : ligne `pending` + `client_reference` **avant**
      présence de `provider_token`.
- [ ] Redirect vers URL PayDunya sandbox avec montant = montant initié.
- [ ] Si create échoue définitivement : paiement local marqué failed/cancelled ;
      message utilisateur.
- [ ] Si timeout après create : ligne `pending` conserve `client_reference` ;
      pas de redirect ; message « Vérification en cours » (ou équivalent).
- [ ] Code Wave inchangé et toujours appelable (même si UI encore visible —
      masquage = T9).

**Tests (manuel)** : payer une cotisation test ; inspecter la ligne SQL aux
étapes ; couper le réseau après prepare pour simuler timeout.
**Dépend de** : T1, T2
**Feature flag** : sans objet pour l'initiation technique ; l'appelant (T3+)
doit aussi vérifier `paydunya_enabled` avant d'exposer le CTA. Wave reste
appelable (masquage UI = T9).

---

### T4 — Traiter l'IPN (référence, orphelin, 5xx lookup/alerte)

**Pourquoi** : bénéfice principal ; zone la plus risquée.
**Fichiers concernés** : `apps/web/src/app/api/paydunya/ipn/route.ts` ;
`apps/web/src/lib/paydunya/ipn.ts` ; `token.ts` ; `scripts/paydunya-ipn-replay.sh`.

**Critères d'acceptation**
- [ ] Résolution : `client_reference` puis `provider_token` ; re-vérif serveur
      avant confirmer.
- [ ] **Montant partiel :** comparer `invoice.total_amount` (brut) au montant
      **de ce paiement** (`payments.amount` / `committee_due_payments.amount`),
      **jamais** au total de la cotisation (`*_dues.amount_due`). Un acompte
      (ex. facture 10 000 pour un dû de 25 000) doit confirmer si
      `amount_paid + payment.amount ≤ amount_due`.
- [ ] Rejeu IPN : 200 idempotent, une seule imputation, **aucun** appel sortant
      si déjà `completed`.
- [ ] Trop-perçu : **422**, pas d'imputation ; audit ; pending conservé.
- [ ] Token absent ou forme invalide → **400**, aucun appel sortant.
- [ ] Jeton + référence inconnus **sans** préfixe métier (`pay-player-` /
      `pay-committee-` / `pay-comite-`) → **404**, aucun appel sortant.
- [ ] Vérification PayDunya en timeout / `unknown` → **502**.
- [ ] Facture `completed`, montant conforme → confirmation RPC système ;
      statut local mis à jour.
- [ ] **A — Lookup vs absence :** erreur technique du lookup → **502 ou 503**,
      **jamais** 404 ni 200, **aucune** alerte orphelin. En local :
      header `x-saffle-force-lookup-error: 1` si `PAYDUNYA_IPN_ALLOW_MOCK=true`.
- [ ] **B — Orphelin et 200 :** 200 uniquement après écriture durable dans
      `payment_reconciliation_alerts`. Si l'insertion échoue → **502**. En
      local : `x-saffle-force-alert-fail: 1` (+ mock confirm `completed`).
- [ ] Orphelin réussi : alerte `open` ; pas d'imputation auto sur une cotisation.
- [ ] L'IPN marchand PayDunya reste **désactivé** jusqu'à T13 (cette route
      traite les POST, mais ne doit pas recevoir de trafic fournisseur avant
      recette).
- [ ] **Verrou mock :** `mockAllowed()` exige la **conjonction**
      `PAYDUNYA_IPN_ALLOW_MOCK=true` **et** `NODE_ENV !== "production"` **et**
      `VERCEL_ENV !== "production"` **et** `PAYDUNYA_MODE !== "live"`. Si le
      flag est true hors de ces conditions : mock **refusé**, erreur journalisée
      à chaque appel IPN (pas de contournement silencieux).

**Vérification locale sans PayDunya** (dev only — verrou multi-conditions)

Les en-têtes suivants **contournent** la re-vérification serveur ou forcent des
chemins d'erreur. Ils n'existent que pour rejouer T4 sans sandbox. Ils sont
**inertes** dès qu'une seule condition du verrou manque (production Vercel,
`NODE_ENV=production`, ou `PAYDUNYA_MODE=live`).

| En-tête | Rôle |
|---|---|
| `x-saffle-mock-confirm` | Remplace `GET …/checkout-invoice/confirm/{token}` par un JSON fourni |
| `x-saffle-force-lookup-error` | Simule une erreur technique de lookup (CRITÈRE A → 503) |
| `x-saffle-force-alert-fail` | Simule l'échec d'insert `payment_reconciliation_alerts` (CRITÈRE B → 502) |
| `x-saffle-debug-outbound` (réponse) | `none` \| `confirm` — prouve si un confirm a été tenté |

**Pourquoi le verrou :** un `ALLOW_MOCK=true` seul en production permettrait à
quiconque de poster `x-saffle-mock-confirm: {"status":"completed",…}` sur l'URL
publique IPN et de confirmer des cotisations **sans payer**. Les variables
PayDunya de ce projet sont souvent provisionnées en portée « Production and
Preview » sur Vercel : le flag ne doit **jamais** suffire seul.

```bash
# .env.local — développement uniquement (jamais Vercel Production / never live)
PAYDUNYA_IPN_ALLOW_MOCK=true
PAYDUNYA_MODE=test

npm run dev
./scripts/paydunya-ipn-replay.sh
# Branches confirm / idempotent / overpay :
PAYMENT_TOKEN=… CLIENT_REF=… AMOUNT=10000 \
  OVERPAY_TOKEN=… OVERPAY_REF=… OVERPAY_AMOUNT=… \
  ./scripts/paydunya-ipn-replay.sh --with-db
```

| Branche | Attendu | Comment forcer |
|---|---|---|
| Token invalide / absent | 400, outbound=none | body sans token / `!!bad` |
| Inconnu hors préfixe | 404, outbound=none | token valide + `reference=other-…` |
| Déjà completed | 200, outbound=none | fixture completed + rejeu |
| Vérif timeout | 502, outbound=confirm | mock `outcome=unknown` + ref `pay-player-…` |
| Confirm OK (montant = **ce** paiement) | 200 | pending + mock `completed` + `total_amount=payments.amount` |
| Overpay | 422 | pending dont `amount_paid+amount>amount_due` |
| **A** lookup cassé | 503, outbound=none | `x-saffle-force-lookup-error: 1` |
| **B** alerte orphelin échoue | 502 | préfixe `pay-player-` inconnu + mock completed + `x-saffle-force-alert-fail: 1` |

Fixture SQL typique (service role / SQL editor) pour `--with-db` : créer un
`player_dues` ouvert, insert `payments` `pending` / `paydunya` avec
`client_reference`, `provider_token`, `amount` = acompte souhaité.

**Tests (manuel)** : script ci-dessus (obligatoire pour accepter T4) ; sandbox
réel reporté à T13.
**Dépend de** : T1, T2, T3
**Feature flag** : IPN PayDunya **marchand** désactivé jusqu'à T13 (ne pas
l'activer pour accepter T4).

---

### T5 — Notifier le payeur après confirmation IPN

**Pourquoi** : ne pas dégrader l'UX Wave (notif à la confirm manuelle).
**Fichiers concernés** : `apps/web/src/lib/notifications/system.ts` ;
`apps/web/src/lib/paydunya/ipn.ts` ;
migration `GRANT … create_player_notifications TO service_role`.

**Critères d'acceptation**
- [ ] 1ʳᵉ confirmation IPN → notification in-app (même table / même RPC
      `create_player_notifications`) aux parents + staff concernés, avec
      montant de l'acompte et reste s'il en reste (ou « Cotisation soldée »).
- [ ] Rejeu IPN (`already_confirmed`) → **pas** de seconde notification.
- [ ] Confirm manuelle (`notifyPlayerStakeholders` / cookie session) continue
      de notifier comme aujourd'hui.
- [ ] Échec de notification après confirm réussie : IPN répond quand même
      **200** (ne pas faire réessayer PayDunya) ; erreur journalisée serveur.

**Tests (manuel)** :
1. Appliquer la migration `20260813120000_notify_ipn_service_role.sql`.
2. Via mock local (`PAYDUNYA_IPN_ALLOW_MOCK` + verrou T4) : confirmer un
   pending joueur → une ligne dans `notifications` pour un guardian.
3. Rejouer le même IPN → pas de nouvelle ligne notif.
4. Confirm manuelle staff → notif inchangée (« confirmé par le trésorier »).

**Dépend de** : T4
**Feature flag** : sans objet.

---

### T6 — Afficher montant partiel + retours succès/annulation (web joueur/parent)

**Pourquoi** : parcours validé (partial + URL de retour).
**Fichiers concernés** : `parent/paiements`, `player/paiements`,
`joueurs/[id]/cotisations` ; banners `?paydunya=` ; textes parcours.

**Critères d'acceptation**
- [ ] Champ montant prérempli = reste ; validation ≥ 100 et ≤ reste (messages
      rédigés).
- [ ] Après IPN partial : badge Partiel + nouveau reste sur liste, historique,
      retour, notification.
- [ ] Retour succès / annulation / erreur : messages du parcours.
- [ ] Info banner : « Le club ne facture aucun frais supplémentaire. »
- [ ] CTA PayDunya affiché **uniquement** si `paydunya_enabled` est actif
      (sinon pas de bouton / message d'indisponibilité selon UX).

**Tests (manuel)** : acompte puis solde ; annulation checkout ; montants invalides ;
avec `paydunya_enabled=false`, le CTA PayDunya est absent.
**Dépend de** : T3, T4, T9
**Feature flag** : `paydunya_enabled` (lecture runtime).

---

### T7 — Couvrir les cotisations comité (init + IPN + notif)

**Pourquoi** : même invariant, second domaine de tables.
**Fichiers concernés** : `comite/actions.ts`, `mes-cotisations`, IPN (branche
`kind=committee`), notif `notifyUser`.

**Critères d'acceptation**
- [ ] Même séquence prepare/create/attach pour le comité.
- [ ] IPN confirme une cotisation comité et notifie le membre lié.
- [ ] Critères A/B de T4 restent vrais pour le lookup comité.

**Tests (manuel)** : paiement comité sandbox + IPN + notif.
**Dépend de** : T3, T4, T5
**Feature flag** : sans objet.

---

### T8 — Brancher le pont mobile PayDunya + deep link

**Pourquoi** : parité ADR-0020 sans embarquer les secrets.
**Fichiers concernés** : `apps/web/src/app/api/mobile-paydunya-checkout/route.ts` ;
`apps/mobile/lib/paydunya.ts` ; écrans paiement (CTA basique).

**Critères d'acceptation**
- [ ] Bearer auth ; même ordre d'initiation que le web.
- [ ] Ouverture checkout ; retour `safflefc://…?paydunya=success|cancel`.
- [ ] `/api/mobile-wave-checkout` inchangé.

**Tests (manuel)** : build/dev client ; deep link sur simulateur ou device
(noter qu'un build EAS peut être requis pour valider hors Expo Go selon config).
**Dépend de** : T3, T4
**Feature flag** : sans objet.

---

### T9 — Lire/écrire les flags PayDunya et Wave en base (UI admin + CTA)

**Pourquoi** : exigence « réactivable sans redéploiement » pour Wave **et**
pour retirer PayDunya en incident (sinon le CTA mène vers un service en panne).
**Fichiers concernés** : `apps/web/src/lib/settings/app-settings.ts` ; toggles
admin ; conditionnement CTA web (et lecture mobile si déjà possible).

**Critères d'acceptation**
- [ ] Clé absente ⇒ flag off (`paydunya_enabled` et `wave_direct_enabled`).
- [ ] Admin bascule chaque clé à `true`/`false` ⇒ CTA correspondant apparaît /
      disparaît **sans** redéploiement web (après invalidation cache / TTL court).
- [ ] En incident : `paydunya_enabled=false` + `wave_direct_enabled=true` retire
      PayDunya et propose Wave, sans redeploy.
- [ ] Code Wave non commenté / non supprimé.

**Tests (manuel)** : basculer les deux toggles ; recharger page payeur ; vérifier
absence de variables d'env figées pour ces flags.
**Dépend de** : T1
**Feature flag** : `paydunya_enabled`, `wave_direct_enabled`.

---

### T10 — Exposer la file d'alertes de réconciliation au trésorier

**Pourquoi** : rendre actionnable le cas orphelin (sinon l'alerte est invisible).
**Fichiers concernés** : page/onglet sous `/dashboard/paiements` ;
lecture `payment_reconciliation_alerts`.

**Critères d'acceptation**
- [ ] Trésorier/admin voit les alertes `open` (référence, token tronqué, montant,
      date).
- [ ] Peut marquer une alerte comme traitée / ignorée (statut).
- [ ] Aucune imputation automatique depuis cet écran dans cette tâche (arbitrage
      manuel hors scope ou ticket suivi).

**Tests (manuel)** : créer une alerte via scénario orphelin T4 ; la voir et la
clôturer.
**Dépend de** : T4
**Feature flag** : sans objet.

---

### T11 — Aligner labels, KPI, confidentialité, overpay et fermer la dette Wave

**Pourquoi** : éviter files staff et textes encore « Wave only » ; solder la
dette asymétrique laissée en transition par `attach` (écritures vers
`wave_checkout_url` / `reference` / `external_reference`).
**Fichiers concernés** : `lib/payments/constants.ts` ; mobile miroir ;
`snapshot.ts` / `alerts.ts` ; UI historique/reçus ; `attach_*` RPC ;
`confidentialite/page.tsx`.

**Critères d'acceptation**
- [ ] Labels `paydunya` + canal ; plus de « En attente Wave » comme libellé
      générique pending.
- [ ] KPI / onglets staff comptent PayDunya (+ Wave si flag).
- [ ] Confirm manuelle d'un 2ᵉ pending qui ferait dépasser le dû : refus visible.
- [ ] Page confidentialité mentionne PayDunya comme prestataire.
- [ ] Tous les lecteurs (web, mobile, KPI, historique, reçus) lisent
      `checkout_url` et `provider_token` (plus `wave_checkout_url` /
      `reference` / `external_reference` pour le chemin PayDunya).
- [ ] Les écritures de compatibilité vers `wave_checkout_url` / `reference` /
      `external_reference` (et `wave_session_id` comité) sont **retirées** de
      `attach_paydunya_checkout` / `attach_committee_paydunya_checkout`.
- [ ] Les colonnes Wave ne sont plus alimentées par le chemin PayDunya.
- [ ] Aucun module sous `lib/paydunya/*` n'importe `lib/wave/*` (dépendance
      inverse interdite ; URLs via `lib/urls`).

**Tests (manuel)** : parcours staff file pending ; overpay manuel ; relecture
confidentialité ; paiement PayDunya → colonnes Wave restantes inchangées /
nulles ; UI affiche checkout via `checkout_url` ; `rg "lib/wave" apps/web/src/lib/paydunya` vide.
**Dépend de** : T1, T6
**Feature flag** : sans objet.

---

### T12 — Porter montant partiel, flag et retours sur mobile

**Pourquoi** : parité parcours mobile.
**Fichiers concernés** : `parent-paiements.tsx`, `player-paiements.tsx`,
`comite-cotisations.tsx` ; lecture `app_settings`.

**Critères d'acceptation**
- [ ] Champ montant + validations ; banners deep link `paydunya=`.
- [ ] Flags lus à l'exécution : CTA PayDunya seulement si `paydunya_enabled` ;
      CTA Wave seulement si `wave_direct_enabled` (refetch au focus).
- [ ] Build de recette documenté (EAS / store interne si deep link hors
      simulateur).

**Tests (manuel)** : acompte mobile ; bascule des deux flags sans rebuild natif ;
retour deep link.
**Dépend de** : T8, T9
**Feature flag** : `paydunya_enabled`, `wave_direct_enabled`.

---

### T13 — Recette sandbox bout-en-bout (clients fictifs + IPN activé)

**Pourquoi** : critères de succès cadrage ; séquencement imposé.
**Fichiers concernés** : aucun code (checklist exécutée) ; éventuellement notes
dans `6-livraison.md` plus tard.

**Critères d'acceptation**
- [ ] Clients fictifs PayDunya configurés.
- [ ] Traitement IPN déployé **puis** IPN activé côté marchand.
- [ ] Activer `paydunya_enabled` pour la recette (était `false` en dev).
- [ ] Cotisation joueur + comité : confirm auto + notification.
- [ ] Partial + solde ; overpay refusé.
- [ ] **Sans redéploiement :** `paydunya_enabled=false` → le CTA PayDunya
      disparaît ; `wave_direct_enabled=true` → le CTA Wave apparaît.
- [ ] Scénarios A et B de T4 rejoués sur l'environnement déployé.
- [ ] Observation frais opérateur au 1er paiement fictif (ajustement texte si
      besoin).
- [ ] **Mock IPN inerte en production :** sur l'environnement de production
      (et dès que `PAYDUNYA_MODE=live` ou `VERCEL_ENV=production`), l'envoi de
      `x-saffle-mock-confirm` / `x-saffle-force-*` sur `/api/paydunya/ipn` est
      **sans effet** ; le traitement suit le chemin normal de re-vérification
      serveur PayDunya. Même si `PAYDUNYA_IPN_ALLOW_MOCK=true` était
      accidentellement présent sur Vercel, les mocks restent refusés et une
      erreur est journalisée. Vérifier : POST avec mock completed sur un
      pending réel → soit échec de vérif réelle / 502, **jamais** confirmation
      basée sur le header seul. `PAYDUNYA_IPN_ALLOW_MOCK` ne doit **pas** être
      défini sur Vercel Production.
- [ ] `npm run ci:scan-secrets` avant commit de config.

**Tests (manuel)** : checklist complète ci-dessus.
**Dépend de** : T1–T12
**Feature flag** : sans objet.

---

## Definition of Done

Applicable à chaque tâche.

- [ ] Les critères d'acceptation sont vérifiés (checklist manuelle de la tâche)
- [ ] Les cas d'erreur du parcours client concernés sont gérés
- [ ] Aucun contrat d'API existant modifié ni supprimé (Wave / pont Wave
      conservés)
- [ ] Le code suit `contexte/conventions.md`
- [ ] Rien n'est laissé « à finir plus tard » sans ticket
- [ ] Si la tâche touche la config / secrets : `npm run ci:scan-secrets` OK
- [ ] Toute migration livrée avec **chemin de retour arrière écrit**
