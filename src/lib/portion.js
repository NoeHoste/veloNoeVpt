// Calculateur de portions : « riz poulet brocolis » → quantités pour atteindre la cible du repas
// Les plats complets (lasagnes, burger, poke…) restent un seul aliment avec leurs propres macros.
import { ALL_FOODS, CAT_BOUNDS } from '../data/foodDb'

export const norm = (s) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’'-]/g, ' ').replace(/[^a-z0-9.,%\s]/g, ' ').replace(/\s+/g, ' ').trim()

// Mots de liaison ignorés des deux côtés : « pâtes à la bolognaise » = « pâtes bolognaise »
const FILLER = new Set(['a', 'au', 'aux', 'la', 'le', 'les', 'l', 'de', 'du', 'des', 'd', 'et', 'avec', 'en'])
const spoons = (s) => ` ${s} `.replace(/\s(?:cuilleres?|cuill\.?) (?:a )?soupe(?=\s)/g, ' cas').replace(/\s(?:cuilleres?|cuill\.?) (?:a )?cafe(?=\s)/g, ' cac')
  .replace(/\sc\.? ?a\.? ?s\.?(?=\s)/g, ' cas').replace(/\sc\.? ?a\.? ?c\.?(?=\s)/g, ' cac').trim()
export const compact = (s) => spoons(norm(s)).split(' ').filter((w) => w && !FILLER.has(w)).join(' ')

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const ALIASES = ALL_FOODS.flatMap((food) => [...new Set(food.aliases.map(compact))].map((alias) => ({ alias, food })))
  .sort((a, b) => b.alias.length - a.alias.length)
const STOP = new Set(['et', 'avec', 'de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'au', 'aux', 'a', 'en', 'sur', 'd', 'l', 'g', 'gr', 'peu', 'un peu', 'sauce', 'plat', 'midi', 'soir', 'ou', 'sans', 'mon', 'ma', 'mes', 'petit', 'grand', 'cuit', 'cuits', 'cru', 'crus', 'nature', 'maison', 'bol', 'assiette', 'portion', 'portions', 'part', 'parts'])

// Repère les aliments et plats (et les quantités imposées : « 2 oeufs », « 150 g poulet », « 2 lasagnes »)
export function parseMeal(text) {
  let t = ` ${compact(text)} `
  const found = new Map()
  for (const { alias, food } of ALIASES) {
    const re = new RegExp(`(?:(\\d+(?:[.,]\\d+)?)\\s*(g|gr|grammes?|ml|cl|scoops?|cas|cac|portions?|parts?)?\\s+)?(?<=\\s|\\d)${esc(alias)}(?:s|x)?(?=\\s)`, 'g')
    t = t.replace(re, (m, num, unit) => {
      let qty = null
      if (num) {
        const v = +num.replace(',', '.')
        if (unit === 'cl') qty = v * 10
        else if (unit && /^scoop/.test(unit)) qty = v * (food.scoop || 30)
        else if (unit === 'cas') qty = v * 10
        else if (unit === 'cac') qty = v * 5
        else if (unit && /^(portion|part)/.test(unit)) qty = v * (food.unit ? food.unit[1] : defaultGrams(food))
        else if (unit) qty = v
        else qty = food.unit ? v * food.unit[1] : v >= 10 ? v : food.cat === 'd' ? v * food.def : (food.scoop ? v * food.scoop : null)
      }
      const prev = found.get(food.id)
      found.set(food.id, { food, qty: prev?.qty != null && qty != null ? prev.qty + qty : (qty ?? prev?.qty ?? null) })
      return ' | '
    })
  }
  const unknown = t.split(/[\s|,+;/]+/).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d/.test(w))
  const items = [...found.values()]
  return { items, unknown: [...new Set(unknown)], dishes: items.filter((i) => i.food.cat === 'd').map((i) => i.food) }
}

// ---------- Recherche d'un aliment ou d'un plat ----------
const sing = (w) => (w.length > 3 ? w.replace(/(s|x)$/, '') : w)
const words = (s) => s.split(' ').filter(Boolean).map(sing)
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
