# 4. Périodisation, rôles des séances et placement dans la semaine

> Fichier : `src/lib/planGen.js` (`planRange`, `buildWeeks`, `sportCtx`, `rolesFor`, `qType`, `penalty`, `generatePlan`)

---

## 4.1 Plage du plan (`planRange`)

- **Début** : `setup.start`, sinon le lundi suivant.
- **Durée** : `setup.goal.weeks` (12 par défaut), ou, s'il y a une épreuve datée, jusqu'à **la dernière épreuve** : `⌈(jours jusqu'à l'épreuve + 1) ÷ 7⌉`, borné à **3–30 semaines**.

---

## 4.1 bis Jours disponibles (`spreadDays`, `weekDays` dans `lib/setup.js`)

- L'utilisateur coche ses **jours disponibles** (`setup.avail`) et un **nombre de séances par sport** (`setup.freq`) ; `spreadDays` en tire `setup.days` : sports d'endurance d'abord (le plus de séances en premier), 1re séance le week-end si possible (sortie longue), puis les jours les moins chargés et les plus espacés des autres séances du même sport, au plus 2 sports par jour (plus seulement s'il le faut).
- **Dispos d'une semaine précise** (« Mes dispos cette semaine » dans le calendrier) : `setup.availWeeks[lundi]`. Le générateur appelle `weekDays(setup, lundi)` à chaque semaine ; seule la fin de cette semaine est régénérée (`mergeRange`), le volume de la semaine ne change pas.
- Anciens réglages (jours fixes par sport) : `availOf` = union des jours, `freqOf` = nombre de jours.

## 4.1 ter Rotation des jours (`lib/rotate.js`)

