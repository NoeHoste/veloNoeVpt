# Améliorations des algorithmes : audit du 19/12/2026

Relecture complète de `docs/01` à `docs/09`, comparée à ce que disent aujourd'hui la science du sport et les recommandations officielles (ACSM, IOC, ISSN, Daniels, Friel, Seiler, Mujika/Bosquet, Jeukendrup, Burke…). Quelques points ont été vérifiés directement dans le code (indiqués « vu dans le code »).

**Verdict global** : la base est solide et déjà au-dessus de la plupart des apps grand public (VDOT de Daniels, périodisation en blocs, affûtage, courbe de pic, ravito calculé avec les vrais produits, glucides périodisés). Les gros manques sont :

1. **le plan est statique** : il ne s'adapte ni aux séances manquées, ni à la fatigue, ni aux progrès mesurés ;
2. **les repères physiologiques sont trop approximatifs** pour certains profils (FCS = 91 % de la FC max, mêmes zones FC en course et à vélo, natation pilotée à la FC) ;
3. **quelques erreurs nettes en nutrition** : dépense d'entraînement comptée deux fois, pas de charge en glucides avant une épreuve, pas de sodium.

Chaque point a un identifiant (`A1`, `B3`…), une priorité et l'endroit à modifier.

> **Fait le 19/12/2026** : étape 1 (G1, E1, C3, F4, D4, D1), étape 2 (G2, F1, F5, F3, B3) étape 3 (D2, A2, A1, E3, F2) étape 4 (A3, B1, A4, C1, G3, G4, G5, G6) et étape 5 (H1, B2, I1, I2), voir les restes ci-dessous, marqués **[fait]** ci-dessous. Les docs `01` à `07` décrivent le nouveau comportement.

- **P1** : impact fort sur la justesse ou la sécurité, à faire en premier ;
- **P2** : amélioration nette pour une partie des utilisateurs ;
- **P3** : confort ou finesse.

---

## Résumé des priorités

