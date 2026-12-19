# 7. Nutrition du jour : calories, macros et eau

> Fichier : `src/lib/nutrition.js` (`dayNeeds`, `resolveGym`, `actKcal`, `weightTrend`, `projection`) · UI : `components/Nutrition.jsx`, carte « Nutrition du jour » de `Today.jsx`

`dayNeeds(date, profil, activités, exclues, zones, today)` calcule tout pour un jour donné. Il renvoie `null` tant que le poids, la taille et l'âge ne sont pas remplis.

---

## 7.1 Profil (`nutri.profile`)

`{ weight, height, age, sex: h|f, goal, pace (kg/sem), job, bed (collation du soir) }`

| Objectif | Protéines | Principe |
|---|---|---|
| `perte` | 2,2 g/kg | déficit modéré, surtout les jours faciles |
| `perf` (défaut) | 1,8 g/kg | poids stable, glucides calés sur la charge |
| `maintien` | 1,6 g/kg | poids stable, équilibré |
| `muscle` | 2,0 g/kg | léger surplus |

| Métier (`job`) | Facteur d'activité |
|---|---|
| Assis | 1,35 |
| Debout, marche | 1,5 |
| Travail physique | 1,65 |

---

## 7.2 Dépense de base

- **Métabolisme de base (Mifflin-St Jeor)** : `BMR = 10 × poids + 6,25 × taille − 5 × âge + 5` (homme) ou `− 161` (femme).
- **Hors entraînement** : `base = BMR × facteur du métier`.
- IMC = `poids ÷ taille²` (sert aux garde-fous de la perte de poids).

---

## 7.3 Dépense d'entraînement

Trois sources additionnées. Toutes les dépenses sont **nettes** : le métabolisme de base × facteur du métier couvre déjà les 24 h, on retire donc la part de repos (1 MET ≈ 1 kcal/kg/h) de chaque séance, sinon elle serait comptée deux fois.

### a) Activités Strava du jour déjà faites (`actKcal`)

- Vélo avec capteur de puissance : **kJ ≈ kcal** (rendement musculaire ~24 %, compensé par 1 kcal = 4,18 kJ), moins `poids × heures` (le repos).
- Course : **0,9 kcal/kg/km** net (le coût de la course dépend peu de la vitesse), +10 % par 10 m/km de D+.
- Vélo sans capteur, avec FC et l'âge connu : **Keytel 2005** (FC, poids, âge, sexe), moins le repos.
- Sinon `(MET − 1) × poids × heures`, avec MET :
  - vélo selon la zone de la FC moyenne : Z1 5 · Z2 7,5 · Z3 9 · Z4 10 · Z5 11 (7 sans FC) ;
  - course 9 (sans distance) · natation 7 · marche 3,5 · autre 5.
- Les activités de muscu (`WeightTraining`, `Workout`, `Crossfit`, `HIIT`) sont exclues ici : elles passent par le bloc muscu.

### b) Séances prévues pas encore faites (`pending`)

Pour aujourd'hui et les jours à venir, chaque séance du plan sans activité du même sport (`planKcalOf`) :

- vélo avec une FTP réglée : `IF × FTP × heures × 3,6 − poids × heures`, IF par type : récup 0,5 · souple 0,6 · endu 0,65 · longue 0,68 · tempo 0,75 · seuil 0,8 · vo2 / test 0,78 · Jour J 0,75 ;
- course avec distance : `0,9 × poids × km prévus` ;
- sinon `(MET(sport, type) − 1) × poids × durée` (× 0,85 / 0,95 / 1,05 / 1,15 à vélo selon le niveau) :

| | récup | souple / technique | endu | longue | tempo | seuil | vo2 / vma |
|---|---|---|---|---|---|---|---|
| Vélo | 5 | 6,5 | 7,5 | 7,5 | 8,5 | 9 | 9 |
| Course | 7 | 8 | 8,5 | 9 | 10 | 10,5 | 11 |
| Natation | 5 | 5,5 | 7 | 7 | — | 8,5 | 9,5 |

Course `allure`, `cotes` et `test` : 10,5 ; Jour J : 11 ; test vélo 8,5, natation 8. (7,5 par défaut.)

### c) Muscu (`resolveGym`)

Séance retenue par priorité : **activité Strava** du jour → **choix fait pour ce jour** dans Nutrition (`nutri.gym`, peut dire « pas de muscu ») → **séance du plan**.

| Type | MET | Glucides en plus |
|---|---|---|
| Haut du corps | 5 | 0 |
| Jambes | 6 | +0,5 g/kg |
| Full body | 5,5 | +0,5 g/kg |
| Gainage / mobilité | 3,5 | 0 |

`kcal muscu = (MET − 1) × poids × durée`.

**Heures d'entraînement** du jour = minutes faites (vélo, course, natation) + minutes prévues restantes. Elles pilotent les glucides et l'eau.

---

## 7.4 Ajustement selon l'objectif

`maintenance = base + entraînement`, puis :

### Perte de gras

