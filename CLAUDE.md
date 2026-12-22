# CLAUDE.md : veloNoeVpt (« Mon plan sport »)

Ce fichier suffit pour comprendre le projet sans tout relire. Lis ensuite seulement les fichiers liés à ta tâche (voir « Où toucher pour… » en bas).

## En bref

- **Quoi** : une PWA installable (React 18 + Vite 5 + vite-plugin-pwa) qui **génère un plan d'entraînement sur mesure** pour n'importe quel utilisateur : vélo, course à pied, natation, triathlon et musculation, synchronisé avec **Strava**. On y trouve :
  - un **onboarding** au premier lancement : sports → jours disponibles et séances par sport (+ jours préférés facultatifs par sport) → split de muscu et séance jambes → **objectif par sport** et durée → glucides dispo et bidons → nutrition oui/non (+ profil) → Strava → niveau (+ chrono récent et allures en course) → résumé ;
  - un plan généré semaine par semaine (périodisation en blocs), visible dans un **calendrier** ; un clic sur un jour ou une séance ouvre la **fiche séance** (déroulé, zones, ravito calculé avec les produits de l'utilisateur), où l'on peut **modifier** (type + distance, le reste est recalculé), **décaler** ou **supprimer** la séance ;
  - une review notée /10 des séances vélo et course ;
  - un onglet Nutrition optionnel : calories et macros calées sur les séances du jour, eau, **journal des repas** (texte, photo, IA optionnelle), calculateur de portions, idées de repas, poids.
- **En ligne** : https://noehoste.github.io/veloNoeVpt/. Le repo GitHub `NoeHoste/veloNoeVpt` est **public**.
- **Pas de backend.** Tout tourne dans le navigateur. Toutes les données sont dans le `localStorage` (photos dans IndexedDB). Appels directs depuis le navigateur : Strava, l'API Anthropic (analyse IA optionnelle) et Intervals.icu (récupération optionnelle), chacun avec la clé de l'utilisateur.
- **Limite connue** : sans backend, chaque utilisateur doit créer sa propre application API Strava (Client ID / Secret) pour se connecter.
- **Langue** : interface, commentaires et commits en **français**, avec tutoiement. Nombres en `fr-BE`, dates en `JJ/MM`.
- **Projet frère** : `planV-lo` (dossier voisin `../planVelo`). Seul `main.jsx` reste identique ; `reviewCore.js` et `Review.jsx` ont divergé (voir « Code partagé »).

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
- Même règle pour la **clé Intervals.icu** (`intervals.key`).
- Même règle pour la **clé API Anthropic** (`ai.key`) : saisie dans Réglages, gardée uniquement dans le `localStorage`, jamais dans le code ni dans un `.env`.
- Le repo est public : **aucune donnée personnelle en dur** (poids, taille, âge, FC réelles, e-mail…). Le profil nutrition et les mesures vivent dans `localStorage`. Les seules valeurs par défaut sont `DEFAULT_FCS = 172` et `DEFAULT_FCMAX = 190` dans `data/sports.js`, remplacées par l'estimation Strava ou la saisie de l'utilisateur.
- Commits : utilise l'adresse noreply GitHub déjà présente dans l'historique, jamais l'e-mail personnel :

  ```bash
  git -c user.name="Noé Hoste" -c user.email="$(git log -1 --format=%ae)" commit -m "…"
  ```

- Après un test avec des données fictives dans le `localStorage` (clé `velonoevpt.*`), **nettoie-les**.

## Arborescence

```
docs/                 documentation des algorithmes (niveau, objectifs, volume, séances, ravito, nutrition, portions, review) : à tenir à jour quand une formule change
index.html            point d'entrée Vite (titre, icônes en /veloNoeVpt/)
vite.config.js        base + manifest PWA (nom « Mon plan sport »)
.claude/launch.json   aperçu « velonoevpt » (vite dev, port 4174)
src/main.jsx          registerSW + rendu <App/>
src/App.jsx           état global, onboarding ou app, synchro Strava, onglets, fiche séance, fiche activité
src/styles.css        tout le CSS (thème sombre par défaut, clair via prefers-color-scheme)
src/data/
  sports.js           SPORTS (libellés, couleurs), KIND (types de séance), zones FC, PHASES, GYM_SPLITS / GYM_DAYS (types de séance, sans exercices imposés), FUEL_PRESETS
  meals.js            FOODS, SLOTS, MEALS (idées de repas)
  foodDb.js           FOOD_DB, DISH_DB, ALL_FOODS, CAT_BOUNDS (calculateur et journal)
src/lib/
  dates.js            helpers de dates (todayISO, addDays, mondayOf, nextMonday, weekday, formats)
  storage.js          load/save/remove (préfixe « velonoevpt. »), downloadFile
  setup.js            réglages de l'onboarding (getSetup/saveSetup), fuelProducts, bottleCfg / ownedBottles / bottlesLabel, jours dispo (availOf, freqOf, prefOf, spreadDays, weekDays)
  rotate.js           rotation des jours d'une semaine à l'autre (`candidates`, `recoveryCost`, `chooseDays`, `pinDays`, `daysOf`)
  gpx.js              lecture d'un GPX (distance, D+ lissé à 3 m, nom) pour la séance perso
  planGen.js          LE générateur de plan (generatePlan, planRange, carbsFor, goalVolume)
  workouts.js         bibliothèque de séances : formats de fractionné par type (`FORMATS`, `intervals`), temps d'effort par niveau (`WORK`, `progress`), types par objectif et phase (`qType`, `q2Type`), variantes des footings, sorties et sorties longues, natation (`swimSession`)
  goals.js            objectifs par sport (GOAL_TYPES, goalOf, migrateGoals, raceList), allures VDOT (runContext, runPaces, raceTime), volumes de pointe, consignes muscu (gymRx)
  tri.js              triathlon : formats (TRI), réglages (`triOn`, `triGoalOf`), volume global (`triPeak`, `triShares`), séances par semaine (`triFreq`), semaine type (`triLayout`)
  triGen.js           plan de triathlon (`generateTri`), séances propres au triathlon (`triSession`), temps prévus (`triSplits`), `triVolume`
  planStore.js        plan généré en cache + localStorage (getPlan, setPlan, sessionsOn)
  level.js            évaluation du niveau par sport depuis Strava (evaluateLevels), sportOf
  strava.js           OAuth navigateur, API v3, synchro (26 semaines), streams, histogramme FC
  stats.js            statut de chaque séance (séance faite la veille ou le lendemain comprise : `doneOn`), stats par semaine et par sport, zones, forme ; ré-exporte dates.js
  load.js             charge de chaque activité (TSS, TRIMP), forme / fatigue / fraîcheur (`fitness`, CTL 42 j, ATL 7 j)
  adapt.js            adaptation de la semaine chaque lundi (`adaptWeek`, `undoAdapt`, `adaptNote`) : séances manquées, inactivité, fatigue
  measures.js         meilleurs efforts Strava (VDOT), courbe de puissance (FTP), relation FC / allure
  fueling.js          ravito d'une séance avec les produits et bidons de l'utilisateur
  reviewCore.js       moteur de review notée /10 (dérivé de planV-lo : blocs de course jugés à l'allure en plus)
  reviewSpec.js       ce que chaque séance attend (spec) + regroupement des activités du jour
  nutrition.js        besoins du jour (kcal, macros, eau), muscu, repas, poids
  portion.js, journal.js, photos.js, ai.js, aiKey.js   calculateur, journal, photos, IA
  intervals.js        Intervals.icu : clé, synchro des données de récupération (`syncWellness`, 60 j, 30 min mini entre deux appels), verdict du jour (`recovery`, `recoveryAdvice`), séries 14 j (`series`)
src/components/
  Onboarding.jsx      questionnaire (aussi utilisé pour « Modifier mon plan », à partir d'une étape)
  SportFold.jsx       bloc repliable d'un sport à l'onboarding (Objectifs, Niveau) : un seul ouvert à la fois, résumé sur une ligne ; choisir un objectif sans détail (`needsDetails`) ouvre le sport suivant
  GoalPicker.jsx      bloc objectif d'un sport (GoalBlock, goalMissing), et allures de course + réalisme (RunPaces)
  TriBlock.jsx        triathlon à l'onboarding : TriGoal (objectif), TriVolume (volume global), TriTimes (temps prévus), triMissing, triSummary
  Today.jsx           Aujourd'hui : séance(s) du jour, review, nutrition, prochaine séance, semaine
  CalendarView.jsx    calendrier mensuel + récap de la semaine (WeekSummary) + liste (SessionRow)
  Sheet.jsx           fiche plein écran commune (séance, activité, review) : fond bloqué, Échap, gros bouton Fermer collant (barre pleine avec le titre dès qu'on fait défiler, pour que rien ne passe sous la croix), glisser vers le bas pour fermer
  SessionSheet.jsx    fiche séance plein écran (onglets si plusieurs séances le même jour), STATUS
  CustomSession.jsx   séance perso : CustomForm (création / modification) et CustomSheet (fiche de création)
  Fuel.jsx            bloc « 🍌 Ravito » d'une séance
  Activities.jsx      liste Strava (filtre par sport) + ActivityDetail
  Nutrition.jsx       onglet Nutrition (dont MealCalc), MealLog.jsx (journal)
  WellnessSheet.jsx   fiche d'une donnée de récupération (`METRICS` : sommeil, VFC, FC repos, VO2max, pas) : graphique 14 / 30 / 60 j à curseur (glisser le doigt, pointer events, ne ferme pas la fiche), moyenne, tendance 7 j, min / max, liste jour par jour
  Profile.jsx         onglet « Dashboard » (hash `profile`) : raccourcis vers les sections, Ma forme (forme / fatigue + sommeil, VFC, FC repos, VO2max sur 14 j), Mon plan, Cardio et zones, Nutrition (on/off, clé IA), Connexions (Strava, Intervals.icu), L'app (installation, exports, reset)
  Review.jsx          useReview, ReviewBody, ReviewCard, ReviewButton (bouton note → fiche plein écran), DayReviews
  Icons.jsx           famille d'icônes unique (Ico, base Svg) : interface et onglets (home, calendar, food, stopwatch, dash) ; pas d'emoji dans l'interface
  Tile.jsx            tuile chiffre + barre de progression (Nutrition, Profil)
  Charts.jsx          StreamChart, RouteMap… (SVG maison)
  SportIcon.jsx       icônes de sport (SportIcon, SportLabel) sur la base Svg d'Icons.jsx : vélo, chaussure, nageur, haltère ; pas d'emoji pour les sports
```

Dépendances : React et `@anthropic-ai/sdk` (chargé seulement au moment d'une analyse IA). Pas de librairie de graphiques.

## Code partagé avec planV-lo

- Reste **identique octet pour octet** à `../planVelo` : `src/main.jsx`. Si tu le modifies, reporte la modification dans l'autre projet ou signale l'écart.
- `Review.jsx` (hook `useReview`, `ReviewBody`, `ReviewButton`, emoji retirés) et `reviewCore.js` (emoji retiré d'un verdict, puis blocs de course jugés à l'allure `findPaceReps` et footing jugé aussi à l'allure le 19/12/2026) ont divergé de planV-lo.
- `Fuel.jsx` a été réécrit et `fuelCore.js` supprimé lors de la refonte multi-sport : ils ne sont **plus** partagés.

## Générateur de plan (`lib/planGen.js`)

- **Jours** : `setup.avail` (jours dispo), `setup.freq[sport]` (séances / semaine) et, facultatif, `setup.pref[sport]` (jours préférés, seulement parmi les dispo ; sinon « le plan choisit »). `spreadDays(sports, avail, freq, pref)` en déduit `setup.days` en deux passes : 1) les jours préférés de tous les sports ; 2) les autres séances, d'abord sur les jours encore vides (charge ×6), puis en étalant chaque sport (éviter deux jours de suite) ; 1re séance d'endurance le week-end. `getSetup` recalcule toujours `days` depuis `avail` / `freq` / `pref`. Le générateur place ensuite les rôles (longue, qualité…) dans ces jours.
- **Rotation des jours** (`lib/rotate.js`, `setup.vary`, activée par défaut, 22/12/2026) : chaque semaine a sa répartition, récupération d'abord (coût calculé avec les vraies séances et la semaine d'avant), variété ensuite, toujours dans les dispos et jours préférés. `setup.days` ne sert plus qu'aux nombres de séances et à l'exemple de l'onboarding. `plan.layout[lundi]` garde les jours : **passe toujours le plan en cours à `generatePlan(setup, today, old)`** quand tu régénères, sinon la semaine commencée est rebattue. Triathlon : 4 semaines types qui tournent (`triSlots(s, lundi, turn)`). Détails : `docs/04` et `docs/10`.
- **Entrée** : le `setup` de l'onboarding : `{done, sports, days{bike,run,swim,gym: [1–7]}, gym{split, legs: yes|light|no, min}, goal{weeks}, goals{run, bike, swim, gym}, start, levels{sport: {n 1–4, source, weeklyMin, speed, pace, swimPace, longest, raceKm, raceTime…}}, fuel{items{id:{on,g}}, bottles{max, owned[{ml, n}]}, flasks{max, owned[{ml, n}]}}, nutrition}`.
- **Objectifs par sport** (`lib/goals.js`, `setup.goals`, valeurs par défaut `DEFAULT_GOALS`) :
  - course : `race {km, time (s, facultatif), date, name, elev (trail : ≥ 15 m/km, `isTrail`)}` · `start` (débuter : course/marche jusqu'à 30 min d'affilée) · `progress` · `health` ;
  - vélo : `event {km, elev, date, name}` (cyclosportive) · `power {ftp?}` · `endurance` · `health` ;
  - natation : `distance {m, date?, name}` · `technique` · `speed` · `health` ;
  - muscu : `sport` (complément) · `strength` · `muscle` · `health` → consignes séries × reps, repos, réserve par phase (`gymRx`), stockées dans `session.rx`.
  - Triathlon : sport à part entière, `setup.tri` `{on, goal: race|progress, format: XS|S|M|L|XL, date, name, elev, aim: finish|perf, weak, vol, fromStart, freqTouched}`. `setup.sports` contient quand même swim, bike et run ; `goalOf` en déduit les 3 objectifs. `generatePlan` passe alors par `generateTri` : volume global partagé, semaine placée d'un bloc (`planDays` / `triSlots` au lieu de `spreadDays`), enchaînements (deux séances le même jour avec `brick: true`, qui se décalent ensemble), séances `allure` aussi à vélo et en natation (`pw` = part de la FTP sur l'étape, `repZ` = zone des blocs pour la review). Hors triathlon, le plan ne change pas. Détails : `docs/10` (trail : `docs/02`).
  - Les anciens réglages (un seul `goal.type`) sont convertis par `migrateGoals` dans `getSetup`. `setup.goal` ne sert plus qu'à `weeks` (durée sans épreuve).
