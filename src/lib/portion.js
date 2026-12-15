// Calculateur de portions : « riz poulet brocolis » → quantités pour atteindre la cible du repas
// Les plats complets (lasagnes, burger, poke…) restent un seul aliment avec leurs propres macros.
import { ALL_FOODS, CAT_BOUNDS } from '../data/foodDb'

export const norm = (s) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’'-]/g, ' ').replace(/[^a-z0-9.,%\s]/g, ' ').replace(/\s+/g, ' ').trim()

// Mots de liaison ignorés des deux côtés : « pâtes à la bolognaise » = « pâtes bolognaise »
const FILLER = new Set(['a', 'au', 'aux', 'la', 'le', 'les', 'l', 'de', 'du', 'des', 'd', 'et', 'avec', 'en'])
const spoons = (s) => ` ${s} `.replace(/\s(?:cuilleres?|cuill\.?) (?:a )?soupe(?=\s)/g, ' cas').replace(/\s(?:cuilleres?|cuill\.?) (?:a )?cafe(?=\s)/g, ' cac')
  .replace(/\sc\.? ?a\.? ?s\.?(?=\s)/g, ' cas').replace(/\sc\.? ?a\.? ?c\.?(?=\s)/g, ' cac').trim()
// « 2steaks » → « 2 steaks », « 120gr » → « 120 gr »
const splitNum = (s) => s.replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
const punct = (s) => s.replace(/(\d)[.,](\d)/g, '$1#$2').replace(/[.,]/g, ' ').replace(/#/g, '.').replace(/\s+/g, ' ').trim()
const prep = (s) => punct(spoons(splitNum(norm(s)))).split(' ')
export const compact = (s) => prep(s).filter((w) => w && !FILLER.has(w)).join(' ')
const sing = (w) => (w.length > 3 && !/\d/.test(w) ? w.replace(/(s|x)$/, '') : w)
const words = (s) => s.split(' ').filter(Boolean).map(sing)
const canon = (s) => words(compact(s)) // forme de comparaison : sans accents, liaisons ni pluriels

const ALIASES = ALL_FOODS.flatMap((food) => [...new Set(food.aliases.map((a) => canon(a).join(' ')))].map((a) => ({ w: a.split(' '), food })))
  .sort((a, b) => b.w.length - a.w.length || b.w.join(' ').length - a.w.join(' ').length)

// Vocabulaire des quantités (formes canoniques)
const NUM_WORDS = { deux: 2, troi: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, dix: 10, douzaine: 12, demi: 0.5, moitie: 0.5 }
const UNIT_WORDS = { g: 'g', gr: 'g', gramme: 'g', kg: 'kg', kilo: 'kg', ml: 'ml', cl: 'cl', dl: 'dl', l: 'l', litre: 'l', cas: 'cas', cac: 'cac', scoop: 'scoop', dose: 'scoop', portion: 'portion', part: 'portion', assiette: 'portion', bol: 'portion', tranche: 'tranche', morceau: 'piece', piece: 'piece', verre: 'piece', canette: 'piece', poignee: 'poignee' }
const EACH = new Set(['chacun', 'chacune', 'chaque', 'piece', 'unite', 'pc'])
const MULT = { quelque: 1, peu: 0.5, beaucoup: 1.5, gro: 1.3, grosse: 1.3, grand: 1.3, grande: 1.3, enorme: 1.6, petit: 0.7, petite: 0.7, double: 2, leger: 0.7, legere: 0.7 }
const STOP = new Set(['un', 'une', 'sur', 'ou', 'sans', 'mon', 'ma', 'me', 'plat', 'midi', 'soir', 'matin', 'cuit', 'cru', 'nature', 'maison', 'sauce', 'puis', 'ensuite', 'aussi', 'encore', 'mange', 'manger', 'ai', 'j', 'il', 'y', 'avait', 'environ', 'genre', 'fait', 'repas', 'dejeuner', 'diner', 'pour', 'par', 'personne', 'chez', 'moi', 'tout', 'tou', 'ca', 'ce', 'cet', 'cette'])
const isNum = (w) => /^\d+(?:[.,]\d+)?$/.test(w)
const numOf = (w) => (isNum(w) ? +w.replace(',', '.') : NUM_WORDS[w])

// Poids (g) d'une quantité « n × unité » pour un aliment
function unitGrams(food, n, unit) {
  switch (unit) {
    case 'g': case 'ml': return n
    case 'kg': case 'l': return n * 1000
    case 'cl': return n * 10
    case 'dl': return n * 100
    case 'cas': return n * 10
    case 'cac': return n * 5
    case 'scoop': return n * (food.scoop || 30)
    case 'tranche': return n * (food.slice || 30)
    case 'poignee': return n * (food.cat === 'f' ? 30 : 40)
    case 'portion': return n * defaultGrams(food)
    default: return countGrams(food, n) // pièce, morceau, verre…
  }
}
// « 2 steaks », « 3 oeufs », « 2 lasagnes » : nombre de pièces ou de portions
const countGrams = (food, n) => n * (food.unit ? food.unit[1] : food.piece || defaultGrams(food))

// Repère aliments et plats dans une phrase libre, avec les quantités :
// « 2 steaks au fromage de 120 g chacun avec quelques pommes de terre et de la salade »
// → steak 240 g, fromage, pommes de terre (portion normale), salade
// item : { food, qty (g imposés ou null), mult (gros, petit, peu…) }
export function parseMeal(text) {
  // Mots utiles + « de » juste avant (« 200 g de poulet » ≠ « skyr 200 g, poulet »)
  const w = [], de = []
  let sawDe = false
  for (const x of prep(text)) {
    if (!x) continue
    if (FILLER.has(x)) { if (x === 'de' || x === 'd') sawDe = true; continue }
    w.push(sing(x)); de.push(sawDe); sawDe = false
  }
  // 1. Découpe en aliments (correspondance la plus longue) et mots
  const toks = []
  for (let i = 0; i < w.length;) {
    const hit = ALIASES.find((a) => a.w.every((x, k) => w[i + k] === x))
    if (hit) { toks.push({ food: hit.food, de: de[i] }); i += hit.w.length } else { toks.push({ w: w[i] }); i++ }
  }
  // 2. Quantités : devant l'aliment (« 150 g de riz ») ou après (« steak de 120 g chacun »)
  const items = [], unknown = []
  let num = null, unit = null, mult = 1, last = null
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t.food) {
      const f = t.food
      let qty = null, count = null, explicit = false
      if (num != null && unit) { qty = unitGrams(f, num, unit) * (['g', 'ml', 'kg', 'l', 'cl', 'dl'].includes(unit) ? 1 : mult); explicit = true }
      else if (num != null && num >= 10 && !f.unit && f.cat !== 'd') { qty = num; explicit = true } // « 150 poulet » = 150 g
      else if (num != null) { count = num; qty = countGrams(f, num) } // « 2 steaks », « 3 oeufs », « 2 lasagnes »
      const prev = items.find((x) => x.food.id === f.id)
      if (prev) { if (qty != null) prev.qty = (prev.qty ?? 0) + qty; last = prev }
      else { last = { food: f, qty, count, mult, explicit }; items.push(last) }
      num = null; unit = null; mult = 1
      continue
    }
    const x = t.w, n = numOf(x)
    if (n != null) {
      const u = UNIT_WORDS[toks[i + 1]?.w]
      const after = toks[i + (u ? 2 : 1)]
      if (u && last && after?.w && EACH.has(after.w)) {
        // « 2 steaks de 120 g chacun » → 2 × 120 g
        const target = [...items].reverse().find((it) => it.count != null && !it.explicit) || last
        target.qty = unitGrams(target.food, n, u) * (target.count || 1); target.explicit = true
        i += 2; continue
      }
      const afterFood = toks[i - 1]?.food && toks[i - 1].food === last?.food
      const weight = ['g', 'ml', 'kg', 'l', 'cl', 'dl'].includes(u)
      if (weight && last && !last.explicit && (!after?.food || (afterFood && !after.de))) {
        // « des pâtes, 250 g » / « steak de 200 g » : quantité donnée après l'aliment
        last.qty = unitGrams(last.food, n, u); last.explicit = true
        i += 1; continue
      }
      num = n; if (u) { unit = u; i++ }
      continue
    }
    if (UNIT_WORDS[x]) { num = num ?? 1; unit = UNIT_WORDS[x]; continue }
    if (MULT[x] != null) { mult *= MULT[x]; continue }
    if (EACH.has(x) || STOP.has(x) || x.length < 3 || /^\d/.test(x)) continue
    unknown.push(x); num = null; unit = null
  }
  return { items, unknown: [...new Set(unknown)], dishes: items.filter((i) => i.food.cat === 'd').map((i) => i.food) }
}

