# Fiche Google Play Console — SAFFLE FF Académie CI

## Titre de l'application (30 caractères max)
SAFFLE FF Académie CI

## Description courte (80 caractères max)
Gestion du club : joueurs, paiements, convocations, comité directeur.

## Description complète (4000 caractères max)
SAFFLE FF Académie CI est l'application officielle du centre de formation de
football de Sinfra, Côte d'Ivoire.

Elle permet à tous les acteurs du club — administrateurs, entraîneurs,
membres du comité directeur, parents et joueurs — de suivre la vie du club
au quotidien depuis leur téléphone.

Pour le staff et le comité directeur :
• Tableau de bord avec indicateurs clés (joueurs actifs, alertes, paiements en attente)
• Suivi des joueurs, documents et certificats médicaux
• Gestion des convocations (entraînements, matchs)
• Suivi financier : cotisations, salaires, budget, paiements Wave
• Annuaire des parents, agents et membres du comité

Pour les parents et les joueurs :
• Suivi des enfants inscrits au club
• Réponse aux convocations directement depuis l'app
• Suivi et paiement des cotisations
• Consultation des documents déposés

Connexion sécurisée par numéro de téléphone.

## Catégorie
Sport

## Coordonnées
- Politique de confidentialité : https://saffle-fc-academie.vercel.app/confidentialite
- Site web : https://saffle-fc-academie.vercel.app

## Accès test — Google Play Console (App access)

Compte **parent** partagé avec App Store Review (ne pas utiliser d’autre compte) :

| Champ | Valeur |
|---|---|
| Identifiant | `0700000000` (téléphone, pas e-mail) |
| Mot de passe | `SaffleReview2026!` |
| Rôle | parent — « Admin test » |

Parcours pour les reviewers Google :
1. Ouvrir l’app → écran de connexion
2. Saisir le numéro `0700000000` et le mot de passe ci-dessus
3. Accéder à l’espace parent (enfants / convocations / paiements / profil)
4. Suppression de compte : Profil → Supprimer mon compte (ne pas le faire en review sauf test dédié)

Notes :
- Connexion par **téléphone + mot de passe** (pas OTP e-mail).
- Le compte admin `0700000001` (Google Play Reviewer) reste en base mais **n’est plus le compte à fournir** dans la Console : utiliser uniquement le parent `0700000000`.

## Assets à préparer manuellement (pas d'émulateur Android dans cet environnement)
- Icône haute résolution 512×512 PNG, sans transparence (à exporter depuis assets/icon.png)
- Graphique de fonctionnalité (feature graphic) 1024×500
- Captures d'écran téléphone : au moins 2, format PNG/JPEG, 16:9 ou 9:16
  (dashboard, joueurs, paiements, convocations sont de bons choix)

## Formulaire "Sécurité des données" (Data safety) — à remplir dans Play Console
D'après ce que l'app collecte réellement (voir /confidentialite) :
- Informations personnelles : nom, numéro de téléphone, date de naissance → collectées, nécessaires au fonctionnement
- Informations financières : historique de paiement → collecté, nécessaire au fonctionnement
- Photos : photo du joueur → collectée, optionnelle
- Toutes les données sont chiffrées en transit (HTTPS/Supabase)
- Aucune donnée n'est vendue à des tiers
- L'utilisateur peut supprimer son compte depuis l'app (Profil → Supprimer mon compte) ou demander la suppression de ses données (voir politique de confidentialité)

## Classification du contenu
Questionnaire de classification à remplir dans Play Console — application
de gestion, aucun contenu sensible (pas de violence, contenu adulte, etc.),
adaptée à tous les publics ("Everyone" / "Tous publics").
