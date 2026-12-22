# 5. Contenu des séances : séries, allures, distances, séance modifiée ou perso

> Fichier : `src/lib/workouts.js` (formats, variantes, `intervals`, `swimSession`) · `src/lib/planGen.js` (`enduranceSession`, `runSession`, `buildEndurance`, `buildGym`, `distanceFor`, `runKm`, `minutesFor`, `rebuildSession`, `customType`, `buildCustom`) · `src/lib/planStore.js`

Une fois le type et la durée d'une séance connus (voir `03` et `04`), on construit son **déroulé** (`steps`), son titre, sa zone cible, sa distance et son explication (`why`).

Format d'une séance : `{ date, sport, type, title, min, km | m, target, pace, steps[{label, min|dist, zone, note, reps, pace}], why, reps{n,dur}, keys, hard, long, carbs, seq, work, mix }`.

---

## 5.1 Zones cibles par type

| Type | Zone | Dure ? |
|---|---|---|
| recup | Z1 | non |
| souple, technique | Z1–Z2 | non |
| endu, longue | Z2 | non |
| tempo | Z3 | oui |
| seuil | Z4 | oui |
| vo2, vma, côtes | Z5 | oui |
| allure | selon la distance (Z5 en 5 km → Z3 au marathon) | oui |

`hard` (tempo, seuil, vo2, vma, allure, côtes, Jour J) et `long` (longue, Jour J) servent au placement, à la nutrition (séance clé) et au ravito.

---

## 5.2 Séances d'intervalles (vélo et course)

Deux idées séparées :

- **La progression vient du temps d'effort** (`WORK`, en minutes dans la zone) : il grandit du début à la fin de la prépa (`progress`, compté en semaines de charge) et **ne repart jamais en arrière** quand la phase change.
- **La variété vient du format** : `seq` (combien de fois ce type est déjà passé dans le plan) choisit le format. `seq` est gardé sur la séance, si bien qu'une séance raccourcie ou adaptée garde son format.

### Temps d'effort, du début à la fin du plan (`WORK`)

| Sport · type | Niv. 1 | Niv. 2 | Niv. 3 | Niv. 4 |
|---|---|---|---|---|
| Vélo tempo | 14 → 32 | 20 → 45 | 30 → 64 | 36 → 80 |
| Vélo seuil | 12 → 26 | 18 → 38 | 24 → 46 | 30 → 54 |
| Vélo VO2 | 6 → 12 | 10 → 17 | 13 → 22 | 16 → 27 |
| Course tempo | 10 → 22 | 16 → 30 | 20 → 40 | 24 → 48 |
| Course seuil | 8 → 20 | 14 → 28 | 20 → 36 | 24 → 44 |
| Course VMA | 5 → 11 | 8 → 15 | 11 → 18 | 14 → 22 |
| Course côtes | 4 → 8 | 6 → 12 | 8 → 16 | 10 → 20 |

Vélo `power` avec une FTP visée : `ftpPlan` compare l'écart au gain réaliste (0,8 / 0,6 / 0,4 / 0,25 % par semaine selon le niveau) et règle le temps d'effort (× 0,9 si déjà atteinte, × 1,12 si trop ambitieuse).

### Formats

| Type | Formats |
|---|---|
| Vélo tempo | blocs, sweet spot, force à 55 rpm, avec relances, en escalier, en montée (épreuve vallonnée) |
| Vélo seuil | blocs, over-under, pyramide, en montée |
| Vélo VO2 | blocs, courte (niv. 1–2), 30/15 et 40/20 (niv. ≥ 3), bosses (épreuve vallonnée) |
| Course tempo | blocs, continu, progressif, court (niv. 1) |
| Course seuil | blocs, pyramide, alterné (niv. ≥ 3) |
| Course VMA | 30/30, longs, fartlek, minutes |
| Course côtes | courtes, longues, explosives, montées et descentes (trail), marche active (trail ≥ 35 m/km) |

« Épreuve vallonnée » (`isHilly`) : au moins 10 m de D+ par km. Bloc le plus long par niveau : `MAX_BLOCK`. Affûtage : temps d'effort réduit, sans descente, force ni over-under.

Séances alternées (`mix: true` : 30/30, 30/15, over-under, seuil alterné) : la review ne juge pas l'allure moyenne du bloc, et aux watts un 30/15 est attendu en Z4 de moyenne (`repZ`).

### Course : allures

Chaque étape porte `pace: [rapide, lent]` en s/km, calculée avec le VDOT de la semaine (`runPaces(vdAt(semaine))`) : échauffement E, blocs Tp / T / I, retour au calme R.

---

## 5.3 Séances propres à la course

### Allure de l'épreuve (`allure`)

Séries `[répétitions, mètres, récup en min]` par distance (`ALLURE`), indice = rang dans la phase (un cran plus bas pour les débutants) :