// Estimation de ce qui a été mangé : quantités données, sinon portion habituelle (ajustée par « gros », « un peu »…)
export function estimateMeal(items) {
  const rows = items.map(({ food, qty, mult }) => {
    let g = qty ?? defaultGrams(food) * (mult || 1)
    g = food.unit && qty == null ? Math.max(0.5, Math.round(g / food.unit[1] * 2) / 2) * food.unit[1] : Math.round(g / 5) * 5
    return { food, g, fixed: qty != null, ...macrosFor(food, g) }
  })
  return { rows, tot: sumRows(rows) }
}
export const sumRows = (rows) => rows.reduce((s, r) => ({ kcal: s.kcal + r.kcal, P: s.P + r.P, C: s.C + r.C, F: s.F + r.F }), { kcal: 0, P: 0, C: 0, F: 0 })

// ---------- Recherche d'un aliment ou d'un plat ----------
function near(a, b) { // distance d'édition ≤ 1 (une faute de frappe)
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0, j = 0, d = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++d > 1) return false
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++ }
  }
  return d + (a.length - i) + (b.length - j) <= 1
}
const INDEX = ALL_FOODS.map((food) => ({
  food,
  keys: [...new Set([compact(food.name.replace(/\(.*?\)/g, '')), ...food.aliases.map(compact)])].map(words)
}))

