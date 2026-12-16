# CLAUDE.md : veloNoeVpt (« Vélo 12 semaines »)

Ce fichier suffit pour comprendre le projet sans tout relire. Lis ensuite seulement les fichiers liés à ta tâche (voir « Où toucher pour… » en bas).

## En bref

- **Quoi** : une PWA installable (React 18 + Vite 5 + vite-plugin-pwa) pour suivre un plan vélo de **12 semaines, du 14/12/2026 au 07/03/2027**, synchronisée avec **Strava**. On y trouve :
  - le plan jour par jour ;
  - le ravito (glucides) de chaque séance ;
  - une review notée /10 des séances du jour ;
  - un onglet Nutrition : calories, macros, eau, muscu, **journal des repas** (texte libre, photo du plat, analyse IA optionnelle), idées de repas, calculateur de portions et suivi du poids.
- **En ligne** : https://noehoste.github.io/veloNoeVpt/. Le repo GitHub `NoeHoste/veloNoeVpt` est **public**.
- **Pas de backend.** Tout tourne dans le navigateur : OAuth Strava, appels à l'API, calculs. Toutes les données sont dans le `localStorage` de l'appareil (les photos de repas dans IndexedDB). Seule exception : l'analyse IA optionnelle appelle directement l'API Anthropic depuis le navigateur, avec la clé de l'utilisateur.
- **Langue** : toute l'interface, les commentaires et les messages de commit sont en **français**, avec tutoiement. Les nombres sont formatés en `fr-BE` (virgule décimale) et les dates en `JJ/MM`.
- **Projet frère** : `planV-lo` (repo `NoeHoste/planV-lo`, dossier voisin `../planVelo`) est la même app pour un autre plan (« 5 000 km »). Plusieurs fichiers sont **identiques** entre les deux et doivent le rester (voir « Code partagé »).

## Commandes

```bash
npm install
npm run dev       # serveur de dev
npm run build     # build de production dans dist/ (à lancer pour vérifier que tout compile)
npm run preview   # sert dist/
```

- Il n'y a ni tests automatisés, ni linter, ni TypeScript. On vérifie en faisant `npm run build`, puis en testant dans le navigateur.
- Un `.claude/launch.json` dans le dossier parent définit les aperçus `velonoevpt` (port 4174) et `planvelo` (port 4173).
- **Piège du service worker en aperçu** : après un rebuild, le SW peut continuer à servir l'ancien bundle. Pour le vider, désinscris-le et vide les caches dans la page :

  ```js
  navigator.serviceWorker.getRegistrations().then(r => r.forEach(x => x.unregister())); caches.keys().then(k => k.forEach(c => caches.delete(c)))
  ```

  Puis recharge la page.

## Déploiement

- Chaque push sur `main` lance `.github/workflows/deploy.yml` :
  1. `npm ci`
  2. `npm run build`
  3. `cp dist/index.html dist/404.html`
  4. `upload-pages-artifact`
  5. `deploy-pages@v4`
- Le `base` Vite vaut `/veloNoeVpt/` (dans `vite.config.js`, et en dur dans `index.html` pour les icônes).
- Le job **deploy de GitHub Pages reste souvent bloqué** en `deployment_queued`, puis échoue (« Deployment failed, try again later »). Relance-le jusqu'à ce qu'il réussisse, parfois 2 ou 3 fois :

  ```bash
  gh run rerun <id> -R NoeHoste/veloNoeVpt --failed
  ```

- Pour vérifier que c'est en ligne : récupère `assets/index-*.js` depuis la page et cherche-y une chaîne propre à ton changement (`curl … | grep -c "MaChaîne"`).
- Côté utilisateur, la PWA est en `autoUpdate`. La nouvelle version s'affiche après 1 ou 2 rechargements, ou après avoir fermé puis rouvert l'app installée.

## Règles impératives (sécurité et vie privée)

- Le **Client ID**, le **Client Secret** et les **jetons Strava** restent **uniquement dans le `localStorage`** de l'appareil. Ne les mets jamais dans le code, un `.env` commité ou un log.
- Même règle pour la **clé API Anthropic** (`ai.key`) : saisie dans Réglages, gardée uniquement dans le `localStorage`, jamais dans le code ni dans un `.env`.
- Le repo est public : **aucune donnée personnelle en dur** (poids, taille, âge, FC réelles, e-mail…). Le profil nutrition et les mesures vivent dans `localStorage`. Les seules valeurs par défaut du plan sont `DEFAULT_FCS = 182` et `DEFAULT_FCMAX = 202` dans `plan.js`, et elles sont modifiables dans l'app.
- Commits : utilise l'adresse noreply GitHub déjà présente dans l'historique, jamais l'e-mail personnel :

  ```bash
  git -c user.name="Noé Hoste" -c user.email="$(git log -1 --format=%ae)" commit -m "…"
  ```

