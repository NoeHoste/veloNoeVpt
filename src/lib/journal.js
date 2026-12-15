// Journal des repas : ce qui a été mangé, jour par jour, déduit de l'objectif calorique du jour
import { load, save } from './storage'
import { addDays } from './stats'
import { deletePhoto } from './photos'

const KEY = 'nutri.log'
const KEEP_DAYS = 180

export const getLog = () => load(KEY, {})
export const dayLog = (date, log = getLog()) => log[date] || []

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const r1 = (v) => Math.round(v * 10) / 10

// entry : { slot, name, detail?, foodId?, photo? (id IndexedDB), ai?, kcal, P, C, F }
export function addEntry(date, entry) {
  const log = getLog()
  const e = { id: uid(), t: Date.now(), ...entry, kcal: Math.round(entry.kcal), P: r1(entry.P), C: r1(entry.C), F: r1(entry.F) }
  log[date] = [...(log[date] || []), e]
  // On ne garde que les 6 derniers mois
  const limit = addDays(date, -KEEP_DAYS)
  for (const d of Object.keys(log)) if (d < limit) { log[d].forEach((x) => x.photo && deletePhoto(x.photo)); delete log[d] }
  save(KEY, log)
  return log
}

export function removeEntry(date, id) {
  const log = getLog()
  const gone = (log[date] || []).find((e) => e.id === id)
  if (gone?.photo) deletePhoto(gone.photo)
  log[date] = (log[date] || []).filter((e) => e.id !== id)
  if (!log[date].length) delete log[date]
  save(KEY, log)
  return log
}

export const totals = (entries) => entries.reduce((s, e) => ({ kcal: s.kcal + e.kcal, P: s.P + e.P, C: s.C + e.C, F: s.F + e.F }), { kcal: 0, P: 0, C: 0, F: 0 })

// Derniers aliments/plats enregistrés (pour les rajouter en un tap)
export function recentEntries(log = getLog(), max = 8) {
  const all = Object.keys(log).sort().reverse().flatMap((d) => [...log[d]].reverse())
  const seen = new Set(), out = []
  for (const e of all) {
    const k = `${e.name}|${Math.round(e.kcal)}`
    if (seen.has(k)) continue
    seen.add(k); out.push(e)
    if (out.length >= max) break
  }
  return out
}
