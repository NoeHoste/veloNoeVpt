// Mesures tirées de Strava, avec peu d'appels (les quotas Strava sont bas) :
// - course : meilleurs efforts (best_efforts) des sorties les plus rapides → VDOT ;
// - vélo : courbe de puissance (meilleures moyennes 5, 8, 20 min) des sorties à plus haute NP → FTP.
// Résultats gardés par activité dans `measures` : une activité n'est jamais téléchargée deux fois.
import { load, save } from './storage'
import { addDays, todayISO } from './dates'
import { sportOf } from './level'
import { vdotOf, vo2 } from './goals'
import { getActivity, getStreams, isConnected } from './strava'

const KEY = 'measures'
export const getMeasures = () => load(KEY, { runs: {}, rides: {} })
const recentOf = (acts, today) => { const from = addDays(today, -84); return acts.filter((a) => (a.start_local || '').slice(0, 10) >= from) }

// Meilleure puissance moyenne sur D secondes (pauses comptées à 0 W : prudent)
export function mmp(t, w, D) {
  if (!t?.length || !w?.length) return 0
  const E = [0]
  for (let i = 1; i < t.length; i++) { const dt = t[i] - t[i - 1]; E[i] = E[i - 1] + (dt <= 5 ? (w[i] || 0) * dt : 0) }
  let best = 0, j = 0
  for (let i = 1; i < t.length; i++) {
    while (t[i] - t[j + 1] >= D) j++
    const span = t[i] - t[j]
    if (span >= D * 0.98) best = Math.max(best, (E[i] - E[j]) / span)
  }
  return Math.round(best)
}

// Sorties à mesurer : les 5 courses les plus rapides (> 3 km) et les 4 sorties vélo à plus haute NP
export function toMeasure(activities, today = todayISO()) {
  const m = getMeasures(), rec = recentOf(activities, today)
  const runs = rec.filter((a) => sportOf(a) === 'run' && a.distance >= 3000 && a.moving_time > 0)
    .sort((a, b) => a.moving_time / a.distance - b.moving_time / b.distance).slice(0, 5)
  const rides = rec.filter((a) => sportOf(a) === 'bike' && a.device_watts && a.moving_time >= 1200 && (a.np || a.avg_watts))
    .sort((a, b) => (b.np || b.avg_watts) - (a.np || a.avg_watts)).slice(0, 4)
  return { runs: runs.filter((a) => !m.runs[a.id]), rides: rides.filter((a) => !m.rides[a.id]) }
}

export async function fillMeasures(activities, today = todayISO()) {
  if (!isConnected()) return getMeasures()
  const todo = toMeasure(activities, today)
  const m = getMeasures()
  try {
    for (const a of todo.runs) {
      const d = await getActivity(a.id)
      m.runs[a.id] = { date: a.start_local.slice(0, 10), race: d.workout_type === 1, efforts: (d.best_efforts || []).filter((e) => e.distance >= 3000).map((e) => ({ m: e.distance, s: e.moving_time || e.elapsed_time })) }
      save(KEY, m)
    }
    for (const a of todo.rides) {
      const st = await getStreams(a.id)
      const t = st.time?.data, w = st.watts?.data
      m.rides[a.id] = { date: a.start_local.slice(0, 10), p5: mmp(t, w, 300), p8: mmp(t, w, 480), p20: mmp(t, w, 1200) }
      save(KEY, m)
    }
  } catch { /* quota ou réseau : on garde ce qui est déjà mesuré */ }
  // ménage : rien au-delà de 6 mois
  const old = addDays(today, -182)
  for (const k of ['runs', 'rides']) for (const id in m[k]) if (m[k][id].date < old) delete m[k][id]
  save(KEY, m)
  return m
}

// FTP depuis la courbe de puissance : max(0,95 × meilleure moyenne 20 min, 0,9 × 8 min)
export function ftpFromCurve(m = getMeasures(), today = todayISO()) {
  const from = addDays(today, -84)
  const rs = Object.values(m.rides || {}).filter((r) => r.date >= from)
  const best = Math.max(0, ...rs.map((r) => Math.max(0.95 * (r.p20 || 0), 0.9 * (r.p8 || 0))))
  return best >= 80 ? Math.round(best / 5) * 5 : null
}

// Course : meilleur VDOT des meilleurs efforts ≥ 3 km (× 0,97 hors course officielle).
// 2e valeur dès 3 sorties : écarte un GPS qui a « coupé » un virage.
export function effortVdot(m = getMeasures(), today = todayISO()) {
  const from = addDays(today, -84)
  const per = Object.values(m.runs || {}).filter((r) => r.date >= from && r.efforts?.length)
    .map((r) => Math.max(...r.efforts.filter((e) => e.s > 0).map((e) => vdotOf(e.m / 1000, e.s))) * (r.race ? 1 : 0.97))
    .filter((v) => v > 20 && v < 85).sort((a, b) => b - a)
  if (!per.length) return null
  return Math.round(per[per.length >= 3 ? 1 : 0] * 10) / 10
}

// Course : relation FC / allure (Swain : %VO2R ≈ %FCR) sur les sorties plates avec FC.
// VO2max ≈ 3,5 + (VO2 à cette vitesse − 3,5) ÷ %FCR ; médiane des sorties.
export function hrVdot(activities, fcmax, rest = 60, today = todayISO()) {
  if (!fcmax) return null
  rest = +rest || 60
  const ests = recentOf(activities, today).filter((a) => sportOf(a) === 'run' && a.avg_hr && a.distance >= 3000 && a.moving_time > 0 && (a.elevation || 0) / (a.distance / 1000) < 10)
    .map((a) => {
      const f = (a.avg_hr - rest) / (fcmax - rest)
      if (f < 0.55 || f > 0.92) return null
      return 3.5 + (vo2(a.distance / (a.moving_time / 60)) - 3.5) / f
    }).filter((v) => v && v > 20 && v < 85).sort((a, b) => a - b)
  if (ests.length < 3) return null
  return Math.round(ests[Math.floor(ests.length / 2)] * 10) / 10
}

// Complète l'évaluation du niveau (evaluateLevels) avec les mesures
export function withMeasures(ev, activities, m = getMeasures(), settings = {}, today = todayISO()) {
  if (!ev) return ev
  const r = ev.levels?.run
  if (r) {
    const e = effortVdot(m, today), h = hrVdot(activities, ev.fcmaxRun || ev.fcmax || settings.fcmax, settings.restHr, today)
    if (e) r.vdotEff = e
    if (h) r.vdotHr = h
  }
  const c = ftpFromCurve(m, today)
  if (c) { ev.ftp = c; ev.ftpSrc = 'curve' } else if (ev.ftp) ev.ftpSrc = 'np'
  return ev
}