- Après un test avec des données fictives dans le `localStorage` (clé `velonoevpt.*`), **nettoie-les**.

## Arborescence

```
index.html            point d'entrée Vite (titre, icônes en /veloNoeVpt/)
vite.config.js        base + manifest PWA (nom « Vélo 12 semaines »)
src/main.jsx          registerSW + rendu <App/>
src/App.jsx           état global, synchro Strava, onglets, fiche activité
src/styles.css        tout le CSS (thème sombre par défaut, clair via prefers-color-scheme)
src/data/
  plan.js             LE plan : dates, semaines, séances, zones, textes du guide, table des glucides, tests
  meals.js            FOODS (aliments des idées de repas), SLOTS (créneaux), MEALS (~25 idées de repas)
  foodDb.js           FOOD_DB (~85 aliments), DISH_DB (~75 plats complets), ALL_FOODS, CAT_BOUNDS
src/lib/
  storage.js          load/save/remove avec le préfixe « velonoevpt. », downloadFile
  strava.js           OAuth navigateur, API v3, synchro, streams, histogramme FC, polyline
  stats.js            helpers de dates et de formats, statut de chaque jour, stats par semaine, zones
  fuelCore.js         calcul générique du ravito (bidons, iso, gels, barres)       [PARTAGÉ]
  fuel.js             adaptation du ravito à ce plan (bidons de 550 ml, glucides lus dans le plan)
  reviewCore.js       moteur de review notée /10                                   [PARTAGÉ]
  reviewSpec.js       ce que chaque séance du plan attend (spec) + regroupement des activités du jour
  nutrition.js        besoins du jour (kcal, macros, eau), muscu, repas, tendance du poids
  portion.js          analyse d'un repas en texte libre, estimation, recherche d'aliments, solveur de portions
  journal.js          journal des repas (nutri.log) : ajout, suppression, totaux, repas récents
  photos.js           photos des repas : compression JPEG + stockage IndexedDB
  ai.js               analyse IA d'un repas (texte et/ou photo) avec le SDK Anthropic, chargé à la demande
  aiKey.js            lecture/écriture de la clé API Anthropic (localStorage)
src/components/
  Dashboard.jsx       Accueil
  PlanView.jsx        Plan (exporte aussi STATUS, DayDetail, DayRow)
  Activities.jsx      liste Strava + ActivityDetail (fiche plein écran)
  Progress.jsx        tests A/B, recalcul des zones, historique
  Nutrition.jsx       onglet Nutrition complet (dont MealCalc)
  MealLog.jsx         carte « 📒 Ce que j'ai mangé » : saisie, photo, IA, liste du jour
  Guide.jsx           zones, glucides, principes, règles
  Settings.jsx        Strava, FC, ravito, installation, exports
  Review.jsx          ReviewCard + DayReviews                                      [PARTAGÉ]
  Fuel.jsx            bloc « 🍌 Ravito » d'une séance                              [PARTAGÉ]
  Charts.jsx          Ring, ZoneBar, PlanWeeksChart, HistoryBars, StreamChart, RouteMap (SVG maison)
```

Les seules dépendances sont React et `@anthropic-ai/sdk`. Le SDK n'est chargé qu'au moment d'une analyse IA (`await import('../lib/ai')` dans `MealLog.jsx`) pour ne pas alourdir le bundle principal. Les graphiques et la carte sont en SVG fait main : n'ajoute pas de librairie sans bonne raison. Après un `git pull` qui ajoute une dépendance, lance `npm ci` avant `npm run build`.

## Code partagé avec planV-lo

Ces fichiers sont **identiques octet pour octet** à ceux de `../planVelo` : `src/lib/reviewCore.js`, `src/lib/fuelCore.js`, `src/components/Review.jsx`, `src/components/Fuel.jsx` et `src/main.jsx`.

