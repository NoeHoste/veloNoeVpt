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
| au-delà | 70 | 55 |

Ajustements selon le niveau : débutant plafonné à 60 g/h ; expert +10 g/h au-delà de 2 h 30.

`glucides = débit × heures`, arrondi à 5 g. Stocké dans `session.carbs`.

Exemples : endurance vélo 1 h 30 → 40 × 1,5 = **60 g** ; sortie longue vélo 3 h → 70 × 3 = **210 g** ; seuil course 1 h 10 → 30 × 1,17 = **35 g**.

---

## 6.2 Eau pendant la séance

- Débit : **550 ml/h à vélo**, **450 ml/h en course**.
- `fluid = débit × heures`, arrondi à 50 ml.
- Gorgée conseillée toutes les 15 min : `débit ÷ 60 × 15` arrondi à 10 ml (`sip`).

Ce besoin entre aussi dans l'eau du jour (voir `07-nutrition-du-jour.md`).

---

## 6.3 Produits de l'utilisateur

`FUEL_PRESETS` : boisson iso en poudre (g = glucides **max par bidon**), gels 20–25 / 30 / 45 g, gels caféinés 30 / 45 g, barres 20 / 40 g. L'utilisateur active ceux qu'il a et ajuste leur dose (`setup.fuel.items`). Par défaut : iso, gel 30 g, barre 20 g.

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

Séance dure avec des glucides prévus et au moins un gel : un gel **avant le premier bloc** (à 15 min à vélo, au départ en course), **caféiné de préférence** (effet en ~30 min).

### c) Part de la boisson iso

- Cible ≈ **55 % des glucides** si on a aussi des solides, sinon tout.
- Le reste est estimé à 45 g par prise solide possible ; si les solides ne suffisent pas, l'iso prend plus.
- Sortie < 2 h et glucides ≤ 90 % d'un bidon : **tout en iso**.
- Nombre de bidons iso = `⌈cible ÷ g max par bidon⌉` (dans la limite des bidons emportés + remplissages) ; dose par bidon arrondie à 5 g (10 g minimum, max du produit). Les autres bidons sont de l'eau.

### d) Prises solides

- Créneaux : première prise à **20 min** (vélo) / **25 min** (course), puis toutes les **25 min** au-delà de 50 g/h, sinon **30 min**, jusqu'à 15 min de la fin. Pas de prise dans les 15 min qui suivent le gel d'avant-bloc. Des prises petites et rapprochées passent mieux qu'une grosse toutes les 40 min.
- À chaque créneau, cible = glucides restants ÷ créneaux restants (rien sous 10 g).
- On choisit 1 ou 2 produits (en course : gels seulement, s'il y en a) dont la somme est la plus proche de la cible, avec des pénalités :
  - **solide plutôt qu'un gel dans la 1re moitié**, **gel plutôt que solide en fin** (+8 sinon) ;
  - 2 produits d'un coup : +3 ;
  - **caféine** : au plus 2 gels caféinés par séance, seulement après 60 % de la séance et si elle dure au moins 1 h 15 ; bonus −2 en fin de séance.

### e) Résultat

`{ bottles[{ml, content: iso|eau, g}], refill, intakes[{t, items, note}], total, target, perHour, pack, short, noProducts }`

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
