# 9. Suivi des séances et review notée /10

> Fichiers : `src/lib/stats.js` (`computeStats`, `activityZones`), `src/lib/reviewSpec.js` (`specFor`, `groupsForDate`), `src/lib/reviewCore.js` (`binStreams`, `reviewSession`, `efFor`) · UI : `components/Review.jsx`

---

## 9.1 Statut de chaque séance (`computeStats`)

On associe chaque séance du plan aux activités Strava **du même jour et du même sport** (une activité ne sert qu'une fois, les activités exclues sont ignorées).

| Statut | Condition |
|---|---|
| `upcoming` | jour à venir |
| `today` | aujourd'hui, rien de fait |
| `done` | durée faite ≥ **80 %** de la durée prévue (muscu : dès qu'une activité existe) |
| `partial` | activité faite mais < 80 % |
| `missed` | jour passé, aucune activité |

**Séance faite un autre jour** : une séance `missed` (hors muscu) reprend une activité hors plan du même sport faite **la veille ou le lendemain** (±2 jours pour une sortie longue) si elle dure au moins 60 % de la séance, et si ce jour-là n'a pas déjà sa propre séance du même sport. La séance porte `doneOn` : la fiche affiche « faite le JJ/MM » et propose « Déplacer la séance au JJ/MM » (`moveSession`).

Les activités sans séance correspondante pendant le plan sont des **`extras`** (hors plan).

Par semaine : prévu et fait par sport (`by` / `done` : nombre, km, m, minutes), nombre de séances faites. Sur le plan : répartition du temps par zone (vélo et course), avec l'histogramme FC s'il est téléchargé, sinon la FC moyenne de toute la sortie. Historique : heures et km des 12 dernières semaines.

---

## 9.1 bis Charge, forme et fatigue (`lib/load.js`)

Charge de chaque activité sur une échelle « TSS » (1 h au seuil = 100) :

- vélo avec capteur et FTP : `heures × IF² × 100`, `IF = NP ÷ FTP` ;
- avec la FC (hors natation) : TRIMP de Banister `min × r × 0,64 × e^(1,92 r)` (femme `0,86 × e^(1,67 r)`), `r = (FCmoy − FCrepos) ÷ (FCmax − FCrepos)` (FC de repos par défaut 60), ramené à 100 pour 1 h à la FC au seuil du sport ;
- sinon une intensité supposée : vélo 0,7, course 0,75, natation 0,7, muscu 0,6, autre 0,55.

`fitness` : sur 120 jours, **forme** (CTL, moyenne exponentielle 42 j), **fatigue** (ATL, 7 j), **fraîcheur** (TSB = CTL − ATL) : < −30 fatigue élevée, < −10 en charge, jusqu'à +10 équilibré, au-delà frais. Carte « Forme et fatigue » dans Aujourd'hui (dès que la forme atteint 5). Le RPE saisi dans la review n'est pas encore utilisé.

## 9.1 ter Adaptation de la semaine (`lib/adapt.js`)

Une fois par lundi, **après une synchro Strava réussie dans la session**, `adaptWeek` ajuste la semaine qui commence (jamais le passé). Rien ne bouge sans activité Strava depuis 28 jours, en semaine d'épreuve ou d'affûtage, ni pour les séances modifiées, perso, de test ou d'épreuve.

| Situation | Ajustement |
|---|---|
| 8 jours ou plus sans activité | séances d'endurance de la semaine × 0,7 |
| semaine passée faite à moins de 60 % | volume ramené à ce qui a été fait + 10 % (× 0,5 au minimum) |
| fraîcheur < −30 | la 1re séance dure de la semaine passe en endurance (même durée) |

Les séances changées gardent leur version d'origine (`orig`, `adapt: true`) ; `plan.adapted[lundi] = {reasons, ids}` évite de recommencer et alimente la carte « Semaine adaptée » d'Aujourd'hui, avec « Garder la semaine prévue » (`undoAdapt`). La date de l'épreuve et l'affûtage ne bougent jamais.

## 9.2 Ce que chaque séance attend (`specFor`)

| Type de séance | `kind` jugé | Attentes |
|---|---|---|
| tempo | tempo | blocs en Z3, reste en Z1–Z2 |
| seuil | seuil | blocs en Z4 (blocs ≥ 20 min : FC ≤ début Z4 + 5) |
| vo2, vma, côtes | vo2 | blocs qui touchent Z5 |
| allure | tempo / seuil / vo2 selon la zone visée | blocs |
| endurance vélo | endu | Z1–Z2, plafond = début Z3 + 5 bpm, cadence 80–100 (75–100 si force), exercices (vélocité, force) |
| sprints vélo | endu | nombre de sprints (capteur de puissance), reste facile |
| souple vélo | endu | Z1–Z2, cadence 88–102 |
| longue vélo | long | Z1–Z2, plafond, cadence 80–100 (70–100 en montée), blocs éventuels |
| récup vélo | recup | Z1 seulement |
| course facile, longue | run | temps au-dessus du plafond (début Z3 + 5 ; récup : début Z2 + 5), blocs de la sortie longue (tempo, allure de course) |
| Jour J | free | pas de note |
| séance perso | idem selon son type | plafond = haut de sa plage de FC + 3 |

**Vélo aux watts** (`basis: 'power'` + FTP) : plafond `capW = début Z3 puissance + 10 W` à la place de la FC, et blocs jugés en watts.

`groupsForDate` regroupe les activités du jour : une séance vélo ou course prévue + les activités du même sport → groupe « prévu » ; une séance faite la veille ou le lendemain (`doneOn`, calculé par `computeStats`) est jugée comme prévue ; le reste → « hors plan » (avec un drapeau jour de repos ou activité en plus).

---

`specFor` décrit aussi les blocs : durée de chacun (`list`, lue dans « 6-8-12-8-6 min » pour une pyramide), récup (`rec`), effort alterné (`mix`), écart libre entre les blocs (`loose` : montées, sorties longues). Les séances de force (« 55 rpm ») n'ont pas de note de cadence.

### Séances de test

`test` vélo et course : `kind: 'test'`, `testDur` 20 ou 30 min : la review cherche le meilleur effort de cette durée, estime la FTP (× 0,95) et la FC au seuil (moyenne des 20 dernières minutes en course), et renvoie vers « Résultat du test » dans la fiche. Natation : sortie libre.

## 9.3 Préparation des données (`binStreams`)

Les streams Strava sont réduits en **tranches de 5 s de temps en mouvement** (FC, puissance, vitesse, cadence moyennes). Arrêts et trous > 30 s ignorés. Sans streams, seul le résumé est affiché : **pas de note** (« — ») tant que les données détaillées ne sont pas là, sauf si l'utilisateur donne son ressenti (RPE), et alors 8 au plus.

---

## 9.4 Note d'une séance prévue

Moyenne pondérée des parties mesurables, puis **plafonds** : le contenu passe avant la durée. Arrondie au demi-point.

| | Durée | Blocs | Intensité (hors blocs) | Exécution |
|---|---|---|---|---|
| Séance régulière | 30 % | | 50 % | 20 % |
| Séance à blocs | 15 % | 50 % | 20 % | 15 % |
| Sortie longue avec blocs | 25 % | 30 % | 30 % | 15 % |

La note ne dépasse jamais le plus bas de ces plafonds :

- **blocs** : `3 + 7 × blocs^1,4` (aucun bloc → 3 ; 1 sur 3 → ~4,5 ; 2 sur 3 → ~7). Sortie longue : part de 6 au lieu de 3 ;
- **intensité** : `3 + 7 × intensité` (`6 + 4 × intensité` hors blocs) ;
- **durée** : séance écourtée → `10 × r ÷ 0,9` ; au-delà de 150 % → −3,5 par 100 % en trop (−4 sur une séance facile courte), minimum 5.

Pas de note : épreuve (Jour J), ou rien pour juger l'intensité. Séance facile avec un RPE ≥ 7 : −0,5 par point au-dessus de 6.

### Durée

Ratio `r = durée faite ÷ durée prévue` :

- 90–120 % → 1 ;
- au-delà de 120 % → baisse de 0,8 par 100 % en trop (**1,5** sur une séance facile ≤ 1 h 15 : rallonger retarde la récup), minimum 0,2 ;
- sous 90 % → `(r − 0,4) ÷ 0,5` (0 à 40 %).

Si une distance est prévue, moyenne avec le même calcul sur les km.

### Intensité

- **Séances régulières et hors blocs** : part du temps **au-dessus de la zone autorisée**. Tolérance 8 % (10 % en récup, +5 % aux watts dehors), puis −2,5 par point au-delà. Plafond FC/W dépassé plus de 2 min : jusqu'à −0,25.
- **Course facile** : part du temps au-dessus du plafond, tolérance 10 %, puis −2,5 par point (la FC moyenne cachait une séance moitié à fond, moitié marchée). Si l'allure pendant ces moments reste facile (terrain, chaleur) : 0,9.
- **Endurance vraiment trop facile** (FC moyenne sous 85 % du début de Z2, ou 75 % en watts) : 0,6 au plus.
- **Sans FC ni puissance** : au ressenti (RPE) si l'utilisateur le donne.

### Blocs (`findReps`)

1. **Repérer** les efforts continus au-dessus d'un seuil lié à la cible, sur un signal lissé selon la durée des blocs (un cycle entier pour les efforts alternés) :
   - allure (course) : à mi-chemin entre l'allure visée et l'allure facile, au plus 12 % plus lent que la cible ;
   - watts : 93 % du bas de la zone (86 % en Z4–Z5) ; avec capteur mais zones cardio : seuil d'Otsu, intensité jugée à la FC ;
   - FC : 4 bpm sous la cible (retard d'environ 1 min compté) ; blocs de moins de 2 min 30 : **pics de FC** comptés (`hrPeaks`).
2. **Aligner** ces efforts, dans l'ordre, sur les blocs prévus (`alignReps`). Un effort de moins de 50 % de la durée prévue ne compte pas ; complet à 90 %. Blocs enchaînés sans récup : × 0,85 (× 0,6 en VO2). Effort loin de la série (plus de 2,5 récups ou récup + 5 min ; + 40 min en montée ou en sortie longue) : × 0,35.
3. **Juger** chaque bloc sur son **intensité moyenne** (meilleure fenêtre de la durée prévue), pas à chaque instant : dans la cible → 1, puis baisse avec l'écart, plus vite s'il est trop facile que trop dur. VO2 et efforts courts à la FC : FC max atteinte.

Score = somme (part faite × (0,4 + 0,6 × qualité)), pondérée par la durée des blocs. **Sprints** : nombre trouvé ÷ prévu.

### Exécution

Moyenne de ce qui est mesurable :

- **cadence** dans la cible → 1, à 5 rpm près → 0,7, sinon 0,4 ;
- **dérive cardiaque** (sorties régulières ≥ 50 min) : rapport puissance/FC (ou vitesse/FC sur le plat) entre 1re et 2e moitié ; < 5 % → 1, < 8 % → 0,7, sinon 0,4 ;
- **indice de variabilité** NP/puissance moyenne en extérieur : ≤ 1,1 → 1, ≤ 1,2 → 0,75, sinon 0,5 ;
- **régularité des blocs** (watts) : dernier bloc ≥ 95 % du premier → 1, ≥ 90 % → 0,75, sinon 0,5 ;
- **exercices** détectés : vélocité (≥ 102 rpm), force (35–66 rpm sous charge). Les sprints (puissance > max(1,9 × NP, 1,5 × FTP)) comptent dans les blocs.

### Verdict

≥ 9 « parfaitement respectée » · ≥ 7,5 « très bonne » · ≥ 6 « correcte » · ≥ 4 « partiellement respectée » · sinon « loin de la séance prévue ».

---

## 9.5 Activité hors plan

Le type est deviné d'après le temps par zone : Z4+Z5 ≥ 8 % → seuil / VO2 ; Z3 ≥ 20 % → tempo ; Z1 ≥ 70 % → récup ; sinon endurance (longue au-delà de 2 h 30).

Note de départ 7,5 puis :

- tempo sans structure avec moins de 35 % en Z3 : **« zone grise »**, −1,5 (sauf si au moins 2 blocs tempo de 4 min sont détectés) ;
- endurance cohérente : +0,5 ;
- exécution : `+ (moyenne − 0,7) × 3` ;
- **jour de repos** : sortie courte et facile −0,5, sinon −2.

Bornée entre 2 et 9,5. Pas de note sans données détaillées.

---

## 9.6 Ce que la review affiche en plus

- **Qualités travaillées** d'après le temps par zone (≥ 25 % Z1, ≥ 20 % Z2, ≥ 8 % Z3, ≥ 5 % Z4, ≥ 3 % Z5), sprints, ≥ 3 h, ≥ 800 m D+.
- **Ressenti** : RPE ≥ 6 sur une séance facile → signe de fatigue ; RPE ≤ 5 sur une séance dure → de la marge.
- **Progrès** : efficacité aérobie (`efFor` : watts ou vitesse par battement) comparée à la médiane des sorties vélo comparables des 90 derniers jours (même FC ± 8 bpm, même type intérieur/extérieur, au moins 3) ; puissance ou FC des blocs vs la dernière séance du même type.
- **Prochaine fois** : la séance de demain (repas riche en glucides et coucher tôt si elle est dure) et la récup (25–30 g de protéines + glucides après ≥ 1 h 30 ou une séance dure).

## Récupération (Intervals.icu)

Source : Intervals.icu, qui reçoit les données de la montre (COROS, Garmin, Polar…). L'utilisateur colle sa clé API dans le tableau de bord (`intervals.key`, uniquement dans le `localStorage`). L'app appelle `GET https://intervals.icu/api/v1/athlete/0/wellness?oldest=…&newest=…` (Basic auth `API_KEY` + clé, athlète `0` = celui de la clé) au plus une fois toutes les 30 min, sur les 60 derniers jours (`lib/intervals.js`, `syncWellness`). L'API accepte les appels depuis le navigateur (CORS), il n'y a pas besoin de serveur.

Champs gardés par jour (`wellness`) : `sleep` (min, depuis `sleepSecs`), `sleepScore`, `sleepQuality`, `hrv` (ms), `rhr` (`restingHR`), `sleepHr`, `readiness`, `vo2max`, `weight`, `steps`.

Verdict du jour (`recovery`) :
- VFC basse : sous la moyenne des 7 jours d'avant de plus de max(0,75 × écart-type sur 30 jours, 7 %) ;
- FC au repos haute : au moins +5 bpm sur la moyenne des 7 jours d'avant ;
- nuit courte : moins de 6 h, ou score de sommeil sous 60.

0 signal → « Bien récupéré », 1 → « Récup moyenne », 2 ou plus → « Fatigue ». Le conseil (`recoveryAdvice`) dépend aussi de la séance du jour : si elle est dure ou longue, on propose de l'alléger ou de la passer en endurance quand la fatigue est là. Les moyennes demandent au moins 3 jours de données.

Sans clé : rien dans Aujourd'hui ; le tableau de bord affiche « données non disponibles » avec un lien pour connecter. Avec une clé mais rien pour la nuit : « Pas de données » et la date des dernières.
