# 6. Glucides, eau et ravito pendant une séance

> Fichiers : `src/lib/planGen.js` (`carbsFor`), `src/lib/fueling.js` (`fuelFor`), `src/lib/setup.js` (`fuelProducts`, `bottleCfg`, `ownedBottles`), `src/data/sports.js` (`FUEL_PRESETS`) · UI : `components/Fuel.jsx`

Trois étapes : combien de glucides viser (selon la séance), combien boire, puis **avec quels produits et bidons de l'utilisateur** y arriver.

---

## 6.1 Glucides visés pendant la séance (`carbsFor`)

Rien en natation et en muscu. Pour le vélo et la course, un débit en g/h selon la durée et l'intensité :

| Durée | Vélo | Course |
|---|---|---|
| < 60 min | 0 | 0 |
| 60–75 min (vélo) / 60–80 min (course) | 20, ou **40** si séance dure | 20, ou **30** si séance dure |
| ≤ 1 h 45 (vélo) / ≤ 2 h (course) | 40 | 40 |
| ≤ 2 h 30 (vélo) | 60 | 55 |
| au-delà | 60, ou **80** avec glucose + fructose (**90** niv. ≥ 3) | 55, ou **60** avec glucose + fructose (**70** niv. ≥ 3) |

Au-delà de ~60 g/h, l'intestin n'absorbe plus le glucose seul : il faut un mélange glucose + fructose (deux transporteurs). L'utilisateur coche « Mes produits mélangent glucose et fructose » (`setup.fuel.gf`). Débutant plafonné à 60 g/h (intestin pas entraîné).

`glucides = débit × heures`, arrondi à 5 g. Stocké dans `session.carbs`, recalculé avec `gf` à la fin de `generatePlan` et après une modification (`withCarbs`).

**Entraîner l'intestin** (`gutTraining`) : avant une épreuve datée dont le débit dépasse 40 g/h, les sorties longues (≥ 1 h 30) des 8 dernières semaines visent `débit du jour J − 5 g/h × (semaines avant − 1)` s'il est plus haut que leur débit normal (`session.gut`, avec une phrase dans `why`).

Exemples : endurance vélo 1 h 30 → 40 × 1,5 = **60 g** ; sortie longue vélo 3 h → 60 × 3 = **180 g** (240 g avec glucose + fructose) ; seuil course 1 h 10 → 30 × 1,17 = **35 g**.

---

## 6.2 Eau pendant la séance

