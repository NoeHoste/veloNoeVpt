// Base d'aliments pour le calculateur de portions.
// [id, nom affiché, synonymes, kcal, P, G, L pour 100 g, catégorie, bornes {min, max, def}, options]
// catégories : p = protéines, c = glucides, f = lipides, v = légumes, x = sauce/condiment (quantité fixe), d = plat complet (voir DISH_DB)
// raw : facteur cuit → cru (ex. 100 g de riz cuit ≈ 38 g cru) ; unit : portion naturelle
const F = (id, name, aliases, kcal, P, C, Fat, cat, opt = {}) => ({ id, name, aliases, m: [kcal, P, C, Fat], cat, ...opt })

export const FOOD_DB = [
  // Féculents (poids cuit)
  F('riz', 'riz (cuit)', ['riz', 'riz blanc', 'riz basmati', 'riz complet'], 130, 2.7, 28, 0.3, 'c', { raw: 0.38 }),
  F('pates', 'pâtes (cuites)', ['pates', 'pate', 'spaghetti', 'spaghettis', 'tagliatelles', 'penne', 'macaronis', 'coquillettes', 'fusilli'], 158, 5.8, 31, 0.9, 'c', { raw: 0.4 }),
  F('nouilles', 'nouilles (cuites)', ['nouilles', 'nouilles chinoises', 'udon'], 138, 4.5, 25, 2, 'c', { raw: 0.4 }),
  F('gnocchis', 'gnocchis', ['gnocchi', 'gnocchis'], 150, 3.5, 32, 0.5, 'c'),
  F('quinoa', 'quinoa (cuit)', ['quinoa'], 120, 4.4, 21, 1.9, 'c', { raw: 0.37 }),
  F('semoule', 'semoule (cuite)', ['semoule', 'couscous'], 112, 3.8, 23, 0.2, 'c', { raw: 0.4 }),
  F('boulgour', 'boulgour (cuit)', ['boulgour', 'boulghour'], 83, 3.1, 18.6, 0.2, 'c', { raw: 0.35 }),
  F('pdt', 'pommes de terre (cuites)', ['pommes de terre', 'pomme de terre', 'pdt', 'patates', 'patate', 'puree', 'grenailles'], 87, 2, 20, 0.1, 'c'),
  F('patate', 'patate douce (cuite)', ['patate douce', 'patates douces'], 86, 1.6, 20, 0.1, 'c'),
  F('frites', 'frites (four)', ['frites', 'potatoes'], 170, 2.8, 27, 5.5, 'c', { min: 80, max: 300, def: 150 }),
  F('painc', 'pain complet', ['pain complet', 'pain aux cereales', 'pain gris'], 247, 9, 41, 3.5, 'c', { slice: 35 }),
  F('pain', 'pain', ['pain', 'baguette', 'pain blanc'], 270, 9, 55, 1.5, 'c', { slice: 30 }),
  F('painm', 'pain de mie', ['pain de mie'], 265, 8, 49, 3.5, 'c', { slice: 25 }),
  F('tortilla', 'tortillas de blé', ['tortilla', 'tortillas', 'wrap', 'wraps'], 300, 8, 50, 7, 'c', { unit: ['tortilla', 60] }),
  F('avoine', 'flocons d\'avoine', ['avoine', 'flocons d avoine', 'porridge', 'flocons'], 372, 13.5, 58.7, 7, 'c'),
  F('granola', 'granola', ['granola', 'muesli'], 450, 10, 65, 15, 'c'),
  F('cereales', 'céréales', ['cereales', 'corn flakes', 'cornflakes'], 380, 7, 84, 1, 'c'),
  F('galettes', 'galettes de riz', ['galettes de riz', 'galette de riz'], 387, 8, 81, 3, 'c', { unit: ['galette', 9] }),
  F('pizza', 'pizza', ['pizza', 'pizzas'], 250, 11, 30, 10, 'c', { min: 150, max: 500, def: 300, slice: 100 }),
  F('pancakes', 'pancakes / crêpes', ['pancakes', 'pancake', 'crepes', 'crepe', 'gaufre', 'gaufres'], 227, 6, 28, 10, 'c', { min: 60, max: 300, def: 150 }),
  F('quiche', 'quiche', ['quiche', 'tarte salee'], 260, 9, 18, 17, 'c', { min: 100, max: 300, def: 180 }),
  F('mais', 'maïs', ['mais'], 86, 3.3, 19, 1.2, 'c'),
  F('lentilles', 'lentilles (cuites)', ['lentilles', 'lentille'], 116, 9, 20, 0.4, 'c', { raw: 0.4 }),
  F('pchiches', 'pois chiches (cuits)', ['pois chiches', 'pois chiche', 'houmous'], 164, 8.9, 27, 2.6, 'c'),
  F('haricots', 'haricots rouges (cuits)', ['haricots rouges', 'haricots blancs', 'flageolets', 'haricots secs'], 127, 8.7, 22.8, 0.5, 'c'),
  F('ppois', 'petits pois', ['petits pois', 'petit pois'], 81, 5.4, 14, 0.4, 'c'),
  // Fruits et sucres
  F('banane', 'banane', ['banane', 'bananes'], 90, 1.1, 20, 0.3, 'c', { unit: ['banane', 120] }),
  F('pomme', 'pomme', ['pomme', 'pommes', 'poire', 'poires'], 52, 0.3, 14, 0.2, 'c', { unit: ['pomme', 150] }),
  F('fruitsr', 'fruits rouges', ['fruits rouges', 'myrtilles', 'framboises', 'fraises'], 45, 1, 10, 0.3, 'c'),
  F('fruit', 'fruits', ['fruit', 'fruits', 'orange', 'oranges', 'kiwi', 'kiwis', 'clementine', 'clementines', 'raisin', 'mangue', 'ananas'], 55, 0.8, 13, 0.2, 'c'),
  F('dattes', 'dattes', ['dattes', 'datte', 'fruits secs', 'raisins secs'], 282, 2.5, 75, 0.4, 'c'),
  F('miel', 'miel', ['miel', 'sirop d erable', 'sirop'], 304, 0.3, 82, 0, 'c', { max: 40 }),
  F('confiture', 'confiture', ['confiture'], 250, 0.4, 60, 0, 'c', { max: 50 }),
  // Protéines
  F('poulet', 'blanc de poulet (cuit)', ['poulet', 'blanc de poulet', 'filet de poulet', 'aiguillettes'], 165, 31, 0, 3.6, 'p', { rawMeat: true }),
  F('cuisse', 'cuisse de poulet', ['cuisse de poulet', 'pilons', 'haut de cuisse'], 210, 26, 0, 11, 'p'),
  F('dinde', 'dinde (cuite)', ['dinde', 'escalope de dinde', 'escalope'], 135, 29, 0, 1.5, 'p', { rawMeat: true }),
  F('boeuf', 'bœuf haché 5 %', ['boeuf hache', 'steak hache', 'hache', 'viande hachee'], 137, 21, 0, 5.5, 'p', { rawMeat: true }),
  F('boeuf15', 'bœuf haché 15 %', ['steak hache 15', 'hache 15'], 215, 18, 0, 15, 'p'),
  F('steak', 'steak de bœuf', ['steak', 'boeuf', 'bavette', 'rumsteak', 'entrecote'], 180, 27, 0, 8, 'p', { rawMeat: true }),
  F('porc', 'filet de porc', ['porc', 'filet mignon', 'cote de porc'], 160, 27, 0, 5.5, 'p', { rawMeat: true }),
  F('jambon', 'jambon blanc', ['jambon', 'jambon blanc', 'blanc de dinde'], 110, 20, 1, 3, 'p', { slice: 40 }),
  F('lardons', 'lardons', ['lardons', 'lardon', 'bacon', 'pancetta', 'guanciale'], 270, 16, 0.5, 23, 'p', { min: 30, max: 120, def: 60 }),
  F('saucisse', 'saucisse', ['saucisse', 'saucisses', 'merguez', 'chipolata', 'chorizo'], 280, 15, 1, 24, 'p', { min: 50, max: 200, def: 100 }),
  F('saumon', 'saumon', ['saumon', 'truite'], 208, 20, 0, 13, 'p', { slice: 25 }),
  F('thon', 'thon au naturel', ['thon'], 116, 26, 0, 1, 'p'),
  F('cabillaud', 'poisson blanc', ['cabillaud', 'colin', 'merlu', 'lieu', 'poisson blanc', 'poisson', 'tilapia'], 82, 18, 0, 0.7, 'p'),
  F('crevettes', 'crevettes', ['crevettes', 'crevette', 'gambas'], 99, 24, 0.2, 0.3, 'p'),
  F('sardines', 'sardines', ['sardines', 'maquereau'], 208, 25, 0, 11.5, 'p'),
  F('oeufs', 'œufs', ['oeufs', 'oeuf', 'omelette'], 143, 12.6, 0.7, 9.5, 'p', { unit: ['œuf', 50], min: 50, max: 250 }),
  F('blancs', 'blancs d\'œufs', ['blancs d oeufs', 'blanc d oeuf', 'blancs'], 52, 11, 0.7, 0.2, 'p'),
  F('tofu', 'tofu ferme', ['tofu'], 144, 15, 3, 8.7, 'p'),
  F('tempeh', 'tempeh', ['tempeh', 'seitan'], 190, 19, 9, 11, 'p'),
  F('whey', 'whey', ['whey', 'proteine en poudre', 'shake'], 380, 78, 8, 5, 'p', { max: 60, scoop: 30 }),
  F('skyr', 'skyr', ['skyr'], 63, 11, 4, 0.2, 'p'),
  F('fblanc', 'fromage blanc 0 %', ['fromage blanc', 'cottage', 'faisselle'], 47, 7.5, 4, 0.1, 'p'),
  F('grec', 'yaourt grec', ['yaourt grec', 'yaourt', 'yogourt', 'yaourts'], 97, 9, 4, 5, 'p'),
  F('lait', 'lait demi-écrémé', ['lait', 'lait demi ecreme', 'lait d avoine', 'lait de soja'], 46, 3.3, 4.8, 1.6, 'c', { max: 500 }),
  // Lipides
  F('huile', 'huile d\'olive', ['huile', 'huile d olive', 'huile de colza'], 884, 0, 0, 100, 'f', { min: 3, max: 25, def: 10 }),
  F('beurre', 'beurre', ['beurre'], 717, 0.9, 0.1, 81, 'f', { min: 3, max: 20, def: 8 }),
  F('avocat', 'avocat', ['avocat', 'guacamole'], 160, 2, 8.5, 14.7, 'f', { min: 30, max: 150, def: 70 }),
  F('amandes', 'amandes / noix', ['amandes', 'noix', 'noisettes', 'cajou', 'oleagineux', 'graines'], 600, 21, 15, 52, 'f', { min: 10, max: 50, def: 20 }),
  F('pb', 'beurre de cacahuète', ['beurre de cacahuete', 'beurre de cacahuetes', 'puree d amande', 'peanut butter'], 600, 25, 16, 50, 'f', { min: 10, max: 40, def: 15 }),
  F('nutella', 'pâte à tartiner', ['nutella', 'pate a tartiner'], 540, 6, 57, 31, 'f', { min: 10, max: 40, def: 20 }),
  F('chocolat', 'chocolat noir', ['chocolat', 'chocolat noir'], 550, 8, 35, 42, 'f', { min: 10, max: 30, def: 15 }),
  F('rape', 'fromage râpé', ['fromage rape', 'gruyere', 'emmental', 'parmesan', 'comte', 'fromage'], 380, 27, 0, 30, 'f', { min: 10, max: 60, def: 20, slice: 20 }),
  F('mozza', 'mozzarella', ['mozzarella', 'mozza', 'burrata'], 250, 18, 2, 19, 'f', { min: 30, max: 125, def: 60 }),
  F('feta', 'feta', ['feta', 'chevre'], 264, 14, 4, 21, 'f', { min: 20, max: 80, def: 40 }),
  F('creme', 'crème fraîche légère', ['creme', 'creme fraiche', 'creme legere'], 150, 2.5, 4, 15, 'f', { min: 15, max: 60, def: 30 }),
  // Légumes
  F('legumes', 'légumes', ['legumes', 'legume', 'poelee de legumes', 'ratatouille', 'wok de legumes'], 30, 2, 5, 0.3, 'v'),
  F('brocoli', 'brocolis / chou', ['brocoli', 'brocolis', 'chou fleur', 'chou', 'choux de bruxelles'], 34, 2.8, 4.5, 0.4, 'v'),
  F('hverts', 'haricots verts', ['haricots verts', 'haricot vert'], 31, 1.8, 4.5, 0.2, 'v'),
  F('courgette', 'courgettes / poivrons', ['courgette', 'courgettes', 'aubergine', 'aubergines', 'poivron', 'poivrons'], 20, 1.2, 3, 0.3, 'v'),
  F('carotte', 'carottes / courge', ['carotte', 'carottes', 'betterave', 'potiron', 'butternut', 'courge'], 41, 0.9, 8, 0.2, 'v'),
  F('epinards', 'salade / épinards', ['epinards', 'epinard', 'salade', 'roquette', 'mache', 'laitue'], 23, 2.9, 2, 0.4, 'v'),
  F('tomates', 'tomates / crudités', ['tomate', 'tomates', 'concombre', 'crudites', 'radis'], 18, 0.9, 3.5, 0.2, 'v'),
  F('champignons', 'champignons / oignons', ['champignons', 'champignon', 'oignon', 'oignons', 'poireau', 'poireaux'], 25, 2, 3.5, 0.3, 'v'),
  F('soupe', 'soupe de légumes', ['soupe', 'veloute'], 35, 1.2, 5, 1, 'v', { def: 300, max: 500 }),
  // Sauces (quantité fixe)
  F('tomate', 'sauce tomate', ['sauce tomate', 'coulis', 'passata', 'arrabbiata', 'napolitaine'], 40, 1.5, 7, 0.5, 'x', { def: 100 }),
  F('pesto', 'pesto', ['pesto'], 450, 5, 5, 45, 'x', { def: 20 }),
  F('mayo', 'mayonnaise', ['mayonnaise', 'mayo'], 680, 1, 1, 75, 'x', { def: 15 }),
  F('ketchup', 'ketchup', ['ketchup', 'sauce barbecue', 'bbq'], 110, 1.2, 25, 0.2, 'x', { def: 15 }),
  F('soja', 'sauce soja', ['sauce soja', 'soja', 'sauce teriyaki'], 60, 8, 6, 0.1, 'x', { def: 10 }),
  F('curry', 'sauce curry / coco', ['curry', 'lait de coco', 'coco'], 180, 2, 4, 18, 'x', { def: 60 }),
  F('vinaigrette', 'vinaigrette', ['vinaigrette'], 450, 0.5, 4, 48, 'x', { def: 15 }),
  F('epices', 'épices / herbes', ['epices', 'herbes', 'sel', 'poivre', 'ail', 'citron', 'paprika', 'moutarde'], 0, 0, 0, 0, 'x', { def: 0 })
]

