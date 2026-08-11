# Parcours client — Unifier les paiements sur PayDunya

Date : 2026-08-11 · Statut : validé — GO

Entrées : `1-cadrage.md`, `2-faisabilite.md` (GO).

## Point d'entrée

| Persona | Où il découvre le paiement |
|---|---|
| Parent | Web : `/dashboard/parent/paiements` (onglet En cours). Mobile : écran « Paiements » du portail famille |
| Joueur | Web : `/dashboard/player/paiements`. Mobile : « Mes paiements » |
| Membre du comité | Web : `/dashboard/comite/mes-cotisations`. Mobile : « Mes cotisations » comité |
| Staff (trésorier / admin) | Initie un paiement pour un joueur depuis `/dashboard/joueurs/[id]/cotisations` ; confirme manuellement depuis `/dashboard/paiements` (file en attente) ou `/dashboard/comite` |

Info banner actuelle (« Payez … avec Wave ») → message PayDunya. Le bouton Wave direct n'apparaît que si le feature flag est actif.

## Décision — paiement partiel en ligne autorisé

**À instruire, non à débattre.** Aligné sur le backend actuel :

- `initiate_wave_payment` / `record_manual_payment` acceptent déjà tout montant
  `≥ MIN_PAYMENT_FCFA (100)` et `≤ remaining_amount`, et posent `partial` ou
  `paid` selon le nouveau `amount_paid`.
- L'UI Wave actuelle envoie en revanche **toujours le reste dû en champ caché**
  — le partial en ligne est donc une **évolution UX**, pas un changement
  d'invariant métier.

### Saisie du montant

Sur chaque carte cotisation (web + mobile) :

1. Champ montant prérempli avec le **reste dû**.
2. Le payeur peut le modifier (acompte).
3. CTA : **Payer** (montant saisi affiché sur le bouton ou à côté).

Validation côté client puis serveur :

| Cas | Message |
|---|---|
| Montant &lt; 100 FCFA | « Le montant minimum est de 100 FCFA. » |
| Montant &gt; reste dû | « Le montant ne peut pas dépasser le reste à payer ({reste}). » |
| Champ vide / non numérique | « Indiquez un montant valide. » |
| Reste &lt; 100 FCFA | Pas de formulaire payer (règle existante) |

### Après confirmation (IPN ou manuelle)