- Débit de base : **7,5 ml/kg/h à vélo**, **6,5 ml/kg/h en course** (poids du profil nutrition, sinon 70 kg), ou **80 % du taux de sudation mesuré** s'il existe (`setup.fuel.sweat[sport]`, test de l'étape Ravito : `(poids avant − poids après) × 1000 + bu`, ramené à l'heure).
- +10 % en séance dure, × la **météo prévue** de la séance (`HEAT`, choisie dans le bloc Ravito avec les plages de degrés : < 15, 15–24, 25–30, > 30 °C, gardée par date dans `heat` ; ou « Météo de chez moi » : température ressentie Open-Meteo à l'heure habituelle de la séance, `heat.temp`, 16 jours, le choix à la main passe devant) : frais × 0,8 · doux × 1 · chaud × 1,25 · très chaud × 1,45 ; borné entre 300 et 1000 ml/h.
- But : perdre au plus ~2 % du poids, sans boire plus que ce qu'on perd (hyponatrémie).
- La météo change aussi le **sodium** : 300 / 400 / 600 / 800 mg/h ; par temps chaud ou très chaud, sodium dès 1 h.
- `fluid = débit × heures`, arrondi à 50 ml.
- Gorgée conseillée toutes les 15 min : `débit ÷ 60 × 15` arrondi à 10 ml (`sip`).

Ce besoin entre aussi dans l'eau du jour (voir `07-nutrition-du-jour.md`).

---

## 6.3 Produits de l'utilisateur

`FUEL_PRESETS` : boisson iso en poudre (g = glucides **max par bidon**, sodium ≈ 7 mg par g, `ISO_NA_PER_G`), gels 20–25 / 30 / 45 g, gels caféinés 30 / 45 g (75 / 100 mg de caféine, réglable : `mg`), barres 20 / 40 g, **pastille d'électrolytes** (500 mg de sodium) et **gélule de sel** (200 mg), réglables (`na`). L'utilisateur coche ceux qu'il a (`setup.fuel.items`) ; les gels et les barres ont la dose fixe de leur nom, seuls l'iso, la caféine et le sodium se règlent. Par défaut : iso, gel 30 g, barre 20 g.

Bidons (`setup.fuel.bottles`) et flasques pour la course (`setup.fuel.flasks`) : **inventaire libre** (`owned: [{ml, n}]`, ex. 1 × 500 + 3 × 750) + nombre max emporté (`max`).

---

## 6.4 Calcul du ravito (`fuelFor`)

Seulement vélo et course. Étapes :

### a) Bidons emportés

- Besoin à couvrir : `need = fluid × 0,9`.
- Si la séance dure au moins 45 min : on teste **toutes les combinaisons** des bidons possédés (12 max), avec au plus `max` bidons.
- On garde la combinaison **la plus légère qui couvre le besoin à 75 ml près** (à volume égal, celle qui a le moins de bidons) ; si aucune ne couvre, celle qui en couvre le plus.
- Vélo : s'il manque plus de 100 ml, nombre de **remplissages en route** = `⌈(need − emporté) ÷ plus grand bidon⌉`.

### b) Gel avant les blocs

Séance dure avec des glucides prévus et au moins un gel : un gel **avant le premier bloc** (à 15 min à vélo, au départ en course), **caféiné de préférence** s'il tient dans le budget de caféine (effet en ~30 min).

### c) Part de la boisson iso

- Cible ≈ **55 % des glucides** si on a aussi des solides, sinon tout.
- Le reste est estimé à 45 g par prise solide possible ; si les solides ne suffisent pas, l'iso prend plus.
- Sortie < 2 h et glucides ≤ 90 % d'un bidon : **tout en iso**.
- Nombre de bidons iso = `⌈cible ÷ g max par bidon⌉` (dans la limite des bidons emportés + remplissages) ; dose par bidon arrondie à 5 g (10 g minimum, max du produit). Les autres bidons sont de l'eau.

### d) Prises solides

- **Peu de prises** (19/12/2026) : plutôt que 5 ou 6 petites barres, on vise des prises d'environ **un gros gel** (45 g, ou le plus gros produit / paire de produits s'il est plus petit). Nombre de prises = glucides solides ÷ 45 g, puis borné : au moins **20 min** entre deux prises, au plus **75 min** si l'iso apporte déjà des glucides en continu (**45 min** sans iso), jamais de prise sous ~10 g.
- Fenêtre : de **20 min** (vélo) / **25 min** (course) — ou 25 min après le gel d'avant-bloc — jusqu'à 15 min de la fin ; les prises sont placées au milieu de tranches égales de cette fenêtre.
- À chaque créneau, cible = glucides restants ÷ créneaux restants (rien sous 10 g).
- On choisit 1 ou 2 produits (en course : gels seulement, s'il y en a) dont la somme est la plus proche de la cible, avec des pénalités :
  - **gel plutôt que solide en fin** (+8 sinon) ;
  - **solide plutôt qu'un gel dans la 1re moitié** ne pèse plus que +4 (les gros gels passent devant les petites barres) ;
  - 2 produits d'un coup : +4 (deux fois le même) ou +6 ;
  - même produit qu'à la prise d'avant : +6 (varier) ;
  - **caféine** : budget de **3 mg/kg** par séance (**6 mg/kg** le jour J), 400 mg au plus (ISSN 2021), poids du profil nutrition sinon 70 kg ; gels caféinés seulement après 60 % de la séance et si elle dure au moins 1 h 15 ; bonus −2 en fin de séance.

### e) Sodium

Séances de 1 h 30 et plus : cible **400 mg/h** (on perd 0,5 à 1,5 g de sodium par litre de sueur ; boire beaucoup d'eau sans sel expose à l'hyponatrémie).

- Sodium de l'iso : `dose × 7 mg` par bidon d'iso (emportés + remplis en route).
- S'il manque plus de 150 mg : pastilles d'électrolytes dans les bidons d'eau (au plus un par bidon d'eau) ; puis s'il manque plus de 100 mg, gélules de sel, réparties sur la séance.
- `na = { target, fromIso, got, tabs, caps, capEvery, missing }` ; `missing` (encore > 150 mg) propose d'ajouter des produits.

### f) Résultat

`{ bottles[{ml, content: iso|eau, g}], refill, intakes[{t, items, note}], total, target, perHour, pack, short, noProducts, na, cafLeft }`

- `pack` = liste de ce qu'il faut emporter (« 2 × Gel 30 g + 1 × Barre 20 g ») ;
- `short` = il manque plus de 15 g par rapport à la cible (pas assez de produits) ;
- `noProducts` = aucun produit activé.

---

## 6.5 Exemple complet

Endurance vélo 1 h 30, réglages par défaut (iso 60 g/bidon, gel 30 g, barre 20 g, 2 bidons de 550 ml, 2 max) :

1. Glucides : 40 g/h × 1,5 = **60 g**. Eau : 550 × 1,5 = 825 → **850 ml**, besoin 765 ml.
2. Bidons : 1 × 550 ne suffit pas, 2 × 550 = 1100 ml → **2 bidons**.
3. Pas de gel avant (séance facile).
4. Iso : cible = max(55 % × 60, …) = 33 g → 1 bidon iso dosé à **35 g**, l'autre en **eau**.
5. Solides : reste 25 g. Créneaux à 20 et 50 min. À 20 min, cible 12,5 g → **1 barre 20 g** (solide en début de sortie). À 50 min, il reste 5 g : rien.
6. Total **55 g** (≈ 37 g/h), proche des 60 g visés.

---

## 6.6 Après la séance

Les glucides du ravito (`bikeCarbs` = somme des `fuelFor(...).total` du jour) sont **retirés des repas** dans le calculateur de portions : ce qui est mangé sur le vélo compte dans la journée (voir `08-repas-et-portions.md`). Le journal propose aussi « + Ravito de la sortie » pour les ajouter d'un tap.
