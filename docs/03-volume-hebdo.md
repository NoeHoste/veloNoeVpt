# 3. Volume hebdomadaire : proposition, montée progressive et pic

> Fichier : `src/lib/planGen.js` (`weeklyTarget`, `kmPerHour`, `volumeCurve`, `peakCurve`, `scaleFor`, `distribute`, `volumePreview`) · UI : `VolumePicker` dans `Onboarding.jsx`

Le générateur ne travaille **qu'en minutes**. L'utilisateur peut régler son volume en heures ou en kilomètres ; le niveau, lui, ne change que la nature des séances.

---

## 3.1 Volume visé (`weeklyTarget`)

Entrées : `levels[sport]` = `{ n, weeklyMin (Strava), vol (min choisi), volKm, volUnit, fromStart, speed/pace/swimPace }`.

### Cas général (tout sauf une prépa course)

1. **Proposition** : `suggested = max(30, arrondi 15 min( cur × 1,05 ))` si on a l'historique Strava (`cur = weeklyMin`), sinon le repère du niveau :

   | Sport | Niv. 1 | Niv. 2 | Niv. 3 | Niv. 4 |
   |---|---|---|---|---|
   | Vélo | 3 h | 5 h 30 | 8 h | 11 h |
   | Course | 1 h 30 | 2 h 45 | 4 h 15 | 6 h |
   | Natation | 1 h | 2 h | 3 h | 4 h 30 |

2. **Volume visé** `min` :
   - choisi en km : `volKm ÷ kmPerHour × 60` (au moins 15 min) ;
   - choisi en heures : `vol` ;
   - sinon la proposition.
3. **Montée nécessaire** : si `cur` existe et `min > cur × 1,05 × 1,05`,
   `rampNeeded = ⌈ ln(min ÷ (cur × 1,05)) ÷ ln(1 + RAMP) ⌉` semaines de charge, avec `RAMP` = **8 %/sem** (vélo, natation), **6 %/sem** (course).
   `ramp = 0` si l'utilisateur a coché « Commencer directement » (`fromStart`).
4. **Alerte** `tooHigh` si `min > cur × SAFE_JUMP` : **+30 %** (vélo, natation), **+20 %** (course).

### Prépa d'une course à pied (`peak: true`)

Ici `min` est le **volume de pointe**, pas le volume de chaque semaine :

- `suggested = max(60, arrondi 15 min( runPeakKm(distance, niveau) ÷ km/h × 60 ))` (table dans `02-objectifs-et-allures.md`) ;
- départ `start` = `min(volume actuel, 0,9 × pic)`, où le volume actuel = Strava, sinon `min(repère du niveau, 0,75 × pic)` ; avec `fromStart`, `start = 0,9 × pic` ;
- `minPeakKm` sert à prévenir si le pic choisi est trop bas pour la distance.

### Conversion km ↔ temps (`kmPerHour`)

| Sport | Distance en 1 h d'endurance |
|---|---|
| Vélo | vitesse Strava, sinon 22/25/28/31 km/h |
| Course | 3600 ÷ allure Strava, sinon milieu de l'allure E du VDOT actuel |
| Natation | 2880 ÷ allure aux 100 m (100 m prennent allure × 1,25 s, pauses comprises) |

---

## 3.2 Montée progressive hors prépa (`volumeCurve`)

Si `ramp > 0`, le volume de base part de `cur × 1,05` et rejoint le volume visé en `n = min(ramp, 60 % du plan)` semaines de charge, de façon géométrique :

```
v(i) = from × (min ÷ from)^(min(1, i ÷ n))
```

`i` ne compte que les semaines de charge : la semaine de récup reprend le niveau atteint. Pendant cette montée, la modulation des blocs (×1 / ×1,08 / ×1,15) ne fait jamais dépasser le volume visé.

---

## 3.3 Courbe de pic avant une épreuve (`peakCurve`)

Utilisée pour le **volume hebdo en course** et pour la **sortie longue** des trois sports quand il y a une épreuve.

Entrées : phases du sport, semaine de l'épreuve `ri`, semaines d'affûtage `tw`, départ, pic, taux max.

1. Semaines de charge avant l'affûtage : `loadIdx`. On monte pendant `nUp = nb de semaines de charge − 2` (les 2 dernières forment un **plateau**).
2. Taux de hausse `g = min(taux max, (pic ÷ départ)^(1/nUp) − 1)` ; le pic réellement atteint est `reach = min(pic, départ × (1+g)^nUp)`.
3. Volume par semaine :
   - charge : `min(reach, départ × (1+g)^j)` ;
   - **récup** : volume de la dernière semaine de charge × **0,75** ;
   - **affûtage** : `reach ×` 0,55 (1 sem.) · 0,75 → 0,5 (2 sem.) · 0,8 → 0,65 → 0,45 (3 sem.) ;
   - après l'épreuve : selon `postRaceWeeks` (marathon 0,4 → 0,6 → 0,8 ; semi ou cyclo ≥ 5 h 0,5 → 0,8 ; sinon 0,55), puis 0,8.

