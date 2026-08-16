# Cadrage — Unifier les paiements sur PayDunya

Date : 2026-08-11 · Statut : validé — GO

## Idée d'origine

« Intégrer PayDunya comme moyen de paiement, en plus de Wave »

## Problème (hypothèse à vérifier)

**Hypothèse :** au lancement, une partie des parents et membres du comité ne
pourront pas (ou ne voudront pas) régler via le chemin Wave direct actuel, et
préféreront Orange Money, MTN, Moov, Wave via agrégateur, ou Djamo. Le chemin
Wave actuel (lien marchand statique, ADR-0020) n'offre en outre aucune
confirmation automatique : chaque encaissement dépend d'une action manuelle du
trésorier.

Cette hypothèse n'a pas encore été observée — aucun utilisateur final n'est
installé (pré-lancement, voir `contexte/produit.md`). Elle guide le périmètre ;
elle sera confrontée aux premiers usages après ouverture.

**Décision produit déjà prise (à instruire, non à débattre) :** unifier les
paiements en ligne sur PayDunya. Wave CI est activé dans le compte marchand
PayDunya du club : les paiements Wave passeront donc par PayDunya et gagneront
la confirmation automatique via IPN. Le chemin Wave direct actuel reste
entièrement fonctionnel, mais masqué derrière un feature flag, réactivable sans
redéploiement si PayDunya est indisponible.

## Utilisateur concerné

| Segment | Rôle dans le paiement |
|---|---|
| Parents | Paient les cotisations de leur enfant |
| Membres du comité directeur | Paient leur propre cotisation |
| Staff (trésorier, admin) | Créent les cotisations ; confirmation manuelle en filet de secours |

Proportion touchée : à mesurer après lancement — toute la population payante
pour les encaissements en ligne.

## Mesure de succès

Phase pré-lancement : aucun indicateur d'usage à 30 jours n'est applicable
aujourd'hui. Deux horizons distincts.

### Recette avant mise en ligne (bloquant)

| Critère | Comment le vérifier |
|---|---|
| **Prérequis** : clients fictifs PayDunya + données internes fictives configurés dans le tableau de bord marchand | Sans eux, aucun paiement sandbox n'est simulable — bloquant pour le reste de la recette |
| Création de facture PayDunya (sandbox) pour une cotisation joueur | Un checkout s'ouvre ; montant initié = montant saisi (défaut = reste dû) |
| Idem pour une cotisation comité | Idem |
| IPN confirme automatiquement un paiement sandbox | Statut `payments` / `committee_due_payments` → confirmé sans action trésorier |
| Notification IPN | Un paiement confirmé par IPN génère la même notification au payeur que la confirmation manuelle |
| Frais club vs opérateur | Le club n'ajoute aucun frais. Au 1er paiement fictif : constater si un opérateur ajoute une commission au débit du payeur, et ajuster le texte UI si besoin |
| Confirmation compare le montant BRUT demandé, jamais le net crédité | Un paiement sandbox se confirme malgré les frais PayDunya retenus sur le compte marchand |
| Paiement partiel | Saisir un acompte &lt; reste ; cotisation passe `partial` ; reste affiché ; relance possible |
| Feature flag Wave direct : désactivé par défaut, réactivable sans redéploiement | Basculer le flag → le bouton / flux Wave direct réapparaît ; le code Wave n'est ni commenté ni supprimé |
| Espèces / virement inchangés | Parcours manuel staff encore opérationnel |

**Séquencement imposé de la recette IPN :** écrire le traitement → déployer →
activer l'IPN côté PayDunya en mode test → seulement ensuite exécuter le
critère « l'IPN confirme automatiquement ». Tant que le traitement n'est pas
déployé, l'IPN reste désactivé (l'endpoint répond 503 volontairement).

### Indicateur d'usage après lancement (non bloquant pour livrer)

| Indicateur | Cible | Horizon |
|---|---|---|
| Part des paiements en ligne confirmés automatiquement (IPN) parmi les paiements en ligne | ≥ 80 % | 30 jours après la première installation réelle |
| Paiements encore traités via le flag Wave direct | 0 en usage normal ; > 0 uniquement si bascule d'urgence | Idem |

## Périmètre