| Distance | Progression |
|---|---|
| 5 km | 6×800 → 5×1000 → 4×1200 → 3×1600 |
| 10 km | 5×1000 → 4×1600 → 3×2000 → 3×3000 |
| Semi | 3×2000 → 3×3000 → 2×5000 → 3×4000 → 2×6000 |
| Marathon | 3×3000 → 2×5000 → 3×5000 → 2×8000 → 2×10 000 |

- Allure = `racePace` (objectif réaliste), sinon l'allure seuil.
- Le bloc à allure ne dépasse pas **70 %** de la séance (75 % au marathon) : on retire des répétitions sinon.
- Affûtage : première série de la liste, une répétition de moins.

### Côtes

`[6×1, 8×1, 6×1,5, 10×1, 8×1,5]` min, récup = 1,5 × la durée en redescendant. Côte de 5 à 8 %.

### Débutant : course / marche

Objectif `start`, ou niveau 1, sur les premières semaines (`start` : 75 % du plan ; sinon la moitié, au moins 3 semaines) :

- part de course qui grandit chaque semaine : `start` → 1, 2, 3, 4, 5, 6, 8, 10, 12, 15 min ; niveau 1 → 3, 4, 5, 6, 8, 10 min ;
- une séance sur deux en **pyramide** (blocs courts et longs mélangés) ;
- marche 2 min (si course ≤ 3 min), sinon 1 min ; 5 min de marche rapide au début ;
- objectif `start` : la dernière sortie longue = **30 min de course continue**, préparées par 20 puis 25 min d'affilée ; après, footings de 25 à 35 min et longue de 50 min au plus ;
- niveau 1 qui court déjà 35 min d'affilée (`longest`) : pas de course / marche.

### Sortie longue

- Prépa semi/marathon, phase Spécifique, **une semaine sur deux** : bloc à l'allure de l'épreuve en fin de sortie (semi : 3 → 8 km ; marathon : 6 → 16 km), au plus 50 % de la séance.
- Autres objectifs, phase Spécifique, niv. ≥ 2 : 2 × 10 min de tempo dans le dernier tiers.
- Prépa 5–10 km, Spécifique : 10 dernières minutes progressives.

- Les autres semaines, la longue change de forme (`longVariant`) : vallonnée, progressive, nature ; en trail : D+ visé, descentes, rando-course. Dernière longue avant l'affûtage : répétition générale.

### Footing (`easyVariant`, `recupVariant`)

- En rotation : lignes droites, vallonné, progressif, cadence, gammes, nature ; récup : sol souple, 10 min de mobilité.
- Semaine de l'épreuve : + 4 lignes droites de 15 s.

### Distance d'une séance de course (`runKm`)

