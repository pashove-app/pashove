# Vérification du Studio en production — 22 décembre 2026

## État du déploiement

| Point | Vérification |
| --- | --- |
| Hébergement | Vercel (`server: Vercel`), projet `pashove2/pashove`, domaine `pashove.com` |
| Branche de production | `main` (GitHub `pashove-app/pashove`) |
| Commit déployé | `d66cc6a` — `feat(theme-studio): blocs imbriqués, marchés, édition des ressources, fichiers et IA` |
| Commits inclus | `d66cc6a` → `47bbbae` (Studio V4) → `25c68aa` et tout l'historique antérieur |
| Statut Vercel | `Deployment has completed` (commit status GitHub `success`, 22/12 02:10 UTC) |
| Route `/fr/app/themes/[id]/studio` | `307 → /fr/auth/login` (route présente), en-tête `x-matched-path: /[locale]/app/themes/[id]/studio` |
| Ancienne route `/fr/app/themes/[id]/editor` | Toujours présente (conservée volontairement) |

### Pourquoi la 404 existait

Les deux commits du Studio étaient uniquement **en local** : `origin/main` était
resté sur `25c68aa` (28/11). Vercel déploie automatiquement `main` à chaque
push ; la production ne contenait donc pas encore la route `/studio`.

### Procédure de déploiement (automatique via Vercel)

```bash
git checkout main
git pull --ff-only origin main
# ... modifications, tests locaux (tsc, jest, build) ...
git add -A && git commit -m "..."
git push origin main
```

Vercel construit et promeut automatiquement le déploiement de production.
Vérification :

```bash
curl -sI "https://pashove.com/fr/app/themes/00000000-0000-0000-0000-000000000000/studio" \
  | grep -iE "^HTTP|location|x-matched-path"
# Attendu : HTTP/2 307, location: /fr/auth/login,
#           x-matched-path: /[locale]/app/themes/[id]/studio
```

Aucun redémarrage serveur ni purge de `.next` n'est nécessaire : Vercel
reconstruit l'application à partir de zéro à chaque déploiement. Un redémarrage
manuel ne serait utile que pour un serveur auto-hébergé (`git pull && npm ci &&
npm run build && redémarrer le processus`). En cas de problème, Vercel →
Deployments permet de promouvoir l'instantané précédent (rollback).

## Checklist de validation manuelle (courte)

1. Se connecter sur `https://pashove.com/fr/app/themes`, cliquer
   **Personnaliser** sur un thème existant → l'URL se termine par `/studio` et
   l'éditeur plein écran s'ouvre (le rail gauche affiche **Structure**, pas
   « Sections »).
2. Vérifier l'aperçu : cliquer une section dans l'aperçu ouvre ses réglages à
   gauche ; modifier un titre met l'aperçu à jour en direct.
3. Cliquer **Enregistrer** → toast « Version enregistrée. » ; puis **Publier**
   (ou « Mettre en ligne ») → confirmer → ouvrir la vitrine pour voir le
   changement.
4. **Blocs imbriqués** : Structure → Ajouter une section → **Blocs libres** →
   Ajouter un bloc → **Groupe** → Ajouter un contenu → **Titre** ; le titre
   apparaît dans l'aperçu et la structure montre les niveaux imbriqués.
5. **Marchés** : en haut, ouvrir le sélecteur de marché, choisir un marché (ex.
   Ghana) ; ajouter une section : elle est marquée du marché et n'apparaît que
   pour lui dans l'aperçu (revenir sur « Boutique par défaut » pour tout voir).
6. **Édition des ressources** : sélecteur de pages (en haut) → Produits →
   cliquer le crayon à côté d'un produit, modifier le nom et enregistrer ; le
   changement est visible dans l'aperçu.
7. **Fichiers** : rail **Code** → onglet **Fichiers** → créer par exemple
   `assets/test.css`, enregistrer, puis supprimer.
8. **IA** : rail **PASHOVE AI** → onglet **Modifier** ; si la clé
   `DEEPSEEK_API_KEY` est configurée, demander une modification et vérifier la
   proposition avant de l'appliquer ; sinon un message explicite s'affiche. Le
   bouton « Adapter cette section pour mobile » est visible.

## Parcours E2E Playwright

Variables à placer dans `.env.local` (déjà ignoré par git, jamais dans le code) :

```dotenv
E2E_EMAIL="compte-de-test@exemple.com"
E2E_PASSWORD="mot-de-passe-du-compte-de-test"
E2E_STORE_SLUG="slug-de-la-boutique-de-test"
# Optionnels
# E2E_STORE_NAME="Nom exact affiché dans le sélecteur de boutique"
# E2E_PUBLISH="1"        # publie réellement le thème et vérifie la vitrine
```

`playwright.config.ts` charge désormais `.env.local` automatiquement
(`loadEnvConfig`). Lancement :

```bash
# Contre la production (recommandé pour valider le déploiement)
PLAYWRIGHT_BASE_URL=https://pashove.com npx playwright test e2e/theme-editor.spec.ts --project=chromium

# Ou contre le serveur local (Playwright démarre Next en dev)
npx playwright test e2e/theme-editor.spec.ts --project=chromium
```

Le parcours couvre : ouverture du Studio sur un thème existant, vérification
du rail (Structure, Paramètres du thème, Code, PASHOVE AI), ajout d'une
bannière et modification du titre, blocs imbriqués (Blocs libres → Groupe →
Titre), panneaux Paramètres du thème / Code > Fichiers / IA > Modifier,
sélecteur de marché, sélecteur de pages et boutons d'édition des ressources,
enregistrement, parcours mobile (tiroirs), publication optionnelle et contrôle
de la vitrine.