- Si tu modifies l'un d'eux, applique la même modification dans l'autre projet (et déploie les deux), ou signale l'écart.
- Ce qui est propre à chaque plan va dans `reviewSpec.js`, `fuel.js` et `plan.js`.
- **Propres à veloNoeVpt** (n'existent pas dans planV-lo) : `nutrition.js`, `portion.js`, `journal.js`, `photos.js`, `ai.js`, `aiKey.js`, `meals.js`, `foodDb.js`, `Nutrition.jsx`, `MealLog.jsx` et `Progress.jsx`.

## Données du plan (`src/data/plan.js`)

- `PLAN_START = '2026-12-14'` (un lundi), `PLAN_END = '2027-03-07'`, `TEST_B_HR = 150`.
- **Zones FC** en % de la FCS (FC au seuil) dans `ZONE_DEFS`. Les bornes sont : Z1 < 0,81 ; Z2 0,81–0,895 ; Z3 0,895–0,94 ; Z4 0,94–1,0 ; Z5 ≥ 1,0.
  - `zonesFor(fcs)` donne les bornes en bpm `{bpmLo, bpmHi}`.
  - `zoneIndex(hr, zones)` renvoie l'indice de zone 0–4.
  - Les couleurs sont dans `ZONE_COLORS`.
- `KIND` liste les types de séance avec label, icône, couleur et `hard` (vrai pour test, tempo, seuil et vo2). Les types sont : `test, tempo, seuil, vo2, endu, souple, longue, recup, libre, run, rest`.
- `WEEKS` contient les 12 semaines `{n, start, phase, block, goal, hours, km}`. Les phases sont Base, Récup, Seuil, VO2max et Affûtage (couleurs dans `PHASE_COLORS`).
- `S`, interne, est le tableau des séances : `[date, type, titre, durée min, cible FC, glucides, ...keys]`.
  - La colonne glucides contient le total entre parenthèses, par exemple `"(55 g)"`. **`fuel.js` lit ce nombre** : garde ce format.
  - Les `keys` renvoient aux fiches de `SESSIONS` (`z2, tempo, seuil, vo2, sprints, velo, force, group, testA, testB`). La review s'en sert aussi : `testA`/`testB` pour les tests, et `sprints`, `velo` ou `force` pour les exercices à détecter.
  - Le titre est analysé par `reviewSpec.parseReps` pour trouver des blocs (« 3×10 min », « tempo 20 min »). Garde le caractère `×` (et non `x`).
- `DAYS` est la liste dérivée des 84 jours `{week, date, type, title, min, target, carbs, keys}`. Les jours absents de `S` deviennent `rest` (les lundis sont des jours de repos).
- `SESSIONS` contient les fiches détaillées des séances. `GUIDE` contient les sections de l'onglet Guide. `CARB_TABLE` est la table des glucides selon la durée. `TEST_WEEKS` donne les dates des tests A et B en S1, S8 et S12.

## Flux de données (`App.jsx`)

- **État global** : `activities` (Strava « allégées »), `hists` (histogrammes FC), `excluded` (ids de sorties exclues du plan), `settings` (`{fcs, fcmax, restHr}`), `connected`, `athlete`, `tab` (synchronisé avec `location.hash`) et `open` (activité affichée dans ActivityDetail).
- `stats = computeStats({activities, excluded, hists, fcs})` dans `lib/stats.js` renvoie :
  - `zones` ;
  - `days`, où chaque jour reçoit `act`, `actualMin` et un `status` parmi `upcoming | today | done | partial | missed | rest | extra` (une séance est `done` à partir de 80 % de la durée prévue) ;
  - `weeks`, avec heures et km faits, minutes prévues, `zones` (répartition), `current` et `past` ;
  - `planZones`, `beforeZones` (6 semaines avant le plan), `history` (12 dernières semaines), `curWeek`, `dayIndex`, `sessionsDone`, etc.
- **Synchro** :
  - au démarrage, `handleRedirect()` termine l'OAuth puis lance `sync` ;
  - ensuite toutes les 5 min quand l'onglet est visible, au retour au premier plan (si la dernière synchro date de plus de 60 s) et au retour du réseau ;
  - `syncActivities({full})` est **complète** (depuis le 01/10/2026) ou **incrémentale** (repart de la dernière activité − 7 jours).
- Après chaque synchro, `fillHists` télécharge en tâche de fond l'histogramme FC (secondes par bpm) d'au plus 15 sorties par passage, entre 6 semaines avant le plan et la fin du plan. Grâce à ces histogrammes, **changer la FCS recalcule toutes les zones sans rien re-télécharger**.
- `isBike(a)` = `sport_type` se termine par `Ride`. `isRun(a)` = se termine par `Run`. Seules les sorties vélo non exclues comptent pour le plan (`isCountedRide`).
- Les props passent explicitement d'App vers les écrans. Il n'y a ni contexte React ni store.

## Clés `localStorage` (toutes préfixées `velonoevpt.`)

| Clé | Contenu |
|---|---|
| `strava.config` | `{clientId, clientSecret}` (secret : jamais ailleurs) |
| `strava.tokens` | `{access_token, refresh_token, expires_at}` |
| `strava.athlete`, `strava.activities`, `strava.lastSync` | profil, activités allégées (`slim()` dans strava.js), horodatage |
| `hists` | `{activityId: {bpm: secondes}}` |
| `detail.<id>` | détail d'une activité (description, calories, laps…) mis en cache par ActivityDetail |
| `bins` | streams réduits pour la review, `{id: {at, b}}`, **25 activités max (LRU)** |
| `rpe` | `{groupKey: 1–10}`, ressenti saisi dans la review |
| `rvhist` | `{date: {kind, …métriques}}`, pour comparer avec la séance précédente du même type |
| `settings` | `{fcs, fcmax, restHr}` |
| `excluded` | ids d'activités exclues du plan |
| `checkins` | check-in du matin par date (FC au réveil, malade, douleurs) |
| `tests` | résultats des tests A et B (S1, S8, S12) saisis dans Progrès |
| `fuel` | préférences de ravito `{isoMax, nBottles, every, firstAt}` |
| `nutri.profile` | profil nutrition (voir plus bas) |
| `nutri.weights` | `{date: kg}` |
| `nutri.gym` | muscu forcée pour un jour donné : `{date: {off:true} \| {type, min}}` |
| `nutri.calc` | dernier texte saisi dans le calculateur, par créneau |
| `nutri.favs` | repas favoris du calculateur (8 max) |
| `nutri.log` | journal des repas `{date: [{id, t, slot, name, detail, foodId?, photo?, ai?, kcal, P, C, F}]}`, 180 jours gardés |
| `ai.key` | clé API Anthropic (secret : jamais ailleurs) |

Les **photos** des repas ne sont pas dans le `localStorage` (trop lourdes) mais dans la base IndexedDB `velonoevpt-photos`, magasin `photos`. L'entrée du journal ne garde que l'identifiant de la photo. Supprimer une entrée, ou la purge des entrées de plus de 180 jours, supprime aussi la photo.

Si tu ajoutes une donnée persistante, passe par `load` et `save` de `lib/storage.js`. Ajoute-la aussi à la sauvegarde `.json` de `Settings.jsx` si l'utilisateur doit pouvoir l'exporter. Cette sauvegarde inclut déjà `nutrition: {profile, weights, gym, journal}`, mais ni la clé IA ni les photos.

## Strava (`lib/strava.js`)

- `redirectUri = origin + BASE_URL`. L'app Strava doit avoir `noehoste.github.io` comme domaine de callback. Scope : `read,activity:read_all,profile:read_all`.
- Le jeton est rafraîchi automatiquement s'il expire dans moins de 60 s. Une erreur 401 efface les jetons (il faut se reconnecter). Une erreur 429 affiche « Limite de requêtes Strava atteinte » : **les quotas Strava sont bas**, évite les boucles d'appels.
- `getStreams(id)` récupère `time, distance, heartrate, watts, altitude, velocity_smooth, cadence`. `fetchHrHistogram(id)` ne récupère que `time` et `heartrate`.
- `slim(a)` définit les champs gardés pour une activité : `id, name, sport_type, trainer, start, start_local, distance, moving_time, avg_hr, has_hr, max_hr, avg_watts, np, device_watts, kj, cadence, elevation, polyline…`. Si tu as besoin d'un nouveau champ, ajoute-le ici. Il faudra une synchro complète pour qu'il apparaisse sur les anciennes activités.
- `setManualRefreshToken` permet de coller un refresh token à la main (dans Réglages).

## Ravito (`fuelCore.js` + `fuel.js`)

- **Matériel de ce plan** : uniquement des **bidons de 550 ml** (2 par défaut). L'iso ne va que dans des 550 ml, au maximum **90 g par bidon**. Gels de 30 g et de 45 g, barres de 20 g. Une prise toutes les 45 min, la première à 30 min.
- `fuelPlan(day)` lit les glucides visés dans `day.carbs`. Il ajoute un gel 30 imposé avant les intervalles ou le test (test A au départ ; vo2 à t = 15 min ; tempo et seuil à t = 10 min). Hydratation visée : 500 ml/h, 650 ml/h à partir du 01/03/2027. Au-delà des bidons emportés, il prévoit des bidons à remplir à la pause avec un sachet d'iso (`refillIso`).
- `buildFuel(...)` fonctionne ainsi :
  1. il choisit la plus petite combinaison de bidons qui couvre le besoin ;
  2. il dose l'iso pour ~55 % des glucides (tout en iso pour une sortie courte de moins de 2 h) ;
  3. il complète par des prises solides : barres plutôt en début de sortie, gels en fin ;
  4. il renvoie `{bottles, refill, dose, intakes[{t, items, note}], total, perHour, pack, sip}`.

## Review des séances (`reviewCore.js`, `reviewSpec.js`, `Review.jsx`)

- **Où elle s'affiche** :
  - à l'Accueil, carte « 📝 Review du jour » (`DayReviews` + `groupsForDate(today, …)`) ;
  - dans la fiche d'une activité, « 📝 Review de la séance » (`ReviewCard` + `groupForActivity`).
- **Regroupement** (`groupsForDate`) :
  - les activités du jour qui correspondent à la séance prévue (vélo, ou course si le jour est de type `run`) forment **un** groupe « prévu » avec `spec = specFor(day, zones)` ;
  - chaque autre activité forme un groupe « hors plan » (`spec: null`) avec `sport` (`bike | run | other`), `restDay`, `extraOnPlanned`, `otherLabel` et `otherWhy` (textes pour muscu, marche, natation…).
- **`specFor(day, zones)`** traduit une séance en attentes :
  - `kind, min, maxZone, capHr, reps{n, dur, zone, hrHi}, testDur, hrTarget, drills, cad` ;
  - testA : test de 30 min (`testDur: 1800`) ;
  - testB : Z2 à 150 bpm ;
  - seuil 2×20 : `hrHi = Z4lo + 5` ;
  - longue : plafond 165 ou 168 selon la cible ;
  - souple : cadence 88–102 ;
  - libre : `kind: 'free'` ;
  - run : plafond `Z3lo + 5`.
- **Pipeline** :
  1. `binStreams` découpe les streams en tranches de 5 s de temps en mouvement, mises en cache dans `bins`. Sans streams, `summaryBins` se rabat sur le résumé Strava et la review est marquée « limited ».
  2. `metrics` calcule la répartition par zone, la NP et le VI.
  3. `findReps` détecte les blocs (seuil d'Otsu sur la puissance lissée sur 30 s, ou sur la FC sans capteur de puissance).
  4. `countDrills` compte les exercices : sprints, vélocité (≥ 102 rpm) et force (< 66 rpm).
  5. `decoupling` mesure la dérive cardiaque. `bestWindow` donne le meilleur effort pour les tests. `efFor` compare l'efficacité aérobie aux sorties similaires des 90 derniers jours.
- **Note d'une séance prévue** : moyenne pondérée de `duration` 0,3, `intensity` 0,5 et `execution` 0,2 (avec des parties `reps` ou `test` selon les cas), arrondie à 0,5.
  - Le temps passé au-dessus de la zone autorisée est pénalisé (facteur 3 en récup, 4 sinon).
  - Le temps passé dans les blocs prévus n'est pas compté comme trop dur.
  - Sans FC, la note utilise le RPE saisi.
- **Note d'une séance hors plan** : base 7,5. Le type est déduit de la répartition par zone (`recup / endu / long / tempo / seuil / vo2`).
  - −1,5 pour la « zone grise » : Z3 sans structure.
  - Si au moins 2 blocs tempo d'au moins 240 s sont détectés, la sortie devient « Sortie avec N blocs tempo », sans pénalité.
  - Jour de repos : −2, ou seulement −0,5 si la sortie est courte et facile.
  - La note reste entre 2 et 9,5.
- `reviewSession` renvoie `{planned, score, verdict, label, kind, kindLabel, summary, parts, share, worked, good, improve, progress, next, data, limited}`. `ReviewCard` affiche le tout avec un curseur RPE et enregistre les métriques dans `rvhist`.

## Nutrition (`nutrition.js`, `Nutrition.jsx`)

- **Profil** : `DEFAULT_PROFILE = {weight, height, age, sex:'h', goal:'perf', pace:0.25, job:'assis', bed:true, gymDays:[], gymMin:60, gymType:'full'}`. Tant que le poids, la taille et l'âge ne sont pas remplis, `dayNeeds` renvoie `null` et l'écran affiche le formulaire de profil.
- `GOALS` : `perte` (protéines 2,2 g/kg), `perf` (1,8), `maintien` (1,6), `muscle` (2,0). `JOBS` : facteur d'activité (NEAT) de 1,35, 1,5 ou 1,65.
- **`dayNeeds(date, profile, activities, excluded, zones, today)`** :
  - **Métabolisme de base** : Mifflin-St Jeor × facteur du métier.
  - **Dépense d'entraînement** :
    - activités Strava du jour : kJ ≈ kcal si capteur de puissance, sinon MET selon la zone de FC ;
    - séance prévue pas encore faite (`pending`) : MET par type ;
    - muscu : `GYM_TYPES` (haut, jambes, full, gainage) avec leur MET.
  - Les activités de muscu sont exclues des heures de vélo (`isGymAct` : WeightTraining, Workout, Crossfit, HIIT). `doneMin` ne compte que le vélo et la course.
  - **Muscu du jour** (`resolveGym`) : par priorité, une activité Strava, puis le choix fait pour ce jour (`nutri.gym`), puis les jours habituels du profil (1 = lundi).
  - **Ajustement selon l'objectif** :
    - `perte` : déficit selon le rythme (`pace × 7700 / 7`, au plus 550). Il est surtout appliqué les jours de repos ou faciles, et **presque nul le jour d'une séance clé et la veille** (×0,3). Pas de déficit si l'IMC est sous 18,5 (avertissement sous 20).
    - `muscle` : +250, ou +400 si `pace ≥ 0,5`.
  - **Macros** :
    - protéines : g/kg de l'objectif, +0,2 un jour de muscu, 2,4 au maximum ;
    - glucides : 3 à 9 g/kg selon les heures d'entraînement, +0,5 pour une séance dure, + la valeur de `GYM_TYPES.carbs`, +1 si une grosse séance arrive demain, −0,5 en perte un jour facile ;
    - lipides : le reste, entre 0,8 et 1,4 g/kg. S'il faut remonter les lipides, un plancher de glucides s'applique et peut faire remonter les kcal.
  - **Eau** : `max(1800, 30 ml/kg)` + ce qu'on boit sur le vélo (d'après `fuelPlan`) + 300 ml par heure d'entraînement.
  - Renvoie aussi `bikeCarbs` (les glucides du ravito, retirés des repas dans le calculateur) et des `notes` (alertes : jambes la veille d'une séance clé, etc.).
- **Repas** :
  - `slotPlan` répartit la journée entre pdj, dej, col, din et soir : 25/30/15/25/5 % un jour d'entraînement, 25/33/10/27/5 sinon ; sans collation du soir, sa part va au dîner.
  - `pickMeal` choisit une idée de `MEALS` selon ses tags `hc/lc/pre/post` et la met à l'échelle de la cible (×0,6 à ×1,8). Le bouton 🔄 passe à l'idée suivante.
  - `fmtItem` formate les quantités et gère l'élision « d' ».
- **Poids** : `weightTrend` compare la moyenne des 7 derniers jours à celle de la semaine d'avant. `projection` estime le poids à la fin du plan.
- **Ordre des sections dans l'écran** :
  1. profil ;
  2. choix du jour (aujourd'hui, demain, +2) ;
  3. kcal, avec la répartition et le choix de muscu (GymPicker), et « Mangé X kcal · reste Y kcal » dès qu'il y a des entrées dans le journal ;
  4. **MealLog** (journal des repas) ;
  5. eau ;
  6. autour de la séance ;
  7. **MealCalc** (calculateur de portions, avec un bouton « ✅ J'ai mangé ça » qui ajoute le résultat au journal) ;
  8. idées de repas ;
  9. suivi du poids ;
  10. « Rester performant ».
- À l'Accueil, une carte compacte « 🍽️ Nutrition du jour » affiche l'objectif et ce qui reste à manger, et renvoie vers l'onglet `food`.

## Journal des repas (`MealLog.jsx`, `journal.js`, `photos.js`, `ai.js`)

- On choisit un créneau, on décrit le repas en texte libre et/ou on ajoute une **photo du plat**. L'app affiche une estimation ligne par ligne (quantités modifiables), puis on l'ajoute au journal du jour.
- **Sans IA** : `parseMeal` puis `estimateMeal` donnent les quantités écrites, ou à défaut une portion normale ajustée par les mots « gros », « un peu »… La photo est seulement gardée avec le repas.
- **Avec IA** (si une clé est enregistrée) : le bouton « ✨ Analyser avec l'IA » appelle `analyzeMeal({text, imageBase64})`.
  - Modèle `claude-opus-5-5` via `client.beta.messages.create`, avec sortie JSON structurée (`output_config.format` + schéma) et `dangerouslyAllowBrowser: true` (la clé appartient à l'utilisateur et reste chez lui).
  - Renvoie `{note, items[{name, g, kcal, P, C, F}]}`. Les erreurs de clé, de quota et de réseau sont traduites en messages français.
  - La photo est compressée avant l'envoi (`compressImage` : 1024 px max, JPEG qualité 0,75).
- Raccourcis : réajouter un repas récent en un tap (`recentEntries`), et « 🍌 + Ravito de la sortie » qui ajoute les glucides du ravito (`n.bikeCarbs`).
- Avant de toucher à l'appel IA (modèle, paramètres, SDK), consulte la documentation à jour de l'API Claude plutôt que ta mémoire.

## Calculateur de portions (`portion.js`, `foodDb.js`, `MealCalc` dans `Nutrition.jsx`)

- L'utilisateur tape son repas (« riz poulet brocolis », « 2 oeufs pain », « pâtes bolognaise ») et l'app donne les quantités pour atteindre la cible du créneau.
- **Cible du créneau** :
  - kcal : `(kcal − bikeCarbs×4) × part du créneau` ;
  - P : `P × part` ;
  - C : `(C − bikeCarbs) × part` ;
  - F : `F × part`.
  - Le créneau est choisi automatiquement selon l'heure.
- **`parseMeal(text)`** comprend des phrases libres comme « 2 steaks au fromage de 120 g chacun avec quelques pommes de terre et de la salade » :
  1. normalisation (`norm`, `prep`) : minuscules, sans accents, œ → oe, « 2steaks » → « 2 steaks », « c. à s. » → `cas`. Les mots de liaison (`FILLER` : de, la, au, avec…) sont ignorés et les pluriels ramenés au singulier, si bien que « pâtes à la bolognaise » = « pâtes bolognaise » ;
  2. reconnaissance des aliments **et des plats** de `ALL_FOODS`, alias le plus long d'abord ;
  3. quantités placées avant ou après l'aliment : poids et volumes (g, kg, ml, cl, dl, l), cuillères (`cas`, `cac`), scoop, tranche, poignée, portion, pièces (« 2 steaks », « 3 œufs », nombres en lettres), « chacun » (2 × 120 g), et multiplicateurs (`MULT` : un peu ×0,5, gros ×1,3, double ×2…).
  - Renvoie `{items[{food, qty, count, mult, explicit}], unknown, dishes}`. Les mots inconnus (hors `STOP`) sont affichés comme « Pas reconnu (ignoré) ».
- `estimateMeal(items)` (pour le journal) donne les quantités sans chercher à atteindre une cible. `searchFoods(query)` cherche un aliment ou un plat en tolérant une faute de frappe (les plats passent devant). `defaultGrams` et `macrosFor` donnent la portion par défaut et les macros pour un poids.
- **Format d'un aliment dans `FOOD_DB`** : `F(id, nom, aliases[], kcal, P, G, L /100 g, cat, {raw, rawMeat, unit:[nom, g], slice, scoop, ml, min, max, def})`.
  - Catégories : `p` protéines, `c` glucides, `f` lipides, `v` légumes, `x` sauce ou condiment (quantité fixe), `d` plat complet.
  - `CAT_BOUNDS` donne les bornes par défaut de chaque catégorie.
  - `raw` est le facteur cuit → cru (féculents). `rawMeat` sert à la viande (÷ 0,75).
- **Plats complets (`DISH_DB`)** : `D(id, nom, aliases[], kcal, P, G, L /100 g, portion g, {unit, whole, ml, veg})`. Un plat (lasagnes, spaghetti bolognaise, carbonara, burger, poke…) reste **un seul aliment** avec les macros moyennes du plat entier ; il n'est plus décomposé en ingrédients. Ses bornes vont de 0,4 à 1,8 × la portion. `veg: true` signale qu'il contient déjà des légumes.
  - Un même alias ne doit pas exister à la fois dans un plat et dans un aliment : le plus long gagne, mais l'ambiguïté donne des résultats surprenants. Mets dans les alias du plat les formes courantes (« pates bolognaise », « spaghetti bolo »…).
- **`solvePortions(items, target)`** : moindres carrés bornés par descente coordonnée sur P, C, F et kcal (poids 1 ; 0,8 ; 0,4 ; 1,2). La solution est tirée vers les portions par défaut, fortement pour les légumes. Les quantités imposées et les `x` sont fixes. Les résultats sont ensuite arrondis à des valeurs lisibles (unités, œufs par 50 g, pas de 5 ou 10 g).
- `portionAdvice` produit les conseils : pas de féculent, peu de protéines, pas de légumes (déjeuner et dîner), repas trop maigre (astuce huile), écart de ±15 % avec la cible.
- **Pour ajouter un aliment ou un plat** : modifie `foodDb.js` uniquement (`FOOD_DB` ou `DISH_DB`). Teste ensuite quelques phrases, soit dans l'app, soit avec un petit script node, par exemple un bundle esbuild de `portion.js` dans le dossier scratchpad.

## Autres écrans

- **Accueil** (`Dashboard.jsx`) :
  - semaine et phase en cours (anneau des heures) ;
  - séance du jour avec `DayDetail` et le ravito ;
  - **Review du jour** ;
  - « prochaine séance » ;
  - carte Nutrition du jour (objectif et reste à manger) ;
  - `CheckIn` du matin (FC au réveil comparée à `settings.restHr`, malade, douleurs → règles d'adaptation) ;
  - part du temps en Z1+Z2 (objectif ~80 %) ;
  - graphique des 12 semaines ;
  - dernière sortie.
- **Plan** (`PlanView.jsx`) : semaines par bloc, lignes `DayRow` avec statut (`STATUS`), et `DayDetail` (fiches `SESSIONS` + `<Fuel/>`).
- **Activités** (`Activities.jsx`) : liste et filtre, exclusion d'une sortie du plan. `ActivityDetail` affiche la carte, les courbes, le temps par zone, les laps et la review.
- **Progrès** (`Progress.jsx`) :
  - saisie des tests A et B (S1, S8, S12) et comparaison à S1 ;
  - test A : FCS = FC moyenne des 20 dernières minutes, avec un bouton pour recalculer les zones ;
  - test B : vitesse à 150 bpm ;
  - historique sur 12 semaines.
- **Guide** : contenu statique tiré de `plan.js` (zones calculées avec la FCS de l'utilisateur).
- **Réglages** : identifiants Strava et connexion, FCS / FC max / FC au réveil, préférences de ravito, clé API Anthropic pour l'analyse IA (optionnelle), installation de la PWA, exports `.ics` (calendrier des séances), `.csv` (activités) et `.json` (sauvegarde complète).

## Conventions de code

- Code JS/JSX compact. Les fonctions de calcul sont pures dans `lib/` et les composants dans `components/`. Les données statiques vont dans `data/`.
- Pas de point-virgule, des apostrophes simples, des fonctions fléchées courtes, des noms courts mais explicites. Commentaires en français.
- Dates en chaînes ISO locales `YYYY-MM-DD`. Pour calculer sur les dates, utilise `addDays`, `diffDays` et `mondayOf` de `stats.js` (ils passent par midi pour éviter les décalages d'heure d'été).
- CSS : un seul fichier `styles.css` avec des variables (`--accent`, `--card`, `--muted`, `--ok`, `--warn`, `--bad`…). Classes courantes : `card`, `stack`, `chip`, `btn`, `pill`, `muted`, `small`, `alert`. Les sections propres à une fonctionnalité ont un préfixe (`rv-*` pour la review, `calc-*` pour le calculateur, `fuel*`, `kcal-*`, `macro-*`).
- Mise en page mobile d'abord (largeur max 760 px), barre d'onglets en bas.
- Textes affichés : français naturel avec tutoiement et unités espacées (« 30 g », « 150 bpm », « 1 h 30 »). Les dates sont affichées en `JJ/MM`.

## Où toucher pour…

- **Changer une séance ou une date du plan** : `S` dans `data/plan.js`. Garde le format des glucides `(NN g)` et le `×` dans les titres à blocs.
- **Changer la logique du ravito** : `fuel.js` pour ce plan, `fuelCore.js` pour le calcul lui-même (partagé avec planV-lo).
- **Changer ce qu'une séance attend dans la review** : `reviewSpec.js`. Pour changer la notation elle-même : `reviewCore.js` (partagé avec planV-lo).
- **Changer le calcul des calories, macros ou de l'eau** : `dayNeeds` dans `nutrition.js`.
- **Ajouter une idée de repas** : `MEALS` dans `data/meals.js`. Ses aliments doivent exister dans `FOODS`, la liste des idées de repas, distincte de `FOOD_DB`.
- **Ajouter un aliment ou un plat (calculateur et journal)** : `FOOD_DB` / `DISH_DB` dans `data/foodDb.js`.
- **Changer l'analyse IA des repas** : `lib/ai.js` (prompt, schéma JSON, modèle).
- **Ajouter un onglet** : `TABS` et le rendu conditionnel dans `App.jsx`.
- **Ajouter un champ Strava** : `slim()` dans `strava.js`.

## Vérifié et non vérifié

- **Vérifié** : le build passe. Ont été testés dans l'aperçu avec des données fictives : les reviews (séances prévues et hors plan), la nutrition (objectifs, muscu via Strava, jours habituels et choix du jour) et le calculateur (une quinzaine de plats). Le déploiement est en ligne.
- **Non vérifié** : le parcours avec un vrai compte Strava de bout en bout depuis les dernières fonctionnalités, le fonctionnement hors ligne, et l'analyse IA avec une vraie clé (le journal, l'IA et les photos ont été ajoutés dans les commits du 14 et du 15/12).
