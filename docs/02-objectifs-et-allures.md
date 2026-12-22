# 2. Objectifs par sport, allures de course et réalisme

> Fichier : `src/lib/goals.js` (utilisé par `planGen.js` et `components/GoalPicker.jsx`)

Chaque sport a **son propre objectif** (`setup.goals[sport]`). C'est lui qui décide des types de séances, de la forme du volume (montée vers un pic ou non), de la sortie longue et de l'affûtage.

---

## 2.1 Les objectifs possibles

| Sport | `type` | Paramètres | Effet principal |
|---|---|---|---|
| Course | `race` | `km`, `time` (s, facultatif), `date`, `name`, `elev` (trail, facultatif) | prépa datée : pic de volume, séances à allure, affûtage, Jour J |
| | `start` | — | course/marche jusqu'à 30 min d'affilée |
| | `progress` | — | progression sans date (défaut) |
| | `health` | — | surtout de l'endurance |
| Vélo | `event` | `km`, `elev`, `date`, `name` | cyclosportive : sortie longue vers 80 % de la durée estimée |
| | `power` | `ftp?` | seuil et VO2 pour monter la FTP |
| | `endurance` | — | allonger les sorties (défaut) |
| | `health` | — | peu d'intensité |
| Natation | `distance` | `m`, `date?`, `name` | nage longue vers la distance +10 % |
| | `technique` | — | éducatifs (défaut) |
| | `speed` | — | seuil et séries rapides |
| | `health` | — | sans pression |
| Muscu | `sport` | — | complément du cardio (défaut) |
| | `strength` / `muscle` / `health` | — | consignes séries × reps différentes |

`goalOf(setup, sport)` fusionne l'objectif saisi avec `DEFAULT_GOALS`. Les anciens réglages (un seul objectif global) sont convertis par `migrateGoals`.

### Trail

`isTrail` : une course avec au moins 15 m de D+ par km. Dans ce cas :

- temps prévu (`runContext`) sur une distance équivalente plat `km + D+ / 100` (100 m de D+ ≈ 1 km) ;
- `racePace` = allure réelle, montées comprises ; `flatPace` = allure sur le plat, utilisée pour les séances ;
- côtes une semaine sur deux hors affûtage (niveau 2 et plus), et consignes à l'effort en sortie longue et le Jour J.

### Triathlon

`TRI` : S (750 m / 20 km / 5 km), M (1 500 / 40 / 10), 70.3 (1 900 / 90 / 21,1), Ironman (3 800 / 180 / 42,2). Proposé si natation, vélo et course sont choisis : `triGoals` remplit les 3 objectifs avec la même date et `tri` = le format.

- Le Jour J garde les 3 épreuves, dans l'ordre natation, vélo, course (`dayOrder`).
- Le temps de la course à pied est allongé après le vélo (`TRI_SLOW`, valeurs approchées) : +4 % (S), +5 % (M), +8 % (70.3), +12 % (Ironman).
- La charge en glucides compte la durée totale des épreuves du jour.
- Changer le type, la distance ou la date d'un sport le sort du triathlon.
- Limite : pas de séances enchaînées vélo + course (« brick ») dans le plan.

### Épreuves datées et durée du plan

- `hasDate` : course `race`, vélo `event`, natation `distance` avec une date.
- `raceList` trie ces épreuves par date ; `mainRace` = **la plus lointaine**. Le plan se termine ce jour-là (3 à 30 semaines, voir `04-periodisation-et-placement.md`).
- `planGoalType` donne le type global de périodisation : `event` s'il y a une épreuve, `health` si tous les sports d'endurance sont en `health`/`start`, sinon `progress`.

### Semaines d'affûtage (`taperWeeks`)

| Épreuve | Affûtage |
|---|---|
| Course ≥ 30 km (marathon) | 3 semaines |
| Course ≥ 15 km (semi) | 2 semaines |
| Course plus courte (5–10 km) | 1 semaine |
| Vélo, durée estimée ≥ 4 h | 2 semaines |
| Vélo plus court, natation | 1 semaine |

---

## 2.2 Course à pied : la méthode VDOT (Daniels)

Le VDOT est un indice de forme qui permet de passer d'un chrono à des allures d'entraînement, et inversement.

### Formules (Daniels & Gilbert)

