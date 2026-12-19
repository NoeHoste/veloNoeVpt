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