| ID | Prio | Sujet | Où |
|---|---|---|---|
| G1 | P1 | **[fait]** Dépense d'entraînement comptée deux fois (MET bruts + BMR × facteur) | `nutrition.js` |
| G2 | P1 | **[fait]** Pas de charge en glucides avant une épreuve > 90 min | `nutrition.js` |
| A1 | P1 | **[fait]** Zones FC propres à chaque sport (course ≠ vélo), natation à l'allure | `sports.js`, `level.js`, `stats.js` |
| A2 | P1 | **[fait]** Meilleure estimation de la FCS et de la FC max (âge, FC de repos, efforts réels) | `level.js` |
| C1 | P1 | **[fait]** Sortie la plus longue ≤ 110 % de la plus longue des 30 derniers jours (course) | `planGen.js`, `level.js` |
| C3 | P1 | **[fait]** Part de la sortie longue marathon trop grosse (jusqu'à 60 % de la semaine) | `planGen.js`, `goals.js` |
| H1 | P1 | **[fait]** Plan adaptatif : séances manquées, charge réelle, fatigue | `planGen.js`, `planStore.js`, `stats.js` |
| F1 | P1 | **[fait]** Sodium absent du ravito | `fueling.js`, `sports.js` |
| F2 | P2 | **[fait]** Eau à 550 / 450 ml/h fixe : à caler sur le poids, la chaleur et le taux de sudation | `fueling.js`, `nutrition.js` |
| B1 | P2 | **[fait]** Allure Strava médiane → VDOT trop fragile (trail, côtes, fractionné) | `goals.js`, `level.js` |
| B2 | P2 | **[fait]** Allures qui accélèrent chaque semaine sans preuve de progrès | `goals.js`, `planGen.js` |
| B3 | P2 | **[fait]** Prédiction marathon de VDOT trop optimiste pour les petits volumes | `goals.js` |
| A3 | P2 | **[fait]** FTP estimée depuis la NP × facteur de durée : mieux vaut la meilleure puissance sur 20 min | `level.js` |
| A4 | P2 | **[fait]** Tests de terrain réguliers dans le plan (FTP, 5 km/VMA, CSS) | `planGen.js` |
| E1 | P2 | **[fait]** Récup entre blocs au seuil en course trop longue (4 min) | `planGen.js` |
| E2 | P2 | **[fait]** Séance 30/15 (Rønnestad) et sweet spot à vélo | `planGen.js`, `sports.js` |
| E3 | P2 | **[fait]** Allures cibles en natation (CSS) | `planGen.js` |
| F3 | P2 | **[fait]** Caféine en mg/kg et pas tard le soir | `fueling.js` |
| F4 | P2 | **[fait]** Prises toutes les 40 min à vélo : trop espacées au-delà de 60 g/h | `fueling.js` |
| F5 | P2 | **[fait]** Jusqu'à 90 g/h au-delà de 2 h 30 (glucose + fructose, intestin entraîné) | `planGen.js` (`carbsFor`) |
| G3 | P2 | **[fait]** Dépense des sorties : course au km, vélo à la FC (Keytel) ou à la FTP | `nutrition.js` |
| G4 | P2 | **[fait]** Disponibilité énergétique (RED-S) en perte de poids | `nutrition.js` |
| G5 | P2 | **[fait]** Protéines par repas (0,3–0,4 g/kg), collation du soir protéinée | `nutrition.js` |
| G6 | P2 | **[fait]** Glucides placés autour de l'heure de la séance | `nutrition.js`, onboarding |
| I1 | P2 | **[fait]** Review des fractionnés en course jugée à l'allure, pas seulement à la FC | `reviewCore.js`, `reviewSpec.js` |
| I2 | P2 | **[fait]** Associer une activité faite la veille ou le lendemain à la séance prévue | `stats.js` |
| D1 | P2 | **[fait]** Récup après un marathon trop courte | `planGen.js` (`sportCtx`) |
| D2 | P2 | **[fait]** Âge et sexe demandés à tous (récup des masters, FC max) | onboarding, `setup.js` |
| D3 | P3 | Pas de jours de course consécutifs pour les débutants, au moins 1 jour de repos | `planGen.js` (`penalty`) |
| D4 | P3 | **[fait]** Activation la veille de l'épreuve (vélo, course) | `planGen.js` (`buildRace`) |
| … | P3 | Points de finesse détaillés dans chaque section | |

---

## A. Niveau, FC et zones (`docs/01`)

### A1 (P1) : zones FC propres à chaque sport **[fait]** (`hrZones` / `zonesOf`, seuil course dans `settings.fcsRun`)

**Constat** : une seule FCS et les mêmes pourcentages (Z2 = 81–89,5 % de la FCS) pour le vélo et la course. La natation est aussi décrite en zones FC (« seuil Z4 »).

**Pourquoi** :
- Ces pourcentages sont ceux de Friel **pour le vélo**. En course, Friel utilise Z1 < 85 %, Z2 85–89 %, Z3 90–94 %, Z4 95–99 %, Z5 ≥ 100 % de la FCS course.
- La FC au seuil en course est en général **5 à 10 bpm plus haute** qu'à vélo (plus de masse musculaire engagée, position). Avec la FCS du vélo, les zones de course sont trop basses : les footings « Z2 » deviennent trop lents, et la review signale des dépassements qui n'en sont pas.
- En natation, la FC est 10 à 15 bpm plus basse (position allongée, eau froide) et quasi impossible à lire en nageant. Les nageurs se pilotent à l'allure aux 100 m (CSS) et au ressenti.

**À faire** :
- `settings` : `fcs` → `{ bike, run }` (garder `fcs` comme valeur commune pour la migration). Par défaut `run = bike + 6`.
- `zonesFor(fcs, sport)` avec deux jeux de pourcentages (`ZONE_DEFS.bike`, `ZONE_DEFS.run`).
- `level.js` : estimer la FC max et la FCS séparément sur les sorties vélo et les sorties course.
- `stats.js`, `reviewSpec.js`, `nutrition.js` (MET selon la zone), `customType` : passer la bonne table selon le sport.
- Natation : retirer les cibles FC des séances, afficher allure aux 100 m + ressenti (voir E3).

### A2 (P1) : FC max et FCS mieux estimées **[fait en partie]** : Tanaka, garde-fou, seuil par sport. **Reste** : FCS mesurée sur les streams (point 3), usage de la FC de repos (avec H1) et affichage de la source de chaque valeur

**Constat** (vu dans le code) : `fcs = fcmax × 0,91`, FC max = 2e plus haute FC max de Strava. Sans Strava : 172 / 190 pour tout le monde. La FC de repos est saisie dans Profil (`settings.restHr`) mais **utilisée nulle part**.

**Pourquoi** :
- Le rapport FCS/FCmax varie de 85 à 93 % selon l'entraînement : ± 5 bpm d'erreur sur toutes les zones.
- Une FC max « vue sur Strava » n'est la vraie FC max que si l'utilisateur a fait des efforts maximaux. Chez un débutant qui ne fait que de l'endurance, elle est sous-estimée de 10 à 15 bpm, et toutes les zones sont trop basses.
- 172 / 190 conviennent à un trentenaire ; à 55 ans, la FC max typique est de 170.

**À faire** :
1. **Sans données** : FC max = `208 − 0,7 × âge` (Tanaka), dès que l'âge est connu (voir D2).
2. **Garde-fou** : si la FC max Strava est sous `Tanaka − 12` et qu'aucune sortie n'a de séance dure détectée, garder Tanaka et prévenir (« ta FC max réelle est sans doute plus haute »).
3. **FCS mesurée** : sur les activités qui ont des streams (`bins`), chercher la meilleure moyenne de FC sur 20 min continues d'une sortie dure → `FCS ≈ 0,95 × FC moyenne des 20 min` (protocole de Friel : 30 min à fond, moyenne des 20 dernières). Ne garder que si ≥ 85 % de la FC max. Prendre la plus haute des estimations « FCS mesurée » et « 0,91 × FC max » si elles sont proches, sinon la mesurée.
4. **Utiliser la FC de repos** : la proposer comme aide (zones de Karvonen en option) et surtout pour le TRIMP (voir H1).
5. Afficher d'où vient chaque valeur (« estimée », « mesurée le 12/11 », « saisie »).

### A3 (P2) : FTP

**Constat** : `NP × facteur de durée` (×0,95 à ×1,20), 2e meilleure valeur.

**Pourquoi** : une sortie longue d'endurance n'est pas un effort maximal : 3 h à 65 % de la FTP × 1,2 = 78 % de la FTP. L'estimation dépend donc surtout du fait que l'utilisateur ait fait ou non un effort à fond. La méthode de référence reste la **meilleure puissance moyenne sur 20 min × 0,95** (ou 8 min × 0,9, ou modèle de puissance critique avec 3 et 12 min).

**À faire** :
- Avec les streams en cache (`bins`, `detail.<id>`), calculer la courbe de puissance (meilleures moyennes 1, 5, 8, 20, 60 min) des sorties dures des 12 dernières semaines. `FTP = max(0,95 × MMP20, 0,9 × MMP8)` quand ces durées existent ; sinon la méthode actuelle, signalée comme « minimum probable ».
- Attention au quota Strava : ne télécharger que les streams des 3–5 sorties à plus haute NP.
- Proposer une mise à jour quand une sortie bat l'estimation (« nouvelle FTP probable : 265 W, mettre à jour ? »).

### A4 (P2) : tests de terrain dans le plan

**Constat** : aucun test. FTP, VDOT et FCS restent ceux du jour de l'onboarding pendant 12 à 30 semaines.

**À faire** : nouveau type de séance `test` (`KIND`), placé au début de chaque bloc, après la semaine de récup (fraîcheur), en Base et en Développement, au plus toutes les 4 à 6 semaines :
- vélo : test de 20 min (échauffement 20 min avec 3 × 1 min vite, 5 min à fond, 10 min facile, 20 min à fond) → FTP = 0,95 × P20, FCS vélo = moyenne des 10 dernières minutes ;
- course : 5 km chrono ou test de 30 min (Friel) → VDOT (`vdotOf`) et FCS course ;
- natation : test CSS (400 m puis 200 m à fond) → `CSS = 200 / (T400 − T200)` m/s.

La review de la séance `test` propose de mettre à jour les réglages, puis on régénère les allures et les zones des semaines suivantes (voir H1).

### A5 (P3) : niveau

- La vitesse médiane à vélo dépend énormément du terrain et du groupe. Avec un capteur de puissance, corriger le niveau avec la FTP/kg (si le poids est connu) : < 2,5 W/kg → −1 ; > 3,8 W/kg → +1.
- En course, exclure `TrailRun` et `VirtualRun` de l'allure médiane (le dénivelé et le tapis faussent l'allure) ; les garder pour le volume.
- Fréquence : un coureur à 25 km/sem en 5 sorties n'a pas le même profil qu'en 2. `perWeek` pourrait corriger le niveau (≤ 1,5 sortie/sem → au plus niveau 2).

---