function keyScore(q, k) {
  const qs = q.join(' '), ks = k.join(' ')
  const extra = Math.max(0, k.length - q.length) * 2
  if (qs === ks) return 100
  if (ks.startsWith(qs)) return 88 - extra
  if (q.every((w) => k.some((x) => x.startsWith(w)))) return 72 - extra
  if (q.every((w) => k.some((x) => x.startsWith(w) || (w.length >= 4 && near(w, x.slice(0, w.length + 1))) || (w.length >= 4 && near(w, x))))) return 50 - extra
  return 0
}

// « lasagne » → Lasagnes à la bolognaise, aux légumes, saumon… (le plat entier, jamais ses ingrédients)
export function searchFoods(query, limit = 8) {
  const q = words(compact(query))
  if (!q.length || q.join('').length < 2) return []
  const res = INDEX.map(({ food, keys }) => ({ food, score: Math.max(...keys.map((k) => keyScore(q, k))) + (food.cat === 'd' ? 3 : 0) }))
    .filter((r) => r.score > 3)
  const strong = res.some((r) => r.score >= 70)
  return res.filter((r) => !strong || r.score >= 60)
    .sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length)
    .slice(0, limit)
}

// Portion par défaut (g ou ml)
export const defaultGrams = (food) => (food.cat === 'd' ? food.def : food.unit ? food.unit[1] : food.def ?? CAT_BOUNDS[food.cat].def)

export function macrosFor(food, g) {
  const q = g / 100
  return { kcal: food.m[0] * q, P: food.m[1] * q, C: food.m[2] * q, F: food.m[3] * q }
}

const per = (f) => [...f.m.slice(1), f.m[0]].map((x) => x / 100) // P, G, L, kcal par gramme

// Quantités qui collent au mieux à la cible { P, C, F } (moindres carrés bornés, descente coordonnée)
export function solvePortions(items, target) {
  const nVeg = items.filter((i) => i.food.cat === 'v').length || 1
  const vars = items.map(({ food, qty }) => {
    const cb = CAT_BOUNDS[food.cat]
    let def = food.def ?? cb.def
    if (food.cat === 'v') def = Math.max(100, Math.round(250 / Math.sqrt(nVeg) / 10) * 10)
    const fixed = qty != null || food.cat === 'x'
    return { food, fixed, g: fixed ? (qty ?? def) : def, def, min: food.min ?? cb.min, max: food.max ?? cb.max, pm: per(food), lam: food.cat === 'v' ? 0.5 : food.cat === 'f' || food.cat === 'd' ? 0.05 : 0.02 }
  })
  const T = [target.P, target.C, target.F, target.kcal]
  const a = T.map((t, k) => [1, 0.8, 0.4, 1.2][k] / Math.max(t, 5) ** 2)
  const totals = () => [0, 1, 2, 3].map((k) => vars.reduce((s, v) => s + v.g * v.pm[k], 0))
  for (let it = 0; it < 300; it++) {
    for (const v of vars) {
      if (v.fixed) continue
      const tot = totals()
      const r = v.lam / v.def ** 2
      let num = r * v.def, den = r
      for (let k = 0; k < 4; k++) { const S = tot[k] - v.g * v.pm[k]; num += a[k] * v.pm[k] * (T[k] - S); den += a[k] * v.pm[k] ** 2 }
      v.g = Math.max(v.min, Math.min(v.max, num / den))
    }
  }
  // Arrondis lisibles
  for (const v of vars) {
    if (v.fixed) continue
    if (v.food.unit && !v.food.whole && v.food.id !== 'tortilla' && v.food.id !== 'galettes') v.g = Math.max(0.5, Math.round(v.g / v.food.unit[1] * 2) / 2) * v.food.unit[1]
    else if (v.food.unit) v.g = Math.max(1, Math.round(v.g / v.food.unit[1])) * v.food.unit[1]
    else if (v.food.id === 'oeufs') v.g = Math.max(1, Math.round(v.g / 50)) * 50
    else v.g = Math.round(v.g / (v.g < 40 ? 5 : 10)) * (v.g < 40 ? 5 : 10)
  }
  const rows = vars.map((v) => {
    const q = v.g / 100
    return { ...v, kcal: v.food.m[0] * q, P: v.food.m[1] * q, C: v.food.m[2] * q, F: v.food.m[3] * q }
  })
  const tot = rows.reduce((s, r) => ({ kcal: s.kcal + r.kcal, P: s.P + r.P, C: s.C + r.C, F: s.F + r.F }), { kcal: 0, P: 0, C: 0, F: 0 })
  return { rows, tot }
}

