# ADR-0013 — Accès comité au périmètre admin avec restrictions par poste

**Statut :** Accepté  
**Date :** 2026-07-02

## Contexte

Les membres du comité directeur doivent piloter le club avec la même vision
globale que l'administrateur principal : joueurs, parents, documents,
convocations, vie du club, finances, comité et agents.

Avant cette décision, plusieurs entrées du sidebar et plusieurs pages étaient
conditionnées par des droits de gestion (`canManage...`). Résultat : un membre
du comité pouvait être exclu de contenus utiles à son poste alors que son rôle
devait lui permettre de consulter le même périmètre opérationnel.

Le besoin métier est donc double :

- donner aux membres du comité le même repère de navigation que l'admin ;
- conserver le principe du moindre privilège pour les actions sensibles.

## Décision

Créer une séparation explicite entre **voir** et **agir**.

### 1. Lecture commune au comité

Les rôles comité (`admin`, `president`, `board`, `treasurer`,
`communication`, `logistics`) peuvent consulter le périmètre opérationnel du
club via un droit de lecture partagé.

Ce droit ouvre notamment :

- `Joueurs`
- `Parents`
- `Documents`
- `Convocations`
- `Vie du club`
- `Comité directeur`
- `Agents`

### 2. Actions maintenues par poste

Les actions restent conditionnées par les fonctions existantes :

- gestion joueurs/documents : staff joueurs autorisé ;
- création convocations : rôles convocation autorisés ;
- finance/paiements/salaires : président, trésorier, admin ;
- agents/téléphones/import : admin ou président ;
- aides sensibles : admin ou président.

Les onglets et boutons de création, modification, validation ou import sont
masqués quand le poste n'a pas le droit correspondant. Si un utilisateur ouvre
directement une URL de création sans droit, la page revient à l'onglet de
consultation.

### 3. Défense côté serveur

Les server actions conservent leurs gardes stricts (`requireStaff`,
`requireTreasurer`, `requireAdmin`, etc.). L'interface ne suffit donc pas à
autoriser une écriture : une requête forgée reste bloquée côté serveur.

## Conséquences

### Positives

- Les membres du comité disposent d'un sidebar cohérent avec celui de l'admin.
- La lecture opérationnelle est homogène pour le bureau.
- Les droits d'écriture restent attachés au poste réel.
- L'expérience évite les impasses de navigation pour les membres du comité.

### Négatives / limites

- Le volume d'information visible par certains postes augmente.
- Les pages doivent continuer à distinguer clairement les composants de lecture
  et les composants d'action.
- Les règles RLS Supabase doivent rester alignées avec cette séparation.

### Suites possibles

- Ajouter une matrice visible des droits par poste dans l'administration.
- Ajouter des tests de navigation par rôle pour verrouiller le sidebar.
- Documenter les restrictions RLS correspondantes dans un ADR base de données.
