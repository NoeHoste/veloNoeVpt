// Réglages du plan choisis à l'onboarding (sports, jours, muscu, objectif, ravito, nutrition)
import { load, save } from './storage'
import { FUEL_PRESETS } from '../data/sports'
import { migrateGoals } from './goals'

export const DEFAULT_SETUP = {
  done: false,
  sports: [],
  days: { bike: [], run: [], swim: [], gym: [] },
  gym: { split: 'ppl', legs: 'yes', min: 60 },
  goal: { type: 'progress', weeks: 12, eventDate: '', eventSport: '', eventName: '' }, // durée du plan (weeks) ; l'ancien objectif global n'est plus lu que pour la migration
  goals: {}, // objectif par sport : { run: {type, km, time, date, name}, bike: {...}, swim: {...}, gym: {type} } (lib/goals.js)
  start: '',
  levels: {},
  fuel: {
    items: Object.fromEntries(FUEL_PRESETS.map((p) => [p.id, { on: ['iso', 'gel30', 'bar20'].includes(p.id), g: p.g }])),
    bottles: { max: 2, owned: [{ ml: 550, n: 2 }] }, // bidons qu'on a chez soi + nombre max emporté par sortie
    flasks: { max: 0, owned: [] }
  },
  nutrition: false
}

export const getSetup = () => {
  const s = load('setup', null)
  if (!s) return { ...DEFAULT_SETUP }
  return { ...DEFAULT_SETUP, ...s, goals: migrateGoals(s), days: { ...DEFAULT_SETUP.days, ...s.days }, gym: { ...DEFAULT_SETUP.gym, ...s.gym }, goal: { ...DEFAULT_SETUP.goal, ...s.goal }, fuel: { ...DEFAULT_SETUP.fuel, ...s.fuel, items: { ...DEFAULT_SETUP.fuel.items, ...s.fuel?.items } } }
}
export const saveSetup = (s) => save('setup', s)

// Bidons : { max (emportés par sortie), owned [{ml, n}] (ce qu'on a chez soi) }.
// Lit aussi les anciens formats { n, sizes } et { n, ml }.
export function bottleCfg(cfg) {
  if (!cfg) return { max: 0, owned: [] }
  if (cfg.owned) return { max: +cfg.max || 0, owned: cfg.owned.filter((o) => +o.ml > 0 && +o.n > 0).map((o) => ({ ml: +o.ml, n: +o.n })) }
  const n = +cfg.n || 0
  const sizes = (cfg.sizes || Array(n).fill(+cfg.ml || 500)).slice(0, n)
  const owned = []
  sizes.forEach((ml) => { const o = owned.find((x) => x.ml === ml); o ? o.n++ : owned.push({ ml, n: 1 }) })
  return { max: n, owned }
}
// Tous les bidons possédés, un par élément (ml), du plus grand au plus petit
export const ownedBottles = (cfg) => bottleCfg(cfg).owned.flatMap((o) => Array(o.n).fill(o.ml)).sort((a, b) => b - a)
export const bottlesLabel = (cfg) => bottleCfg(cfg).owned.map((o) => `${o.n} × ${o.ml} ml`).join(' + ')

// Produits de ravito actifs : [{id, name, kind, g}]
export function fuelProducts(setup) {
  const items = setup.fuel?.items || {}
  return FUEL_PRESETS.filter((p) => items[p.id]?.on).map((p) => ({ ...p, g: p.kind === 'salt' ? 0 : +items[p.id].g || p.g, ...(p.caf ? { mg: +items[p.id].mg || p.mg } : {}), ...(p.na ? { na: +items[p.id].na || p.na } : {}) }))
}

// ---------- Jours disponibles ----------
// setup.avail : jours où l'on PEUT s'entraîner (1 = lundi … 7 = dimanche) ; setup.freq : séances par semaine par sport.
// setup.availWeeks[lundi] : jours dispo d'une semaine précise (« Mes dispos cette semaine »).
// setup.days (jours par sport) reste la sortie utilisée par le générateur : elle est recalculée par spreadDays.
export const availOf = (s) => (s.avail?.length ? s.avail : [...new Set(Object.values(s.days || {}).flat())].sort())
export const freqOf = (s, sp) => s.freq?.[sp] ?? (s.days?.[sp] || []).length

// Répartit les séances de chaque sport dans les jours dispo : sports d'endurance d'abord (le plus de séances
// en premier), une 1re séance le week-end si possible (sortie longue), puis les jours les moins chargés,
// en évitant deux jours de suite du même sport ; au plus 2 sports par jour (3 si vraiment nécessaire).
export function spreadDays(sports, avail, freq) {
  const days = { bike: [], run: [], swim: [], gym: [] }
  if (!avail.length) return days
  const load = {}, order = [...sports].sort((a, b) => (a === 'gym') - (b === 'gym') || (freq[b] || 0) - (freq[a] || 0))
  const total = sports.reduce((t, sp) => t + Math.min(freq[sp] || 0, avail.length), 0)
  const perDay = Math.max(2, Math.ceil(total / avail.length))
  order.forEach((sp) => {
    const n = Math.min(freq[sp] || 0, avail.length)
    for (let k = 0; k < n; k++) {
      let best = null, bp = Infinity
      avail.forEach((d) => {
        if (days[sp].includes(d) || (load[d] || 0) >= perDay) return
        const near = days[sp].filter((x) => Math.abs(x - d) === 1 || Math.abs(x - d) === 6).length
        // écart avec les jours déjà pris par ce sport : on étale dans la semaine
        const gap = days[sp].length ? Math.min(...days[sp].map((x) => Math.min(Math.abs(x - d), 7 - Math.abs(x - d)))) : 3
        let p = (load[d] || 0) * 4 + near * 3 - gap
        if (k === 0 && sp !== 'gym' && d >= 6) p -= 3
        if (p < bp) { bp = p; best = d }
      })
      if (best == null) break
      days[sp].push(best); load[best] = (load[best] || 0) + 1
    }
    days[sp].sort()
  })
  return days
}

// Jours par sport pour la semaine qui commence le lundi `monday` (dispos propres à cette semaine, sinon réglage habituel)
export function weekDays(s, monday) {
  const w = monday && s.availWeeks?.[monday]
  if (!w) return s.days
  const freq = Object.fromEntries(s.sports.map((sp) => [sp, freqOf(s, sp)]))
  return spreadDays(s.sports, w, freq)
}