- Déficit visé : `def = min(550, min(rythme, 0,7 % du poids) × 7700 ÷ 7)` (7700 kcal ≈ 1 kg de graisse ; au-delà de 0,7 % du poids par semaine, la performance baisse, Garthe 2011). Ex. 0,25 kg/sem → 275 kcal/j.
- Réparti selon la journée :

  | Journée | Déficit |
  |---|---|
  | Repos | `def × 1,2` (× 1 si muscu), max 600 |
  | Séance dure ou ≥ 2 h 30 aujourd'hui, ou séance clé (dure ou longue) demain | `def × 0,3` (presque rien) |
  | Séance ≤ 1 h 15 | `def` |
  | Séance plus longue | `def × 0,7` |

- **Disponibilité énergétique** : `(kcal − entraînement) ÷ masse maigre` ne descend jamais sous **30 kcal/kg** (RED-S, consensus IOC 2023) : le déficit est réduit d'autant, avec une note. Masse maigre = `poids × (1 − % de graisse)` si `profile.bf` existe, sinon formule de Boer (H `0,407 × poids + 0,267 × taille − 19,2`, F `0,252 × poids + 0,473 × taille − 48,3`). `dayNeeds` renvoie `ea` et `ffm`.
- Garde-fous : **aucun déficit si IMC < 18,5**, avertissement si IMC < 20. **Aucun déficit pendant la charge en glucides ni le jour J.**

### Prise de muscle

`+250 kcal`, ou `+400` si le rythme visé est ≥ 0,5 kg/sem.

### Performance, maintien

Pas d'ajustement.

---

## 7.5 Macros

### Protéines

`P = min(2,4 ; g/kg de l'objectif + 0,2 si muscu) × poids`

### Glucides (g/kg selon les heures d'entraînement)

| Heures | g/kg |
|---|---|
| 0 | 3 |
| < 1 h | 4,5 |
| < 1 h 30 | 5,5 |
| < 2 h 30 | 6,5 |
| < 3 h 30 | 7,5 |
| au-delà | 9 |

Puis : +0,5 si séance dure · + glucides de la muscu (tableau 7.3) · **+1 si une séance clé arrive demain** et que la journée est légère (≤ 1 h 30) · −0,5 en perte un jour facile (sans séance clé aujourd'hui ni demain).

**Charge en glucides avant une épreuve** (ACSM/IOC 2016) : épreuve (séance `race`) de 90 min ou plus dans 1 ou 2 jours → au moins **10 g/kg** à J−2 et J−1 (**8 g/kg** pour un débutant) ; épreuve de 60 à 90 min demain → 7 g/kg. Ces jours-là, lipides à 0,7 g/kg (au moins l'entretien en kcal) et idées de repas riches en glucides (`load`). Le jour J : conseil de petit-déjeuner 3 h avant, ~2,5 g/kg de glucides (`raceToday`).

### Lipides (le reste)

`F = (kcal − 4P − 4C) ÷ 9`, borné entre **0,8 et 1,4 g/kg** :

- trop bas : F = 0,8 g/kg et on reprend sur les glucides ; si les glucides passent sous un plancher (3,5 g/kg un jour d'entraînement, 2,5 sinon), on garde ce plancher et **on remonte les kcal** (note « sans carburant, on ne progresse pas ») ;
- trop haut : F = 1,4 g/kg, le surplus passe en glucides.

---

## 7.6 Eau du jour

```
eau = base + pendant + après
base    = max(1800, 30 ml × poids)            (arrondi à 50 ml)
pendant = somme des besoins en eau des séances (fuelFor : selon le poids, la météo ou le test de sudation)
          sinon 500 ml par heure d'entraînement
après   = 300 ml par heure d'entraînement
```

---

## 7.7 Conseils générés (`notes`)

- Perte de poids avec IMC < 20 : déconseillé.
- Séance clé aujourd'hui ou demain : déficit quasi nul.
- Muscu jambes la veille d'une séance clé : faire plutôt le haut du corps.
- Muscu jambes le même jour qu'une séance dure : cardio d'abord, muscu 6 h après.
- Énergie remontée pour garder assez de glucides.
- Charge en glucides (J−2, J−1) : quantité du jour et aliments à privilégier (féculents blancs, peu de fibres et de graisses).
- Jour J : petit-déjeuner 3 h avant le départ, puis un gel ou une banane 15 min avant.

---

## 7.8 Exemple

Homme, 70 kg, 178 cm, 30 ans, assis, objectif Performance, endurance vélo 1 h 30 prévue :

| Étape | Calcul | Résultat |
|---|---|---|
| BMR | 700 + 1112,5 − 150 + 5 | 1668 kcal |
| Base | × 1,35 | 2251 kcal |
| Séance | (7,5 − 1) × 70 × 1,5 | 683 kcal |
| Total | pas d'ajustement | **2934 kcal** |
| Protéines | 1,8 × 70 | **126 g** |
| Glucides | 6,5 × 70 (1 h 30 → tranche < 2 h 30) | **455 g** |
| Lipides | (2934 − 504 − 1820) ÷ 9 | **68 g** (0,97 g/kg, dans les bornes) |
| Eau | 2100 + 850 + 450 | **3,4 L** |

---

## 7.9 Poids

- **Tendance** (`weightTrend`) : moyenne des 7 derniers jours comparée à celle de la semaine d'avant → `perWeek` (kg/sem).
- **Projection** (`projection`) jusqu'à la fin du plan (ou 12 semaines) : perte `−rythme × semaines` ; prise de muscle `+0,2 kg/sem` (+0,35 si rythme ≥ 0,5) ; sinon stable.