Taux max (`RACE_RAMP`) pour le volume : 10 % (vélo, natation), **8 % (course)**. Pour la sortie longue : 10 % (course), 12 % (vélo, natation).

`goalVolume` renvoie `{ vols, start, reach, peakWeek }` pour l'aperçu « Départ / Pic / Affûtage » de l'onboarding, et l'app prévient si le pic atteignable reste sous le volume choisi (prépa trop courte).

---

## 3.4 Du volume de la semaine à la durée de chaque séance

### Repères de durée par rôle (`BASE`, minutes, niv. 1 → 4)

| Sport | endu | longue | qualité | récup | souple | technique |
|---|---|---|---|---|---|---|
| Vélo | 60 · 75 · 90 · 105 | 90 · 120 · 165 · 210 | 60 · 70 · 80 · 90 | 40 · 45 · 50 · 60 | 45 · 50 · 60 · 60 | — |
| Course | 30 · 40 · 45 · 55 | 40 · 60 · 80 · 95 | 35 · 45 · 50 · 60 | 25 · 30 · 35 · 40 | 30 · 35 · 40 · 45 | — |
| Natation | 30 · 40 · 50 · 60 | 40 · 50 · 65 · 75 | 30 · 40 · 50 · 60 | 25 · 30 · 35 · 40 | 30 · 35 · 40 · 45 | 30 · 40 · 45 · 55 |

### Plafonds (`MAXS`) et planchers (`floorFor`)

| Sport | longue | endu | qualité | récup | souple |
|---|---|---|---|---|---|
| Vélo | 6 h | 3 h 30 | 2 h 30 | 1 h 15 | 2 h 30 |
| Course | 3 h | 1 h 30 | 1 h 30 | 50 min | 1 h 15 |
| Natation | 1 h 40 | 1 h 30 | 1 h 20 | 50 min | 1 h |

Plancher : séance de qualité 60 min (vélo), 45 min (course), 30 min (natation) ; autres séances 20 min (course) ou 25 min.

### Pas de séance bien plus longue que les 4 semaines d'avant (`longCap`, `capWeek`)

Le risque de blessure monte surtout quand **une sortie** dépasse de plus de 10 % la plus longue des 30 jours précédents (Frandsen et al., *BJSM* 2025). Chaque séance de la semaine est donc plafonnée à **1,1 ×** (course), **1,15 ×** (natation) ou **1,2 ×** (vélo) la plus longue séance prévue dans les 28 jours d'avant ; pendant les 4 premières semaines, la plus longue sortie Strava des 30 derniers jours (`levels[sport].longest30`) compte aussi. Sans Strava, la 1re semaine n'a pas de plafond. Le surplus va aux autres séances de la semaine, dans leurs propres plafonds.

### Cas 1 : semaine « classique » (`scaleFor`)

- Facteur d'échelle `k = volume ÷ somme des repères des séances d'une semaine de Base`, borné à [0,4 ; 4].
- Si des séances touchent leur plafond, on relance jusqu'à 6 fois en reportant le surplus sur les autres.
- Durée d'une séance = `repère × k × charge de la semaine`, et pour la sortie longue `× charge^1,4` (elle grandit plus vite que les autres).

### Cas 2 : prépa d'épreuve (`distribute`)

- Le total de la semaine vient de la courbe de pic, la sortie longue de sa propre courbe, plafonnée à **35 / 40 / 50 %** du volume (5–10 km / semi / marathon), +5 points si le sport n'a que 3 jours ou moins ; vélo **55 %** (65 % avec 3 jours ou moins) ; natation 65 %. Une grosse sortie isolée dans une petite semaine est le profil qui se blesse le plus.
- Le reste est réparti entre les autres séances au prorata de leurs repères (bornés plancher/plafond, 6 itérations).
- La sortie longue reste toujours au moins **15 % plus longue** que la plus longue des autres séances.

Toutes les durées sont arrondies à 5 min.

### Aperçu (`volumePreview`)

Durée moyenne par séance pour le volume choisi, avec deux signaux pour l'UI :

- `capped` : le total atteignable est < 92 % du volume (plafonds atteints) → « ajoute un jour » ;
- `floored` : le total dépasse 112 % du volume (trop de jours pour si peu) → séances au plancher.