| Surface | Affichage |
|---|---|
| Liste cotisations | Nouveau reste ; badge `Partiel` tant que reste &gt; 0, `Payé` à zéro |
| Historique | Ligne du paiement (montant de l'acompte, canal si connu) |
| Écran de retour | Succès + reste éventuel : « Il reste {reste} à régler. » si partial |
| Notification | Montant de **cet** acompte + mention du reste s'il en reste |

### Reprise

La cotisation reste dans « En cours » tant qu'il reste quelque chose. Le payeur
peut relancer un nouveau paiement (nouveau montant, défaut = nouveau reste).
Plusieurs paiements `pending` sur la même cotisation sont **légitimes**
(acomptes successifs) — le garde-fou anti-double-imputation n'est **pas**
« un seul pending », voir architecture / faisabilité corrigée.

## Chemin nominal

### A — Parent (ou joueur / membre comité) paie sur le web

1. Ouvre la liste des cotisations ouvertes (reste ≥ 100 FCFA).
2. Ajuste éventuellement le montant (défaut = reste), appuie sur **Payer**.
3. Redirection vers la page PayDunya (choix Orange / MTN / Moov / Wave / Djamo).
4. Valide chez l'opérateur.
5. Retour URL web succès.
6. **IPN** confirme en base (montant brut, canal si présent) et déclenche la
   **même notification** que la confirmation manuelle (table `notifications`).
7. Écran de retour : succès ; cotisation `partial` ou `paid` selon le reste.

### B — Mobile

1–2. Identiques.
3. Pont `/api/mobile-paydunya-checkout` → ouverture navigateur système.
4–5. Paiement puis retour `safflefc://…`.
6. IPN + notification ; bandeau de retour + refresh liste.

### C — Staff initie pour un joueur

Même flux ; montant modifiable ; retour `/dashboard/paiements` ; IPN +
notification aux parties prenantes du joueur.

### D — Filet : confirmation manuelle

Inchangé. Notification déjà émise aujourd'hui après `confirmPayment` /
`confirmCommitteePayment` — l'IPN doit produire le **même** effet.

## États par écran

### Écran 1 — Liste des cotisations à payer (web / mobile)

| État | Ce qui s'affiche | Action possible |
|---|---|---|
| Vide | « Aucune cotisation en attente. » | Retour accueil |
| Chargement | Squelette / indicateur | — |
| Erreur récupérable | « Impossible de charger les cotisations. Vérifiez votre connexion. » | Réessayer |
| Succès | Carte : libellé, reste, badge, **champ montant** (défaut = reste), CTA Payer | Payer ; historique |

### Écran 2 — Préparation du paiement

| État | Ce qui s'affiche | Action possible |
|---|---|---|
| Chargement | « Ouverture du paiement… » | — |
| Erreur montant | Messages du tableau saisie ci-dessus | Corriger |
| Erreur service | « Le service de paiement est indisponible. Réessayez dans un instant. » | Réessayer |
| Déjà soldée | « Cette cotisation est déjà réglée. » | Retour liste |
| Succès | Redirection PayDunya | — |

### Écran 3 — Checkout PayDunya (hors app)

Hors contrôle UI. Sandbox : clients fictifs (prérequis recette).

### Écran 4 — Retour succès (web)

| État | Ce qui s'affiche | Action possible |
|---|---|---|
| Succès, IPN ok, soldé | « Paiement confirmé. Merci. » | Reçu / historique |
| Succès, IPN ok, partial | « Paiement confirmé. Il reste {reste} à régler. » | Payer le reste |
| Succès, IPN en retard | « Paiement reçu. La confirmation apparaît sous peu — actualisez si besoin. » | Actualiser |
| Notification | Reçue même si le navigateur a été fermé avant le retour | Ouvrir depuis cloche notifications |

### Écran 5 — Retour annulation / échec

| État | Ce qui s'affiche | Action possible |
|---|---|---|
| Annulation | « Paiement annulé. Aucun montant n'a été débité par le club. Vous pouvez réessayer quand vous voulez. » | Réessayer |
| Échec | « Le paiement n'a pas abouti. Réessayez ou choisissez un autre moyen sur la page de paiement. » | Réessayer |

### Écran 6 — Deep link mobile

Même messages ; à la réouverture, liste / notifications reflètent l'IPN.

### Écran 7 — Historique

| État | Affichage | Action |
|---|---|---|
| Pending | « En attente » ; PayDunya (+ canal si connu) | Attendre |
| Completed | Montant de l'acompte, canal, reçu | Ouvrir reçu |
| Cancelled / failed | Statut | Relancer depuis cotisations |

### Écran 8 — File staff

| État | Affichage | Action |
|---|---|---|
| Vide | Aucun pending (nominal après IPN) | — |
| Pending | Montant, joueur/membre, canal | Confirmer (filet) / annuler |
| Après confirm manuelle | Disparaît + notification (comme aujourd'hui) | — |

## Cas limites

| Cas | Comportement attendu |
|---|---|
| Hors ligne au tap Payer | « Pas de connexion. Reconnectez-vous pour payer. » |
| Session expirée pendant checkout | Login puis liste ; si IPN a confirmé → cotisation à jour + notification déjà reçue |
| Abandon checkout | Ligne pending possible ; reprise autorisée (nouvel acompte) ; **pas** de double imputation du même jeton |
| Deux acomptes pending puis confirmés l'un après l'autre | Chaque confirmation impute **une fois** son montant ; si la somme solde le dû → `paid` ; si un 2ᵉ confirmation ferait dépasser le dû → **refus** (comportement architecture) |
| IPN après « annulation » UI | Vérité = IPN ; notification + liste à jour |
| Rejeu IPN même jeton | Idempotent, une seule imputation, une seule notification utile |
| Flag Wave on | Bouton Wave direct en secours (en plus de PayDunya) |
| Reste &lt; 100 FCFA | Pas de CTA payer |

## Accessibilité

- [ ] Contraste bandeaux succès / erreur
- [ ] Taille de police dynamique
- [ ] Libellés : « Montant à payer pour {libellé} », « Payer {montant} »
- [ ] Cibles tactiles ≥ 44 pt (montant, Payer, Réessayer)
- [ ] Annonce du bandeau après deep link ; champ montant associé à son label

## Textes

| Contexte | Message |
|---|---|
| Info banner liste | « Réglez vos cotisations en ligne (Orange Money, MTN, Moov, Wave, Djamo). Le club ne facture aucun frais supplémentaire. » |
| CTA | « Payer » (avec montant saisi visible) |
| Montant &lt; minimum | « Le montant minimum est de 100 FCFA. » |
| Montant &gt; reste | « Le montant ne peut pas dépasser le reste à payer ({reste}). » |
| Ouverture checkout | « Ouverture du paiement… » |
| Service down | « Le service de paiement est indisponible. Réessayez dans un instant. » |
| Retour succès soldé | « Paiement confirmé. Merci. » |
| Retour succès partial | « Paiement confirmé. Il reste {reste} à régler. » |
| Retour succès IPN en retard | « Paiement reçu. La confirmation apparaît sous peu — actualisez si besoin. » |
| Notification (IPN ou manuelle) | Titre « Paiement confirmé » · corps avec montant de l'acompte, libellé, et reste s'il en reste |
| Annulation | « Paiement annulé. Aucun montant n'a été débité par le club. Vous pouvez réessayer quand vous voulez. » |
| Échec | « Le paiement n'a pas abouti. Réessayez ou choisissez un autre moyen sur la page de paiement. » |
| Hors ligne | « Pas de connexion. Reconnectez-vous pour payer. » |
| Déjà soldée | « Cette cotisation est déjà réglée. » |

**Recette texte frais :** au 1er paiement fictif, constater si un opérateur
ajoute une commission au débit du payeur ; ajuster le libellé si la réalité
terrain l'exige. La promesse du club reste uniquement « aucun frais
supplémentaire facturé par le club » (frais PayDunya absorbés), pas l'absence
de frais opérateur.

**Recette notification :** un paiement confirmé par IPN génère la notification
au payeur (même canal table `notifications` que la confirmation manuelle).

## Décisions UX pour l'architecture

1. ~~Politique « un seul pending »~~ — **écartée** (partial légitime). Garde-fous = unicité jeton + imputation unique + refus si dépassement du dû.
2. Afficher le **canal** dans l'historique dès qu'il est connu — oui (cadrage).
3. Flag Wave on → **deux boutons** (PayDunya + Wave direct), Wave en secours.

## Porte

Validé GO (2026-08-11) avec ajustements : texte frais, notification IPN,
paiement partiel, garde-fou anti-double-imputation reformulé.
