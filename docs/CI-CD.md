# CI/CD de KOKI CONNECT (application publique)

## Workflows GitHub Actions

| Fichier | Déclenchement | Rôle |
|---|---|---|
| `.github/workflows/ci.yml` | Pull Request vers `main`, push sur `main`, lancement manuel | Contrôle `verify` : garde de configuration, 157 tests Node, préparation statique, test du convertisseur de collecte |
| `.github/workflows/development.yml` | Push et PR sur `develop/phases-2-6` | Inchangé (branche de développement historique) |

Permissions : `contents: read` uniquement. Les actions sont épinglées par empreinte de commit.
Les tests s'exécutent sans accès réseau (`unshare --net`), comme avant.

## Exiger `verify` avant toute fusion (à faire une fois, dans GitHub)

Le jeton GitHub de l'automatisation ne permet pas de lire ni de créer les règles de protection : cette étape est manuelle.

Méthode rapide (jeu de règles prêt à importer) :
1. Dépôt → **Settings** → **Rules** → **Rulesets** → **New ruleset** → **Import a ruleset**.
2. Choisir `.github/rulesets/protect-main.json`.
3. Vérifier puis **Create**. Le jeu de règles : PR obligatoire, contrôle `verify` obligatoire et à jour, pas de force-push, pas de suppression de `main`. Aucun contournement (même pour le propriétaire).

Méthode manuelle équivalente : **Settings** → **Branches** → **Add branch ruleset** (ou règle classique) sur `main`, cocher « Require a pull request before merging », « Require status checks to pass » avec `verify`, « Require branches to be up to date », « Block force pushes » et « Restrict deletions ».

Important : `verify` n'apparaît dans la liste des contrôles qu'après une première exécution de `ci.yml` (ouvrir une PR vers `main` suffit).

## Déploiements Vercel

- Le site est statique ; `vercel.json` contient les en-têtes de sécurité et la liste `git.deploymentEnabled` des branches de travail dont l'aperçu automatique est désactivé.
- Toute nouvelle branche doit être ajoutée à cette liste (valeur `false`) dans son premier commit, sinon Vercel crée un aperçu relié au Supabase de production.
- À vérifier dans Vercel (non lisible par l'automatisation) : **Settings → Git → Production Branch** = `main`, et **Settings → Deployment Protection** pour les aperçus.

## Versions de l'application (PWA) : comment ça marche

Problème corrigé : sur connexion faible, d'anciennes versions s'affichaient (fichiers de plusieurs déploiements mélangés).

- **Build** (`vercel.json` → `buildCommand: node scripts/build-pwa.cjs`) : calcule l'empreinte SHA-256 de tous les fichiers de l'application
  (code, JSON de données, images légères ; jamais `backend.json`, `environment.json`, `business/config.json`) et l'incruste dans `sw.js`.
  Chaque déploiement a donc un Service Worker différent. Il écrit aussi `pwa-version.json` (non versionné, jamais mis en cache).
  Le build **échoue** si `index.html` référence un fichier absent ou si un module importé manque.
- **Installation tout ou rien** (`sw.js`) : une version s'installe en entier (chaque fichier vérifié par empreinte) ou pas du tout ;
  en cas d'échec ou de coupure, l'ancienne version reste en place. Un fichier d'une autre version est refusé.
- **Service** : la version installée est servie depuis son cache, sans attendre le réseau (aucun mélange possible).
- **Mise à jour** (`assets/portail/sw-register.js`) : contrôle au chargement, au retour en ligne et toutes les 5 minutes.
  La nouvelle version s'applique **d'elle-même quand aucun champ n'est en cours de saisie** ; sinon un bandeau l'indique et
  elle s'applique dès la saisie terminée (ou sur « Mettre à jour maintenant »). Rien n'est rechargé pendant une saisie.
- **« Connexion faible »** : sonde réelle de `pwa-version.json` (délai de 4 s, seuil de 2,5 s), indépendante de `navigator.connection`
  (absent sur iPhone et Firefox), plus les événements en ligne / hors ligne.
- **Appareils avec l'ancien worker (v5)** : migration automatique au premier passage (aucune action de l'utilisateur).

Tests : `node --test tests/*.test.cjs` (dont `build-pwa.test.cjs`, `service-worker.test.cjs`) et, en vrai navigateur,
`npm run test:pwa` (connexion lente, coupure, mise à jour après déploiement, saisie en cours, déploiement incohérent, migration).
En local avec Chrome déjà installé : `KOKI_CHROME_PATH=/chemin/vers/chrome npm run test:pwa`.

À vérifier dans Vercel (non lisible par l'automatisation) : **Settings → Build & Development** ne doit pas imposer d'autre commande ou
dossier de sortie que ceux de `vercel.json` (qui les remplace) ; les déploiements « test » ne doivent pas dépendre de `scripts/prepare-preview.mjs`.