- Coût en O2 à la vitesse `v` (m/min) : `vo2(v) = −4,6 + 0,182258·v + 0,000104·v²`
- Part de la VO2max tenue pendant `t` minutes : `%max(t) = 0,8 + 0,1894393·e^(−0,012778·t) + 0,2989558·e^(−0,1932605·t)`
- **VDOT d'un chrono** : `vdotOf(km, sec) = vo2(v) / %max(t)`
- **Temps prévu** sur une distance (`raceTime`) : recherche par dichotomie du temps dont le VDOT égale la forme donnée (50 itérations).
- **Allure à une fraction `f` du VDOT** (`paceAt`) : on résout `vo2(v) = f × VDOT` (équation du second degré) puis allure = 60 000 / v (s/km).

### Allures d'entraînement (`runPaces`), en fraction du VDOT

| Clé | Usage | Plage (rapide → lente) |
|---|---|---|
| E | endurance fondamentale | 70 % → 62 % |
| R | récupération | 62 % → 56 % |
| L | sortie longue | 72 % → 64 % |
| M | allure marathon | temps marathon prévu ÷ 42,195 |
| Tp | tempo | 85 % → 82 % |
| T | seuil | 89 % → 87 % |
| I | VMA / VO2max | 98 % → 96 % |
| H | côtes (indicatif) | 100 % → 95 % |

**Exemple** : 10 km en 50:00 → VDOT ≈ 40. Allures ≈ E 6:07–6:43/km, T 5:03–5:08/km, I ≈ 4:40/km.

### Forme actuelle (`currentVdot`), par ordre de priorité

1. **Chrono récent** saisi à l'étape Niveau (`raceKm`, `raceTime`) → `vdotOf`.
2. **Meilleurs efforts Strava** (`vdotEff`, `effortVdot`) : détail des 5 courses les plus rapides des 12 semaines (`best_efforts` ≥ 3 km), VDOT de chaque effort × 0,97 hors course officielle (`workout_type = 1`), 2e meilleure valeur dès 3 sorties.
3. **Relation FC / allure** (`vdotHr`, `hrVdot`, Swain : %VO2R ≈ %FCR) : pour chaque sortie plate (< 10 m/km de D+) avec FC, `f = (FCmoy − FCrepos) ÷ (FCmax − FCrepos)` (0,55 à 0,92), `VDOT ≈ 3,5 + (vo2(v) − 3,5) ÷ f` ; médiane, au moins 3 sorties. FC de repos par défaut 60.
4. **Allure Strava** (`pace` médiane) : un footing est considéré comme couru à ~72 % de la VO2max → `VDOT = vo2(v) / 0,72`.
5. **Niveau** : allure repère 6:45 / 6:00 / 5:20 / 4:45 par km selon le niveau, même formule.

---

## 2.3 Réalisme de l'objectif (`runContext`)

### Gain de forme possible

Gain de VDOT par semaine selon la **forme réelle** (`gainPerWeek(VDOT actuel)`, interpolé) : **0,32** à VDOT 30 ou moins, **0,24** à 40, **0,17** à 50, **0,11** à 60 et plus. Sur un plan de W semaines : `gain = gainPerWeek × max(1, W − 1)`. Le niveau déclaré n'entre plus dans ce calcul (avant, « Débutant » rendait un objectif plus atteignable qu'« Expert » pour le même chrono) ; il ne joue que sur le type de séances et le volume proposé. Un chrono saisi règle aussi le niveau (`levelOfVdot` : < 35, < 45, < 55, sinon expert).

Exemple : intermédiaire, 12 semaines → gain ≈ 0,24 × 11 = 2,6 points de VDOT.

### Faisabilité (`feas`)

Avec `want` = VDOT du chrono visé et `need = want − forme actuelle` :

| `feas` | Condition | Signification |
|---|---|---|
| `easy` | need ≤ 0 | déjà à ta portée |
| `ok` | need ≤ gain | réaliste |
| `hard` | need ≤ gain × 1,6 | ambitieux |
| `too` | au-delà | trop ambitieux |
| `none` | pas de temps visé | — |

### Forme visée et allures du plan

