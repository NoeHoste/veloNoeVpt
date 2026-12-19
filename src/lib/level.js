// Évaluation du niveau par sport à partir de l'historique Strava (12 dernières semaines)
import { addDays, todayISO } from './dates'

export const sportOf = (a) => {
  const t = a.sport_type || ''
  if (/Ride$/.test(t)) return 'bike'
  if (/Run$/.test(t)) return 'run'
  if (/Swim/.test(t)) return 'swim'
  if (['WeightTraining', 'Workout', 'Crossfit', 'HighIntensityIntervalTraining'].includes(t)) return 'gym'
  return 'other'
}

const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export function evaluateLevels(activities, today = todayISO()) {
  const from = addDays(today, -84)
  const recent = activities.filter((a) => a.start_local.slice(0, 10) >= from)
  const out = {}
  for (const sport of ['bike', 'run', 'swim', 'gym']) {
    const acts = recent.filter((a) => sportOf(a) === sport)
    if (!acts.length) continue
    const weeks = 12
    const secs = acts.reduce((s, a) => s + (a.moving_time || 0), 0)
    const dist = acts.reduce((s, a) => s + (a.distance || 0), 0)
    const weeklyMin = Math.round(secs / 60 / weeks)
    const perWeek = Math.round((acts.length / weeks) * 10) / 10
    const longest = Math.round(Math.max(...acts.map((a) => a.moving_time || 0)) / 60)
    // plus longue sortie des 30 derniers jours : repère pour ne pas allonger d'un coup (risque de blessure)
    const last30 = acts.filter((a) => a.start_local.slice(0, 10) >= addDays(today, -30))
    const longest30 = last30.length ? Math.round(Math.max(...last30.map((a) => a.moving_time || 0)) / 60) : 0
    const r = { sessions: acts.length, perWeek, weeklyMin, longest, longest30, weeklyKm: Math.round(dist / 1000 / weeks * 10) / 10 }
    let n = 2
    if (sport === 'bike') {
      const outdoor = acts.filter((a) => !a.trainer && a.moving_time >= 2400 && a.distance > 0)
      const speed = median(outdoor.map((a) => (a.distance / a.moving_time) * 3.6))
      const h = secs / 3600 / weeks
      n = h < 2 ? 1 : h < 4 ? 2 : h < 7 ? 3 : 4
      if (speed >= 30) n++
      else if (speed && speed < 22) n--
      Object.assign(r, { speed: speed ? Math.round(speed * 10) / 10 : null })
    } else if (sport === 'run') {
      const runs = acts.filter((a) => a.distance > 2000 && a.moving_time > 0)
      const pace = median(runs.map((a) => a.moving_time / (a.distance / 1000)))
      const k = dist / 1000 / weeks
      n = k < 10 ? 1 : k < 25 ? 2 : k < 45 ? 3 : 4
      if (pace && pace < 285) n++
      else if (pace > 390) n--
      Object.assign(r, { pace: pace ? Math.round(pace) : null })
    } else if (sport === 'swim') {
      const swims = acts.filter((a) => a.distance > 300 && a.moving_time > 0)
      const pace = median(swims.map((a) => a.moving_time / (a.distance / 100)))
      const m = dist / weeks
      n = m < 1500 ? 1 : m < 4000 ? 2 : m < 8000 ? 3 : 4
      if (pace && pace < 105) n++
      else if (pace > 150) n--
      Object.assign(r, { swimPace: pace ? Math.round(pace) : null })
    } else {
      n = perWeek < 1 ? 1 : perWeek < 2.5 ? 2 : perWeek < 4 ? 3 : 4
    }
    out[sport] = { ...r, n: clamp(n, 1, 4), source: 'strava' }
  }
  // FC max observée par sport → FC au seuil par sport. À vélo, la FC max et la FC au seuil sont
  // en général 5 à 10 bpm plus basses qu'en course (moins de masse musculaire engagée).
  const maxOf = (sp) => {
    const hrs = recent.filter((a) => sportOf(a) === sp && a.max_hr).map((a) => a.max_hr).sort((a, b) => b - a)
    return hrs.length >= 3 ? Math.round(hrs[1]) : null // 2e valeur : écarte un pic aberrant
  }
  const mb = maxOf('bike'), mr = maxOf('run')
  const fcmax = mb || mr ? Math.max(mb || 0, mr || 0) : null
  const fcs = fcmax ? Math.round(0.91 * (mb || fcmax - 5)) : null
  const fcsRun = fcmax ? Math.round(0.92 * (mr || fcmax + 5)) : null
  const pw = estimateFtp(recent)
  return { levels: out, fcmax, fcs, fcsRun, fcmaxBike: mb, fcmaxRun: mr, count: recent.length, ftp: pw.ftp, powerRides: pw.rides }
}

// Estimation de la FTP à partir de la puissance normalisée des sorties avec capteur
// (12 dernières semaines). Une sortie ne tient sa FTP que ~1 h : plus elle est longue,
// plus sa puissance normalisée est en dessous de la FTP. On garde la meilleure estimation.
export function estimateFtp(recent) {
  const rides = recent.filter((a) => sportOf(a) === 'bike' && a.device_watts && (a.np || a.avg_watts) && a.moving_time >= 1200)
  if (rides.length < 2) return { ftp: null, rides: rides.length }
  const f = (min) => (min <= 30 ? 0.95 : min <= 70 ? 1 : min <= 150 ? 1.1 : 1.2)
  const est = rides.map((a) => (a.np || a.avg_watts) * f(a.moving_time / 60)).sort((x, y) => y - x)
  return { ftp: Math.round(est[Math.min(1, est.length - 1)] / 5) * 5, rides: rides.length } // 2e valeur : écarte un capteur mal calibré
}

export const fmtPace = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '—')
