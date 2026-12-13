// Calculateur de portions : « riz poulet brocolis » → quantités pour atteindre la cible du repas
import { FOOD_DB, CAT_BOUNDS, DISHES } from '../data/foodDb'

export const norm = (s) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[’'-]/g, ' ').replace(/[^a-z0-9.,%\s]/g, ' ').replace(/\s+/g, ' ').trim()

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const ALIASES = FOOD_DB.flatMap((food) => food.aliases.map((a) => ({ alias: norm(a), food })))
  .sort((a, b) => b.alias.length - a.alias.length)
const STOP = new Set(['et', 'avec', 'de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'au', 'aux', 'a', 'en', 'sur', 'd', 'l', 'g', 'gr', 'peu', 'un peu', 'sauce', 'plat', 'midi', 'soir', 'ou', 'sans', 'mon', 'ma', 'mes', 'petit', 'grand', 'cuit', 'cuits', 'cru', 'crus', 'nature', 'maison', 'bol', 'assiette'])

// Repère les aliments (et les quantités imposées : « 2 oeufs », « 150 g poulet »)
const DISH_ALIASES = DISHES.flatMap(([aliases, name, expand]) => aliases.map((a) => ({ alias: norm(a), name, expand })))
  .sort((a, b) => b.alias.length - a.alias.length)

export function parseMeal(text) {
  let t = ` ${norm(text)} `
  const dishes = []
  for (const d of DISH_ALIASES) {
    const re = new RegExp(`(?<=\\s)${esc(d.alias)}s?(?=\\s)`, 'g')
    if (re.test(t)) { t = t.replace(re, ` ${d.expand} `); if (!dishes.some((x) => x.name === d.name)) dishes.push({ name: d.name, expand: d.expand }) }
  }
  const found = new Map()
  for (const { alias, food } of ALIASES) {
    const re = new RegExp(`(?:(\\d+(?:[.,]\\d+)?)\\s*(g|gr|grammes?|ml|cl|scoops?|c a s|cas|cuilleres?)?\\s+(?:de |d )?)?(?<=\\s|\\d)${esc(alias)}(?:s|x)?(?=\\s)`, 'g')
    t = t.replace(re, (m, num, unit) => {
      let qty = null
      if (num) {
        const v = +num.replace(',', '.')
        if (unit === 'cl') qty = v * 10
        else if (unit && /^scoop/.test(unit)) qty = v * (food.scoop || 30)
        else if (unit && /^(c a s|cas|cuill)/.test(unit)) qty = v * 10
        else if (unit) qty = v
        else qty = food.unit ? v * food.unit[1] : v >= 10 ? v : (food.scoop ? v * food.scoop : null)
      }
      const prev = found.get(food.id)
      found.set(food.id, { food, qty: prev?.qty != null && qty != null ? prev.qty + qty : (qty ?? prev?.qty ?? null) })
      return ' | '
    })
  }
  const unknown = t.split(/[\s|,+;/]+/).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d/.test(w))
  return { items: [...found.values()], unknown: [...new Set(unknown)], dishes }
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
    return { food, fixed, g: fixed ? (qty ?? def) : def, def, min: food.min ?? cb.min, max: food.max ?? cb.max, pm: per(food), lam: food.cat === 'v' ? 0.5 : food.cat === 'f' ? 0.05 : 0.02 }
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
    if (v.food.unit && v.food.id !== 'tortilla' && v.food.id !== 'galettes') v.g = Math.max(1, Math.round(v.g / v.food.unit[1] * 2) / 2) * v.food.unit[1]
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

export function qtyLabel(r) {
  const f = r.food, g = Math.round(r.g)
  if (f.id === 'oeufs') return `${Math.round(g / 50)} œuf${g >= 100 ? 's' : ''}`
  if (f.unit) { const n = g / f.unit[1]; return `${String(n).replace('.', ',')} ${f.unit[0]}${n > 1 ? 's' : ''} (${g} g)` }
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
  const has = (c) => items.some((i) => i.food.cat === c)
  if (!has('c') && target.C > 25) out.push(`Pas de source de glucides : il manque ~${Math.round(target.C - res.tot.C)} g de glucides. Ajoute du riz, des pâtes, du pain ou des pommes de terre.`)
  if (!has('p') && target.P > 15 && res.tot.P < target.P * 0.7) out.push(`Peu de protéines : il manque ~${Math.round(target.P - res.tot.P)} g. Ajoute de la viande, du poisson, des œufs, du skyr ou du tofu.`)
  if (!has('v') && items.length && ['dej', 'din'].includes(slot)) out.push('Pas de légumes : ajoutes-en pour les fibres et les vitamines (ils comptent très peu en calories).')
  const d = res.tot.kcal / Math.max(1, target.kcal) - 1
  if (items.length && d > 0.15) out.push(`Même avec les plus petites portions raisonnables, ce repas dépasse la cible de ${Math.round(d * 100)} %. Réduis une sauce ou un aliment gras, ou compense sur un autre repas.`)
  if (!has('f') && items.length && res.tot.F < target.F - 8 && ['dej', 'din'].includes(slot)) out.push(`Repas très maigre : 1 c. à s. d'huile d'olive (+90 kcal) ou un peu de fromage ou d'avocat t'aiderait à tenir jusqu'au repas suivant.`)
  if (items.length && d < -0.15) out.push(`Même avec de grosses portions, ce repas reste ${Math.round(-d * 100)} % sous la cible : ajoute un aliment (féculent, fruit, yaourt…).`)
  return out
}
