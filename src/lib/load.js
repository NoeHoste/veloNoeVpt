// Charge d'entraînement et forme (H1) : charge de chaque activité sur une échelle « TSS »
// (1 h au seuil = 100), puis forme (CTL, 42 j), fatigue (ATL, 7 j) et fraîcheur (TSB = CTL − ATL).
import { addDays, todayISO, diffDays } from './dates'
import { sportOf } from './level'

const ld = (a) => a.start_local.slice(0, 10)
// TRIMP de Banister pour une fraction de FC de réserve r (0–1), par minute
const trimpK = (r, sex) => (sex === 'f' ? r * 0.86 * Math.exp(1.67 * r) : r * 0.64 * Math.exp(1.92 * r))
// Intensité supposée sans capteur ni FC
const GUESS = { bike: 0.7, run: 0.75, swim: 0.7, gym: 0.6, other: 0.55 }

export function actLoad(a, o = {}) {
  const min = (a.moving_time || a.elapsed_time || 0) / 60
  if (!min) return 0
  const sp = sportOf(a)
  // vélo avec capteur et FTP : TSS = h × IF² × 100
  if (sp === 'bike' && a.device_watts && (a.np || a.avg_watts) && +o.ftp > 0) {
    const IF = (a.np || a.avg_watts) / o.ftp
    return Math.round(min / 60 * IF * IF * 100)
  }
  // avec la FC : TRIMP ramené à 1 h au seuil du sport = 100
  const fcmax = +o.fcmax, rest = +o.restHr || 60
  if (a.avg_hr && fcmax > rest + 40 && sp !== 'swim') {
    const thr = sp === 'run' ? +o.fcsRun || fcmax * 0.92 : +o.fcs || fcmax * 0.88
    const r = Math.max(0, Math.min(1, (a.avg_hr - rest) / (fcmax - rest)))
    const rT = Math.max(0.5, Math.min(1, (thr - rest) / (fcmax - rest)))
    return Math.round(min * trimpK(r, o.sex) / (60 * trimpK(rT, o.sex)) * 100)
  }
  const IF = GUESS[sp] || 0.55
  return Math.round(min / 60 * IF * IF * 100)
}

// Forme sur 120 jours de charges quotidiennes (moyennes exponentielles)
export function fitness(activities, o = {}, today = todayISO()) {
  const from = addDays(today, -120)
  const daily = {}
  activities.forEach((a) => { const d = ld(a); if (d >= from && d <= today) daily[d] = (daily[d] || 0) + actLoad(a, o) })
  let ctl = 0, atl = 0
  const series = []
  const kC = 1 - Math.exp(-1 / 42), kA = 1 - Math.exp(-1 / 7)
  for (let i = 0, n = diffDays(from, today); i <= n; i++) {
    const d = addDays(from, i), l = daily[d] || 0
    ctl += (l - ctl) * kC; atl += (l - atl) * kA
    if (i > n - 42) series.push({ d, l, ctl: Math.round(ctl), atl: Math.round(atl), tsb: Math.round(ctl - atl) })
  }
  const week = Object.entries(daily).filter(([d]) => d > addDays(today, -7)).reduce((t, [, v]) => t + v, 0)
  const tsb = Math.round(ctl - atl)
  const state = tsb < -30 ? 'tired' : tsb < -10 ? 'loaded' : tsb <= 10 ? 'ok' : 'fresh'
  return { ctl: Math.round(ctl), atl: Math.round(atl), tsb, week: Math.round(week), state, series, has: Object.keys(daily).length > 0 }
}

export const FORM_STATE = {
  tired: ['Fatigue élevée', 'var(--bad)', 'Tu accumules plus que tu n\'absorbes : la prochaine séance dure passera en endurance.'],
  loaded: ['En charge', 'var(--warn)', 'Fatigue normale d\'un bloc de travail.'],
  ok: ['Équilibré', 'var(--ok)', 'Charge et récupération en équilibre.'],
  fresh: ['Frais', 'var(--accent)', 'Bien reposé : idéal avant une épreuve ou un test.']
}
