# Faisabilité — Unifier les paiements sur PayDunya

Date : 2026-08-11 · Mode : existant (pré-lancement) · Statut : validé — GO

Entrées : `1-cadrage.md` (GO), `0-retour-experience-aviaschoolpay.md`.

## Contexte pré-lancement

Aucun utilisateur installé (`contexte/produit.md`). Les changements de schéma
cassants sont encore gratuits. **Recommandation inversée :** généraliser
maintenant le modèle de paiement (provider + token + URL + canal) plutôt que
de greffer `paydunya` en parallèle des colonnes `wave_*` asymétriques — ce
coût devient irréversible au lancement.

## Impact sur l'existant

| Zone | Fichiers | Nature du changement | Testé aujourd'hui |
|---|---|---|---|
| Enum / CHECK `payment_method` | `supabase/migrations/20250629210000_initial_schema.sql` (`payment_method` enum) ; CHECKs texte dans `20250630320000_budget_committee.sql`, `20250630340000_payments_committee_salaries.sql` | Migration : ajouter `paydunya` ; colonne nullable canal (sous-moyen) ; idéalement généraliser `wave_session_id` / `wave_checkout_url` → colonnes provider-agnostiques | non |
| RLS insert parent/joueur | `20250630250000_convocations_payments.sql` (policy `"Create payments"`) ; `supabase/scripts/repair_policies.sql` | Élargir `payment_method = 'wave'` → accepter `paydunya` (et Wave flagué) | non |
| RPC initiation | `initiate_wave_payment`, `initiate_committee_wave_payment` (migrations ci-dessus) | Nouvelles RPC PayDunya (ou généralisation) ; hardcode `'wave'` aujourd'hui ; session joueur stockée dans `reference`/`external_reference`, comité dans `wave_session_id` — asymétrie à corriger. **Aujourd'hui : chaque appel insert une nouvelle ligne `pending` sans vérifier s'il en existe déjà une pour la même échéance** | non |
| RPC confirmation (humaine) | `confirm_payment` (`20250630250000_…` L249+) ; `confirm_committee_payment` (`20250630340000_…` L274+) | **Non réutilisables par l'IPN en l'état.** Les deux commencent par `if public.get_my_role() not in ('admin','treasurer','president') then raise 'not_authorized'`. `confirm_payment` écrit `validated_by = auth.uid()`. Un appel sans session utilisateur est rejeté. Ces RPC restent le chemin **manuel** staff. L'IPN exige une voie système séparée (voir questions étape 4) | non |
| Client Wave | `apps/web/src/lib/wave/client.ts` | Inchangé ; derrière feature flag | non |
| Client PayDunya (nouveau) | à créer sous `apps/web/src/lib/paydunya/` | Création facture + vérif token (modèle Aviaschoolpay) | — |
| Actions web joueurs | `apps/web/src/app/dashboard/paiements/actions.ts` | Remplacer parcours en ligne actif par PayDunya ; garder `initiateWavePayment` / `initiateStaffWavePayment` derrière flag | non |
| Actions web comité | `apps/web/src/app/dashboard/comite/actions.ts` | Idem pour `initiateCommitteeWavePayment` | non |
| UI web paiement | `parent/paiements`, `player/paiements`, `comite/mes-cotisations`, `joueurs/[id]/cotisations`, `paiements/page.tsx`, `paiements-tabs.tsx`, `comite/page.tsx` | Bouton PayDunya par défaut ; Wave flagué ; banners retour ; onglets « en attente » ; UX reprise après abandon | non |
| Labels | `apps/web/src/lib/payments/constants.ts` ; miroir `apps/mobile/lib/paymentsData.ts` | Ajouter `paydunya` + labels canal ; `"En attente Wave"` → libellé générique / PayDunya | non |
| KPI / alertes | `apps/web/src/lib/dashboard/snapshot.ts`, `alerts.ts` ; mobile `dashboardData.ts` | Filtres `payment_method = 'wave'` à élargir (PayDunya + Wave flagué) | non |
| Pont mobile Wave | `apps/web/src/app/api/mobile-wave-checkout/route.ts` ; `apps/mobile/lib/wave.ts` | Garder derrière flag | non |
| Pont mobile PayDunya (nouveau) | route `/api/mobile-paydunya-checkout` + client mobile | Même pattern ADR-0020 (Bearer + anon, secrets serveur) | — |
| IPN | `apps/web/src/app/api/paydunya/ipn/route.ts` (stub 503) | Traitement réel + rejet précoce anti-abus + **chemin de confirmation système** (pas les RPC humaines) | non |
| URL de retour | actions web + pont mobile ; pages banners | `return_url` / `cancel_url` PayDunya → pages web + `safflefc://` ; cas annulation | non (mobile ne lit pas encore `wave=` au retour) |
| Feature flag Wave | inexistant | Variable env Vercel (ex. `WAVE_DIRECT_ENABLED`) lue côté serveur + exposée au besoin en `NEXT_PUBLIC_*` pour l'UI | — |
| Env / secrets | `.env.example` (seulement `WAVE_API_KEY`) | Documenter `PAYDUNYA_*` (placeholders) ; scan secrets avant commit | — |
| Confidentialité / landing | `apps/web/src/app/confidentialite/page.tsx`, `app/page.tsx` | Mentionner PayDunya comme prestataire de paiement | non |

