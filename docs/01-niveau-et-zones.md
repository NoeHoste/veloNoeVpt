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

- **FC max** : on prend les FC max des sorties vélo et course des 12 dernières semaines. S'il y en a au moins 3, on garde la **2e valeur la plus haute** (pour écarter un pic aberrant de capteur).
- **FC au seuil (FCS)** : `FCS = FCmax × 0,91`.
- Valeurs par défaut (aucune donnée) : `DEFAULT_FCS = 172`, `DEFAULT_FCMAX = 190`. L'utilisateur peut tout corriger dans Profil.

---

## 1.3 Zones de FC (`zonesFor`)

Les 5 zones sont en **% de la FCS** :

| Zone | Bas | Haut | Ressenti |
|---|---|---|---|
| Z1 récupération | 0 | 81 % | très facile |
| Z2 endurance | 81 % | 89,5 % | on parle en phrases |
| Z3 tempo | 89,5 % | 94 % | phrases courtes |
| Z4 seuil | 94 % | 100 % | dur mais tenable |
| Z5 VO2max | 100 % | — | quelques mots |

Exemple avec FCS = 172 : Z1 < 139 · Z2 139–153 · Z3 154–161 · Z4 162–171 · Z5 ≥ 172 bpm.

`zoneRange("Z1–Z2", zones)` transforme une cible de séance en plage lisible (« < 154 bpm »), `zoneIndex(hr, zones)` donne la zone d'une FC.

---

## 1.4 Vélo aux watts : FTP et zones de puissance

### Estimation de la FTP (`estimateFtp`)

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

## 1.5 Où ces valeurs sont utilisées

| Valeur | Utilisée par |
|---|---|
| `n` (niveau) | types de séances, séries, glucides (débutant plafonné à 60 g/h), gains en course |
| `weeklyMin` | volume proposé et montée progressive |
| `speed` / `pace` / `swimPace` | distances des séances, conversion km ↔ minutes, allures de course |
| `longest` | point de départ de la sortie longue en prépa d'épreuve |
| zones FC | cibles des séances, séance perso (type déduit de la FC), review, calories des sorties sans capteur |
| FTP | zones de puissance, review en watts |
