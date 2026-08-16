# Retour d'expérience — PayDunya depuis Aviaschoolpay

Date : 2026-08-11 · Projet source : `~/Desktop/Aviaschoolpay`

## Registre de transposition

Aviaschoolpay = **Laravel**. saffle-fc-academie = **Next.js + Supabase, sans backend applicatif**.

| Registre | Se transpose ? |
|---|---|
| Pièges déjà payés | **oui — priorité** |
| Décisions de conception | **oui** |
| Démarches externes (compte marchand, IPN) | **oui** |
| Code PHP / routes Laravel | **non** — à réécrire en routes Next.js + RPC / RLS Supabase |

Ne pas copier de fichiers. Extraire les invariants et les réimplémenter.

## Contexte source

Aviaschoolpay a une intégration PayDunya mature (création de facture, callback IPN,
re-vérification serveur, confirmation idempotente, surveillance des paiements
en attente, tests d'intégrité financière). Référencé dans
`~/dev-process/projets.md` (thèmes : PayDunya / Wave / IPN / idempotence).

Fichiers lus (lecture seule) :

| Rôle | Chemin |
|---|---|
| Client API | `app/Services/PayDunyaService.php` |
| Callback IPN | `app/Http/Controllers/Api/PaiementController.php` (`callbackPayDunya`) |
| Confirmation unique | `app/Services/Finance/PaiementConfirmationService.php` |
| Normalisation montants XOF | `app/Services/Finance/MontantProvider.php` |
| Config / noms de variables | `config/services.php` → clé `paydunya` |
| Filet de surveillance | `app/Console/Commands/PaymentsMonitorPendingCommand.php` |
| Tests de non-régression | `tests/Feature/Finance/Lot1IntegriteFinanciereTest.php` |
| Route | `routes/api_v1.php` → `POST paiements/callback/paydunya` |

## Ce qui a été observé

### 1. Création de facture

`PayDunyaService::creerFacture` poste vers
`{sandbox|live}/checkout-invoice/create` avec :

- `invoice.total_amount` = montant que le payeur doit régler (entier)
- `custom_data.reference` = référence métier interne
- `actions.callback_url` = URL IPN
- en-têtes : `PAYDUNYA-MASTER-KEY`, `PRIVATE-KEY`, `PUBLIC-KEY`, `TOKEN`
- mode test / live via `PAYDUNYA_MODE` (mêmes noms de variables que déjà
  provisionnés sur Vercel pour Saffle)

Succès uniquement si `response_code === '00'`. Retourne `token` + URL de
checkout.

**Piège réseau déjà payé :** un timeout / `ConnectionException` retourne
`outcome: 'unknown'` — le paiement **ne doit pas** être marqué échoué métier.
Le fournisseur peut avoir créé la facture malgré la coupure.

### 2. IPN : ne jamais faire confiance au corps de la requête

Dans `callbackPayDunya` :

1. (Optionnel) secret `PAYDUNYA_CALLBACK_SECRET` via header — durcissement Lot 4
2. Extraire le `token` de facture
3. Retrouver le paiement local par `paydunya_token`
4. Idempotence courte : si déjà `confirme` → 200 sans réécriture
5. **Re-vérifier** via `GET /checkout-invoice/confirm/{token}` — seule cette
   réponse fait foi
6. Si vérification indisponible (`unknown` / erreur réseau) → **502** pour que
   PayDunya réessaie ; **ne pas** confirmer ni marquer échoué
7. Si `status === completed` → confirmer via le service unique
8. Si `cancelled` / `failed` explicite → marquer échoué ; sinon laisser en attente

Aligné avec le stub Saffle actuel (`apps/web/src/app/api/paydunya/ipn/route.ts`)
qui répond déjà 503 pour forcer les retries tant que le traitement n'existe pas.

### 3. Montant BRUT vs net crédité — point critique pour Saffle

Aviaschoolpay compare le montant annoncé par PayDunya
(`invoice.total_amount` après `verifierFacture`) au `paiement.montant` stocké
localement (`PaiementConfirmationService`, lignes 60–67).

`invoice.total_amount` est le **montant brut de la facture** (ce que le payeur
a réglé), **pas** le net crédité sur le compte marchand après commission.

Conséquence pour Saffle (décision cadrage : le club absorbe les frais) :

- Créer la facture avec `total_amount` = montant dû exact
- À la confirmation IPN, comparer au montant BRUT demandé / `total_amount`
- **Ne jamais** comparer au solde net reçu sur le compte PayDunya, sinon aucune
  cotisation ne se soldera

Aucun code Aviaschoolpay ne lit un champ « fees » / « net » pour décider du
solde métier. À reproduire tel quel comme invariant.

### 4. Normalisation XOF stricte

`MontantProvider::normaliserXof` refuse les montants ambigus
(`50000.01`, espaces, suffixes). Accepte `50000`, `"50000"`, `"50000.00"`.
Un `total_amount` absent ou illisible → refus de confirmation (422), paiement
reste en attente. Testé dans `Lot1IntegriteFinanciereTest`.

### 5. Idempotence et unicité fournisseur

- Rejeu IPN sur paiement déjà confirmé : succès no-op
- Verrou pessimiste + transaction à la confirmation
- Une même `(payment_provider, provider_reference)` ne peut confirmer qu'un
  seul paiement (contrôle applicatif + index unique)
- Imputation d'échéance **après** l'update réussi, une seule fois

### 6. Filet si l'IPN n'arrive jamais

`payments:monitor-pending` liste en lecture seule les paiements `en_attente`
trop longs (mobile money, chèque, virement, résultat inconnu). Utile comme
modèle de filet ; Saffle n'a pas encore d'équivalent cron — à prévoir au moins
manuel (confirmation trésorier déjà existante) + éventuellement job plus tard.

### 7. Wave dans Aviaschoolpay ≠ Wave dans Saffle

Aviaschoolpay conserve aussi des flux Wave **directs** (lien marchand école,
préinscription) **en parallèle** de PayDunya. Ce n'est pas le modèle cible
Saffle : ici PayDunya est l'unique chemin en ligne actif, Wave CI transitant
*via* PayDunya ; le Wave direct Saffle (ADR-0020) reste sous feature flag
d'urgence uniquement.

## Ce qu'on reprend tel quel

1. **Invariant frais / montant** : confirmation sur le brut (`total_amount`),
   jamais sur le net marchand
2. **Séquence IPN** : token → lookup local → re-vérif serveur → confirmer ou 5xx
   pour retry → jamais confirmer sur le payload non authentifié
3. **Timeout création facture = résultat inconnu**, pas échec définitif
4. **Idempotence** des notifications (réponse OK + aucune double imputation)
5. **Noms des variables d'environnement** déjà alignés (`PAYDUNYA_*`)
6. **Endpoints API** : `checkout-invoice/create` et `checkout-invoice/confirm/{token}`
7. **Confirmation manuelle** conservée comme filet (Aviaschoolpay a
   `ConfirmationManuelleService` ; Saffle a déjà `confirm_payment` / confirm comité)

## Ce qui doit être repensé, et pourquoi

1. **Pas de backend Laravel** : l'IPN doit vivre en route Next.js
   (`/api/paydunya/ipn`). Pour écrire en base malgré l'absence de session
   utilisateur, il faudra un client service_role **strictement** limité à cette
   route, ou une RPC `SECURITY DEFINER` — sujet central de l'étape 4 (RLS =
   sécurité du produit).