## B. Objectifs et allures de course (`docs/02`)

### B1 (P2) : forme actuelle depuis Strava

**Constat** : allure médiane de toutes les sorties > 2 km = 72 % de la VO2max.

**Pourquoi** : la médiane mélange footings, fractionné, sorties longues, trail et côtes. Les coureurs lents ont souvent des footings à 75–80 % (VDOT surestimé) ; les coureurs entraînés footent souvent à 65 % (sous-estimé).

**À faire**, par ordre de priorité :
1. **Meilleurs efforts Strava** : le détail d'une course (`GET /activities/{id}`) contient `best_efforts` (1 km, 5 km, 10 km, semi…). Sur les 5–6 sorties les plus rapides des 12 semaines (peu d'appels), prendre le meilleur VDOT des efforts ≥ 3 km, × 0,97 s'il ne s'agit pas d'une course officielle (`workout_type = 1`).
2. **Relation FC / allure** (quand la FC est là) : `%VO2R ≈ %FCR` (Swain). Pour chaque sortie facile : `f = (FCmoy − FCrepos) / (FCmax − FCrepos)`, puis `VDOT ≈ vo2(v) / f`. Médiane sur les sorties plates (dénivelé < 10 m/km). C'est bien plus individuel que 72 % fixe.
3. Seulement ensuite, la méthode actuelle.

### B2 (P2) : allures qui progressent sans preuve

**Constat** : les allures accélèrent chaque semaine, de façon linéaire, de la forme actuelle vers la forme visée.

**Pourquoi** : Daniels recommande de **ne monter d'un point de VDOT qu'après 4 à 6 semaines** ou après une course ou un test qui le prouve. Si le coureur ne progresse pas comme prévu (fatigue, maladie, séances manquées), les allures deviennent trop rapides : séances au seuil courues au-dessus du seuil, risque de surmenage.

**À faire** :
- Allures **par paliers** : changement seulement au début d'un bloc (après la semaine de récup), d'au plus 1 point de VDOT.
- Palier **validé par les données** quand c'est possible : test (A4), course, ou review des séances au seuil (FC moyenne des blocs à l'allure T sous la FCS course et RPE ≤ 7 → validé ; FC au-dessus ou blocs ratés → on garde le palier).
- Garder la courbe actuelle comme valeur maximale.

### B3 (P2) : prédictions semi et marathon **[fait]** (`runVolumeFactor`, note sous la faisabilité dans `GoalPicker`)

**Constat** : `raceTime` donne le temps marathon « équivalent » au VDOT.

**Pourquoi** : les tables de Daniels (comme la formule de Riegel) supposent un volume suffisant. Chez les coureurs à moins de ~50–60 km/sem, le marathon réel est souvent **5 à 10 % plus lent** que la prédiction à partir d'un 10 km (Vickers & Vertosick, 2016 : le volume hebdo améliore nettement la prédiction).

**À faire** : facteur de correction appliqué à `plannedTime` et à l'allure M, selon le volume de pointe du plan :
- marathon : +8 % sous 40 km/sem au pic, +5 % sous 55, +2 % sous 70, rien au-delà ;
- semi : moitié de ces valeurs.

Afficher « temps visé réaliste avec ton volume ».

### B4 (P3) : gain de forme

- `GAIN × (W − 1)` est linéaire : en vrai, les rendements diminuent (les 8 premières semaines rapportent plus que les 8 suivantes). Proposer `gain = GAIN × 10 × (1 − e^(−(W−1)/14))`, ce qui donne à peu près la même chose à 12 semaines et moins à 30.
- Le gain dépend aussi de la hausse de volume : +0,5 × `GAIN` si le volume de pointe dépasse le volume actuel de plus de 30 %, −30 % si le volume baisse.

### B5 (P3) : volumes de pointe

- Marathon niveau 1 : pic 42 km et sortie longue 26 km → la longue fait 62 % de la semaine (plafonnée à 60 %). Voir C3 : passer le pic à **48–50 km**, ou garder 42 km et plafonner la longue à 24 km.
- Ajouter dans `GoalPicker` un avertissement quand la date de l'épreuve laisse moins de 12 semaines pour un marathon (16 pour un niveau 1) ou moins de 8 pour un semi.

### B6 (P3) : cyclo et natation

- `bikeEventMin` : 1 h par 1500 m de D+ pour tout le monde. Un débutant monte à ~500 m/h, un expert à ~1000 m/h ; le temps perdu en côte (net de la descente) varie donc du simple au double. Proposer 1 h par **1000 / 1200 / 1400 / 1600 m** de D+ selon le niveau, ou mieux, la puissance (FTP/kg) si on l'a.
- Natation : ajouter « en eau libre » (`open: true`) : +5 % de temps sans combinaison, −5 % avec, séances avec visée (lever la tête tous les 6–8 mouvements) dans le Spécifique.

### B7 (P3) : muscu (`gymRx`)

Bonnes consignes dans l'ensemble. À ajouter :
- **Double progression** dans la consigne : « quand tu fais le haut de la fourchette sur toutes les séries, ajoute 2,5–5 % de charge ».
- Objectif `sport` pour la **course** : la musculation lourde (≥ 80 % 1RM) et la pliométrie améliorent l'économie de course de 2 à 8 % (Blagrove 2018, Balsalobre-Fernández 2016). Ajouter dans la consigne Développement « + 3 × 6 sauts » pour les coureurs.
- Affûtage : garder 1 séance de rappel légère jusqu'à J−5, rien après (aujourd'hui seules les jambes sont retirées dans les 2 jours).

---

## C. Volume hebdo (`docs/03`)

### C1 (P1) : pas de sortie bien plus longue que ce qu'on a fait récemment

**Pourquoi** : l'étude Garmin-RUNSAFE (Frandsen et al., *BJSM* 2025, ~5 200 coureurs) montre que le risque de blessure monte surtout quand **une sortie** dépasse de plus de 10 % la plus longue des 30 jours précédents, plus que la hausse du volume hebdo. La règle des « 10 % par semaine » sur le volume total n'est pas bien étayée.

**Constat** : `longest` est calculé sur 12 semaines et sert seulement de point de départ en prépa d'épreuve ; hors prépa, la longue grandit avec `charge^1,4` sans contrôle.

**À faire** :
- `level.js` : ajouter `longest30` (plus longue sortie des 30 derniers jours, en min et en km).
- `planGen.js` : pour la course, plafonner chaque sortie de la semaine `i` à `1,1 × plus longue des 4 semaines précédentes` (prévue dans le plan, ou `longest30` pour les premières semaines). Le surplus va aux autres séances.
- Même principe, plus souple, à vélo (+20 %) et en natation (+15 %) : moins de risque traumatique.