## Risques de régression

| Risque | Ce qui pourrait casser | Gravité | Atténuation |
|---|---|---|---|
| **IPN vs RPC humaines** | Sans voie système, l'IPN appelle `confirm_*` → `not_authorized` → **aucune confirmation automatique** | haute | Concevoir à l'étape 4 une confirmation système distincte ; garder `confirm_*` pour le staff |
| **Double imputation malgré acomptes légitimes** | Plusieurs `pending` sur une même cotisation sont **légitimes** (paiement partiel en ligne autorisé — parcours). Le risque n'est plus « deux pending », c'est confirmer deux fois au-delà du dû (ex. deux acomptes de 10 000 sur un reste de 10 000) | haute | Garde-fous : (1) unicité du jeton fournisseur ; (2) imputation d'un paiement confirmé **exactement une fois** ; (3) **refus** d'une confirmation qui ferait `amount_paid + amount > amount_due`, avec signalement trésorier. Deux acomptes qui soldent ensemble sans dépasser → OK (`paid`) |
| RLS trop large | Parent/joueur pourrait insérer un paiement `cash` / `completed` si la policy est mal élargie | haute | N'autoriser que `paydunya` (+ `wave` si flag) en `pending` via RPC, pas insert client libre |
| Double modèle session (joueur vs comité) | Lookup IPN rate un paiement selon la table / colonne | haute | Migration de généralisation **maintenant** (pré-lancement) ; `custom_data` PayDunya portant `kind` + `due_id` |
| Confirmation sur le net | Cotisations jamais soldées (frais absorbés) | haute | Invariant repris d'Aviaschoolpay : comparer `invoice.total_amount` (brut) |
| Abus IPN public | Amplification de requêtes sortantes / coût Vercel / quota PayDunya | haute | Rejet précoce : forme jeton, inconnu en base, rate limit — **avant** `confirm` API (cadrage) |
| Flag Wave mal branché | Perte du secours d'urgence, ou Wave toujours visible | moyenne | Flag env, code Wave intact ; checklist de bascule dans la recette |
| KPI / onglets « Wave » | Compteurs et files staff qui ignorent PayDunya | moyenne | Élargir filtres + libellés en même passe |
| Deep link mobile | Payeur revient sans feedback (déjà le cas Wave) | basse | Prévoir lecture des query params à l'étape 3 ; au minimum URL web cohérente |

### Constat abandon / reprise / partial (existant) — corrigé post-parcours

| Source | Comportement |
|---|---|
| Saffle `initiate_wave_payment` / comité | Insert d'une **nouvelle** ligne `pending` à chaque appel — compatible avec acomptes successifs. UI Wave actuelle envoie toutefois toujours le reste dû (pas de champ montant). |
| Saffle `record_manual_payment` / `confirm_payment` | Accepte tout montant entre 100 et `remaining_amount` ; pose `partial` ou `paid`. **Ne refuse pas** explicitement un 2ᵉ confirm qui ferait dépasser si deux pending existent (impute `amount_paid + payment.amount` sans re-vérifier le plafond au moment du 2ᵉ). |
| Aviaschoolpay préinscription | Réutilise le dernier `en_attente` du même dossier+mode. |
| Aviaschoolpay scolarité Wave | Crée un nouveau `en_attente` à chaque fois. |
| Décision produit (parcours) | **Partial en ligne autorisé** → multi-pending légitime. Anti-double-imputation = jeton unique + imputation unique + refus si dépassement du dû (trancher le comportement du trop-perçu à l'étape 4). |

Questions restantes pour l'étape 4 :
- comportement exact si confirmation ferait dépasser le dû (refus vs acceptation + signalement) ;
- le payeur peut relancer — oui (parcours) ; pas de contrainte « un seul pending ».

## Questions obligatoires pour l'étape 4

1. **Comment un appel système confirme-t-il un paiement sans usurper un rôle humain ?** Variantes à comparer : RPC système dédiée ; identité de service dédiée ; RPC `SECURITY DEFINER` n'acceptant qu'un appelant système clairement identifié. Les RPC `confirm_payment` / `confirm_committee_payment` actuelles restent réservées au staff.
2. **Qui est le validateur d'une confirmation automatique ?** `validated_by` (joueurs) ne peut pas rester vide en silence — visible sur le reçu et dans la traçabilité. Décider d'une valeur explicite (utilisateur système, sentinel, `validation_source = 'paydunya_ipn'`, etc.). Le comité n'a pas `validated_by` aujourd'hui : décider s'il faut l'aligner.
3. **Trop-perçu** : si une confirmation ferait dépasser `amount_due`, **refuser** ou accepter + signaler au trésorier ?

## Compatibilité des clients installés

- [x] Aucun client utilisateur installé aujourd'hui — contrainte de compatibilité **levée**
- [ ] Les anciennes versions de l'app continuent de fonctionner — **N/A jusqu'à la première installation**
- Points d'attention : dès le lancement, le contrat mobile `/api/mobile-wave-checkout` et les RPC Wave devront rester disponibles (flag d'urgence). Tout nouveau pont PayDunya doit être **additif**. Après lancement, plus de renommage cassant des colonnes.