- `raceVd` (forme le jour J) = `min(objectif, forme actuelle + gain)` ; sans temps visé : `forme actuelle + 0,6 × gain`.
- `planned` (forme d'entraînement) = `max(forme actuelle, raceVd)` : un objectif facile ne ralentit jamais les allures.
- Sans épreuve : `planned = actuelle + 0,5 × gain` (progresser), ou `+ 0,2 × gain` (forme, débuter).
- **Chaque semaine** `i`, les allures sont calculées avec `vdAt(i)`, **par paliers** (Daniels) : elles ne changent qu'au début d'un bloc (toutes les 4 semaines, 3 avec `setup.blocks = 3`), d'au plus **1 point de VDOT** par bloc, sans dépasser l'interpolation linéaire de la forme actuelle vers `planned`. Un test (séance `test`) ou un chrono saisi recale la forme actuelle et donc tous les paliers suivants. Pas encore de validation des paliers par la review des séances au seuil.
- `plannedTime` : le temps visé si `easy`/`ok`, sinon le temps atteignable `raceTime(raceVd, km)`. `racePace = plannedTime ÷ km` sert pour les séances à allure et le Jour J.
- `curTime` (temps possible aujourd'hui) et `reachTime` (temps atteignable au mieux) sont affichés à l'onboarding.

### Correction selon le volume (semi et marathon, `runVolumeFactor`)

Les tables VDOT supposent assez de kilomètres : chez les coureurs à petit volume, le marathon réel est plus lent que l'« équivalent » d'un 10 km (Vickers & Vertosick 2016). Selon le volume de pointe prévu (`peakKm` : saisi en km, converti depuis les heures, sinon `runPeakKm`), les temps prévus (`curTime`, `plannedTime`, `reachTime`, `racePace`) sont multipliés par :

| Pic (km/sem) | Marathon | Semi |
|---|---|---|
| < 40 | × 1,08 | × 1,04 |
| < 55 | × 1,05 | × 1,025 |
| < 70 | × 1,02 | × 1,01 |
| ≥ 70 | × 1 | × 1 |

Le temps visé est jugé avec la même correction (`want = vdotOf(km, temps ÷ facteur)`). Les allures d'entraînement ne changent pas.

---

## 2.4 Volumes de pointe en course (prépa d'une épreuve)

Tables par distance (5, 10, 21, 42 km) et par niveau, interpolées linéairement entre deux distances (au-delà du marathon : × km/42,195, plafonné à +15 %).

**Volume hebdo de pointe** (`runPeakKm`, km) :

| Distance | Niv. 1 | Niv. 2 | Niv. 3 | Niv. 4 |
|---|---|---|---|---|
| 5 km | 20 | 30 | 40 | 55 |
| 10 km | 25 | 35 | 50 | 65 |
| Semi | 30 | 42 | 55 | 75 |
| Marathon | 42 | 55 | 70 | 95 |

**Sortie longue de pointe** (`runLongKm`, km) :

| Distance | Niv. 1 | Niv. 2 | Niv. 3 | Niv. 4 |
|---|---|---|---|---|
| 5 km | 8 | 10 | 13 | 15 |
| 10 km | 10 | 13 | 16 | 18 |
| Semi | 15 | 18 | 21 | 24 |
| Marathon | 26 | 30 | 32 | 34 |

**Volume minimal raisonnable au pic** (`runMinPeakKm`) : 15 / 20 / 28 / 40 km (5 km / 10 km / semi / marathon), pour avertir si l'utilisateur choisit trop peu.

---

## 2.5 Vélo et natation : durée de l'épreuve

- **Cyclo** (`bikeEventMin`) : `durée (min) = (km ÷ vitesse + D+ ÷ 1500) × 60`, soit environ 1 h de plus par 1500 m de dénivelé. Vitesse = Strava, sinon 22/25/28/31 km/h selon le niveau.
- **Natation** (`swimMin`) : `durée = (m ÷ 100) × allure aux 100 m × 1,1 ÷ 60`.

---

## 2.6 Muscu : consignes par objectif et par phase (`gymRx`)

`[séries, répétitions, repos, réserve]` stockés dans `session.rx` :

| Objectif | Base | Développement | Spécifique | Récup | Affûtage |
|---|---|---|---|---|---|
| `sport` | 3 × 8–12, 1 min 30, 2–3 RIR | 3–4 × 5–8, 2 min | 2–3 × 4–6, 2 min, explosif | 2 × 8–10, −40 % de séries | 2 × 5, léger |
| `strength` | 4 × 6–8, 2 min | 4–5 × 4–6, 2–3 min | 5 × 2–4, 3 min, 1 RIR | 3 × 5, −10 % de charge | 3 × 3, vitesse |
| `muscle` | 3 × 10–15, 1 min | 3–4 × 8–12, 1 min 30 | 4 × 6–10, 0–1 RIR | 2 × 10–12, −40 % de séries | 2 × 10, léger |
| `health` | 2–3 × 12–15, 1 min | 3 × 10–12 | 3 × 8–12 | 2 × 12 | 2 × 12 |

(RIR = répétitions en réserve.) Les séances de muscu n'imposent **aucun exercice** : seulement le type de séance (split), la durée et ces consignes.
