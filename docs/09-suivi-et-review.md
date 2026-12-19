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

Les activités sans séance correspondante pendant le plan sont des **`extras`** (hors plan).

Par semaine : prévu et fait par sport (`by` / `done` : nombre, km, m, minutes), nombre de séances faites. Sur le plan : répartition du temps par zone (vélo et course), avec l'histogramme FC s'il est téléchargé, sinon la FC moyenne de toute la sortie. Historique : heures et km des 12 dernières semaines.

---

## 9.2 Ce que chaque séance attend (`specFor`)

| Type de séance | `kind` jugé | Attentes |
|---|---|---|
| tempo | tempo | blocs en Z3, reste en Z1–Z2 |
| seuil | seuil | blocs en Z4 (blocs ≥ 20 min : FC ≤ début Z4 + 5) |
| vo2, vma, côtes | vo2 | blocs qui touchent Z5 |
| allure | tempo / seuil / vo2 selon la zone visée | blocs |
| endurance vélo | endu | Z1–Z2, plafond = début Z3 + 5 bpm, cadence 85–95 (75–100 si force), exercices (sprints, vélocité, force) |
| souple vélo | endu | Z1–Z2, cadence 88–102 |
| longue vélo | long | Z1–Z2, plafond, cadence 85–95, blocs tempo éventuels |
| récup vélo | recup | Z1 seulement |
| course facile | run | FC moyenne < plafond (début Z3 + 5 ; récup : début Z2 + 5) |
| Jour J | free | au feeling |
| séance perso | idem selon son type | plafond = haut de sa plage de FC + 3 |

**Vélo aux watts** (`basis: 'power'` + FTP) : plafond `capW = début Z3 puissance + 10 W` à la place de la FC, et blocs jugés en watts.

`groupsForDate` regroupe les activités du jour : une séance vélo ou course prévue + les activités du même sport → groupe « prévu » ; le reste → « hors plan » (avec un drapeau jour de repos ou activité en plus).

---

## 9.3 Préparation des données (`binStreams`)

Les streams Strava sont réduits en **tranches de 5 s de temps en mouvement** (FC, puissance, vitesse, cadence moyennes). Arrêts et trous > 30 s ignorés. Sans streams, des tranches fictives sont faites à partir du résumé (FC et puissance moyennes) et l'analyse est marquée « limitée ».

---

## 9.4 Note d'une séance prévue

```
note /10 = 10 × (0,3 × durée + 0,5 × intensité + 0,2 × exécution) ÷ (somme des poids disponibles)
```

arrondie au demi-point. Une partie sans données (pas de cadence, pas de FC…) est simplement retirée du calcul.

### Durée (30 %)

Ratio `r = durée faite ÷ durée prévue` :

- 90–120 % → 1 ;
- au-delà de 120 % → baisse de 0,8 par 100 % en trop (**1,5** sur une séance facile ≤ 1 h 15 : rallonger retarde la récup), minimum 0,5 ;
- sous 90 % → `(r − 0,4) ÷ 0,5` (0 à 40 %).

Si une distance est prévue, moyenne avec le même calcul sur les km.

### Intensité (50 %)

- **Séances régulières** (endurance, récup, longue) : part du temps **au-dessus de la zone autorisée**, hors blocs. Tolérance 8 % (10 % en récup), puis −4 par point au-delà (−3 en récup). Plafond FC/W dépassé plus de 2 min : jusqu'à −0,25.
- **Course facile** : FC moyenne sous le plafond → 1, sinon −0,06 par bpm au-dessus.
- **Séances à blocs** : détection des blocs (`findReps`) :
  - avec capteur de puissance : puissance lissée 30 s, seuil effort/repos trouvé par la **méthode d'Otsu** (au moins médiane × 1,08) ;
  - sinon FC au-dessus du bas de la zone visée (− 2 bpm), en tenant compte du retard de la FC (~1 min) ;
  - on garde les n blocs les plus intenses.
  - Score des blocs = 0,4 × nombre trouvé/prévu + 0,25 × durée (vs 85 % de la durée prévue) + 0,35 × temps dans la zone (Z5 : bloc réussi si la FC max ou la puissance atteint le bas de Z5).
  - Intensité = 0,65 × blocs + 0,35 × reste de la séance.
- **Sans FC** : au ressenti (RPE) si l'utilisateur le donne.

### Exécution (20 %)

Moyenne de ce qui est mesurable :

- **cadence** dans la cible → 1, à 5 rpm près → 0,7, sinon 0,4 ;
- **dérive cardiaque** (sorties régulières ≥ 50 min) : rapport puissance/FC (ou vitesse/FC sur le plat) entre 1re et 2e moitié ; < 5 % → 1, < 8 % → 0,7, sinon 0,4 ;
- **indice de variabilité** NP/puissance moyenne en extérieur : ≤ 1,1 → 1, ≤ 1,2 → 0,75, sinon 0,5 ;
- **régularité des blocs** (watts) : dernier bloc ≥ 95 % du premier → 1, ≥ 90 % → 0,75, sinon 0,5 ;
- **exercices** détectés : sprints (puissance > max(1,9 × NP, 450 W)), vélocité (≥ 102 rpm), force (35–66 rpm sous charge).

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

Bornée entre 2 et 9,5.

---

## 9.6 Ce que la review affiche en plus

- **Qualités travaillées** d'après le temps par zone (≥ 25 % Z1, ≥ 20 % Z2, ≥ 8 % Z3, ≥ 5 % Z4, ≥ 3 % Z5), sprints, ≥ 3 h, ≥ 800 m D+.
- **Ressenti** : RPE ≥ 6 sur une séance facile → signe de fatigue ; RPE ≤ 5 sur une séance dure → de la marge.
- **Progrès** : efficacité aérobie (`efFor` : watts ou vitesse par battement) comparée à la médiane des sorties vélo comparables des 90 derniers jours (même FC ± 8 bpm, même type intérieur/extérieur, au moins 3) ; puissance ou FC des blocs vs la dernière séance du même type.
- **Prochaine fois** : la séance de demain (repas riche en glucides et coucher tôt si elle est dure) et la récup (25–30 g de protéines + glucides après ≥ 1 h 30 ou une séance dure).
