# Triathlon

Sources : `src/lib/tri.js` (réglages, volume, semaine type), `src/lib/triGen.js` (séances et plan), `src/components/TriBlock.jsx` (onboarding).

Le mode Triathlon est actif quand `setup.tri.on` est vrai et que natation, vélo et course sont dans `setup.sports` (`triOn`). C'est **un sport à trois disciplines** : un objectif, un volume global, une semaine placée d'un bloc. Le reste de l'app lit `goalOf(setup, sport)`, déduit de `setup.tri`. Sans le mode Triathlon, le générateur classique est inchangé.

## Réglages (`setup.tri`)

`{ on, goal: 'race' | 'progress', format, date, name, elev, aim: 'finish' | 'perf', weak, vol, fromStart, freqTouched }`

| Format | Natation | Vélo | Course | Prépa conseillée | Affûtage |
|---|---|---|---|---|---|
| XS | 400 m | 10 km | 2,5 km | 6 sem. | 1 |
| S | 750 m | 20 km | 5 km | 8 sem. | 1 |
| M | 1 500 m | 40 km | 10 km | 12 sem. | 2 |
| 70.3 (L) | 1 900 m | 90 km | 21,1 km | 16 sem. | 2 |
| Ironman (XL) | 3 800 m | 180 km | 42,2 km | 20 sem. | 3 |

Plan de 3 à 52 semaines. L'ancien raccourci (3 objectifs avec le même `tri`) est converti dans `getSetup`.

## Volume

Volume de pointe (`triPeak`, min/semaine) selon le niveau moyen (natation 25 %, vélo 40 %, course 35 %) :

| Format | Niv. 1 | 2 | 3 | 4 | Minimum conseillé |
|---|---|---|---|---|---|
| XS | 210 | 270 | 360 | 480 | 150 |
| S | 240 | 330 | 450 | 600 | 180 |
| M | 300 | 420 | 570 | 750 | 270 |
| 70.3 | 420 | 540 | 720 | 900 | 390 |
| Ironman | 570 | 720 | 900 | 1 080 | 540 |

- × 0,85 si « finir avec plaisir », × 0,85 si « progresser », 420 min au plus avec 3 jours libres, 600 avec 4, et au plus 1,8 × le volume Strava actuel.
- Répartition natation / vélo / course : XS 25/40/35, S 24/42/34, M 22/46/32, 70.3 19/50/31, Ironman 17/54/29 %. Point faible : +6 points, pris aux deux autres.
- Montée (`peakCurve`) : +10 % par semaine de charge en natation et à vélo, +8 % en course, à partir du volume actuel.

## Semaine type (`triLayout`)

- Séances proposées (`triFreq`, natation / vélo / course) : 3 jours 2/2/2, 4 jours 2/2/3, 5 jours 2/3/3, 6 jours 2/3/3 (3 en natation dès le 70.3), 7 jours 3/3/3 ; +1 pour le point faible.
- Toutes les séances sont placées en même temps par recherche locale (coût minimal) : sortie longue à vélo le week-end, charge étalée, jamais deux fois le même sport le même jour, séances clés des jambes espacées, un jour de repos gardé.
- **Enchaînement** : la course « brick » est le même jour que la sortie longue à vélo. Ce sont deux séances avec `brick: true` ; elles se décalent ensemble (`brickMate`, `moveSession`), et supprimer l'une laisse l'autre en séance simple.
- **Rotation des jours** (`setup.vary`) : 4 semaines types qui tournent (`turn`, `TRI_TURNS`), chacune calculée en s'éloignant des précédentes, avec les mêmes règles de récupération et le passage du dimanche au lundi compris. `plan.vary` `{from, to}` : semaines où les jours tournent (la semaine commencée ne change jamais). Une semaine aux dispos particulières reste proche de la semaine type prévue (`like`).

## Séances par phase

| Phase | Natation | Vélo | Course | Enchaînement |
|---|---|---|---|---|
| Base | technique, CSS | force 50–60 rpm, tempo | qualité classique (footing au niveau 1) | 10–15 min faciles |
| Développement | CSS, vitesse | seuil, VO2max | seuil, VMA ou côtes | 12–30 min, à l'allure une semaine sur deux |
| Spécifique | allure, CSS | allure, seuil ou VO2max | allure, seuil | 15–50 min avec un bloc à l'allure |
| Affûtage | allure, volume réduit | allure courte | footing, allure | 15 min |

- Sortie longue à vélo avec blocs à l'allure dès le Développement (niveau 2 et plus). Pointe : M 105–180 min, 70.3 165–255, Ironman 240–345 selon le niveau.
- Course longue de pointe : M 60–95 min, 70.3 85–125, Ironman 125–165. Nage longue : jusqu'à la distance de l'épreuve + 10 à 15 % d'une traite.
- « Finir avec plaisir » et niveau 1 : pas de VO2max ni de VMA.
- Tests de terrain après une semaine de récup, 2 disciplines au plus, à tour de rôle.
- Hausse d'une séance : +10 % en course, +15 % en natation, +20 % à vélo par rapport à la plus longue des 4 semaines d'avant.

## Allure de l'épreuve

| Format | Vélo (% FTP, `bikePw`) | Zone vélo | Zone course | Natation (s/100 m au-dessus de la CSS) |
|---|---|---|---|---|
| XS | 92–100 | Z4 | Z4–Z5 | 0–3 |
| S | 90–98 | Z4 | Z4 | 1–4 |
| M | 84–90 | Z3 | Z4 | 3–6 |
| 70.3 | 76–82 | Z2–Z3 | Z3 | 5–8 |
| Ironman | 68–74 | Z2 | Z2–Z3 | 8–12 |

−4 points si « finir », −2 au niveau 1. Les watts s'affichent si la référence à vélo est la puissance. En course, l'allure compte la fatigue du vélo (`TRI_SLOW` : voir `goals.js`).

## Dernière semaine et jour J

- Les 6 derniers jours sont réglés un par un : rappels d'intensité courts, petit enchaînement à J−5, repos à J−2, déblocage la veille. Pas de muscu dans les 6 derniers jours, pas de jambes dans les 10 derniers.
- Jour J : natation, T1 + vélo, T2 + course, avec les temps prévus (`triSplits`).
- Glucides (`triRaceCarbs`) : vélo 30 g/h (S), 60 (M), 60 à 85 (70.3 et Ironman, avec glucose + fructose) ; course 30 g/h (M), 50 à 65 au-delà.

Les seuils, parts et bornes sont des repères d'entraînement usuels adaptés à l'app, pas des valeurs mesurées sur l'utilisateur.

---

## Variété des séances

Les séances de qualité à vélo et en course viennent de `lib/workouts.js` (voir `05`), avec un rang `seq` par discipline et par type. Propres au triathlon : seuil CSS (régulier, en accélérant, départ rapide), nage longue (continue, départ rapide, en accélérant, orientation), force à vélo (assis, assis / debout, en position). Tests : au moins 7 semaines entre deux tests d'une discipline, aucun au niveau 1.
