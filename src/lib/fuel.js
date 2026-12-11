// Ravito par séance pour le plan 12 semaines : glucides du plan, produits et bidons de 550 ml
import { load, save } from './storage'
import { buildFuel } from './fuelCore'
export { fmtClock, itemsLabel, packLabel } from './fuelCore'

export const DEFAULT_FUEL = {
  isoMax: 90,   // g max d'iso dans un bidon de 550 ml
  nBottles: 2,  // bidons de 550 ml sur le vélo
  every: 45,
  firstAt: 30
}
export const getFuelPrefs = () => ({ ...DEFAULT_FUEL, ...load('fuel', {}) })
export const setFuelPrefs = (p) => save('fuel', p)

const BIKE = ['test', 'tempo', 'seuil', 'vo2', 'endu', 'souple', 'longue', 'recup', 'libre']

export function fuelPlan(day, prefs = getFuelPrefs()) {
  if (!day || !BIKE.includes(day.type) || !day.min) return null
  // Glucides visés = total indiqué par le plan pour la séance
  const m = /\((\d+)\s*g\)/.exec(day.carbs || '')
  const carbs = m ? +m[1] : 0
  let pre = null
  if ((day.keys || []).includes('testA')) pre = { t: 0, note: 'au départ, 15 min avant le test' }
  else if (day.type === 'vo2') pre = { t: 15, note: '10 min avant la 1re répétition' }
  else if (['tempo', 'seuil'].includes(day.type)) pre = { t: 10, note: '10 min avant le 1er bloc' }
  const rate = day.date >= '2027-03-01' ? 650 : 500 // hiver 400–600 ml/h, dès mars 600–750
  return buildFuel({
    min: day.min, carbs, rate, pre,
    bottles: Array(prefs.nBottles).fill(550),
    isoMax: prefs.isoMax, every: prefs.every, firstAt: prefs.firstAt,
    refillIso: true // au-delà des bidons : sachets d'iso, à remplir à une pause
  })
}