### C2 (P2) : montée du volume

- 8 %/sem à vélo et 6 %/sem en course, c'est raisonnable. Mais la montée part toujours de `cur × 1,05` même quand l'utilisateur sort d'une coupure (moyenne sur 12 semaines alors que les 3 dernières sont à zéro). Utiliser plutôt `cur = max(moyenne 4 dernières semaines, 0,7 × moyenne 12 semaines)`.
- Pour les débutants en course (niveau 1), augmenter d'abord la **fréquence** (nombre de jours) avant la durée.

### C3 (P1) : part de la sortie longue **[fait]**

**Constat** : plafond à 40 / 45 / **60 %** du volume de la semaine (5–10 km / semi / marathon), 65 % à vélo et en natation.

**Pourquoi** : une sortie longue à 60 % de la semaine veut dire que tout le reste tient en 40 % ; c'est le profil qui se blesse le plus (grosse sortie isolée et peu de course le reste de la semaine). Les plans de référence visent **25–35 %** chez les coureurs entraînés (Daniels plafonne la longue à 25–30 % du volume ou 2 h 30). Les plans marathon débutants (Higdon) montent jusqu'à ~50 % (32 km dans une semaine de 64 km), pas au-delà.

**Fait** : plafond à **35 / 40 / 50 %** (5–10 km / semi / marathon), +5 points avec 3 jours ou moins ; vélo 55 % (65 % avec 3 jours ou moins) ; natation 65 %.

**Reste à faire** : quand la longue visée (`runLongKm`) ne rentre pas, l'aperçu `goalVolume` devrait le dire (« augmente ton volume ou ajoute un jour »). Exemple vu en test : marathon niveau 1 sans Strava, 4 jours, 17 semaines → semaine de pointe à ~3 h 20 et sortie longue de 1 h 30 seulement. C'est le volume de départ (1 h 30/sem) qui limite, pas le plafond.

### C4 (P3) : planchers et plafonds

- Séance de qualité à vélo au moins 60 min : un 45 min (10 + 3 × 8 + 10) est très efficace pour les gens pressés. Plancher à 45 min.
- Plafond de la sortie longue course à 3 h : bien. Ajouter un plafond en **distance** pour les niveaux 1–2 au marathon (32 km).

---

## D. Périodisation et placement (`docs/04`)

### D1 (P2) : récup après une épreuve **[fait]**

**Constat** : la semaine après l'épreuve est à 0,55, puis 0,8.

**Pourquoi** : après un marathon, les marqueurs de dommages musculaires restent élevés 7 à 14 jours ; la règle d'usage des coachs est de **2 à 3 semaines** allégées dont **≥ 10 jours sans intensité**. Après un semi, ~1 semaine et demie ; après un 5–10 km, quelques jours.

**Fait** (`postRaceWeeks` dans `goals.js`, lu par `sportCtx` et `peakCurve`) :
- marathon : 0,4 (que de la récup et de l'endu courte) → 0,6 → 0,8, pas de séance dure les 2 premières semaines ;
- semi et cyclo ≥ 5 h : 0,5 → 0,8, pas de séance dure la 1re semaine ;
- 5–10 km, natation : comme aujourd'hui.

### D2 (P2) : âge et sexe pour tout le monde **[fait]** (étape Niveau si la nutrition est désactivée, blocs 2 + 1 cochés par défaut dès 50 ans)

**Constat** : l'âge et le sexe ne sont demandés qu'à l'étape Nutrition. Le plan ne les utilise pas.

**Pourquoi** : FC max (A2), récup plus lente après 50 ans (beaucoup de coachs de masters passent en blocs de **2 semaines de charge + 1 de récup**), Keytel (G3), disponibilité énergétique (G4).

**À faire** : demander l'année de naissance et le sexe (facultatifs) à l'étape Niveau ; `buildWeeks` passe en blocs 2 + 1 au-delà de 50 ans (option affichée, modifiable).

### D3 (P3) : placement

- **Débutants en course (niveau 1)** : +1,5 de pénalité pour deux jours de course d'affilée (chocs répétés, os et tendons s'adaptent plus lentement que le cœur).
- **Jour de repos** : si l'utilisateur a choisi des jours qui ne laissent aucun jour sans séance (tous sports confondus), avertir à l'onboarding (« garde au moins 1 jour de repos par semaine ») pour les niveaux 1–2.
- **Muscu et séance dure le même jour** : aujourd'hui +2 de pénalité. Beaucoup de coachs d'endurance préfèrent au contraire « jours durs durs, jours faciles faciles » : muscu le soir d'une journée de fractionné (≥ 6 h après), pour garder les jours faciles vraiment faciles. Mettre la pénalité à 0 si les deux séances peuvent être séparées (le conseil « cardio d'abord, muscu 6 h après » existe déjà en nutrition) et pénaliser plutôt la muscu jambes **la veille d'une séance clé** et le **lendemain d'une sortie longue**.
- **Charge globale multisport** : les volumes sont réglés sport par sport ; rien ne contrôle le total. Ajouter un avertissement si le total hebdo (en charge, voir H1) dépasse de plus de 30 % la charge moyenne des 6 dernières semaines.

### D4 (P3) : veille d'épreuve **[fait]** (`eveActivation`)

