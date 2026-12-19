# 1. Niveau, FC et zones d'intensité

> Fichiers : `src/lib/level.js`, `src/data/sports.js`, `src/lib/stats.js`, `src/components/PowerSettings.jsx`

Tout le reste de l'app (types de séances, durées, distances, allures, review, calories) part de trois choses mesurées ou saisies ici : **le niveau par sport**, **la FC au seuil (FCS)** et, à vélo, éventuellement **la FTP**.

---

## 1.1 Niveau par sport depuis Strava (`evaluateLevels`)

On regarde les activités des **12 dernières semaines** (84 jours), sport par sport (`sportOf` : `…Ride` → vélo, `…Run` → course, `…Swim` → natation, `WeightTraining / Workout / Crossfit / HIIT` → muscu).

Pour chaque sport on calcule :

| Valeur | Calcul |
|---|---|
| `weeklyMin` | temps en mouvement total ÷ 60 ÷ 12 |
| `weeklyKm` | distance totale ÷ 1000 ÷ 12 |
| `perWeek` | nombre de sorties ÷ 12 |
| `longest` | plus longue sortie (min) |

Puis un niveau `n` de 1 (débutant) à 4 (expert) :

| Sport | Niveau de départ (volume) | Correction (vitesse) |
|---|---|---|
| Vélo | h/sem < 2 → 1 · < 4 → 2 · < 7 → 3 · sinon 4 | vitesse médiane des sorties extérieures ≥ 40 min : ≥ 30 km/h → +1 ; < 22 km/h → −1 |
| Course | km/sem < 10 → 1 · < 25 → 2 · < 45 → 3 · sinon 4 | allure médiane des sorties > 2 km : < 4:45/km (285 s) → +1 ; > 6:30/km (390 s) → −1 |
| Natation | m/sem < 1500 → 1 · < 4000 → 2 · < 8000 → 3 · sinon 4 | allure médiane > 300 m : < 1:45/100 m → +1 ; > 2:30/100 m → −1 |
| Muscu | séances/sem < 1 → 1 · < 2,5 → 2 · < 4 → 3 · sinon 4 | — |

Le résultat est borné à [1, 4]. On garde aussi `speed` (km/h), `pace` (s/km) et `swimPace` (s/100 m) : ce sont eux qui servent ensuite à convertir durées ↔ distances.

**Sans Strava**, l'utilisateur choisit son niveau à la main, et l'app prend des valeurs par défaut :

| Niveau | Vélo (km/h) | Course (s/km) | Natation (s/100 m) |
|---|---|---|---|
| 1 | 22 | 6:45 (405) | 2:35 (155) |
| 2 | 25 | 6:00 (360) | 2:10 (130) |
| 3 | 28 | 5:20 (320) | 1:52 (112) |
| 4 | 31 | 4:45 (285) | 1:38 (98) |

(`DEFAULT_SPEED`, `DEFAULT_PACE`, `DEFAULT_SWIM` dans `planGen.js`.)

> Le niveau ne décide **que du type de séances** (séries, intensité). Le volume se règle à part (voir `03-volume-hebdo.md`).

---

## 1.2 FC max et FC au seuil

- **FC max par sport** : FC max des sorties vélo d'un côté, de course de l'autre, sur 12 semaines. S'il y en a au moins 3, on garde la **2e valeur la plus haute** (pour écarter un pic aberrant de capteur). `fcmax` = la plus haute des deux.
- **FC au seuil par sport** : à vélo, FC max et FC au seuil sont en général 5 à 10 bpm plus basses qu'en course (moins de masse musculaire engagée).
  - vélo : `fcs = 0,91 × FCmax vélo` (sans sortie vélo : `0,91 × (fcmax − 5)`) ;
  - course : `fcsRun = 0,92 × FCmax course` (sans course : `0,92 × (fcmax + 5)`).
- **Sans Strava** : dès que l'âge est connu (demandé à l'étape Niveau si la nutrition est désactivée, sinon à l'étape Profil nutrition), FC max = **208 − 0,7 × âge** (Tanaka 2001), et les deux seuils en découlent par les mêmes formules (`fromAge`).
- **Garde-fou** : si la FC max Strava est plus de 12 bpm sous la valeur liée à l'âge, l'étape Niveau prévient (zones probablement trop basses si aucun effort à fond récent) et propose « Utiliser X bpm ». On ne remplace jamais une valeur mesurée sans le demander.
- Valeurs par défaut (aucune donnée) : `DEFAULT_FCS = 172`, `DEFAULT_FCMAX = 190`, seuil course = seuil vélo + 6 (`RUN_FCS_OFFSET`, `fcsRunOf`). L'utilisateur peut tout corriger (FC max, seuil vélo, seuil course, repos) dans Profil.

---

## 1.3 Zones de FC (`zonesFor`, `hrZones`, `zonesOf`)

Les 5 zones sont en **% de la FCS du sport**, avec les bornes de Friel propres à chaque sport :