## Dette rencontrée

| Dette | Impact sur ce chantier | On la paie maintenant ? |
|---|---|---|
| Colonnes Wave asymétriques (joueur : `reference`/`external_reference` ; comité : `wave_session_id`) | Lookup IPN et feature flag plus complexes | **oui** — généraliser provider + token + checkout_url (+ canal) tant que gratuit |
| RPC confirmation verrouillées sur rôle humain | Bloque l'IPN si on les réutilise naïvement | **oui** — voie système à concevoir (pas un contournement de `get_my_role`) |
| Pas de plafond à la 2ᵉ confirmation concurrente | Deux acomptes pending peuvent théoriquement faire dépasser `amount_due` une fois confirmés | **oui** — garde `amount_paid + amount ≤ amount_due` dans la voie de confirmation (humaine et système) |
| RLS / labels / KPI hardcodés `'wave'` | Oublis → paiements invisibles au staff | **oui** — dans le même chantier |
| Aucun test automatisé | Toute régression indétectable hors recette manuelle | **non** (hors périmètre produit) — plan de vérification manuelle explicite obligatoire |
| Mobile ne consomme pas le retour deep link | UX « succès / annulation » incomplète | **partiellement** — périmètre retour URL oui ; écrans détaillés étape 3 |
| Pas de filet cron « pending trop long » (Aviaschoolpay en a un) | IPN perdu → dépendance confirmation manuelle | **non** pour cette itération — confirmation manuelle déjà là |

## Inconnues techniques

- **Forme exacte du jeton PayDunya** pour le rejet précoce (longueur / charset) — à vérifier sur une facture sandbox réelle avant de figer le filtre.
- **Champ canal dans la réponse `confirm`** : nom exact de la propriété (customer payment method / channel) — lever le doute dès le premier paiement fictif.
- **Voie de confirmation système + validateur** — questions obligatoires ci-dessus (étape 4 / ADR).
- **Trop-perçu à la confirmation** — refus (recommandé) vs acceptation + signalement trésorier (étape 4).
- **Notification depuis l'IPN** — même effet que `confirmPayment` / `confirmCommitteePayment` (table `notifications`) ; l'IPN n'a pas de session cookie → notification via client admin / RPC dédiée.
- **Clients fictifs PayDunya** : prérequis de recette (cadrage) — démarche tableau de bord, pas de code ; sans eux la recette IPN est bloquée.

Pas de prototype jetable nécessaire : Aviaschoolpay a déjà validé le flux API ; le stub IPN et les clés sandbox existent. En revanche la conception de la voie système et de la reprise pending est **bloquante** avant implémentation.

## Effort

Ordre de grandeur (révisé après découpage backlog, 2026-08-11) :
**2 à 3,5 semaines** (somme des 13 tâches : **10,5 à 16,5 jours**), dont
environ 1–2 jours de recette sandbox et build mobile (T13).

L'estimation initiale (« environ une semaine de développement plus quelques
jours de recette ») est **obsolète**. Le backlog fait foi : estimation par le
bas, postérieure à la conception. L'écart vient de ce que la faisabilité
sous-estimait le périmètre instruit ensuite — schéma provider-agnostique
aligné joueurs/comité, couverture comité complète, pont et UX mobile,
file d'alertes de réconciliation, flag Wave **et** PayDunya en base
(`app_settings`), plus la recette séquencée (clients fictifs → deploy IPN →
activation).

Ce qui ferait encore basculer :
- vers **plus de 3,5 semaines** : voie système / RLS plus complexe que prévu ;
  canal absent de la réponse confirm ; deep link mobile nécessitant plusieurs
  cycles EAS
- vers **moins de 2 semaines** : uniquement si on réduisait comité ou mobile
  (hors décision produit actuelle)

## Recommandation

**Poursuivre (GO confirmé 2026-08-11, avec corrections).** Faisable, mais points bloquants instruits en architecture : voie de confirmation système, identité du validateur (`validation_source`), garde anti-trop-perçu (multi-pending légitime avec partial).

Ne pas abandonner ni réduire l'IPN — ce serait retirer le bénéfice principal (cadrage).

**À faire maintenant (pré-lancement), pas plus tard :** migration de schéma provider-agnostique + unicité sur le token fournisseur + colonne canal nullable + élargissement RLS contrôlé + voie système de confirmation + garde overpay + notification depuis l'IPN.