Somme des étapes : `minutes × 60 ÷ allure` (milieu de la plage de l'étape ; blocs sans allure : VMA lente × 1,1 ; sinon allure R).

---

## 5.4 Séances propres au vélo

- **Endurance**, hors affûtage, en rotation (`easyVariant`, selon le niveau et l'objectif) : vélocité, vallonnée, force, position basse, 6 sprints, régulière, découverte, pédalage rond.
- **Souple et récup** : cadence, position, mobilité, en rotation.
- **Sortie longue** (`longVariant`, `longBlock`) : vallonnée, vélocité, découverte… et, dès le Développement au niveau ≥ 2, des blocs de tempo (2×12 → 2×25 min) ; en montée si l'épreuve grimpe, avec le D+ visé.
- **Part de la sortie longue** selon l'objectif sans date (`LONG_SHARE`, à volume de semaine égal) : `endurance` × 1,15, `power` et `health` × 0,88 ; course `health` × 0,88 ; natation `technique` et `speed` × 0,8.
- **Distance** (`distanceFor`) : `vitesse × facteur × durée`, facteur : récup 0,85 · souple 0,92 · longue 0,97 · tempo/seuil 1,02 · VO2 0,95 · endu 1. Arrondi au 0,5 km.

---

## 5.5 Natation (`swimSession`)

- Distance totale = `durée × 60 ÷ (allure × 1,25)`, arrondie à 100 m (au moins 800 m), ou la distance demandée.
- Échauffement 100 / 300 / 400 m et retour au calme 100 / 200 m selon le total.
- **Technique** : un éducatif différent à chaque fois (`DRILLS`) + 100, 50 ou 150 m.
- **Seuil** : blocs égaux, pyramide, dégressif ; **Vitesse** : 50 à 150 m ; **Sprints** : 25 m. Le reste en pull-buoy ou en nages alternées.
- **Endurance** : continue par 200 m, nages alternées, pull-buoy, progressive ; + 8×25 m vite pour l'objectif `speed`.
- **Nage longue** : bloc continu qui monte vers la distance visée, **même sans date** ; la dernière est « Objectif : X m sans t'arrêter » si les précédentes en sont assez proches (≥ 70 %).
- Durée affichée = `distance ÷ 100 × allure × 1,25 ÷ 60`.
- **Allures aux 100 m** (`swimPace` sur les étapes) à partir de l'allure seuil **CSS** (`cssOf`) : saisie à l'étape Niveau (test 400 m puis 200 m : `CSS = (T400 − T200) ÷ 2`), sinon allure d'endurance (Strava ou niveau) − 8 s.

  | Bloc | Allure |
  |---|---|
  | seuil | CSS + 0 à 3 s |
  | vitesse | CSS − 6 à − 3 s |
  | endurance, nage longue, pull-buoy | CSS + 8 à 12 s |
  | 100 m souples (technique) | CSS + 10 à 14 s |
  | récupération | CSS + 14 à 20 s |

  Dans l'eau, la FC est 10 à 15 bpm plus basse et presque impossible à lire : la fiche donne l'allure, pas de plage de bpm.

---

## 5.6 Muscu (`buildGym`)

Titre = jour du split (Push, Jambes, Full body A…), durée choisie, `rx` = consignes séries × reps de `gymRx(objectif, phase)` (voir `02`), `steps: []` (pas d'exercices imposés), `legs` si la séance charge les jambes, `warn` si elle tombe la veille d'une séance clé.

---

## 5.7 Séance modifiée à la main (`rebuildSession`)

Depuis la fiche séance, l'utilisateur change **le type et la distance** (ou le jour de muscu et la durée) :

1. Durée tirée de la distance : `minutesFor(sport, type, distance)` = `distance ÷ distance parcourue en 1 h pour ce type × 60` (natation : `m ÷ 100 × allure × 1,25 ÷ 60`), au moins 15 min.
2. La semaine et la phase suivent la date ; on reconstruit la séance avec les **mêmes fonctions** que le générateur (`buildEndurance` / `buildGym`), donc titre, déroulé, zones, allures et glucides sont recalculés.
3. `planStore` garde l'original dans `orig` (`edited: true`) pour pouvoir restaurer ; `moveSession` décale sans changer l'id.

Types proposés : vélo `recup, souple, endu, longue, tempo, seuil, vo2, sprint` · course `recup, endu, longue, tempo, seuil, vma, sprint, allure, cotes` · natation `recup, technique, endu, longue, seuil, vo2, sprint`.

**Sprints** (`sprint`, placé par le générateur pour vélo `power` et natation `speed`, sinon choisi à la main) : récup complète, l'étape de sprint porte `noHr` (pas de plage de FC affichée : trop court pour que la FC monte).
- Vélo : `séries × sprints × secondes` = 2×4×10 s, 2×5×12 s, 3×5×15 s, 3×6×15 s selon le niveau ; 3 min entre sprints, 6 min entre séries ; le reste en endurance ; `keys: ['sprints']` (la review le juge comme une endurance avec sprints).
- Course : 6×15 s, 8×15 s, 10×20 s, 10×25 s à ~95 %, 2 min de marche entre chaque.
- Natation : 6 à 12 × 25 m à fond (40 s de récup), puis nage souple.

---

## 5.8 Séance perso (`buildCustomTyped`, `buildCustom`)

L'utilisateur choisit d'abord un **type de séance** (`CUSTOM_TYPES` : Z2 endurance, récup, souple, sortie longue, tempo, seuil, fractionné VO2max / VMA, sprints, côtes, allure objectif si objectif de course, technique en natation) ou **Libre**.

**Type choisi** (`buildCustomTyped`) : on donne une durée (une distance en natation), proposée par type. La séance est construite par `buildEndurance` dans la semaine et la phase de la date (`ctxAt`, la semaine la plus proche si la date sort du plan), avec `plain: true` (pas de sprints, vélocité ou lignes droites ajoutés à une endurance). Elle garde `ctype`, `cmin` (durée ou distance demandée) et `cname` (nom saisi, facultatif) pour être modifiée avec le même formulaire ; `hr: null`, donc la review la juge exactement comme la séance du plan du même type.

**Libre** (`buildCustom`) : l'utilisateur donne sport, nom, jour, distance, **plage de FC** et temps.

- **Type déduit** du milieu de la plage de FC (`customType`) :
  Z1 → récup · Z2 → endu, ou **longue** si la durée ≥ 2 h 30 (vélo), 1 h 30 (course), 1 h (natation) · Z3 → tempo · Z4 → seuil · Z5 → VMA (course) ou VO2.
- Zone cible = zones du bas et du haut de la plage (« Z2–Z3 »).
- Temps estimé proposé : `minutesFor` avec ce type (modifiable).
- Glucides = `carbsFor` du type déduit : ravito, eau, nutrition du jour et review fonctionnent comme pour une séance du plan (dans la review, plafond de FC = haut de la plage + 3 bpm).
- Si le jour a déjà des séances : Remplacer ou Garder les deux. Les séances remplacées sont gardées dans `replaced` et remises si on supprime la séance perso.