- Course : 20–25 min faciles **+ 4 lignes droites de 20 s** (déjà prévues dans la semaine de l'épreuve, à mettre explicitement la veille).
- Vélo : 45 min faciles **+ 3 × 1 min en Z4** (« déblocage »).
- Natation : 20–30 min + 4 × 25 m vite.

### D5 (P3) : qualité **[fait le 22/12/2026]** (`rolesFor`, `qType`)

- 2e séance de qualité : aussi en Développement pour le niveau 4 avec ≥ 5 jours dans le sport.
- Course `race` 10 km, Spécifique : alterner allure 10 km et VMA (pas seulement allure).
- Course marathon, Spécifique : alterner allure M et seuil (le seuil reste le meilleur levier pour le marathon).

---

## E. Contenu des séances (`docs/05`)

### E1 (P2) : récup des séances au seuil en course **[fait]**

**Constat** : 4 min de récup entre les blocs au seuil, 5 min en tempo.

**Pourquoi** : la méthode de Daniels (sur laquelle repose tout le reste en course) prévoit **1 min de récup par 5 min au seuil** (« cruise intervals ») : 4 × 6 min → 1 min 15 de récup. Avec 4 min, la FC retombe trop et la séance perd son intérêt (accumuler du temps au seuil).

**Fait** : course seuil → récup `max(1, bloc ÷ 5)` min arrondie à la demi-minute ; tempo → 2 min. À vélo, 4–5 min en seuil et tempo longs, 3 min pour les blocs ≤ 8 min.

### E2 (P2) : vélo, séances plus efficaces **[fait le 22/12/2026]** (`workouts.js`)

- **30/15 de Rønnestad** pour la VO2 : 3 séries de 13 × (30 s fort / 15 s facile), 3 min entre les séries. Gain de VO2max et de puissance supérieur aux 4 × 5 min classiques chez des cyclistes entraînés (Rønnestad 2015, 2020). L'ajouter en alternance avec les 5 × 4 min pour les niveaux 3–4.
- **Sweet spot** (88–94 % de la FTP, haut de Z3) : très efficace par heure d'entraînement pour monter la FTP. Nouveau type `ss` (ou variante du tempo) : 2 × 15 → 3 × 15 → 2 × 20 → 2 × 30 min. Le proposer en Base et en Développement aux objectifs `power`, `event` et quand le volume vélo est < 6 h/sem.
- VO2 niveaux 1–2 : `5 × 3` répété deux semaines d'affilée → remplacer la 3e valeur par `4 × 4`.

### E3 (P2) : allures en natation **[fait]** (CSS saisie ou estimée, `swimPace` sur les étapes)

**Constat** : les séances de natation ont des distances et des récups, mais pas d'allure cible (seulement des zones FC, voir A1).

**À faire** : à partir de la CSS (test, voir A4 ; sinon `swimPace` Strava × 0,93 comme estimation) :
- endurance : CSS + 8 à 12 s/100 m ;
- seuil : CSS + 0 à 3 s/100 m, récup 10–20 s ;
- vitesse : CSS − 3 à −6 s/100 m, récup 30–60 s ;
- technique : sans allure.

Ajouter `pace` (s/100 m) sur les étapes, comme en course.

### E4 (P3) : course **[30/30 fait le 22/12/2026]**, garde-fou course / marche à faire

- Mettre 4 lignes droites à la fin de l'échauffement avant chaque séance VMA et côtes.
- VMA niveaux 1–2 : commencer par du **30/30** (10 à 20 répétitions), mieux toléré que 8 × 1 min.
- Course/marche : bonne progression. Ajouter un garde-fou : si la séance précédente du même sport est marquée `partial` ou avec RPE ≥ 8, répéter le palier au lieu d'avancer (lié à H1).

### E5 (P3) : vélo

- La force en côte à 50–60 rpm a des preuves faibles. La garder, mais lui préférer une vraie séance de muscu jambes si l'utilisateur en fait.
- Distance : facteurs de vitesse corrects. Avec la FTP, estimer plutôt la vitesse à partir de la puissance de la zone (modèle simple de puissance sur le plat).

---

## F. Glucides, eau et ravito (`docs/06`)

### F1 (P1) : sodium **[fait]** (cible 400 mg/h fixe : la chaleur viendra avec F2)

**Constat** : aucun calcul de sodium.

**Pourquoi** : on perd 0,5 à 1,5 g de sodium par litre de sueur. Au-delà de 2 h, ou par temps chaud, les recommandations (ACSM) sont de **300 à 600 mg/h**, jusqu'à 1000 mg/h pour les gros transpireurs salés. Boire beaucoup d'eau sans sodium sur une longue épreuve, c'est le risque d'hyponatrémie.

**À faire** :
- `FUEL_PRESETS` : champ `na` (mg) : iso ~400–500 mg par bidon de 500 ml selon la marque (réglable), gels 0–200 mg, nouveaux produits « Pastilles d'électrolytes » (~500 mg) et « Gélules de sel » (~200 mg).
- `fuelFor` : cible `na = 400 mg/h` (600 si chaleur, voir F2) pour les séances ≥ 1 h 30 ; vérifier que l'iso et les gels couvrent, sinon ajouter des pastilles dans les bidons d'eau ou des gélules dans `pack`.
- Afficher le sodium dans le bloc Ravito.

### F2 (P2) : eau individualisée **[fait]**, avec la météo choisie à la main (chips) ; l'option Open-Meteo automatique reste à faire

**Constat** : 550 ml/h à vélo, 450 ml/h en course pour tout le monde.

**Pourquoi** : le taux de sudation va de 0,3 à plus de 2 L/h selon le poids, l'intensité et surtout la **température**. Le but est de perdre au plus ~2 % du poids, sans boire plus que ce qu'on perd.

**À faire** :
- Base selon le poids et l'intensité : `débit = 7 ml/kg/h` (vélo) ou `6 ml/kg/h` (course), +15 % en séance dure, borné 300–900 ml/h.
- **Test de sudation** (nouveau réglage dans Ravito) : poids avant / après une sortie d'1 h, ce qu'on a bu → `sudation (L/h) = (poids avant − poids après + bu) / heures`. S'il existe, il remplace la formule (boire ~70–80 % de la sudation).
- **Température** : option « Météo » (Open-Meteo : gratuit, sans clé, CORS ouvert) avec la position approximative de l'appareil, demandée une fois. +10 % par tranche de 5 °C au-dessus de 20 °C, et sodium relevé. Sans permission, chips manuelles « frais / doux / chaud ».

### F3 (P2) : caféine **[fait]**, sauf la règle « pas le soir » (il faut l'heure de séance, G6) et la prise 45–60 min avant le départ

**Constat** : au plus 2 gels caféinés par séance, dans les derniers 40 %.

**Pourquoi** : la dose efficace est de **3 à 6 mg/kg** environ 60 min avant, ou de petites doses (1–2 mg/kg) en fin d'effort (ISSN 2021). Un gel caféiné contient de 25 à 100 mg selon la marque : « 2 gels » peut faire 50 mg comme 200 mg. La caféine prise après 15–16 h perturbe le sommeil, donc la récup.

**À faire** :
- Champ `mg` sur les gels caféinés (défaut 75 mg, réglable).
- Plafond par séance = `3 mg/kg` (au plus 6 mg/kg un jour d'épreuve, et 400 mg par jour).
- Ne pas proposer de caféine sur une séance du soir (heure de séance, voir G6) sauf jour d'épreuve.
- En épreuve : une prise de ~2–3 mg/kg 45–60 min avant le départ (ajouter au plan du Jour J).

### F4 (P2) : fréquence des prises **[fait]**

**Constat** : toutes les 40 min à vélo (30 min en course), première à 30 min.

**Pourquoi** : à 70 g/h, une prise toutes les 40 min fait ~47 g d'un coup ; l'estomac tolère mieux 20–30 g toutes les 20 à 30 min (l'absorption intestinale est continue, plafonnée ~60 g/h pour le glucose seul).

**Fait** : une prise toutes les 25 min au-delà de 50 g/h, sinon 30 min (vélo et course) ; première prise à 20 min à vélo, 25 min en course ; pas de prise dans les 15 min après le gel d'avant-bloc. Règles solide au début / gel en fin inchangées.

### F5 (P2) : débit de glucides **[fait]** (sans la borne 8 % de concentration de l'iso)

**Constat** : vélo au plus 70 g/h (80 pour les experts), course au plus 55 g/h.

**Pourquoi** : recommandations actuelles (Jeukendrup ; ACSM/IOC 2016) : 30–60 g/h de 1 à 2 h 30, **jusqu'à 90 g/h au-delà de 2 h 30** avec un mélange glucose + fructose (~2:1 ou 1:0,8), plus chez les athlètes à l'intestin entraîné. En course, la tolérance est plus faible, mais 60–70 g/h au marathon est recommandé et bien supporté après entraînement.

**À faire** :
- `FUEL_PRESETS` : drapeau `gf: true` (glucose + fructose), réglable.
- `carbsFor` : au-delà de 2 h 30, vélo **80 g/h** (niveau 3–4 : 90) si au moins un produit `gf`, sinon 60 ; course au-delà de 2 h : 60 g/h (niveau 3–4 : 70).
- **Entraîner l'intestin** pour une épreuve datée : sur les sorties longues des 6–8 dernières semaines, monter de 10 g/h toutes les 1–2 semaines jusqu'au débit du jour J, avec une note « entraîne ton ravito de course ».
- Au-dessous de 45 min, rien ; de 45 à 75 min en séance dure, un simple bain de bouche ou 15–20 g suffisent : les valeurs actuelles sont bonnes.

### F6 (P3) : divers

- Iso à 55 % des glucides : bonne règle. Préciser que la concentration de l'iso ne dépasse pas ~8 % (80 g/L) pour une vidange gastrique rapide : borne `g ≤ 0,08 × ml` par bidon.
- Bidons à remplir en route : afficher aussi l'iso à préparer pour le remplissage (sachets à emporter).

---

## G. Nutrition du jour (`docs/07`)

### G1 (P1) : dépense comptée deux fois **[fait]**

**Constat** (vu dans le code, `nutrition.js:41` et `:89`) : `kcal séance = MET × poids × heures` (MET **brut**), ajouté à `BMR × facteur du métier`, qui couvre déjà les 24 h.

**Pourquoi** : un MET brut contient la dépense de repos (1 MET ≈ 1 kcal/kg/h), déjà comptée dans le BMR × facteur. Erreur : ~1 kcal/kg/h d'entraînement, soit **+100 kcal** pour 1 h 30 à 70 kg et +200 à +300 kcal un jour de sortie longue. Même chose, en plus petit, pour les kJ du capteur de puissance (la dépense brute inclut le repos).

**À faire** :
- MET → `(MET − 1) × poids × heures` partout (activités faites, séances prévues, muscu).
- Puissance : `kcal = kJ − poids × heures` (≈ retirer le repos).
- Mettre à jour l'exemple `docs/07` §7.8 (788 → 683 kcal).

**Fait** comme décrit ; au passage, les séances de course `allure`, `cotes` et Jour J ont leur propre MET (elles prenaient la valeur par défaut).

### G2 (P1) : charge en glucides avant une épreuve **[fait]** (note du petit-déjeuner dans les conseils du jour, pas encore de carte dédiée dans Aujourd'hui)

**Constat** (vu dans le code, `nutrition.js:121`) : la veille d'une séance clé, +1 g/kg seulement si la journée est légère. La veille d'un marathon (footing de 25 min), on arrive à ~5,5 g/kg.

**Pourquoi** : pour les épreuves de plus de 90 min, la recommandation (ACSM/IOC 2016, Burke) est de **10 à 12 g/kg/j pendant 36 à 48 h** avant (charge en glycogène, +2 à 3 % de performance). Pour les épreuves de 60 à 90 min, 7–8 g/kg la veille suffisent. Le matin de l'épreuve : **1 à 4 g/kg 1 à 4 h avant** (repas pauvre en fibres et en graisses).

**À faire** :
- `dayNeeds` reçoit la séance `race` de J+1 et J+2 (déjà accessible via `sessionsOn`).
- Durée prévue de l'épreuve ≥ 90 min : J−2 et J−1 à **10 g/kg** (8 pour un niveau 1, la charge à 12 g/kg est difficile à avaler), lipides à 0,6–0,8 g/kg, fibres réduites (note « pâtes, riz blanc, pain blanc, compote ; évite les légumes crus et les céréales complètes »). Les kcal montent en conséquence : **aucun déficit** même en perte de poids.
- Épreuve 60–90 min : J−1 à 7 g/kg.
- Jour J : petit-déjeuner à 2–3 g/kg 3 h avant le départ (carte dédiée dans Aujourd'hui), puis récup.
- `slotPlan` et `pickMeal` : favoriser les idées `hc` et basses en fibres ces jours-là.

### G3 (P2) : dépense des sorties plus juste

**Constat** : course = 9 MET quelle que soit la vitesse ; vélo sans capteur = MET selon la zone de FC ; séances prévues = MET par type pour tout le monde.

**À faire** :
- **Course** : le coût de la course est presque indépendant de la vitesse, **~1 kcal/kg/km** brut (~0,9 net). `kcal = 0,9 × poids × km` (+10 % en trail par 10 m/km de D+). Bien plus juste qu'un MET fixe : un coureur à 5 min/km et un à 7 min/km ne dépensent pas la même chose par heure.
- **Vélo sans capteur, avec FC** : équation de Keytel (2005), qui utilise FC, poids, âge et sexe :
  homme `kcal/min = (−55,0969 + 0,6309 × FC + 0,1988 × poids + 0,2017 × âge) ÷ 4,184` ;
  femme `kcal/min = (−20,4022 + 0,4472 × FC − 0,1263 × poids + 0,074 × âge) ÷ 4,184` (moins 1 MET, voir G1).
- **Séances prévues à vélo avec une FTP** : `kJ ≈ IF × FTP × heures × 3,6`, avec IF moyen par type (récup 0,5, endu 0,65, longue 0,68, tempo 0,75, seuil 0,8, VO2 0,78, échauffement compris). Sans FTP : garder les MET mais × un facteur de niveau (0,85 / 0,95 / 1,05 / 1,15) : un débutant à 22 km/h développe bien moins de watts qu'un expert.
- **Séances prévues en course** : `0,9 × poids × km prévus`.

### G4 (P2) : disponibilité énergétique (RED-S)

**Pourquoi** : la disponibilité énergétique `DE = (apport − dépense d'entraînement) ÷ masse maigre`. Sous **30 kcal/kg de masse maigre/jour**, on entre en déficit énergétique relatif (RED-S : hormones, os, immunité, performance), surtout chez les femmes ; 45 est optimal (Loucks, consensus IOC 2023). Le garde-fou actuel (IMC) ne le voit pas : un athlète à IMC 22 qui s'entraîne 2 h par jour peut être à 25.

**À faire** :
- Masse maigre : % de graisse saisi (facultatif), sinon formule de Boer (H : `0,407 × poids + 0,267 × taille − 19,2` ; F : `0,252 × poids + 0,473 × taille − 48,3`, taille en cm).
- Si `DE < 30` avec l'objectif perte : réduire le déficit jusqu'à `DE = 30` et afficher la raison. Si `DE < 30` sur 3 jours de suite même sans objectif de perte (journal), avertir.
- Plafonner le rythme de perte à **0,7 % du poids par semaine** (Garthe 2011 : à 0,7 %/sem la performance est conservée, à 1,4 % elle baisse).

### G5 (P2) : protéines par repas

**Constat** : protéines du jour × part du créneau (collation du soir 5 % → 6–8 g).

**Pourquoi** : la synthèse musculaire est maximale avec **0,3–0,4 g/kg par repas**, toutes les 3–4 h, et une collation protéinée avant le coucher (30–40 g de caséine, ISSN 2017) aide la récup nocturne.

**À faire** : `slotPlan` donne d'abord 0,35 g/kg de protéines à chaque repas principal (et à la collation du soir si activée, 0,4 g/kg), répartit le reste au prorata, puis répartit glucides et lipides comme aujourd'hui. Idées de repas du soir : fromage blanc, skyr, lait.

### G6 (P2) : glucides autour de la séance

**Constat** : répartition fixe 25 / 30 / 15 / 25 / 5 %, sans savoir quand a lieu la séance.

**Pourquoi** : le repas d'avant (1–4 g/kg, 1–4 h avant) et la récup (~1 g/kg de glucides + 0,3 g/kg de protéines dans l'heure qui suit, surtout si une autre séance arrive dans les 24 h) comptent plus que le total exact du jour.

**À faire** :
- Onboarding (étape jours) : moment habituel de la séance par sport, **matin / midi / soir** (`setup.time[sport]`), modifiable par séance.
- `slotPlan` : déplacer ~10 % du total de glucides vers le repas d'avant et celui d'après la séance ; séance le matin à jeun → petit-déjeuner de récup (et « une banane avant si c'est une séance dure »).
- Option « séance à jeun » proposée seulement pour l'endurance facile ≤ 1 h 15, jamais pour les séances dures (« train low » ponctuel).

### G7 (P3) : divers

- **Mifflin-St Jeor** sous-estime le métabolisme des athlètes musclés. Si le % de graisse est saisi : Cunningham `BMR = 500 + 22 × masse maigre`.
- Glucides un jour de repos à 3 g/kg : bas de la fourchette (3–5). Mettre **3,5** en objectif `perf`, 3 en perte.
- Lipides : ajouter un plancher en % (≥ 20 % des kcal), en plus des 0,8 g/kg.
- Eau « après » : 300 ml/h fixe → plutôt 125–150 % de la perte prévue non compensée pendant la séance (`sudation − bu`), si le test de sudation existe.
- Fer et vitamine D : simples rappels (« fais vérifier ta ferritine une fois par an ») pour les coureurs et les femmes ; pas de calcul.

---

## H. Adaptation du plan (transversal)

### H1 (P1) : plan adaptatif

**Constat** : le plan est figé dès sa création. Une semaine de maladie, 3 séances manquées ou un niveau mal évalué ne changent rien aux semaines suivantes ; les données Strava servent au suivi et à la review, jamais à recalculer.

**Pourquoi** : c'est ce qui fait la différence entre un plan PDF et un coach. Le but est d'**aller chercher la charge que l'utilisateur absorbe vraiment**.

**À faire**, par étapes :

1. **Charge par activité** (`stats.js`) :
   - vélo avec capteur et FTP : TSS = `heures × IF² × 100` ;
   - sinon TRIMP de Banister avec la FC : `min × FCR × 0,64 × e^(1,92 × FCR)` (homme) ou `0,86 × e^(1,67 × FCR)` (femme), `FCR = (FCmoy − FCrepos) / (FCmax − FCrepos)` : c'est enfin l'usage de `settings.restHr` ;
   - sans FC : `min × RPE ÷ 10` (charge de Foster).
2. **Forme / fatigue** : CTL (moyenne exponentielle 42 j), ATL (7 j), TSB = CTL − ATL, toutes sports confondus. Carte dans Aujourd'hui (« Fraîcheur ») et dans Activités.
3. **Règles d'adaptation** appliquées chaque lundi à la semaine qui commence (pas au passé) :
   - moins de 60 % du volume prévu réalisé la semaine passée : la semaine reprend au volume de la semaine passée + 10 %, sans sauter de palier (les séries `k` ne progressent pas) ;
   - 7 jours ou plus sans activité : reprendre une semaine plus bas dans la courbe (et le signaler) ;
   - TSB < −30 ou RPE moyen ≥ 7 sur les séances faciles : transformer la prochaine séance dure en endurance ;
   - séances de qualité réussies (note ≥ 8, RPE ≤ 6) deux fois de suite : valider le palier d'allure (B2) ;
   - garder la date de l'épreuve : on raccourcit le Développement, jamais l'affûtage.
4. **Recalibrage** : après un test (A4), une course, une nouvelle FTP (A3) ou une FC max plus haute, proposer de mettre à jour les réglages et de régénérer **les semaines à venir seulement** (en gardant les séances modifiées à la main).

Technique : une fonction pure `adaptWeek(plan, stats, setup, weekStart)` dans `planGen.js`, appelée par `App.jsx` après la synchro ; le plan garde `plan.adapted[week] = {raison}` pour l'afficher (« semaine allégée : 3 séances manquées »).

### H2 (P3) : questions de forme

- Un « check-in » facultatif le matin (sommeil, courbatures, motivation, de 1 à 5) : 2 réponses basses d'affilée → la séance dure du jour proposée en version facile.
- Bouton « Je suis malade / blessé » : met les séances des N prochains jours en pause et reprend progressivement (règle de reprise : 50 % puis 75 % du volume).

---

## I. Suivi et review (`docs/09`)

### I1 (P2) : fractionné en course jugé à l'allure

**Constat** : les séances de course portent des allures cibles (`pace` sur chaque étape) mais la review ne regarde que la FC. Sur des répétitions d'1 à 3 min, la FC est en retard de 30 à 90 s : un 10 × 1 min parfaitement couru peut sortir « blocs pas en Z5 ».

**À faire** :
- `binStreams` garde déjà la vitesse (`velocity_smooth`). Pour les séances de course à blocs : détecter les blocs sur la **vitesse** (même méthode d'Otsu que la puissance), puis noter chaque bloc selon son allure par rapport à la plage `pace` de l'étape (± 3 % → 1 ; ± 6 % → 0,7 ; sinon 0,4).
- Côtes et trail : la vitesse ne veut rien dire en côte ; pour `cotes`, juger le nombre de blocs et la FC de fin de bloc.
- Footing : allure dans la plage E **ou** FC sous le plafond (le meilleur des deux), pour ne pas pénaliser une sortie vallonnée.

### I2 (P2) : séance faite un autre jour

**Constat** : une séance n'est associée qu'à une activité du **même jour**. Faire la sortie du samedi le dimanche donne « samedi manqué » + « dimanche hors plan ».

**À faire** (`computeStats`) : une séance `missed` peut prendre une activité **hors plan** du même sport à ±1 jour (±2 pour la sortie longue), si sa durée fait au moins 60 % de la séance. Afficher « faite le 14/12 » et proposer « Déplacer la séance ? » (`moveSession`).

### I3 (P3) : divers

- Course facile : utiliser aussi le temps au-dessus du plafond (streams), pas seulement la FC moyenne, comme à vélo.
- Dérive cardiaque : par plus de 25 °C, tolérer +2 points (la chaleur fait dériver la FC sans que la séance soit mal faite).
- Natation : pas de review du tout. Avec les données Strava (distance, temps, longueurs), une review simple : distance faite / prévue, allure moyenne vs CSS selon le type.
- Muscu : rien ne dit si la consigne a été suivie. Ajouter le RPE de séance et la durée Strava (déjà là).
- Les résultats de la review devraient nourrir le plan (H1) : aujourd'hui ils ne servent qu'à l'affichage.

---

## Ordre de travail conseillé

1. **[fait le 19/12/2026]** **Corrections rapides et sûres** : G1 (MET nets), E1 (récup au seuil), C3 (plafond de la longue), F4 (fréquence des prises), D4 (activation la veille), D1 (récup post-épreuve).
2. **[fait le 19/12/2026]** **Épreuve** : G2 (charge en glucides, petit-déjeuner du Jour J), F1 (sodium), F5 (débit et intestin), F3 (caféine), B3 (prédiction marathon).
3. **[fait le 19/12/2026]** **Repères personnels** : D2 (âge, sexe), A2 (FC max, FCS), A1 (zones par sport), E3 (allures natation), F2 (eau).
4. **[fait le 19/12/2026]** **Mesures** (`lib/measures.js`, `TestResult.jsx`, `mergeFuture`). Restes : B1 sans repli sur les seuls footings plats ; A4 sans proposition automatique depuis la review ni réglage pour couper les tests (`setup.tests = false` sans interface) ; G4 sans alerte sur 3 jours du journal ni saisie du % de graisse (`profile.bf` lu s'il existe) ; G6 sans moment par séance ni option « à jeun » dédiée  : A3 (FTP par la courbe de puissance), B1 (meilleurs efforts Strava), A4 (tests), C1 (sortie la plus longue sur 30 jours), G3, G4, G5, G6.
5. **[fait le 19/12/2026]** **Adaptation** (`lib/load.js`, `lib/adapt.js`, `findPaceReps`). Restes : RPE pas encore utilisé dans la charge ni dans les règles ; pas de validation des paliers d'allure par la review ; pas de carte de forme dans Activités ; recalibrage automatique après une course ou une FC max plus haute non fait (le test, lui, recalibre) : H1 (charge, forme, règles), B2 (paliers validés), I1, I2.

Après chaque étape : mettre à jour le fichier `docs/0x` concerné et le tester en script (bundle esbuild, voir CLAUDE.md), surtout les cas limites (débutant sans Strava, marathon niveau 1, multisport, femme de 55 ans en perte de poids).

## Sources principales

- Daniels J., *Daniels' Running Formula*, 3e éd. (VDOT, allures, cruise intervals, sortie longue).
- Friel J., *The Triathlete's Training Bible* / *The Cyclist's Training Bible* (zones en % de la FCS par sport, test de 30 min).
- Tanaka H. et al., 2001 (FC max = 208 − 0,7 × âge).
- Swain D.P., 1997-2000 (%FCR ≈ %VO2R).
- Seiler S., 2010 (répartition de l'intensité).
- Bosquet L. et al., 2007, méta-analyse de l'affûtage (2 semaines, −41 à −60 % de volume, intensité et fréquence gardées) ; Mujika I.
- Frandsen J.S.B. et al., *Br J Sports Med* 2025 (pics de distance d'une sortie et blessures).
- Rønnestad B.R. et al., 2015 et 2020 (intervalles 30/15).
- Vickers A.J., Vertosick E.A., 2016 (prédiction du marathon et volume).
- Thomas D.T., Erdman K.A., Burke L.M., ACSM/AND/DC 2016 (glucides par jour, charge, avant, pendant, protéines).
- Jeukendrup A., 2014 (glucides pendant l'effort selon la durée, glucose + fructose, entraîner l'intestin).
- Guest N.S. et al., ISSN 2021 (caféine) ; Jäger R. et al., ISSN 2017 (protéines, répartition, avant le coucher).
- Sawka M.N. et al., ACSM 2007 (hydratation, sodium).
- Mountjoy M. et al., consensus IOC 2023 (RED-S) ; Loucks A.B. (disponibilité énergétique).
- Garthe I. et al., 2011 (vitesse de perte de poids et performance).
- Keytel L.R. et al., 2005 (dépense à partir de la FC).
- Banister E.W. (TRIMP, modèle forme / fatigue) ; Foster C., 2001 (RPE de séance).
- Blagrove R.C. et al., 2018 (musculation et économie de course).
