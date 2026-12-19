# 8. Repas : créneaux, idées de repas, calculateur de portions et journal

> Fichiers : `src/lib/nutrition.js` (`slotPlan`, `pickMeal`, `fmtItem`), `src/lib/portion.js` (`parseMeal`, `solvePortions`, `estimateMeal`, `portionAdvice`, `searchFoods`), `src/data/foodDb.js`, `src/data/meals.js`, `src/lib/journal.js`, `src/lib/ai.js` · UI : `Nutrition.jsx` (`MealCalc`), `MealLog.jsx`

Les besoins du jour (`07-nutrition-du-jour.md`) sont découpés en repas, puis traduits en grammes d'aliments réels.

---

## 8.1 Répartition de la journée (`slotPlan`)

| Créneau | Jour d'entraînement (ou muscu) | Jour de repos |
|---|---|---|
| Petit-déjeuner (`pdj`) | 25 % | 25 % |
| Déjeuner (`dej`) | 30 % | 33 % |
| Collation (`col`) | 15 % | 10 % |
| Dîner (`din`) | 25 % | 27 % |
| Collation du soir (`soir`) | 5 % | 5 % |

Sans collation du soir (`profile.bed = false`), sa part passe au dîner.

### Cible de chaque créneau (`slotTargets`)

- **Protéines** : ~0,35 g/kg à chaque repas principal (petit-déjeuner, déjeuner, dîner) et 0,4 g/kg pour la collation du soir (synthèse musculaire maximale avec 0,3–0,4 g/kg par prise, ISSN 2017) ; le reste au prorata des parts. Si la somme dépasse les protéines du jour, tout est réduit d'autant.
- **Glucides** : au prorata, puis **10 %** du total des repas déplacés vers le repas d'avant et celui d'après la séance principale, selon son moment habituel (`setup.time[sport]`, choisi à l'étape des jours) : matin → petit-déjeuner (récup) ; midi → petit-déjeuner et déjeuner ; soir → collation et dîner. Les idées de repas affichent « avant la séance » ou « récup ».
- **Lipides** : au prorata. kcal du créneau = `4 P + 4 C + 9 L`.
- Séance le matin : conseil d'une banane 30 à 60 min avant si elle est dure ; endurance facile de moins de 1 h 15 faisable à jeun de temps en temps.

---

## 8.2 Idées de repas (`pickMeal`)

Chaque idée de `MEALS` a un créneau et des tags : `hc` (riche en glucides), `lc` (pauvre), `pre` (avant séance), `post` (récupération).

- Score : +2 si le repas a le bon profil glucidique (`hc` si journée chargée, séance clé demain ou ≥ 1 h 30 d'entraînement, sinon `lc`) ; +1 `pre` si la séance n'est pas encore faite (hors dîner) ; +2 `post` à la collation après une séance ou de la muscu.
- À score égal, un ordre qui change chaque jour (graine = date) pour varier.
- Les quantités sont **mises à l'échelle** de la cible kcal du créneau, facteur borné à **× 0,6 – × 1,8**.
- Le bouton « idée suivante » passe au repas suivant du classement.

---

## 8.3 Cible d'un créneau dans le calculateur

Les glucides du ravito de la séance (`bikeCarbs`) sont déjà « mangés » sur le vélo : on les retire avant de répartir.

Cible = `slotTargets(n, parts, C du jour − bikeCarbs)` (voir 8.1).

Le créneau est choisi automatiquement selon l'heure.

---

## 8.4 Comprendre une phrase (`parseMeal`)

Exemple : « 2 steaks au fromage de 120 g chacun avec quelques pommes de terre et de la salade ».

1. **Normalisation** : minuscules, sans accents, « œ » → « oe », « 2steaks » → « 2 steaks », « c. à s. » → `cas`. Mots de liaison ignorés (de, la, au, avec…), pluriels ramenés au singulier.
2. **Reconnaissance** des aliments et des plats de `ALL_FOODS`, **alias le plus long d'abord** (« pommes de terre » avant « pomme »).
3. **Quantités**, avant ou après l'aliment :
   - poids et volumes : g, kg, ml, cl, dl, l ;
   - cuillère à soupe 10 g, à café 5 g, scoop (30 g ou celui du produit), tranche, poignée (30 g en matière grasse, sinon 40 g), portion (portion par défaut) ;
   - pièces : « 2 steaks », « 3 œufs », nombres en lettres (deux, trois… demi) ;
   - « chacun » : 2 × 120 g ;
   - nombre ≥ 10 sans unité devant un aliment sans unité : des grammes (« 150 poulet ») ;
   - multiplicateurs : un peu × 0,5 · petit/léger × 0,7 · gros/grand × 1,3 · beaucoup × 1,5 · énorme × 1,6 · double × 2.
4. Mots inconnus (hors liste de mots vides) → « Pas reconnu (ignoré) ».

Résultat : steak 240 g (imposé), fromage, pommes de terre et salade (à calculer).

---

## 8.5 Calcul des portions (`solvePortions`)

Problème : trouver les grammes de chaque aliment pour coller à la cible `{P, C, F, kcal}` du créneau.

### Bornes par catégorie (`CAT_BOUNDS`, en g)

| Catégorie | Min | Max | Défaut |
|---|---|---|---|
| `p` protéines | 50 | 300 | 130 |
| `c` glucides (poids cuit) | 30 | 450 | 200 |
| `f` lipides | 5 | 40 | 10 |
| `v` légumes | 80 | 350 | 200 (`250 ÷ √nb de légumes`, au moins 100) |
| `x` sauce, condiment | quantité fixe | | 30 |
| `d` plat complet | 0,4 × portion | 1,8 × portion | la portion |

Un aliment peut avoir ses propres bornes (`min`, `max`, `def`). Les quantités écrites par l'utilisateur et les condiments sont **fixes**.

### Méthode : moindres carrés bornés, descente coordonnée

On minimise :

```
Σ_k  a_k × (total_k − cible_k)²   +   Σ_aliments  λ × ((g − défaut) ÷ défaut)²
```

- `k` ∈ {P, C, F, kcal}, poids `a_k` = 1 ; 0,8 ; 0,4 ; 1,2, divisés par cible² (écarts relatifs).
- Rappel vers la portion habituelle `λ` : **0,5 pour les légumes** (on ne remplit pas l'assiette de brocolis pour faire des calories), 0,05 matières grasses et plats, 0,02 le reste.
- 300 passes : à chaque passe, chaque aliment libre prend la valeur optimale (formule fermée de la dérivée), puis est ramené dans ses bornes.

### Arrondis lisibles

Unités (½ pain, 1 tortilla…), œufs par 50 g, sinon par 5 g (< 40 g) ou 10 g. Pour les féculents, on affiche aussi le **poids cru** (`raw` : riz × 0,38, pâtes × 0,4…), et pour la viande `÷ 0,75`.

### Conseils (`portionAdvice`)

- pas de féculent alors que la cible demande plus de 25 g de glucides ;
- peu de protéines (< 70 % de la cible) ;
- pas de légumes au déjeuner ou au dîner ;
- repas très maigre : astuce 1 c. à s. d'huile ;
- écart de plus de ±15 % avec la cible même avec les portions extrêmes.

Un plat complet compte comme source de glucides (≥ 10 g/100 g), de protéines (≥ 7), de lipides (≥ 6) ou de légumes (`veg`).

---

## 8.6 Base d'aliments (`foodDb.js`)

- `FOOD_DB` : `F(id, nom, alias, kcal, P, G, L pour 100 g, catégorie, options)` ; options : `raw`, `rawMeat`, `unit: [nom, g]`, `slice`, `scoop`, `ml`, `min`, `max`, `def`.
- `DISH_DB` : plats entiers (lasagnes, bolognaise, burger, poke…) avec leurs macros moyennes et leur portion, **jamais décomposés** en ingrédients.
- Recherche tolérante (`searchFoods`) : correspondance exacte 100, début 88, tous les mots en début de mot 72, une faute de frappe 50 ; les plats ont +3.

---

## 8.7 Journal des repas

- **Sans IA** : `parseMeal` puis `estimateMeal` → quantités écrites, sinon portion habituelle × multiplicateur. Total kcal, P, C, F.
- **Avec IA** (clé de l'utilisateur) : `analyzeMeal({text, imageBase64})` renvoie `{note, items[{name, g, kcal, P, C, F}]}` en JSON structuré ; photo compressée à 1024 px, JPEG 0,75.
- Le total du journal est comparé à la cible du jour (anneau « reste » de la carte kcal).