| Zone | Vélo | Course | Ressenti |
|---|---|---|---|
| Z1 récupération | < 81 % | < 85 % | très facile |
| Z2 endurance | 81–89,5 % | 85–90 % | on parle en phrases |
| Z3 tempo | 89,5–94 % | 90–95 % | phrases courtes |
| Z4 seuil | 94–100 % | 95–100 % | dur mais tenable |
| Z5 VO2max | ≥ 100 % | ≥ 100 % | quelques mots |

Exemple, seuil vélo 168 / course 175 : vélo Z2 136–149, Z3 150–157 ; course Z2 149–157, Z3 158–165 bpm. Avec les zones vélo, un footing en course serait jugé trop haut dès 155 bpm.

`hrZones(fcs, fcsRun)` renvoie les zones vélo (tableau) avec les zones course dans `.run` ; chaque écran prend celles de son sport avec `zonesOf(zones, sport)` (stats, review, fiche séance, fiche activité, séance perso). La natation n'a pas de zones FC (voir `05`, allures CSS).

`zoneRange("Z1–Z2", zones)` transforme une cible de séance en plage lisible (« < 154 bpm »), `zoneIndex(hr, zones)` donne la zone d'une FC.

---

## 1.4 Vélo aux watts : FTP et zones de puissance

### Estimation de la FTP

**1. Courbe de puissance** (`lib/measures.js`, `ftpFromCurve`), prioritaire : après chaque synchro, `fillMeasures` télécharge les streams des **4 sorties à plus haute NP** des 12 dernières semaines (une seule fois par activité, gardées dans `measures`) et calcule les meilleures moyennes sur 5, 8 et 20 min (`mmp`, pauses comptées à 0 W). `FTP = max(0,95 × MMP20, 0,9 × MMP8)` sur les 12 semaines, arrondie à 5 W. Quand elle dépasse la FTP réglée d'au moins 5 W, PowerSettings propose « Nouvelle FTP probable : X W ».

**2. Sinon, puissance normalisée** (`estimateFtp`), affichée comme un **minimum probable** (une sortie d'endurance n'est pas un effort à fond) :

Sorties vélo des 12 dernières semaines **avec capteur de puissance** (`device_watts`) et d'au moins 20 min. Il en faut au moins 2.

Une sortie ne tient sa FTP qu'environ 1 h : plus elle est longue, plus sa puissance normalisée (NP) est sous la FTP. On corrige donc :

| Durée | Facteur |
|---|---|
| ≤ 30 min | × 0,95 |
| ≤ 70 min | × 1,00 |
| ≤ 150 min | × 1,10 |
| > 150 min | × 1,20 |

`estimation = NP (ou puissance moyenne) × facteur`, on trie et on garde la **2e meilleure** (écarte un capteur mal calibré), arrondie à 5 W. La FTP du profil Strava, si elle existe, passe devant.

### Zones de puissance (`powerZonesFor`)

Mêmes 5 zones, en % de FTP : Z1 < 56 % · Z2 56–76 % · Z3 76–91 % · Z4 91–106 % · Z5 ≥ 106 %.

Elles ont la même forme que les zones FC (`bpmLo`, `bpmHi`, mais `unit: 'W'`), si bien que la review les lit de la même façon. Elles ne servent que si `settings.basis === 'power'` (choix « Cardio / Watts » dans PowerSettings). La course reste toujours jugée à la FC.

---

## 1.5 Tests de terrain (séance `test`)

Au début de chaque bloc qui suit une semaine de récup, en Base et en Développement, et à plus de 3 semaines d'une épreuve, la 1re séance de qualité devient un **test** (au plus 2 sports par bloc, à tour de rôle ; pas de test de course pour les objectifs « débuter » et « forme » ; `setup.tests = false` les coupe) :

| Sport | Test | Résultat saisi dans la fiche | Mise à jour |
|---|---|---|---|
| Vélo | 20 min d'échauffement (3 × 1 min vite), 5 min à fond, 10 min facile, **20 min à fond** | puissance moyenne, FC des 10 dernières min | `ftp = 0,95 × P20`, `fcs` = FC |
| Course | 15 min + 4 accélérations, **30 min à fond seul** (Friel) | distance, FC des 20 dernières min | chrono `raceKm` en 30 min → VDOT, `fcsRun` = FC |
| Natation | **400 m puis 200 m à fond** | les deux temps | `css = (T400 − T200) ÷ 2` s/100 m |

`TestResult.jsx` enregistre les réglages (`settings.manual`), note `setup.lastTest[sport]`, régénère le plan et le fusionne avec l'ancien (`mergeFuture`) : les séances passées, modifiées et perso restent, le reste repart du lendemain du test. Pas encore de proposition automatique depuis la review de l'activité.

---

## 1.6 Où ces valeurs sont utilisées

| Valeur | Utilisée par |
|---|---|
| `n` (niveau) | types de séances, séries, glucides (débutant plafonné à 60 g/h), gains en course |
| `weeklyMin` | volume proposé et montée progressive |
| `speed` / `pace` / `swimPace` | distances des séances, conversion km ↔ minutes, allures de course |
| `longest` | point de départ de la sortie longue en prépa d'épreuve |
| zones FC | cibles des séances, séance perso (type déduit de la FC), review, calories des sorties sans capteur |
| FTP | zones de puissance, review en watts |