Les sports ne tombent pas les mêmes jours chaque semaine (`setup.vary`, activé par défaut, case « Varier les jours d'une semaine à l'autre » à l'étape Disponibilités). Les jours dispo et les jours préférés sont toujours respectés. **La récupération passe avant la variété** :

1. `candidates` : jusqu'à 80 répartitions valables (`spreadDays` avec un petit bruit à graine fixe) ;
2. chacune est placée avec les vraies séances de la semaine (`placeWeek`), puis notée par `recoveryCost`, **dimanche d'avant compris** : deux jours durs de suite +4, dur après une longue +3, dur la veille d'une longue +2, deux séances dures le même jour +5, deux courses de suite +2, plus de 5 jours d'affilée +0,8 par jour, longue hors week-end +4, trop long trou dans un sport, séance dure dans les 2 jours avant une épreuve +5… ;
3. on ne garde que celles proches de la meilleure : écart de 0,8 au plus la semaine la plus chargée du bloc, à l'affûtage et la semaine d'une épreuve, 2,5 en Récup, 1,8 sinon ;
4. parmi elles, on prend la moins ressemblante aux 3 semaines d'avant (`likeness` : 1 / 0,5 / 0,25 par sport retrouvé le même jour).

Avec peu de jours libres ou beaucoup de jours préférés, il y a peu de possibilités : la semaine change donc peu.

**Stabilité** : tout est déterministe. Le plan garde la répartition de chaque semaine (`plan.layout[lundi]`) ; `generatePlan(setup, today, old)` reprend celle des semaines passées et de la semaine commencée (pour un ancien plan sans `layout`, les jours sont lus dans ses séances). `pinDays` garde les jours prévus et ne bouge que les séances des jours qui ne sont plus libres (« Mes dispos cette semaine »). Triathlon : voir `docs/10`.

## 4.2 Semaines et phases (`buildWeeks`)

Blocs de 4 semaines : **3 de charge + 1 de récup**. Option `setup.blocks = 3` : **2 de charge + 1 de récup** (récup plus fréquente, cochée par défaut à partir de 50 ans, proposée dès 45 ans à l'étape Niveau).

| Position dans le bloc | Charge (bloc de 4) | Charge (bloc de 3) |
|---|---|---|
| 1 | × 1 | × 1 |
| 2 | × 1,08 | × 1,1 |
| 3 | × 1,15 | Récup × 0,68 |
| 4 | Récup × 0,68 | — |

Chaque nouveau bloc ajoute +5 % (`blockLoad = 1 + 0,05 × n° du bloc`), charge plafonnée à 1,3.

Phase selon l'avancement `f`, compté **sur les semaines avant l'affûtage** (l'affûtage ne mange donc pas la phase Spécifique) :

| Phase | Avancement | Contenu |
|---|---|---|
| Base | < 40 % | endurance + tempo |
| Développement | 40–75 % (70 % s'il y a un affûtage) | seuil |
| Spécifique | au-delà | VO2/VMA, séances proches de l'objectif |
| Affûtage | dernières semaines si épreuve | volume en baisse, un peu d'intensité |

Règles :

- Objectif « forme » (`health`) : jamais de Spécifique (Base jusqu'à 50 %, puis Développement).
- Pas de semaine Récup juste avant l'affûtage.
- Charge d'affûtage : 0,65 (1 sem.) · 0,85 → 0,6 (2 sem.) · 0,9 → 0,75 → 0,55 (3 sem.).
- `k` = rang de la semaine dans sa phase : il fait tourner les types de séance (`qType`). La progression des séries, elle, suit `progress` (voir `05`).

---

## 4.3 Contexte par sport (`sportCtx`)

Chaque sport a **ses propres phases** autour de **sa propre épreuve** :

- les semaines avant son épreuve passent en Affûtage (nombre selon `taperWeeks`) ;
- **reprise après l'épreuve** (`postRaceWeeks` dans `goals.js`) : marathon 2 semaines de Récup sans séance dure (0,4 puis 0,6) puis une semaine à 0,8 ; semi ou cyclo ≥ 5 h : Récup à 0,5 puis une semaine à 0,8 ; épreuve plus courte : une Récup à 0,6 ;
- si la semaine juste avant l'affûtage était une Récup, elle redevient une semaine de charge (Spécifique ou Développement) ;
- **après son épreuve**, le sport repasse sur un objectif sans date (course → `progress`, vélo → `endurance`, natation → `technique`).

Exemple : un 10 km en mai puis une cyclo en juillet. La course a son affûtage et sa récup en mai ; le vélo continue sa progression et s'affûte en juillet.

---

## 4.4 Rôles des séances d'une semaine (`rolesFor`)

Selon le nombre de jours choisis pour le sport, on prend les premiers rôles de cette liste :

```
longue, qualité, endu, souple (ou 2e qualité), récup, endu, récup
```

- 1 seul jour : endurance en Base/Récup, puis qualité et sortie longue en alternance.
- **2e séance de qualité** (`q2`, sinon `souple`) : niveau ≥ 3 en Spécifique ; niveau 4 dès le Développement avec ≥ 5 séances dans le sport, dès la Base avec ≥ 6 (pas avec les blocs courts de 3 semaines). Jamais pour `health` ni `start`.
- Objectif natation `technique` : les nages d'endurance deviennent de la technique.
- Récup : la qualité devient endurance, `q2` devient souple.
- Semaine de l'épreuve : la sortie longue devient de l'endurance.

---

## 4.5 Type de la séance de qualité (`qType`)

Dans `lib/workouts.js`. Chaque objectif a sa liste de types par phase, qui tourne avec `k`.

### Course

| Objectif | Base | Développement | Spécifique | Affûtage |
|---|---|---|---|---|
| `race` ≤ 7 km | tempo, côtes, VMA | VMA, seuil | allure, VMA | allure |
| `race` ≤ 15 km | tempo, côtes | VMA, seuil, tempo | allure, seuil, allure, VMA | allure |
| `race` ≤ 30 km | tempo, côtes | seuil, VMA, seuil, tempo | allure, seuil | seuil, allure |
| `race` marathon | tempo, côtes | seuil, tempo | allure, seuil, allure, tempo | allure, seuil, allure |
| trail | côtes, tempo | côtes, seuil, côtes, VMA | côtes, côtes, seuil | côtes, tempo |
| `progress` | tempo, côtes, VMA | VMA, seuil, côtes | seuil, VMA | — |
| `health` | endu, tempo | VMA, endu, tempo | — | — |
| `start` | endu | endu | endu | — |

### Vélo

| Objectif | Base | Développement | Spécifique |
|---|---|---|---|
| `power` | tempo, sprints, tempo, seuil | seuil, VO2 | VO2, seuil |
| `endurance` | tempo | tempo, seuil, tempo | tempo, tempo, seuil |
| `event` | tempo, tempo, seuil | seuil, tempo, VO2 | tempo, VO2, seuil |
| `health` | endu, tempo | tempo, VO2, endu | — |

### Natation

| Objectif | Base | Développement | Spécifique |
|---|---|---|---|
| `technique` | technique | technique, seuil | technique, seuil |
| `speed` | technique, vitesse | seuil, vitesse | vitesse, sprints, seuil |
| `distance` | technique, seuil | seuil | seuil, seuil, vitesse |
| `health` | technique, endu | technique, seuil | — |

- **Niveau 1** : pas de VO2 ni de vitesse (seuil à la place, tempo en `health`), pas de côtes en Base ; en course, **aucune séance rapide tant que dure la course / marche** (`walkWeeks`).
- **2e qualité** (`q2Type`) : toujours un **autre type** que la 1re (vélo `power` → VO2 ou seuil, `endurance` → tempo ou seuil ; course longue → tempo ou seuil ; natation `speed` → vitesse ou seuil).
- **Tests** : au moins **7 semaines** entre deux tests d'un même sport ; aucun au niveau 1 ni pour `health` et `start`.

---

## 4.6 Placement dans la semaine (`penalty`)

Les sports sont placés dans l'ordre **vélo, course, natation**, puis la muscu. Pour chaque rôle (ordre : longue, qualité, 2e qualité, endu, souple, récup), on essaie chaque jour libre et on garde celui de **plus petite pénalité** :

**Sortie longue**
- +3 si ce n'est pas le week-end ; −0,5 le samedi à vélo, −0,5 le dimanche en course ;
- +4 s'il y a déjà une longue ce jour-là, +3 une séance dure ; +1 si la veille est dure ; +2 si une longue est la veille ou le lendemain.

**Qualité**
- +4 la veille de sa propre longue, +3 le lendemain ;
- 2e qualité : +4 à ≤ 1 jour de la 1re, +1 à 2 jours ;
- +4 si une séance dure est déjà ce jour-là, +2 si dure la veille ou le lendemain ;
- +3 si longue le même jour, +2 la veille, +1,5 le lendemain.

**Endu / souple / récup**
- récup le lendemain de la longue : −1 ; souple la veille de la longue : −0,5 ;
- +1 s'il y a déjà une séance dure ou longue ce jour-là.

(+0,001 × jour pour départager.)

---

## 4.7 Muscu

- Rotation du split (`GYM_SPLITS`) sur les jours choisis, en continuant d'une semaine à l'autre.
- Option jambes : `no` → full body devient haut du corps, bas du corps devient gainage ; `light` → jambes / bas du corps deviennent « Jambes légères ».
- **Meilleure permutation** des séances de la semaine (toutes les permutations testées jusqu'à 7 jours) : une séance jambes la veille d'une séance dure ou longue (hors natation) coûte +5 (+2 si légère), le même jour +2.
- S'il reste une séance jambes la veille d'une séance clé : `warn` « allège les jambes ».
- Durée = `setup.gym.min` (60 min par défaut).

---

## 4.8 Jour J (`buildRace` et fin de `generatePlan`)

- La séance d'épreuve **remplace tout** ce jour-là (sauf muscu haut du corps) ; les séances du même sport après l'épreuve dans la même semaine sont retirées ; après l'épreuve principale, plus rien.
- **Veille** (`eveActivation`) : séance courte et facile dans le sport de l'épreuve, avec une petite activation : vélo 45 min dont 3 × 1 min au seuil, course 25 min + 4 lignes droites, natation 30 min + 4 × 25 m vite.
- **Avant-veille** : les séances dures ou longues des autres sports passent en récup courte.
- **Muscu jambes** dans les 2 jours avant : remplacée par une séance du split sans jambes.
- Séance du Jour J :
  - course : échauffement (15 min en 5–10 km, 10 min au semi, rien au marathon) + course au temps prévu (`plannedTime`) et à l'allure `racePace`, conseil de gestion selon la distance ;
  - vélo : durée = `bikeEventMin`, Z2–Z3 ;
  - natation : 200 m d'échauffement + la distance en Z3.