2. **Schéma actuel Saffle** : enum / CHECK `payment_method` sans `paydunya` ;
   colonnes nommées `wave_session_id` / `wave_checkout_url` dans les RPC
   (`initiate_wave_payment`). Il faut étendre le modèle (ou généraliser
   provider + token + URL) sans casser le chemin Wave flagué.
3. **Deux tables de paiements** (joueurs `payments` + comité
   `committee_due_payments`) vs une table `paiements` unique chez Aviaschoolpay :
   l'IPN doit résoudre le bon domaine (custom_data / préfixe de référence).
4. **Pont mobile** : aujourd'hui `/api/mobile-wave-checkout` (ADR-0020). Il
   faudra un pont PayDunya équivalent (secrets jamais dans le client Expo),
   tout en gardant le pont Wave derrière le flag.
5. **Feature flag Wave** : inexistant aujourd'hui dans Saffle — à inventer
   (variable Vercel ou config), sans toucher à la capacité de réactivation
   sans redéploiement (donc plutôt env / Remote Config que build-time).
6. **Secret callback optionnel** (`PAYDUNYA_CALLBACK_SECRET`) : utile à
   évaluer ; PayDunya documente surtout l'IPN par POST — la vraie protection
   reste la re-vérification par token.
7. **Code PHP / tests PHPUnit** : non portables. Reprendre les *cas* des tests
   Lot 1 (montant différent, token inconnu, vérif down → 502, rejeu idempotent)
   comme checklist de recette manuelle (aucun test auto dans Saffle).

## Impacts pour la faisabilité (aperçu)

- Effort principal : IPN + modèle de données provider-agnostique + bascule UX
  web/mobile + flag Wave
- Risque majeur : confirmation qui comparerait au net → cotisations jamais soldées
- Risque majeur : IPN qui fait confiance au body → confirmations frauduleuses
- Fenêtre pré-lancement : migrations de schéma encore « gratuites » (produit.md)
