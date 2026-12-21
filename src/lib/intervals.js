// Intervals.icu : données de récupération (sommeil, VFC, FC au repos…) venues de la montre (COROS, Garmin…)
// La clé API reste uniquement dans ce navigateur (comme la clé IA et les jetons Strava).
// API : GET /api/v1/athlete/0/wellness?oldest&newest, Basic auth « API_KEY » + clé ; athlète 0 = celui de la clé.
import { load, save, remove } from './storage'
import { addDays, todayISO } from './dates'

const API = 'https://intervals.icu/api/v1'
const DAYS = 60 // historique gardé (moyennes sur 7 et 30 jours)
const FRESH = 30 * 60_000 // pas plus d'un appel toutes les 30 min

export const getIcuKey = () => load('intervals.key', '')
export const setIcuKey = (k) => {
  if (k) save('intervals.key', k.trim())
  else { remove('intervals.key'); remove('wellness'); remove('wellness.at') }
}
export const getWellness = () => load('wellness', {})
export const wellnessAt = () => load('wellness.at', null)

// Un enregistrement Intervals → format court de l'app (null si rien d'utile)
const num = (v) => (v == null || v === '' || +v <= 0 ? undefined : +v)
function slimWellness(w) {
  const r = {
    sleep: w.sleepSecs ? Math.round(w.sleepSecs / 60) : undefined, // minutes
    sleepScore: num(w.sleepScore), sleepQuality: num(w.sleepQuality),
    hrv: num(w.hrv), rhr: num(w.restingHR), sleepHr: num(w.avgSleepingHR),
    readiness: num(w.readiness), vo2max: num(w.vo2max), weight: num(w.weight), steps: num(w.steps)
  }
  Object.keys(r).forEach((k) => r[k] === undefined && delete r[k])
  return Object.keys(r).length ? r : null
}

// Récupère les 60 derniers jours. force : ignore le délai de 30 min.
export async function syncWellness(force = false) {
  const key = getIcuKey()
  if (!key || !navigator.onLine) return null
  if (!force && Date.now() - (wellnessAt() || 0) < FRESH) return getWellness()
  const t = todayISO()
  let res
  try {
    res = await fetch(`${API}/athlete/0/wellness?oldest=${addDays(t, -DAYS)}&newest=${t}`, { headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key) } })
  } catch { throw new Error('Intervals.icu injoignable : vérifie ta connexion.') }
  if (res.status === 401 || res.status === 403) throw new Error('Intervals.icu a refusé la clé : vérifie-la dans le tableau de bord.')
  if (res.status === 429) throw new Error('Limite de requêtes Intervals.icu atteinte : réessaie plus tard.')
  if (!res.ok) throw new Error(`Intervals.icu : erreur ${res.status}.`)
  const list = await res.json()
  const map = {}
  for (const w of list || []) { const r = w?.id && slimWellness(w); if (r) map[w.id] = r }
  save('wellness', map); save('wellness.at', Date.now())
  return map
}

// ---------- Analyse ----------
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null)
const sd = (a) => { const m = mean(a); return a.length > 2 ? Math.sqrt(mean(a.map((x) => (x - m) ** 2))) : null }
// valeurs d'un champ sur les n jours AVANT `date`
const before = (map, date, k, n) => Array.from({ length: n }, (_, i) => map[addDays(date, -1 - i)]?.[k]).filter((v) => v != null)

// Récupération du jour : valeurs de la nuit, comparées à tes habitudes, et verdict.
// VFC basse = sous la moyenne des 7 derniers jours de plus de max(0,75 écart-type sur 30 j, 7 %) ;
// FC au repos haute = +5 bpm ou plus sur la moyenne de 7 jours ; nuit courte < 6 h (ou score de sommeil < 60).
// 0 signal → bonne récup, 1 → moyenne, 2 ou plus → fatigue.
export function recovery(map, date = todayISO()) {
  const day = map[date]
  const last = Object.keys(map).filter((d) => d <= date).sort().pop()
  if (!day) return { none: true, last }
  const hrv7 = before(map, date, 'hrv', 7), rhr7 = before(map, date, 'rhr', 7), sleep7 = before(map, date, 'sleep', 7)
  const hrvBase = hrv7.length >= 3 ? mean(hrv7) : null, rhrBase = rhr7.length >= 3 ? mean(rhr7) : null
  const hrvSd = sd(before(map, date, 'hrv', 30))
  const signals = []
  if (day.hrv && hrvBase && day.hrv < hrvBase - Math.max((hrvSd || 0) * 0.75, hrvBase * 0.07)) signals.push('hrv')
  if (day.rhr && rhrBase && day.rhr >= rhrBase + 5) signals.push('rhr')
  if ((day.sleep && day.sleep < 360) || (day.sleepScore && day.sleepScore < 60)) signals.push('sleep')
  const hasSignal = day.hrv || day.rhr || day.sleep
  const state = !hasSignal ? null : signals.length >= 2 ? 'low' : signals.length ? 'mid' : 'good'
  return {
    ...day, state, signals,
    hrvBase: hrvBase && Math.round(hrvBase), rhrBase: rhrBase && Math.round(rhrBase), sleepBase: sleep7.length >= 3 ? Math.round(mean(sleep7)) : null
  }
}

export const RECOVERY_STATE = {
  good: ['Bien récupéré', 'var(--ok)'],
  mid: ['Récup moyenne', 'var(--warn)'],
  low: ['Fatigue', 'var(--bad)']
}

// Conseil selon le verdict et la séance du jour (hard = séance dure ou longue)
export function recoveryAdvice(r, sessions = []) {
  if (!r?.state) return null
  const hard = sessions.some((s) => s.hard || s.long || s.type === 'race' || s.type === 'test')
  const why = { hrv: 'VFC sous ta moyenne', rhr: 'FC au repos plus haute que d\'habitude', sleep: 'nuit courte' }
  const list = r.signals.map((k) => why[k]).join(', ')
  if (r.state === 'good') return hard ? 'Tes signaux sont bons : fais la séance prévue.' : 'Tes signaux sont bons.'
  if (r.state === 'mid') return `${list[0].toUpperCase() + list.slice(1)} : fais la séance${hard ? ', mais garde de la marge si les sensations ne suivent pas' : ' prévue tranquillement'}.`
  return `${list[0].toUpperCase() + list.slice(1)} : ${hard ? 'allège la séance dure du jour ou passe-la en endurance facile' : 'reste facile aujourd\'hui et soigne ta nuit'}.`
}

// Série des `n` derniers jours pour un champ (null si absent), pour les mini-graphiques
export const series = (map, k, n = 14, date = todayISO()) => Array.from({ length: n }, (_, i) => map[addDays(date, i - n + 1)]?.[k] ?? null)