**Inclus**
- Remplacer le parcours de paiement en ligne par PayDunya (web + mobile), pour
  cotisations joueurs et cotisations comité
- Moyens couverts via le compte marchand (Payin uniquement) : Orange Money,
  MTN, Moov, Wave CI, Djamo — le payeur choisit sur la page PayDunya
- IPN PayDunya (`/api/paydunya/ipn`) : confirmation automatique idempotente,
  après re-vérification serveur du statut de facture
- URL de retour après paiement : page web de retour (succès / erreur), lien
  profond mobile `safflefc://` (modèle ADR-0020 pour Wave), et cas
  « le payeur annule » — détail des écrans à l'étape 3, sujet dans le
  périmètre dès maintenant
- Absorbtion des frais par le club : le payeur paie le montant dû exact ; la
  confirmation se compare toujours au montant BRUT demandé
- Feature flag masquant le chemin Wave direct (lien marchand / API Wave) sans
  supprimer ni commenter le code existant (`lib/wave/client.ts`, RPC
  `initiate_wave_payment`, pont `/api/mobile-wave-checkout`, etc.)
- Labels / historique : provider `paydunya` + canal (sous-moyen) stocké quand
  disponible ; distinguer des espèces / virement / Wave direct (flag)

**Hors périmètre — explicitement non traité dans cette itération**
- Service Payout PayDunya (non activé sur le compte)
- Remboursements via PayDunya
- Réconciliation comptable automatique du net crédité vs brut dû
- Modification du flux espèces / virement
- Suppression du code Wave direct (il reste, flagué)
- Passage en clés de production (réservé à l'étape 6 — livraison)

## Risques à instruire (conception étape 4)

| Risque | Nature | Atténuation à concevoir |
|---|---|---|
| Endpoint IPN public | Un tiers peut marteler `/api/paydunya/ipn` avec des jetons inventés ; chaque appel déclencherait une requête sortante vers PayDunya (amplification, coût Vercel, quota) | Rejet précoce et peu coûteux **avant** toute requête sortante : forme du jeton, inconnu en base, limitation de débit |

## Décisions déjà tranchées (ex-questions ouvertes)

| Sujet | Décision |
|---|---|
| Compte marchand | Créé, propre à ce projet, mode test. Payin uniquement. Moyens CI actifs : Orange Money, MTN, Moov, Wave, Djamo |
| Clés | Présentes dans les variables Vercel : `PAYDUNYA_MODE`, `PAYDUNYA_MASTER_KEY`, `PAYDUNYA_PUBLIC_KEY`, `PAYDUNYA_PRIVATE_KEY`, `PAYDUNYA_TOKEN`. Clés de production existent mais réservées à l'étape 6 |
| Endpoint IPN | `https://saffle-fc-academie.vercel.app/api/paydunya/ipn` — route réservée (`apps/web/src/app/api/paydunya/ipn/route.ts`) répond 503 volontairement ; IPN désactivé côté PayDunya jusqu'au vrai traitement |
| Frais | **Le club absorbe.** Le parent paie exactement le montant de la cotisation. Le montant crédité sur le compte marchand sera inférieur au montant dû. La confirmation compare le montant BRUT demandé, jamais le net reçu |
| Mode de confirmation | IPN dans le périmètre — c'est la raison d'être de la fonctionnalité. Confirmation manuelle conservée comme filet de secours |
| Sous-moyen | **On stocke le canal** renvoyé par PayDunya (Orange Money, MTN, Moov, Wave, Djamo) quand disponible, en plus du provider `paydunya`. Colonne dédiée, nullable. Coût nul ; indispensable au support |

## Questions encore ouvertes

- [ ] **Nom exact du feature flag Wave direct** (variable d'environnement Vercel vs table de config) — à trancher en architecture
- [ ] **Schéma BDD** : les CHECK / enum `payment_method` doivent accepter `paydunya` ; colonnes token / URL checkout / canal — à confirmer à l'étape 4

## Décision

**GO** (2026-08-11). Unifier les paiements en ligne sur PayDunya avec IPN,
frais absorbés par le club, Wave direct flagué en secours, sous-moyen stocké.
Quatre ajouts intégrés post-validation : URL de retour, clients fictifs en
prérequis de recette, risque d'abus IPN, sous-moyen tranché.
