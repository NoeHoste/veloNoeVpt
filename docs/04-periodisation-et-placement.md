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

## 4.2 Semaines et phases (`buildWeeks`)

Blocs de 4 semaines : **3 de charge + 1 de récup**. Option `setup.blocks = 3` : **2 de charge + 1 de récup** (récup plus fréquente, cochée par défaut à partir de 50 ans, proposée dès 45 ans à l'étape Niveau).

| Position dans le bloc | Charge (bloc de 4) | Charge (bloc de 3) |
|---|---|---|
| 1 | × 1 | × 1 |
| 2 | × 1,08 | × 1,1 |
| 3 | × 1,15 | Récup × 0,68 |
| 4 | Récup × 0,68 | — |

Chaque nouveau bloc ajoute +5 % (`blockLoad = 1 + 0,05 × n° du bloc`), charge plafonnée à 1,3.

Phase selon l'avancement `f = i ÷ (W − 1)` :

| Phase | Avancement | Contenu |
|---|---|---|
| Base | < 40 % | endurance + tempo |
| Développement | 40–75 % | seuil |
| Spécifique | > 75 % | VO2/VMA, séances proches de l'objectif |
| Affûtage | dernières semaines si épreuve | volume en baisse, un peu d'intensité |

Règles :

- Objectif « forme » (`health`) : jamais de Spécifique (Base jusqu'à 50 %, puis Développement).
- Pas de semaine Récup juste avant l'affûtage.
- Charge d'affûtage : 0,65 (1 sem.) · 0,85 → 0,6 (2 sem.) · 0,9 → 0,75 → 0,55 (3 sem.).
- `k` = rang de la semaine dans sa phase : il sert à faire progresser les séries (1re semaine de seuil, 2e…).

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

- 1 seul jour : endurance en Base/Récup, qualité sinon.
- **2e séance de qualité** (`q2`) : seulement niveau ≥ 3 en phase Spécifique (sinon `souple`).
- Récup : la qualité devient endurance, `q2` devient souple.
- Semaine de l'épreuve : la sortie longue devient de l'endurance.

---

## 4.5 Type de la séance de qualité (`qType`)

`alt` = une semaine sur deux (n° de semaine pair), pour alterner.

### Course

| Objectif | Base | Développement | Spécifique | Affûtage |
|---|---|---|---|---|
| `race` 5–10 km | côtes / tempo (alterné, niv. ≥ 2) | VMA / seuil | allure | allure |
| `race` semi | tempo | seuil | allure (niv. 1 : allure / seuil) | allure |
| `race` marathon | tempo | tempo / seuil | allure (niv. 1 : allure / seuil) | allure |
| `start` | endu | endu | tempo si niv. ≥ 2 | — |
| `health` | tempo | seuil | seuil | — |
| `progress` | côtes / tempo (niv. 1 : tempo) | VMA / seuil (niv. 1 : seuil) | seuil / VMA | — |

(Sans épreuve, il n'y a pas d'affûtage.)

### Vélo

| Objectif | Base | Développement | Spécifique |
|---|---|---|---|
| `event` | tempo | seuil | tempo long / VO2 (niv. 1 : seuil) |
| `power` / progresser | tempo | seuil | seuil / VO2 |
| `endurance` | tempo | tempo / seuil | seuil |
| `health` | tempo | seuil | seuil |

### Natation

| Objectif | Base | Développement | Spécifique |
|---|---|---|---|
| `technique` | technique | technique / seuil | seuil |
| `speed` | technique | seuil | vitesse (VO2) si niv. ≥ 2 |
| `distance`, `health` | technique | seuil | seuil |

**2e qualité** (`q2Type`) : seuil, sauf vélo `power` → VO2.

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