const fr = (n) => String(n).replace('.', ',')
const plural = (w, n) => (n > 1 && !/[sx]$/.test(w) ? w + 's' : w)

export function qtyLabel(r) {
  const f = r.food, g = Math.round(r.g), u = f.ml ? 'ml' : 'g'
  if (f.id === 'oeufs') return `${Math.max(1, Math.round(g / 50))} œuf${g >= 100 ? 's' : ''}`
  if (f.unit) { const n = Math.round(g / f.unit[1] * 10) / 10; return `${fr(n)} ${plural(f.unit[0], n)} (${g} ${u})` }
  if (f.cat === 'd') { const n = Math.round(g / f.def * 10) / 10; return `${g} ${u} (${fr(n)} ${plural('portion', n)})` }
  if (f.scoop) return `${g} g (${String(Math.round(g / f.scoop * 10) / 10).replace('.', ',')} scoop)`
  if (f.id === 'huile' || f.id === 'beurre') return `${g} g (${String(Math.max(0.5, Math.round(g / 10 * 2) / 2)).replace('.', ',')} c. à s.)`
  if (f.id === 'lait') return `${g} ml`
  return `${g} g`
}

export function rawHint(r) {
  if (r.food.raw) return `≈ ${Math.round(r.g * r.food.raw / 5) * 5} g cru`
  if (r.food.rawMeat) return `≈ ${Math.round(r.g / 0.75 / 5) * 5} g cru`
  return ''
}

// Conseils sur le résultat
export function portionAdvice(items, res, target, slot) {
  const out = []
  // Un plat complet compte comme source de ce qu'il contient vraiment
  const gives = (f, c) => f.cat === c || (f.cat === 'd' && { c: f.m[2] >= 10, p: f.m[1] >= 7, f: f.m[3] >= 6, v: !!f.veg }[c])
  const has = (c) => items.some((i) => gives(i.food, c))
  if (!has('c') && target.C > 25) out.push(`Pas de source de glucides : il manque ~${Math.round(target.C - res.tot.C)} g de glucides. Ajoute du riz, des pâtes, du pain ou des pommes de terre.`)
  if (!has('p') && target.P > 15 && res.tot.P < target.P * 0.7) out.push(`Peu de protéines : il manque ~${Math.round(target.P - res.tot.P)} g. Ajoute de la viande, du poisson, des œufs, du skyr ou du tofu.`)
  if (!has('v') && items.length && ['dej', 'din'].includes(slot)) out.push('Pas de légumes : ajoutes-en pour les fibres et les vitamines (ils comptent très peu en calories).')
  const d = res.tot.kcal / Math.max(1, target.kcal) - 1
  if (items.length && d > 0.15) out.push(`Même avec les plus petites portions raisonnables, ce repas dépasse la cible de ${Math.round(d * 100)} %. Réduis une sauce ou un aliment gras, ou compense sur un autre repas.`)
  if (!has('f') && items.length && res.tot.F < target.F - 8 && ['dej', 'din'].includes(slot)) out.push(`Repas très maigre : 1 c. à s. d'huile d'olive (+90 kcal) ou un peu de fromage ou d'avocat t'aiderait à tenir jusqu'au repas suivant.`)
  if (items.length && d < -0.15) out.push(`Même avec de grosses portions, ce repas reste ${Math.round(-d * 100)} % sous la cible : ajoute un aliment (féculent, fruit, yaourt…).`)
  return out
}
