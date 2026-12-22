// Réglages du plan choisis à l'onboarding (sports, jours, muscu, objectif, ravito, nutrition)
import { load, save } from './storage'
import { FUEL_PRESETS } from '../data/sports'
import { migrateGoals, triOf } from './goals'
import { DEFAULT_TRI, triOn, triFormat, triLayout, layoutDays } from './tri'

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
  vary: true, // jours qui changent d'une semaine à l'autre (lib/rotate.js)
  nutrition: false
}

export const getSetup = () => {
  let s = load('setup', null)
  if (!s) return { ...DEFAULT_SETUP }
  // ancien raccourci triathlon → mode triathlon
  const old = !s.tri && triOf(s)
  if (old) s = { ...s, tri: { ...DEFAULT_TRI, format: old.id, date: s.goals.run.date || '', elev: s.goals.bike.elev || '', freqTouched: true } }
  // jours par sport toujours recalculés depuis les dispos (la répartition peut avoir changé depuis l'enregistrement)
  const days = s.avail?.length && s.freq ? planDays(s, s.avail, s.freq, s.pref) : { ...DEFAULT_SETUP.days, ...s.days }
  return { ...DEFAULT_SETUP, ...s, goals: migrateGoals(s), days, gym: { ...DEFAULT_SETUP.gym, ...s.gym }, goal: { ...DEFAULT_SETUP.goal, ...s.goal }, fuel: { ...DEFAULT_SETUP.fuel, ...s.fuel, items: { ...DEFAULT_SETUP.fuel.items, ...s.fuel?.items } } }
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
// Gels et barres : dose fixe, celle de leur nom (une ancienne valeur saisie est ignorée) ; seule l'iso se règle
export function fuelProducts(setup) {
  const items = setup.fuel?.items || {}
  return FUEL_PRESETS.filter((p) => items[p.id]?.on).map((p) => ({ ...p, g: p.kind === 'drink' ? +items[p.id].g || p.g : p.g, ...(p.caf ? { mg: +items[p.id].mg || p.mg } : {}), ...(p.na ? { na: +items[p.id].na || p.na } : {}) }))
}

// ---------- Jours disponibles ----------
// setup.avail : jours où l'on PEUT s'entraîner (1 = lundi … 7 = dimanche) ; setup.freq : séances par semaine par sport.
// setup.availWeeks[lundi] : jours dispo d'une semaine précise (« Mes dispos cette semaine »).
// setup.pref[sport] : jours préférés (facultatif) pour un sport, posés en premier s'ils sont dispo.
// setup.days (jours par sport) reste la sortie utilisée par le générateur : elle est recalculée par spreadDays.
export const availOf = (s) => (s.avail?.length ? s.avail : [...new Set(Object.values(s.days || {}).flat())].sort())
export const freqOf = (s, sp) => s.freq?.[sp] ?? (s.days?.[sp] || []).length

// Répartit les séances de chaque sport dans les jours dispo, en deux passes :
// 1) les jours préférés de chaque sport (pref[sport], seulement parmi les dispo) sont posés d'abord ;
// 2) les autres séances vont en priorité sur les jours encore vides, puis les moins chargés, en étalant
//    chaque sport dans la semaine (éviter deux jours de suite) ; une 1re séance d'endurance le week-end
//    si possible (sortie longue) ; au plus 2 sports par jour (3 si vraiment nécessaire).
export const prefOf = (s, sp, avail = availOf(s)) => (s.pref?.[sp] || []).filter((d) => avail.includes(d))
// `rnd` : petit bruit pour proposer d'autres répartitions valables (rotation des jours, lib/rotate.js).
export function spreadDays(sports, avail, freq, pref = {}, rnd = null) {
  const days = { bike: [], run: [], swim: [], gym: [] }
  if (!avail.length) return days
  const load = {}
  const order = [...sports].sort((a, b) => (a === 'gym') - (b === 'gym') || (freq[b] || 0) - (freq[a] || 0))
  const total = sports.reduce((t, sp) => t + Math.min(freq[sp] || 0, avail.length), 0)
  const perDay = Math.max(2, Math.ceil(total / avail.length))
  const nOf = (sp) => Math.min(freq[sp] || 0, avail.length)
  const pick = (sp, cands) => {
    let best = null, bp = Infinity
    cands.forEach((d) => {
      if (days[sp].includes(d)) return
      const near = days[sp].filter((x) => Math.abs(x - d) === 1 || Math.abs(x - d) === 6).length
      // écart avec les jours déjà pris par ce sport : on étale dans la semaine
      const gap = days[sp].length ? Math.min(...days[sp].map((x) => Math.min(Math.abs(x - d), 7 - Math.abs(x - d)))) : 3
      // un jour vide passe avant tout le reste
      let p = (load[d] || 0) * 6 + near * 2 - gap
      if (!days[sp].length && sp !== 'gym' && d >= 6) p -= 3
      if (rnd) p += rnd() * 4
      if (p < bp) { bp = p; best = d }
    })
    if (best != null) { days[sp].push(best); load[best] = (load[best] || 0) + 1 }
    return best
  }
  // 1) jours préférés (s'il y en a plus que de séances, on en garde des bien répartis)
  order.forEach((sp) => {
    const want = (pref[sp] || []).filter((d) => avail.includes(d))
    for (let k = 0; k < Math.min(nOf(sp), want.length); k++) pick(sp, want)
  })
  // 2) le reste
  order.forEach((sp) => {
    while (days[sp].length < nOf(sp)) {
      const free = avail.filter((d) => (load[d] || 0) < perDay && !days[sp].includes(d))
      if (pick(sp, free.length ? free : avail) == null) break
    }
    days[sp].sort()
  })
  return days
}

// Jours par sport : en triathlon, toute la semaine est placée d'un bloc (enchaînements compris)
export const planDays = (s, avail, freq, pref = {}) => (triOn(s) ? layoutDays(triLayout({ avail, freq, pref, format: triFormat(s).id, gym: s.sports.includes('gym') ? freq.gym || 0 : 0 })) : spreadDays(s.sports || [], avail, freq, pref))
// Triathlon : séances de la semaine qui commence le lundi `monday` → [{sport, role, day, brick}]
export const weekAvail = (s, monday) => (monday && s.availWeeks?.[monday]) || availOf(s)
// turn : place dans la rotation des semaines types (0 = celle d'habitude). Une semaine aux dispos
// particulières garde autant que possible la semaine type prévue.
export const triSlots = (s, monday, turn = 0) => {
  const o = { avail: availOf(s), freq: Object.fromEntries(s.sports.map((sp) => [sp, freqOf(s, sp)])), pref: s.pref || {}, format: triFormat(s).id, gym: s.sports.includes('gym') ? freqOf(s, 'gym') : 0, turn }
  const own = monday && s.availWeeks?.[monday]
  return triLayout(own ? { ...o, avail: own, turn: 0, like: turn ? triLayout(o) : null } : o)
}

// Hors triathlon, sans rotation des jours : jours par sport de la semaine qui commence le lundi `monday`
// (dispos propres à cette semaine, sinon réglage habituel)
export function weekDays(s, monday) {
  const w = monday && s.availWeeks?.[monday]
  if (!w) return s.days
  const freq = Object.fromEntries(s.sports.map((sp) => [sp, freqOf(s, sp)]))
  return spreadDays(s.sports, w, freq, s.pref)
}