- **Plage** : `planRange` → début = `start` ou lundi prochain ; durée = `goal.weeks`, ou jusqu'à la **dernière épreuve datée** (`mainRace`, 3 à 30 semaines).
- **Semaines** : blocs de 4 (3 de charge ×1 / 1,08 / 1,15 puis 1 « Récup » ×0,68), phases Base → Développement → Spécifique, puis « Affûtage » si épreuve : 1 semaine (5–10 km, natation, cyclo < 4 h), 2 (semi, cyclo longue) ou 3 (marathon). Pas de Récup juste avant l'affûtage. Objectif « forme » partout : jamais de Spécifique.
- **Contexte par sport** (`sportCtx`) : chaque sport a ses propres phases. Une épreuve qui n'est pas la dernière a son affûtage et une semaine de récup après ; après sa course, le sport repasse sur un objectif sans date. Jour J (`buildRace`, type `race`) : remplace tout ce jour-là, la veille est courte et facile dans le même sport, les séances dures ou longues de l'avant-veille sont allégées, pas de muscu jambes dans les 2 jours avant.
- **Course à pied, allures** : méthode VDOT de Daniels (`vdotOf`, `raceTime`, `runPaces` : E, R, L, Tp, T, I). Forme actuelle (`currentVdot`) : chrono récent saisi (étape Niveau ou séance de test) > meilleurs efforts Strava (`vdotEff`) > relation FC / allure (`vdotHr`) > allure Strava (vue comme ~72 % de la VO2max) > niveau (voir `lib/measures.js`). Gain réaliste par semaine selon la forme réelle (`gainPerWeek(VDOT)`, pas le niveau déclaré) → `feas` : easy / ok / hard / too, et un chrono visé réaliste (`plannedTime`). Les allures d'entraînement montent de la forme actuelle vers la forme visée **par paliers** (au début de chaque bloc, +1 point de VDOT au plus), sans jamais descendre sous la forme actuelle. Chaque étape de course porte `pace: [rapide, lent]` (s/km) et la séance un `pace` principal ; la distance est la somme des étapes à leur allure (`runKm`).
- **Course à pied, séances** selon la distance (`qType`, tableau dans `docs/04`) : Base tempo / côtes, Développement seuil / VMA, Spécifique `allure` en alternance avec seuil, VMA ou tempo ; trail : côtes, montées et descentes, marche active (séries à l'allure de l'épreuve, `ALLURE` en mètres, au plus ~70 % de la séance), sortie longue avec un bloc à allure semi / marathon une semaine sur deux, affûtage avec une petite séance à allure.
- **Prépa d'une course à pied** (`weeklyTarget(...).peak`) : le volume choisi est le **volume de pointe** (proposé : `runPeakKm` selon distance et niveau). `peakCurve` part du volume actuel (Strava, sinon repère du niveau) et monte de 8 %/semaine de charge au plus, plateau sur les 2 dernières semaines de charge, récup −25 %, puis affûtage. La sortie longue suit sa propre courbe jusqu'à `runLongKm` (plafond 3 h, au plus 40 / 45 / 60 % du volume de la semaine en 5–10 km / semi / marathon). Même principe pour la sortie longue vélo (80 % de la durée estimée de la cyclo, `bikeEventMin`) et la nage longue (distance visée +10 %). `goalVolume` donne l'aperçu (départ, pic, affûtage) à l'onboarding.
- **Rôles par sport** selon le nombre de jours : longue, qualité (type choisi par `qType` selon le sport, la phase, le niveau et l'objectif, en alternant une semaine sur deux), endurance, souple, récup. Les jours sont choisis par `penalty()` : longue le week-end, séance dure loin de la longue et des séances dures des autres sports déjà placés (ordre vélo, course, natation).
- **Niveau et volume sont séparés** (étape `levels`, composant `VolumePicker`) : le niveau `levels[sport].n` ne décide que du type de séances (séries, intensité) ; le volume hebdo se règle avec − / + et des raccourcis, **en heures ou en kilomètres** (bascule « Heures / Kilomètres ») : en heures il est stocké dans `levels[sport].vol` (min) ; en km dans `levels[sport].volKm` avec `volUnit: 'km'`, et `weeklyTarget` le convertit en minutes avec `kmPerHour` (vitesse/allure d'endurance Strava, sinon du niveau). Le générateur ne travaille qu'en minutes. Sans `vol`, on prend la proposition : volume Strava des 12 dernières semaines (`weeklyMin`) + 5 %, sinon `WEEKLY[sport][niveau]`. `weeklyTarget` renvoie `{min, km, kmh, cur, suggested, ramp, custom, tooHigh}`.
- **Progression et variété** (`lib/workouts.js`, 22/12/2026) : le **temps d'effort** (`WORK`) grandit sur tout le plan sans repartir en arrière au changement de phase ; le **format** (blocs, pyramide, over-under, 30/15, fartlek…) dépend de `seq`, rang de la séance parmi celles du même type, gardé sur la séance (même format après adaptation ou modification). Les `type` ne changent pas (nutrition, ravito et review en dépendent). `mix: true` = effort alterné : pas d'allure moyenne jugée. Tests espacés d'au moins 7 semaines, aucun au niveau 1 ni en `health` / `start`. Niveau 1 en course : aucune séance rapide pendant la course / marche.
- **Durées** : `BASE[sport][rôle][niveau]` × échelle (`scaleFor` : volume de la semaine / volume type des séances, 0,4–4) × charge de la semaine, chaque séance bornée par `floorFor` et `MAXS` (ex. sortie longue vélo 6 h, course 3 h ; le surplus est reporté sur les autres séances). `volumePreview` donne la durée moyenne par séance et signale `capped` (plafond atteint → « ajoute un jour ») ou `floored` (trop peu pour le nombre de jours).
- **Montée progressive** (`volumeCurve`) : si le volume visé dépasse le volume Strava actuel, le plan part de `cur × 1,05` et monte de 8 %/semaine de charge (6 % en course) au plus, sur 60 % du plan maximum ; pendant cette montée, la progression par blocs ne dépasse pas le volume visé. `tooHigh` (au-delà de `SAFE_JUMP` : +30 %, +20 % en course) affiche un avertissement. Case « Commencer directement à X par semaine » (`levels[sport].fromStart`, affichée seulement si une montée serait nécessaire) : `ramp` passe à 0 et le plan démarre au volume choisi dès la 1re semaine (`rampNeeded` garde la valeur calculée). Si une séance d'intervalles est plus longue que la série prévue, on ajoute des répétitions (plafond de temps d'effort par type) au lieu d'allonger l'échauffement. Séries dans `workouts.js` (garde le `×` dans les titres).
- **Muscu** : rotation du split sur les jours choisis ; permutation qui évite les jambes la veille d'une séance clé (sinon `warn` sur la séance). `legs: 'no'` retire les jambes, `'light'` les remplace par `legsLight`.
- **Sortie** : `{v: 2, created, start, end, weeks[{n, phase, load, k, start, end}], sessions[{id, date, week, phase (celle du sport), sport, type, title, min, km, m, target, pace, steps[{label, min|dist, zone, note, reps, pace}], why, reps{n,dur}, keys, hard, long, carbs, gymDay, legs, rx, gymGoal, warn}]}`. Types de séance en plus : `allure`, `cotes`, `sprint` (à vélo `power` et en natation `speed`, ou à la main ; étape `noHr`), `race`, `test` (`KIND`, `buildTest` : test FTP 20 min, 30 min en course, CSS 400 + 200 m au début des blocs qui suivent une récup ; résultat saisi dans `TestResult.jsx`, qui régénère la suite avec `mergeFuture`). Aucune séance ne dépasse de plus de 10 / 15 / 20 % (course / natation / vélo) la plus longue des 4 semaines d'avant (`longCap`). Stocké dans `plan` (localStorage) et régénéré quand l'utilisateur valide l'onboarding.
- **Séance modifiée à la main** (`SessionSheet` → `rebuildSession(s, {type, dist} | {gymDay, min}, setup, plan, date)`) : la durée vient de la distance (`minutesFor`, vitesse/allure du niveau), puis titre, déroulé, zones et glucides sont recalculés par les mêmes fonctions que le générateur (`buildEndurance`, `buildGym`). `planStore` : `replaceSession`, `moveSession` (semaine et phase suivent la nouvelle date, id inchangé), `deleteSession`, `restoreSession` (l'original est gardé dans `orig`, la séance porte `edited: true`). Régénérer le plan depuis l'onboarding écrase ces modifications.
- **Séance perso** (`CustomSession.jsx`, bouton « Créer une séance le … » du Calendrier pour le jour sélectionné, et lien sur la carte « Jour de repos » d'Aujourd'hui) : sport d'endurance puis **type de séance** (`CUSTOM_TYPES` : Z2, récup, tempo, seuil, fractionné, sprints, côtes…) avec une durée (distance en natation) → `buildCustomTyped` construit la séance toute faite avec `buildEndurance` (`plain: true`, garde `ctype`, `cmin`, `cname`, pas de `hr`) et le déroulé s'affiche avant d'ajouter ; ou **Libre** : nom, jour (n'importe quelle date), distance, plage de FC (raccourcis Z1–Z5) et temps estimé (`customMinutes`, modifiable). `buildCustom` en fait une séance au format du plan (`custom: true`, `hr: [bas, haut]`, une seule étape) ; le type (`customType`) est déduit du milieu de la plage de FC (récup, endu/longue, tempo, seuil, vo2/vma), si bien que glucides, ravito, nutrition, eau et review marchent comme pour une séance générée (dans la review, le plafond de FC = haut de la plage + 3). Si le jour a déjà des séances, on demande Remplacer / Garder les deux (et lesquelles si plusieurs) ; `putCustom` garde les séances remplacées dans `replaced` et `removeCustom` les remet quand on supprime la séance perso. Une séance perso se modifie (jour compris) avec le même formulaire, pas avec `rebuildSession`. Régénérer le plan les efface.
- **Glucides** (`carbsFor`) : vélo 0 à 60 g/h selon durée et intensité (80–90 g/h au-delà de 2 h 30 si `setup.fuel.gf` : produits glucose + fructose), course 0 à 55 g/h (60–70 avec `gf`), rien en natation et muscu ; recalculés par `withCarbs` ; `gutTraining` fait monter le débit des sorties longues des 8 semaines avant une épreuve.
- **Charge en glucides** (`dayNeeds`) : 10 g/kg à J−2 et J−1 d'une épreuve ≥ 90 min (8 pour un débutant), sans déficit ; conseil de petit-déjeuner le jour J. Prédiction semi/marathon corrigée selon le volume de pointe (`runVolumeFactor`).
- **Distances** : vitesse vélo / allure course / allure natation issues de Strava, sinon `DEFAULT_SPEED/PACE/SWIM` par niveau.
- Tester le générateur hors navigateur : bundle esbuild d'un petit script dans le scratchpad (`node_modules/.bin/esbuild t.mjs --bundle --platform=node --format=esm`).

## Flux de données (`App.jsx`)

- Si `setup.done` est faux (ou en mode édition), App affiche `Onboarding`. L'étape courante est gardée dans `onb.step` (pour revenir après l'OAuth Strava).
- **État global** : `setup`, `plan`, `activities`, `hists`, `excluded`, `settings` (`{fcs, fcmax, restHr}`), `connected`, `tab` (hash : `home | cal | food | acts | profile`), `sheet` (fiche séance) et `open` (ActivityDetail).
- **Adaptation** : après la 1re synchro réussie de la session, `adaptWeek` ajuste une fois par lundi la semaine qui commence (voir `docs/09`) ; `plan.adapted[lundi]` garde les raisons, affichées dans la carte « Semaine adaptée » d'Aujourd'hui.
- `stats = computeStats({activities, excluded, hists, fcs, fcsRun, ftp, power, plan, fcmax, restHr, sex})` (`form` = forme et fatigue) : `sessions` (avec `acts`, `actualMin`, `actualKm`, `status` parmi `upcoming | today | done | partial | missed`, fait à 80 % de la durée, muscu dès qu'une activité existe), `extras` (activités hors plan), `weeks` (`by`/`done` par sport : n, km, m, min), `curWeek`, `zones`, `history`.
- **Synchro Strava** : au démarrage, toutes les 5 min si visible, au retour au premier plan et du réseau. Complète = 26 dernières semaines.
- `fillHists` télécharge l'histogramme FC des sorties vélo et course (6 semaines avant le plan → fin), 15 par passage.

## Clés `localStorage` (toutes préfixées `velonoevpt.`)

| Clé | Contenu |
|---|---|
| `setup` | réglages de l'onboarding (voir le générateur) |
| `plan` | plan généré |
| `onb.step` | étape courante de l'onboarding |
| `strava.config` | `{clientId, clientSecret}` (secret : jamais ailleurs) |
| `strava.tokens` | `{access_token, refresh_token, expires_at}` |
| `strava.athlete`, `strava.activities`, `strava.lastSync` | profil, activités allégées, horodatage |
| `hists` | `{activityId: {bpm: secondes}}` |
| `detail.<id>` | détail d'une activité (ActivityDetail) |
| `bins` | streams réduits pour la review, 25 activités max (LRU) |
| `rpe`, `rvhist` | ressenti et métriques de review |
| `settings` | `{fcs (seuil vélo), fcsRun (seuil course), fcmax, restHr, manual?, fromStrava?, fromAge?, basis: 'hr'|'power', ftp}` (`basis` = référence d'intensité à vélo) |
| `excluded` | ids d'activités exclues du suivi |
| `nutri.profile` | profil nutrition (poids, taille, âge, sexe, métier, objectif, rythme, collation) |
| `nutri.weights`, `nutri.gym`, `nutri.calc`, `nutri.favs`, `nutri.log` | poids, muscu forcée par jour, calculateur, favoris, journal (180 j) |
| `ai.key` | clé API Anthropic (secret : jamais ailleurs) |
| `intervals.key` | clé API Intervals.icu (secret : jamais ailleurs) |
| `wellness`, `wellness.at` | récupération par date `{sleep (min), sleepScore, sleepQuality, hrv, rhr, sleepHr, readiness, vo2max, weight, steps}` (60 j) et heure de la dernière synchro |
| `measures` | `{runs: {id: {date, race, efforts[{m, s}]}}, rides: {id: {date, p5, p8, p20}}}` : meilleurs efforts et courbe de puissance (`lib/measures.js`, 9 appels Strava max, une fois par activité) |
| `heat` | météo choisie à la main par date (`cool`, `mild`, `hot`, `vhot`) pour l'eau et le sodium du ravito ; passe devant la prévision |
| `heat.temp` | prévision locale par date `{t (°C ressentis à l'heure habituelle de la séance), at}` (Open-Meteo, position demandée au clic, arrondie à ~1 km) |

Photos des repas : IndexedDB `velonoevpt-photos`. Les anciennes clés du plan 12 semaines (`tests`, `checkins`, `fuel`) ne sont plus utilisées.

## Strava (`lib/strava.js`)

- `redirectUri = origin + BASE_URL`. L'app Strava doit avoir `noehoste.github.io` comme domaine de callback. Scope : `read,activity:read_all,profile:read_all`.
- Le jeton est rafraîchi automatiquement s'il expire dans moins de 60 s. Une erreur 401 efface les jetons (il faut se reconnecter). Une erreur 429 affiche « Limite de requêtes Strava atteinte » : **les quotas Strava sont bas**, évite les boucles d'appels.
- `getStreams(id)` récupère `time, distance, heartrate, watts, altitude, velocity_smooth, cadence`. `fetchHrHistogram(id)` ne récupère que `time` et `heartrate`.
- `slim(a)` définit les champs gardés pour une activité : `id, name, sport_type, trainer, start, start_local, distance, moving_time, avg_hr, has_hr, max_hr, avg_watts, np, device_watts, kj, cadence, elevation, polyline…`. Si tu as besoin d'un nouveau champ, ajoute-le ici. Il faudra une synchro complète pour qu'il apparaisse sur les anciennes activités.
- `setManualRefreshToken` permet de coller un refresh token à la main (dans Réglages).

## Ravito (`fueling.js`, `Fuel.jsx`)

- Produits : `FUEL_PRESETS` (iso, gels 20/30/45, gels caféinés 30/45 (`caf: true`, `mg`), barres 20/40, pastille d'électrolytes et gélule de sel (`kind: 'salt'`, `na`)), cochés par l'utilisateur (`setup.fuel.items`, `fuelProducts`) ; gels et barres ont la dose fixe de leur nom, seuls l'iso (g), la caféine et le sodium (mg) se règlent. Pour l'iso, `g` = glucides max par bidon. `setup.fuel.gf` : produits glucose + fructose.
- Bidons : `setup.fuel.bottles` = **inventaire libre** de ce qu'on a chez soi (`owned: [{ml, n}]`, ex. 1 × 500 + 3 × 750) + nombre max emporté par sortie (`max`) ; idem `flasks` pour la course. Saisie dans `BottleEditor` (Onboarding). `bottleCfg` lit aussi les anciens formats `{n, sizes}` et `{n, ml}`.
- `fuelFor(session, setup)` : besoin en eau (7,5 ml/kg/h vélo, 6,5 course, ou 80 % du test de sudation `setup.fuel.sweat`, × météo `HEAT`), bidons emportés choisis pour chaque séance parmi l'inventaire (au plus `max`, la combinaison la plus légère qui couvre le besoin à 75 ml près, sinon celle qui en couvre le plus), bidons à remplir en route, iso ~55 % des glucides (tout si < 2 h), peu de prises d'environ 45 g (un gros gel) espacées de 20 à 75 min avec de l'iso (45 min sans), produits variés d'une prise à l'autre, solides plutôt en début et gels en fin, gel imposé avant les séances dures (caféiné s'il y en a), caféine dans un budget de 3 mg/kg (6 le jour J, 400 mg max) et seulement dans le dernier 40 % d'une séance d'au moins 1 h 15, sodium 400 mg/h dès 1 h 30 (iso, pastilles, gélules). Renvoie `{bottles, refill, intakes, total, target, perHour, pack, short, noProducts, na, cafLeft…}`.

## Review des séances (`reviewCore.js`, `reviewSpec.js`, `Review.jsx`)

- Dans Aujourd'hui : un bouton « note /10 · Voir la review » dans la carte de la séance du jour (`ReviewButton`), qui ouvre la review complète en fiche plein écran (portail) ; les activités hors plan du jour ont aussi leur bouton. Dans ActivityDetail : `ReviewCard` dépliable.
- `groupsForDate` : pour chaque séance vélo ou course prévue ce jour-là, les activités du même sport forment un groupe « prévu » (`spec = specFor(session, zones)`) ; le reste (natation, muscu, autres) est « hors plan ».
- `specFor` : tempo/seuil/vo2 (VMA → vo2) avec `reps` en secondes ; endurance et longue avec plafond `Z3lo + 5` ; souple avec cadence ; course facile en `kind: 'run'`.
- Le moteur (`reviewCore.js`, refait le 22/12/2026) : `findReps` repère les efforts et `alignReps` les aligne dans l'ordre sur les blocs prévus (`reps.list`, `rec`, `mix`, `loose` de `specFor`) ; chaque bloc est jugé sur son intensité moyenne. Note = moyenne pondérée (durée, blocs, intensité, exécution) **plafonnée par le contenu** (`caps` : aucun bloc → 3 au plus). `score: null` (affiché « — ») sans données détaillées, sans rien pour juger l'intensité, ou le jour d'une épreuve : toujours gérer ce cas. Détails : `docs/09`.
- `groupsForDate(…, sessions)` : passe `stats.sessions` pour qu'une séance faite la veille ou le lendemain (`doneOn`, clé `:moved:`) soit jugée comme prévue.
- **Vélo aux watts** : si `settings.basis === 'power'` et une FTP, `stats.pzones = powerZonesFor(ftp)` (mêmes 5 zones que la FC, en % de FTP : 56 / 76 / 91 / 106 %, même forme `bpmLo/bpmHi` mais en W avec `unit: 'W'`). `groupsForDate(…, pz)` met `pz` sur les groupes vélo ; `specFor` donne alors `capW` au lieu de `capHr`. Dans `reviewSession`, `ctx.pz` + capteur de puissance ⇒ temps par zone sur la puissance lissée 30 s, plafond et blocs jugés en watts (`findReps(…, pz)`). Sans capteur sur la sortie, on reste à la FC. La course reste toujours à la FC.

## Nutrition (`nutrition.js`, `Nutrition.jsx`)

- **Profil** : saisi dans l'onboarding (étape `body`). Tant que le poids, la taille et l'âge ne sont pas remplis, `dayNeeds` renvoie `null` et l'écran propose de compléter le profil.
- `GOALS` : `perte` (protéines 2,2 g/kg), `perf` (1,8), `maintien` (1,6), `muscle` (2,0). `JOBS` : facteur d'activité (NEAT) de 1,35, 1,5 ou 1,65.
- **`dayNeeds(date, profile, activities, excluded, zones, today)`** :
  - **Métabolisme de base** : Mifflin-St Jeor × facteur du métier.
  - **Dépense d'entraînement** :
    - activités Strava du jour : kJ ≈ kcal si capteur de puissance, course 0,9 kcal/kg/km, vélo avec FC : Keytel, sinon MET selon la zone de FC ;
    - séances prévues pas encore faites (`pending`, tous sports) : vélo avec FTP en kJ (IF par type), course au km, sinon MET par sport et par type ;
    - muscu : `GYM_TYPES` (haut, jambes, full, gainage) avec leur MET.
  - Les activités de muscu sont exclues des heures de vélo (`isGymAct` : WeightTraining, Workout, Crossfit, HIIT). `doneMin` ne compte que le vélo et la course.
  - **Muscu du jour** (`resolveGym`) : par priorité, une activité Strava, puis le choix fait pour ce jour (`nutri.gym`), puis la séance de muscu du plan.
  - **Ajustement selon l'objectif** :
    - `perte` : déficit selon le rythme (`pace × 7700 / 7`, rythme ≤ 0,7 % du poids par semaine, au plus 550), réduit pour que la disponibilité énergétique reste ≥ 30 kcal/kg de masse maigre. Il est surtout appliqué les jours de repos ou faciles, et **presque nul le jour d'une séance clé et la veille** (×0,3). Pas de déficit si l'IMC est sous 18,5 (avertissement sous 20).
    - `muscle` : +250, ou +400 si `pace ≥ 0,5`.
  - **Macros** :
    - protéines : g/kg de l'objectif, +0,2 un jour de muscu, 2,4 au maximum ;
    - glucides : 3 à 9 g/kg selon les heures d'entraînement, +0,5 pour une séance dure, + la valeur de `GYM_TYPES.carbs`, +1 si une grosse séance arrive demain, −0,5 en perte un jour facile ;
    - lipides : le reste, entre 0,8 et 1,4 g/kg. S'il faut remonter les lipides, un plancher de glucides s'applique et peut faire remonter les kcal.
  - **Eau** : `max(1800, 30 ml/kg)` + ce qu'on boit pendant les séances (d'après `fuelFor`) + 300 ml par heure d'entraînement.
  - Renvoie aussi `bikeCarbs` (glucides du ravito de toutes les séances du jour, retirés des repas dans le calculateur), `planned` et des `notes`.
- **Repas** :
  - `slotPlan` répartit la journée entre pdj, dej, col, din et soir : 25/30/15/25/5 % un jour d'entraînement, 25/33/10/27/5 sinon ; sans collation du soir, sa part va au dîner. `slotTargets` donne la cible de chaque créneau : ~0,35 g/kg de protéines par repas, 10 % des glucides déplacés autour de la séance selon `setup.time[sport]` (matin / midi / soir).
  - `pickMeal` choisit une idée de `MEALS` selon ses tags `hc/lc/pre/post` et la met à l'échelle de la cible (×0,6 à ×1,8). Le bouton 🔄 passe à l'idée suivante.
  - `fmtItem` formate les quantités et gère l'élision « d' ».
- **Poids** : `weightTrend` compare la moyenne des 7 derniers jours à celle de la semaine d'avant. `projection` estime le poids à la fin du plan.
- **Ordre des sections dans l'écran** : choix du jour → carte kcal (anneau « reste », macros, eau du jour, détail du calcul et choix de muscu repliés) → journal des repas → autour de la séance → calculateur → idées de repas (repliées, `details.fold`) → poids.
- À l'Accueil, une carte compacte « Nutrition du jour » renvoie vers l'onglet `food` (visible seulement si `setup.nutrition`).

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
- **Cible du créneau** : `slotTargets(n, parts, C − bikeCarbs)` (protéines par repas, glucides autour de la séance, lipides au prorata).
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

- **Pas d'en-tête** : l'app n'a plus de barre du haut. La synchro Strava (bouton + heure de la dernière mise à jour) n'est que dans **Activités** (bouton « Synchroniser » dans l'en-tête de page) et dans Profil ; « Hors ligne » s'affiche en bandeau.
- **Style commun des onglets** (calqué sur Aujourd'hui et Calendrier, 19/12/2026) : chaque onglet commence par un en-tête `page-head` (petite ligne grise, `h1`, pastille `phase-tag` ou bouton à droite), puis une grande carte en dégradé `hero-s` (`--c` = couleur), puis des `card` avec `sec-head` (titre + lien ou statut à droite). Les listes utilisent les lignes `srow` (barre de couleur, icône dans une pastille, chevron ou valeur `srow-val`) : séances, activités (groupées par semaine), conseils nutrition (`TipRow`), menu de Profil (`MenuRow`). La fiche activité reprend `ss-hero` / `ss-kpis` de la fiche séance.
  - **Dans les cartes**, mêmes briques partout : chiffres en tuiles `Tile` (`components/Tile.jsx` : libellé, valeur, barre de progression colorée ; grilles `tiles two|three|four`), listes en `srow` (repas du journal par créneau, portions du calculateur, réglages `InfoRow`/`MenuRow` du Profil, bascule Nutrition), sous-titres de groupe `group-head`, chips sur une seule ligne qui défile (`chip-row`), petits textes d'aide en `foot-note` (courts), vide en `empty-line`. Pas de tableau ni de longs paragraphes gris dans les onglets.
- **Couleurs : règle 60-30-10** (21/12/2026). 60 % = le fond `--bg` ; 30 % = ses nuances (`--card`, `--card2`, `--sel` pour un élément sélectionné) ; 10 % = `--accent`, réservé au bouton principal (`.btn`, `.hero-s-cta`), à l'onglet actif et au jour J du calendrier. Test : en plissant les yeux, **une seule** chose doit ressortir par écran. Les sélections (jours, choix, chips, onglets de fiche) sont neutres (`--sel` ou inversées texte/fond), jamais en couleur de marque ni de sport. Les cartes du haut (`hero-s`, `ss-hero`) sont neutres ; la couleur du sport ne reste que sur les petites icônes (`.sp-ic`), les barres fines et les données (zones, graphiques, notes). **Pas de bordure ni de barre latérale colorée** (plus de `srow::before`, de `border-left` de zone, de contour coloré à la sélection) : on distingue par le fond.
- **Pas d'emoji** dans l'interface : icônes de sport (`SportIcon`) et d'interface (`Ico`, `Icons.jsx`), sinon du texte.
- **Icônes : une seule famille** (21/12/2026) : grille 24, trait 2 arrondi, formes simples, et la forme principale marquée `className="d"` remplie en léger (`.ico .d, .sp-ic .d` : `fill-opacity .2`, style duotone). Toute nouvelle icône passe par `Svg` d'`Icons.jsx` et suit ces règles. Barre d'onglets : icône dans une pilule, au trait seul si inactive, pilule `--sel` + icône `--accent` remplie si active.
- **Aujourd'hui** (`Today.jsx`) : salutation et phase, compte à rebours si le plan n'a pas commencé, grande carte par séance du jour (bouton « Voir le détail » + bouton de review avec la note), ou « Jour de repos », forme et fatigue, puis carte « Récupération » (`RecoveryCard`, seulement si Intervals.icu est connecté : sommeil, VFC, FC au repos, VO2max, verdict et conseil, voir `docs/09`), autres activités du jour, nutrition, prochaine séance, récap de la semaine.
- **Calendrier** (`CalendarView.jsx`) : mois avec l'icône du sport par séance, dans la couleur du sport (fond teinté = fait, sans fond = à venir, pâle = manqué) et une légende sous le mois ; cases de hauteur fixe avec une seule ligne d'icônes (2 au plus, au-delà la 1re et « +2 ») ; jour sélectionné (fond `--sel`) et semaine surlignés ; en dessous, la semaine (volume, distance, séances faites, barre par sport) et la liste des séances ; toucher un sport n'affiche que ses séances, le retoucher réaffiche tout (`WeekSummary` `pick` / `onPick`). Un clic sur une séance ouvre `SessionSheet`.
- **Activités** : carte « 7 derniers jours », historique filtrable par sport et groupé par semaine, fiche détaillée avec review (toutes les données repliées).
- **Dashboard** (ex-Profil, `Profile.jsx`) : sections Ma forme, Mon plan (rouvre l'onboarding), Cardio et zones, Nutrition (on/off, clé IA), Connexions (Strava, Intervals.icu), L'app (installation, exports `.ics` / `.csv` / `.json`, « Recommencer de zéro ») ; une rangée de chips en haut fait défiler jusqu'à chaque section.

## Conventions de code

- Code JS/JSX compact. Les fonctions de calcul sont pures dans `lib/` et les composants dans `components/`. Les données statiques vont dans `data/`.
- Pas de point-virgule, des apostrophes simples, des fonctions fléchées courtes, des noms courts mais explicites. Commentaires en français.
- Dates en chaînes ISO locales `YYYY-MM-DD`. Pour calculer sur les dates, utilise `addDays`, `diffDays` et `mondayOf` de `stats.js` (ils passent par midi pour éviter les décalages d'heure d'été).
- CSS : un seul fichier `styles.css` avec des variables (`--accent`, `--card`, `--muted`, `--ok`, `--warn`, `--bad`…). Classes courantes : `card`, `stack`, `chip`, `btn`, `pill`, `muted`, `small`, `alert`. Les sections propres à une fonctionnalité ont un préfixe (`rv-*` pour la review, `calc-*` pour le calculateur, `fuel*`, `kcal-*`, `macro-*`).
- Mise en page mobile d'abord (largeur max 760 px), barre d'onglets en bas.
- Textes affichés : français naturel avec tutoiement et unités espacées (« 30 g », « 150 bpm », « 1 h 30 »). Les dates sont affichées en `JJ/MM`.
- **Pas de nombre coupé de son unité** : `fmtMin` et `fmtDur` sortent des espaces insécables ; pour un texte libre (titres de séance), passe par `nb()` (`data/sports.js`). Dans un template, écris `\u00a0` plutôt qu'une espace avant l'unité.
- **Responsive** : tout doit tenir à 320 px de large. Dans une grille ou un flex, mets `minmax(0, 1fr)` / `min-width: 0` sur les colonnes qui contiennent du texte. Les champs restent à 16 px (sinon Safari iOS zoome). Une nouvelle fiche plein écran passe par `Sheet`. Ne retire pas `min-height` de `html` et `.app` : sur iPhone installé (barre d'état `black-translucent`), la barre d'onglets remonte sinon sur les pages courtes. Ne réutilise pas un nom de classe générique déjà pris (`.sel` déformait le jour sélectionné du calendrier).

## Où toucher pour…

- **Changer le triathlon** (formats, volume, semaine type : `lib/tri.js` ; séances, dernière semaine : `lib/triGen.js` ; `docs/10`).
- **Changer la rotation des jours** (coûts de récupération, variété) : `lib/rotate.js` ; triathlon : `compute` dans `lib/tri.js`.
- **Changer la logique du plan** (durées, placement, phases) : `lib/planGen.js`.
- **Ajouter ou changer un format de séance** (séries, variantes, temps d'effort, types par objectif) : `lib/workouts.js`.
- **Ajouter ou changer un objectif** (types, volumes de pointe, allures, consignes muscu) : `lib/goals.js`, puis `qType` dans `planGen.js` et le bloc dans `GoalPicker.jsx`.
- **Ajouter une question à l'onboarding** : `steps` et le bloc `if (step === …)` dans `Onboarding.jsx`, valeur par défaut dans `DEFAULT_SETUP` (`setup.js`).
- **Ajouter un split ou un type de séance de muscu** : `GYM_SPLITS` / `GYM_DAYS` dans `data/sports.js`. Les séances de muscu n'ont volontairement pas d'exercices (`steps: []`) : l'utilisateur fait ses propres séances, l'app ne donne que le type et la durée.
- **Ajouter un produit de ravito** : `FUEL_PRESETS` dans `data/sports.js` ; la logique est dans `fueling.js`.
- **Changer l'évaluation du niveau** : `lib/level.js` (aussi `estimateFtp` : meilleure puissance normalisée corrigée par la durée, 2e valeur ; la FTP du profil Strava `strava.athlete.ftp` passe devant).
- **Zones FC** : `zonesFor(fcs, sport)` (bornes de Friel vélo / course), `hrZones` met les zones course dans `zones.run`, `zonesOf(zones, sport)` choisit ; FC max selon l'âge `tanaka`. Natation : allures CSS (`cssOf`), pas de zones FC.
- **Réglage cardio / watts et FTP** : `PowerSettings.jsx` (onboarding, étape Niveau, et Profil). Affichage des plages : `zoneRange(target, zones)` dans `data/sports.js`.
- **Changer ce qu'une séance attend dans la review** : `reviewSpec.js` (notation : `reviewCore.js`, partagé).
- **Changer le calcul des calories, macros ou de l'eau** : `dayNeeds` dans `nutrition.js`.
- **Ajouter un aliment ou un plat** : `foodDb.js`. **Une idée de repas** : `meals.js`.
- **Changer l'analyse IA des repas** : `lib/ai.js`.
- **Ajouter un onglet** : `tabs` et le rendu conditionnel dans `App.jsx` (+ icône dans `ICONS`).
- **Ajouter un champ Strava** : `slim()` dans `strava.js`.

## Vérifié et non vérifié

- **Vérifié** (refonte du 16/12/2026) : le build passe ; onboarding complet testé dans l'aperçu mobile sans Strava (vélo + course + muscu, nutrition activée) jusqu'au plan, calendrier, fiche séance avec ravito, Nutrition et Profil, sans erreur console. Générateur testé en script (vélo/course/muscu et natation).
- **Vérifié** (volume réglable, 16/12/2026) : générateur testé en script (volume par défaut, haut, bas, montée depuis Strava) ; étape Niveau testée dans l'aperçu mobile (plafond, +50 % en course, résumé).
- **Vérifié** (responsive, 17/12/2026) : tous les onglets, la fiche séance (Modifier / Décaler / Supprimer), la review, Nutrition (journal, calculateur) et toutes les étapes de l'onboarding sans débordement à 320, 375, 768 et 1280 px (script qui cherche les éléments hors écran) ; pas de décalage horizontal à l'ouverture d'une fiche ni entre pages courtes et longues.
- **Vérifié** (17/12/2026, 2e passe) : thème clair, fermeture des fiches (croix, Échap, glissé simulé), « Modifier mon plan » → Quitter.
- **Vérifié** (contenu des onglets harmonisé, 19/12/2026, 2e passe) : les 5 onglets sans erreur console, pas de débordement à 320 px (fiches dépliées), thème clair.
- **Vérifié** (harmonisation des onglets, 19/12/2026) : build ; Activités (synchro simulée), fiche activité, Nutrition et Profil dans l'aperçu mobile, thèmes sombre et clair, aucun débordement à 320 px sur les 5 onglets.
- **Vérifié** (objectifs par sport, 19/12/2026) : build ; générateur testé en script (semi 1:45 avec Strava, marathon 4 h, 5 km trop ambitieux, débuter, multi-sport avec 10 km puis cyclo, vélo puissance, migration d'un ancien réglage, modification manuelle allure/côtes) ; onboarding semi + muscu force dans l'aperçu mobile jusqu'au plan, Aujourd'hui (compte à rebours), fiches séance (allure, Jour J, consignes muscu), Profil, sans erreur console ; pas de débordement à 320 px sur Objectifs, Niveau et Résumé.
- **Vérifié** (séance perso, 19/12/2026) : build ; dans l'aperçu, création d'une sortie vélo sur un jour déjà occupé (question Remplacer, estimation de durée, ravito), Nutrition du jour calée dessus, suppression qui remet la séance d'origine, pas de débordement à 320 px.
- **Vérifié** (algorithmes, étapes 1 à 4 de `docs/AMELIORATIONS.md`, 19/12/2026) : build ; générateur et nutrition testés en script (marathon niveau 1, cyclo, multi-sport, femme de 55 ans en perte) ; dans l'aperçu à 320 px : ravito (sodium, météo), test de sudation, FC et âge à l'étape Niveau, zones vélo et course du Profil, allures de natation, séance de test avec saisie du résultat qui recalcule les allures, créneaux de Nutrition, choix matin / midi / soir.
- **Vérifié** (étape 5, 19/12/2026) : build ; en script : paliers d'allure, séance faite le lendemain, forme, adaptation (semaine faite à 24 %, 10 jours sans activité, annulation, pas de 2e passage), blocs de course jugés à l'allure sur des données simulées ; dans l'aperçu à 320 px : cartes « Semaine adaptée » et « Forme et fatigue », « Déplacer la séance au JJ/MM », sans erreur console.
- **Vérifié** (séance perso par type, 19/12/2026) : build ; `buildCustomTyped` en script pour tous les types des 3 sports ; dans l'aperçu à 320 px : seuil vélo et sprints course avec déroulé affiché, ajout, « Modifier ou décaler » qui retrouve type et durée puis passage en tempo, mode Libre inchangé, sans erreur console ni débordement.
- **Vérifié** (retours du meeting, 19/12/2026) : build ; dans l'aperçu à 320 px : jours disponibles + séances par sport à l'onboarding, « Mes dispos cette semaine », vue d'ensemble « Modifier mon plan » avec Valider (passé gardé), Profil refait, activités hors plan dans le calendrier, carte « Mes repas » (J'ai mangé / Je prépare), import GPX ; niveau course indépendant du gain (script). Correctif : hooks d'App placés après le return de l'onboarding (« Modifier mon plan » plantait depuis l'étape 5).
- **Vérifié** (jours préférés + 60-30-10, 21/12/2026) : build ; `spreadDays` en script (sans préférence, course mar/jeu, muscu lun/mer + vélo sam, préférence hors dispo ignorée) ; dans l'aperçu : choix des jours préférés (jours non dispo grisés), plan généré qui les respecte, Aujourd'hui, Calendrier, fiche séance (zones, ravito), Profil, thème clair, pas de débordement à 320 px, sans erreur console.
- **Vérifié** (répartition en deux passes + calendrier, 21/12/2026) : build ; `spreadDays` en script (vélo 4 avec sam/dim, course mer, muscu mer/jeu → mar, ven, sam, dim ; cas sans préférence et 4 sports) ; plan généré dans l'aperçu conforme ; calendrier et légende à 320 px sans erreur.
- **Vérifié** (fiche détaillée de récupération, 21/12/2026) : build ; dans l'aperçu avec 60 jours simulés : ordre des cartes d'Aujourd'hui, ouverture depuis le Dashboard, curseur au glissé (date et valeur en direct, fiche qui reste ouverte), 14 / 30 / 60 j, 320 px sans débordement.
- **Vérifié** (Intervals.icu + Dashboard, 21/12/2026) : build ; dans l'aperçu : sans connexion rien dans Aujourd'hui et « données non disponibles » au Dashboard ; avec 21 jours simulés, carte Récupération (verdict Fatigue sur 3 signaux, conseil) et mini-graphiques ; vrai appel à Intervals.icu avec une fausse clé → message « clé refusée », données gardées ; Déconnecter efface clé et données ; 320 px et thème clair sans débordement.
- **Vérifié** (passe UI/UX, 21/12/2026) : build ; dans l'aperçu à 375 et 320 px, sombre et clair : plus de doublons (kcal et macros en double dans Nutrition et la carte d'Aujourd'hui, titres de section du Dashboard), sous-titres des tuiles sur deux lignes au lieu de « … », fiche séance (barre de titre au défilement, zones repliées avec la zone visée en résumé, « Pourquoi » + phase regroupés), fiche activité (review avant les données brutes), onboarding (raison affichée sous un bouton Continuer grisé, FC repliée à l'étape Niveau, légende des phases au résumé) ; aucun débordement sur les 5 onglets.
- **Vérifié** (icônes harmonisées, 21/12/2026) : build ; dans l'aperçu à 375 et 320 px, sombre et clair : barre d'onglets (pilule active), icônes de sport au calendrier, dans Aujourd'hui et le Dashboard, aucun débordement.
- **Vérifié** (objectifs repliables, triathlon, trail, 22/12/2026) : build ; générateur en script (4 formats de triathlon, trail 30 km 1 500 m D+) ; dans l'aperçu à 320 px avec 4 sports : étapes Objectifs et Niveau, triathlon M jusqu'au plan, sans débordement.
- **Vérifié** (triathlon, 22/12/2026) : build ; en script : 1 920 plans (formats, niveaux, jours, muscu) sans erreur, 48 plans hors triathlon identiques à la version d'avant, adaptation, review (attendus), ravito et nutrition sur 8 plans avec activités simulées ; dans l'aperçu à 320 px : onboarding triathlon M jusqu'au plan, fiches (enchaînement, jour J, watts), décalage groupé, Aujourd'hui, Nutrition, Dashboard, « Modifier mon plan » en 70.3, sortie et retour du mode, calendrier en thème clair.
- **Vérifié** (séances variées, 22/12/2026) : build ; en script : environ 5 500 plans (tous les objectifs, 4 niveaux, 1 à 7 jours, 4 à 24 semaines, triathlon) sans valeur invalide, durée incohérente, séance dure en double dans la semaine ni deux fois de suite ; review (attendus FC et watts), ravito, modification et adaptation sur les nouveaux formats ; dans l'aperçu à 320 px : 21 fiches de séance et la note sur la FTP visée, sans débordement ni erreur console.
- **Vérifié** (note de la review refaite, 22/12/2026) : build ; en script : environ 11 500 reviews simulées (objectifs vélo et course, 4 niveaux, watts / FC / sans FC / résumé) sans erreur ni valeur invalide, séances bien faites ≥ 8,5, séances sans blocs à 3 (6 en sortie longue), 6 vraies sorties Strava passées dans le moteur avec des attendus supposés ; dans l'aperçu à 320 px : note, séance décalée et activité sans données détaillées.
- **Vérifié** (rotation des jours, 22/12/2026) : build ; en script : environ 2 500 plans (1 à 4 sports, triathlon, courses datées, jours préférés) : dispos et préférences respectées, même nombre de séances, régénération en cours de plan sans changement, plan identique à la version d'avant si l'option est désactivée, environ 40 % de répétitions et 23 % de jours durs consécutifs en moins ; dans l'aperçu à 320 px : option à l'étape Disponibilités, calendrier, « Mes dispos cette semaine » aller-retour, « Modifier mon plan » → Valider sans rien rebattre.
- **Non vérifié** : la note sur de vraies activités faites en suivant le plan (30/15, over-under, pyramides, fartlek compris), le triathlon avec de vraies données Strava (volume actuel, review d'un vrai enchaînement ou d'une activité multisport), la prévision Open-Meteo réelle (géolocalisation), l'adaptation déclenchée par une vraie synchro Strava, la review à l'allure sur une vraie activité, les mesures Strava réelles (meilleurs efforts, courbe de puissance), les conseils de charge en glucides dans l'onglet Nutrition, la review d'une séance perso sur une vraie activité, le parcours « Modifier ou décaler » d'une séance perso, la review des séances `allure` / `cotes` sur de vraies activités, le thème clair des nouveaux blocs, la synchro Intervals.icu avec une vraie clé (COROS et Garmin), la connexion Strava réelle et l'évaluation du niveau sur de vraies données, la review avec les nouvelles séances, le parcours « Modifier mon plan », l'analyse IA avec une vraie clé, le hors-ligne, l'affichage réel sur iPhone installé (correctif de la barre d'onglets).