// Bornes par défaut selon la catégorie (grammes)
export const CAT_BOUNDS = {
  p: { min: 50, max: 300, def: 130 },
  c: { min: 30, max: 450, def: 200 },
  f: { min: 5, max: 40, def: 10 },
  v: { min: 80, max: 350, def: 200 },
  x: { min: 0, max: 200, def: 30 }
}

// Plats complets : macros du plat entier (valeurs moyennes pour 100 g, recette maison ou traiteur courante).
// Un plat reste UN aliment : on ne le décompose plus en ingrédients.
// portion : portion type en g ; unit : se compte à la pièce ; whole : pas de demi-pièce ; ml : boisson ; veg : contient des légumes
const D = (id, name, aliases, kcal, P, C, Fat, portion, opt = {}) => ({
  id, name, aliases, m: [kcal, P, C, Fat], cat: 'd', def: portion,
  min: Math.round(portion * 0.4 / 10) * 10, max: Math.round(portion * 1.8 / 10) * 10, ...opt
})

export const DISH_DB = [
  // Pâtes
  D('lasagnes', 'Lasagnes à la bolognaise', ['lasagnes', 'lasagne', 'lasagnes bolognaise', 'lasagne bolognaise', 'lasagnes boeuf', 'lasagne boeuf'], 150, 8, 13, 7, 350),
  D('lasagnesv', 'Lasagnes aux légumes', ['lasagnes vegetariennes', 'lasagne vegetarienne', 'lasagnes legumes', 'lasagne legumes', 'lasagnes veggie'], 120, 5, 13, 5, 350, { veg: true }),
  D('lasagness', 'Lasagnes saumon-épinards', ['lasagnes saumon', 'lasagne saumon', 'lasagnes saumon epinards', 'lasagne saumon epinards'], 135, 8, 11, 6.5, 350, { veg: true }),
  D('bolo', 'Spaghetti bolognaise', ['spaghetti bolognaise', 'pates bolognaise', 'pates bolo', 'spaghetti bolo', 'bolognaise', 'bolo', 'bolognese', 'spaghetti bolognese'], 150, 7.5, 19, 4.5, 400),
  D('carbo', 'Pâtes carbonara', ['carbonara', 'carbo', 'pates carbonara', 'spaghetti carbonara', 'tagliatelles carbonara'], 190, 8, 20, 8.5, 350),
  D('pesto_p', 'Pâtes au pesto', ['pates pesto', 'pates au pesto', 'spaghetti pesto'], 210, 6, 26, 9, 300),
  D('4fro', 'Pâtes 4 fromages', ['pates 4 fromages', 'pates quatre fromages', 'quatre fromages', '4 fromages'], 210, 8, 22, 10, 350),
  D('pthon', 'Pâtes au thon et tomate', ['pates thon', 'pates au thon', 'pates thon tomate', 'thon tomate'], 140, 9, 20, 2.5, 400),
  D('psaumon', 'Pâtes au saumon à la crème', ['pates saumon', 'pates au saumon', 'tagliatelles saumon'], 175, 8, 19, 7.5, 350),
  D('gratpates', 'Gratin de pâtes / mac & cheese', ['gratin de pates', 'mac and cheese', 'mac n cheese', 'macaroni cheese', 'macaroni au fromage'], 190, 8, 20, 9, 300),
  D('salpates', 'Salade de pâtes', ['salade de pates'], 160, 5.5, 20, 6.5, 300, { veg: true }),
  // Riz, céréales, monde
  D('risotto', 'Risotto (parmesan, champignons)', ['risotto', 'risotto champignons', 'risotto parmesan'], 150, 4, 20, 5.5, 350),
  D('paella', 'Paella', ['paella'], 155, 9, 18, 5, 400),
  D('poke', 'Poke bowl saumon', ['poke bowl', 'poke', 'poke saumon'], 150, 8, 18, 5, 450, { veg: true }),
  D('padthai', 'Pad thaï', ['pad thai', 'padthai'], 160, 8, 21, 5, 400, { veg: true }),
  D('wok', 'Wok poulet, nouilles & légumes', ['wok', 'wok poulet', 'nouilles sautees', 'nouilles poulet'], 140, 9, 17, 4, 400, { veg: true }),
  D('cantonais', 'Riz cantonais', ['riz cantonais', 'riz frit', 'nasi goreng'], 165, 6, 24, 5, 350),
  D('bibimbap', 'Bibimbap', ['bibimbap'], 140, 7, 18, 4.5, 450, { veg: true }),
  D('ramen', 'Ramen (avec bouillon)', ['ramen', 'bol de ramen', 'pho'], 95, 5, 12, 3, 600),
  D('sushi', 'Sushis / makis', ['sushi', 'sushis', 'maki', 'makis', 'california', 'california rolls'], 160, 5.5, 25, 4, 250, { unit: ['pièce', 25], whole: true }),
  D('couscousr', 'Couscous royal', ['couscous royal', 'couscous merguez', 'couscous poulet'], 145, 9, 13, 6.5, 450, { veg: true }),
  D('curryp', 'Curry de poulet (sans riz)', ['curry de poulet', 'poulet curry', 'poulet coco', 'poulet au curry'], 145, 13, 5, 8, 300),
  D('tikka', 'Poulet tikka masala (sans riz)', ['tikka masala', 'poulet tikka', 'butter chicken', 'poulet tikka masala'], 140, 12, 5, 8, 300),
  D('chili', 'Chili con carne (sans riz)', ['chili con carne', 'chili'], 115, 8, 9, 5, 350),
  D('taboule', 'Taboulé', ['taboule'], 160, 3.5, 22, 6, 250, { veg: true }),
  // Plats français / belges
  D('parmentier', 'Hachis parmentier', ['hachis parmentier', 'parmentier', 'hachis'], 130, 7.5, 10, 6.5, 350),
  D('dauphinois', 'Gratin dauphinois', ['gratin dauphinois', 'gratin de pommes de terre', 'gratin pdt'], 130, 3, 12, 8, 250),
  D('tartiflette', 'Tartiflette', ['tartiflette'], 190, 8, 13, 12, 350),
  D('raclette', 'Raclette (fromage, pdt, charcuterie)', ['raclette'], 280, 12, 17, 18, 450),
  D('bourguignon', 'Bœuf bourguignon (sans accompagnement)', ['boeuf bourguignon', 'bourguignon'], 120, 14, 3, 6, 300),
  D('blanquette', 'Blanquette de veau (sans riz)', ['blanquette', 'blanquette de veau'], 130, 12, 4, 7.5, 300),
  D('carbonnade', 'Carbonnade flamande (sans frites)', ['carbonnade', 'carbonnades', 'carbonnade flamande', 'carbonnades flamandes', 'stoofvlees'], 150, 15, 7, 7, 300),
  D('boulets', 'Boulets liégeois sauce lapin (sans frites)', ['boulets', 'boulet', 'boulets liegeois', 'boulets a la liegeoise', 'boulets sauce lapin'], 210, 13, 9, 13.5, 300),
  D('volauvent', 'Vol-au-vent (avec bouchée)', ['vol au vent', 'vol au vents'], 165, 9, 10, 10, 350),
  D('stoemp', 'Stoemp saucisse', ['stoemp', 'stoemp saucisse'], 135, 5.5, 11, 7.5, 450, { veg: true }),
  D('waterzooi', 'Waterzooi de poulet', ['waterzooi', 'waterzoi'], 95, 9, 4, 5, 400, { veg: true }),
  D('chicons', 'Chicons au gratin', ['chicons au gratin', 'chicon au gratin', 'endives au jambon', 'endives au gratin'], 105, 7, 5, 6.5, 400, { veg: true }),
  D('moules', 'Moules-frites', ['moules frites', 'moules', 'moule frite'], 170, 9, 15, 8.5, 500),
  D('steakfrites', 'Steak-frites', ['steak frites', 'steak frite'], 210, 11, 17, 11, 450),
  D('fishchips', 'Poisson pané & frites', ['fish and chips', 'fish chips', 'poisson pane', 'poisson pane frites'], 215, 10, 20, 10.5, 400),
  D('americain', 'Filet américain / tartare', ['americain', 'filet americain', 'americain prepare', 'steak tartare', 'tartare'], 200, 17, 1.5, 14, 150),
  D('salcesar', 'Salade César', ['salade cesar', 'cesar'], 150, 10, 7, 9.5, 350, { veg: true }),
  D('salnicoise', 'Salade niçoise', ['salade nicoise', 'nicoise'], 95, 6, 5, 5.5, 400, { veg: true }),
  D('quichel', 'Quiche lorraine', ['quiche lorraine'], 270, 10, 17, 18, 180),
  D('crepecomp', 'Galette / crêpe complète', ['crepe complete', 'galette complete', 'galette jambon fromage'], 210, 11, 17, 11, 200, { unit: ['galette', 200], whole: true }),
  // Snacking, fast-food
  D('burger', 'Burger / cheeseburger', ['burger', 'burgers', 'hamburger', 'cheeseburger', 'cheese burger'], 260, 14, 22, 13, 230, { unit: ['burger', 230], whole: true }),
  D('croque', 'Croque-monsieur', ['croque monsieur', 'croque', 'croques'], 270, 15, 22, 13.5, 150, { unit: ['croque', 150], whole: true }),
  D('sandjb', 'Sandwich jambon-beurre', ['sandwich', 'jambon beurre', 'sandwich jambon', 'sandwich jambon beurre'], 260, 12, 33, 9, 220, { unit: ['sandwich', 220], whole: true }),
  D('sandpoulet', 'Sandwich poulet-crudités', ['sandwich poulet', 'sandwich poulet crudites', 'sub poulet'], 220, 11, 27, 7.5, 220, { unit: ['sandwich', 220], whole: true, veg: true }),
  D('pita', 'Pita kebab', ['pita', 'kebab', 'pita kebab', 'gyros', 'shawarma'], 215, 11, 21, 10, 350, { unit: ['pita', 350], whole: true }),
  D('durum', 'Dürüm', ['durum', 'durum kebab', 'wrap kebab'], 210, 11, 22, 9, 400, { unit: ['dürüm', 400], whole: true }),
  D('tacos', 'French tacos', ['tacos', 'french tacos'], 240, 10, 23, 12, 450, { unit: ['tacos', 450], whole: true }),
  D('fajitas', 'Fajitas poulet', ['fajitas', 'fajita', 'fajitas poulet'], 165, 10, 17, 6, 150, { unit: ['fajita', 150], whole: true, veg: true }),
  D('burrito', 'Burrito', ['burrito', 'burritos'], 190, 8.5, 22, 7.5, 300, { unit: ['burrito', 300], whole: true }),
  D('hotdog', 'Hot-dog', ['hot dog', 'hotdog'], 250, 10, 24, 13, 150, { unit: ['hot-dog', 150], whole: true }),
  D('nuggets', 'Nuggets de poulet', ['nuggets', 'nugget', 'chicken nuggets'], 250, 15, 16, 14, 108, { unit: ['nugget', 18], whole: true }),
  D('cordonbleu', 'Cordon bleu', ['cordon bleu', 'cordons bleus'], 245, 14, 13, 15, 120, { unit: ['pièce', 120], whole: true }),
  D('croqcrev', 'Croquettes aux crevettes', ['croquettes aux crevettes', 'croquettes crevettes', 'croquette crevette'], 225, 8, 18, 13.5, 140, { unit: ['croquette', 70], whole: true }),
  D('croqfro', 'Croquettes au fromage', ['croquettes au fromage', 'croquettes fromage', 'croquette fromage'], 260, 9, 18, 17, 140, { unit: ['croquette', 70], whole: true }),
  D('pizzam', 'Pizza margherita', ['pizza margherita', 'margherita', 'pizza marguerite'], 240, 10, 30, 8.5, 400, { unit: ['pizza', 400] }),
  D('pizzar', 'Pizza jambon-champignons', ['pizza reine', 'pizza jambon', 'pizza regina', 'pizza prosciutto'], 230, 11, 27, 8.5, 400, { unit: ['pizza', 400] }),
  D('pizza4', 'Pizza 4 fromages', ['pizza 4 fromages', 'pizza quatre fromages'], 280, 12, 27, 14, 400, { unit: ['pizza', 400] }),
  D('pizzap', 'Pizza pepperoni / chorizo', ['pizza pepperoni', 'pizza chorizo', 'pizza salami'], 270, 11, 28, 12, 400, { unit: ['pizza', 400] }),
  // Viennoiseries, desserts
  D('croissant', 'Croissant', ['croissant', 'croissants'], 410, 8, 46, 21, 60, { unit: ['croissant', 60], whole: true }),
  D('painchoc', 'Pain au chocolat / couque', ['pain au chocolat', 'chocolatine', 'couque', 'couque au chocolat'], 420, 7.5, 47, 22, 70, { unit: ['pièce', 70], whole: true }),
  D('gaufreliege', 'Gaufre de Liège', ['gaufre de liege', 'gaufres de liege', 'gaufre au sucre'], 410, 6, 50, 20, 90, { unit: ['gaufre', 90], whole: true }),
  D('cookie', 'Cookie', ['cookie', 'cookies'], 480, 5.5, 63, 23, 30, { unit: ['cookie', 30], whole: true }),
  D('tiramisu', 'Tiramisu', ['tiramisu'], 280, 5, 27, 17, 120),
  D('mousse', 'Mousse au chocolat', ['mousse au chocolat', 'mousse chocolat'], 250, 5.5, 24, 15, 100),
  D('tarte', 'Tarte aux fruits', ['tarte aux pommes', 'tarte', 'tarte aux fruits', 'tarte au riz'], 240, 3, 33, 11, 120),
  D('rizlait', 'Riz au lait', ['riz au lait'], 125, 3.5, 21, 3, 150),
  // Boissons
  D('biere', 'Bière', ['biere', 'bieres', 'pils', 'jupiler'], 43, 0.5, 3.6, 0, 250, { ml: true, unit: ['verre', 250] }),
  D('soda', 'Soda (coca, ice tea…)', ['coca', 'coca cola', 'soda', 'ice tea', 'fanta', 'limonade'], 42, 0, 10.6, 0, 330, { ml: true, unit: ['canette', 330] }),
  D('jus', 'Jus d\'orange', ['jus d orange', 'jus de fruits', 'jus'], 45, 0.7, 10, 0.2, 200, { ml: true, unit: ['verre', 200] }),
  D('vin', 'Vin', ['vin', 'vin rouge', 'vin blanc'], 83, 0.1, 2.6, 0, 150, { ml: true, unit: ['verre', 150] })
]

// Tout ce que l'on peut chercher ou enregistrer
export const ALL_FOODS = [...DISH_DB, ...FOOD_DB]
