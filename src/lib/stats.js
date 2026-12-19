import { hrZones, zonesOf, powerZonesFor, zoneIndex, SPORT_IDS } from '../data/sports'
import { todayISO, addDays, mondayOf, diffDays } from './dates'
import { sportOf } from './level'
import { fitness } from './load'
export { todayISO, addDays, diffDays, mondayOf, dayLabel, dayLong, monthLabel, ddmm, weekday } from './dates'
export { sportOf }

export const isBike = (a) => /Ride$/.test(a.sport_type)
export const isRun = (a) => /Run$/.test(a.sport_type)
export const isCountedRide = (a, excluded = []) => isBike(a) && !excluded.includes(a.id)
export const localDate = (a) => a.start_local.slice(0, 10)

export const km = (m) => (m || 0) / 1000
export const fmtKm = (v, d = 1) => (+v || 0).toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })
export const fmtDur = (s) => {
  if (!s) return '—'
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60)
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`
}
export const fmtH = (h) => fmtDur(h * 3600)
export const fmtSpeed = (ms) => (ms ? (ms * 3.6).toFixed(1).replace('.', ',') + ' km/h' : '—')

// Temps par zone (secondes) : histogramme FC si dispo, sinon FC moyenne
export function activityZones(a, hist, zones) {
  const out = [0, 0, 0, 0, 0]
  if (hist && Object.keys(hist).length) {
    for (const [b, s] of Object.entries(hist)) out[zoneIndex(+b, zones)] += s
    return { secs: out, exact: true }
  }
  if (a.avg_hr) { out[zoneIndex(a.avg_hr, zones)] += a.moving_time || 0; return { secs: out, exact: false } }
  return null
}

const emptyBy = () => Object.fromEntries(SPORT_IDS.map((s) => [s, { n: 0, km: 0, m: 0, min: 0 }]))

export function computeStats({ activities, excluded = [], hists = {}, fcs, fcsRun, ftp, power, plan, fcmax, restHr, sex }) {
  const zones = hrZones(fcs, fcsRun) // zones vélo, zones course dans zones.run
  // Zones de puissance (vélo), seulement si l'utilisateur s'entraîne aux watts
  const pzones = power ? powerZonesFor(ftp) : null
  const today = todayISO()
  const acts = activities.filter((a) => !excluded.includes(a.id))
  const actsByDay = {}
  acts.forEach((a) => (actsByDay[localDate(a)] ||= []).push(a))

  // Statut de chaque séance prévue
  const used = new Set()
  const sessions = plan.sessions.map((s) => {
    const match = (actsByDay[s.date] || []).filter((a) => sportOf(a) === s.sport && !used.has(a.id))
    match.forEach((a) => used.add(a.id))
    const actualMin = match.reduce((t, a) => t + (a.moving_time || a.elapsed_time || 0) / 60, 0)
    const actualKm = match.reduce((t, a) => t + km(a.distance), 0)
    const did = match.length > 0
    const full = s.sport === 'gym' ? did : actualMin >= s.min * 0.8
    let status = 'upcoming'
    if (s.date === today) status = did && full ? 'done' : did ? 'partial' : 'today'
    else if (s.date < today) status = !did ? 'missed' : full ? 'done' : 'partial'
    return { ...s, acts: match, actualMin, actualKm, status }
  })
  // I2 : séance manquée mais faite la veille ou le lendemain (±2 j pour la sortie longue) par une
  // activité hors plan du même sport d'au moins 60 % de la durée prévue
  sessions.forEach((s, i) => {
    if (s.status !== 'missed' || s.sport === 'gym') return
    const span = s.long ? 2 : 1
    const cand = acts.filter((a) => !used.has(a.id) && sportOf(a) === s.sport && Math.abs(diffDays(s.date, localDate(a))) <= span && (a.moving_time || 0) / 60 >= s.min * 0.6)
      .filter((a) => !plan.sessions.some((x) => x.date === localDate(a) && x.sport === s.sport))
      .sort((a, b) => Math.abs(diffDays(s.date, localDate(a))) - Math.abs(diffDays(s.date, localDate(b))))
    const a = cand[0]
    if (!a) return
    used.add(a.id)
    const actualMin = (a.moving_time || 0) / 60
    sessions[i] = { ...s, acts: [a], actualMin, actualKm: km(a.distance), status: actualMin >= s.min * 0.8 ? 'done' : 'partial', doneOn: localDate(a) }
  })
  const extras = acts.filter((a) => !used.has(a.id) && localDate(a) >= plan.start && localDate(a) <= plan.end)
  // pour le calendrier : toutes les activités hors plan, même avant le début ou après la fin du plan
  const offPlan = acts.filter((a) => !used.has(a.id))

  const weeks = plan.weeks.map((w) => {
    const ws = sessions.filter((s) => s.week === w.n)
    const by = emptyBy(), done = emptyBy()
    ws.forEach((s) => {
      const b = by[s.sport]; b.n++; b.km += s.km || 0; b.m += s.m || 0; b.min += s.min
      if (s.status === 'done' || s.status === 'partial') { const d = done[s.sport]; d.n++; d.km += s.actualKm; d.min += s.actualMin }
    })
    return {
      ...w, sessions: ws, by, done,
      totalMin: ws.reduce((t, s) => t + s.min, 0),
      totalKm: ws.reduce((t, s) => t + (s.km || 0), 0),
      doneCount: ws.filter((s) => s.status === 'done').length,
      current: today >= w.start && today <= w.end,
      past: w.end < today
    }
  })

  const curWeek = weeks.find((w) => w.current) || null
  const started = !!plan.start && today >= plan.start
  const finished = !!plan.end && today > plan.end

  // Répartition des zones sur le plan (vélo + course)
  const zoneSum = (list) => {
    const secs = [0, 0, 0, 0, 0]
    list.forEach((a) => { const z = activityZones(a, hists[a.id], zonesOf(zones, sportOf(a))); z && z.secs.forEach((s, i) => (secs[i] += s)) })
    const total = secs.reduce((s, v) => s + v, 0)
    return { secs, total, share: secs.map((s) => (total ? s / total : 0)) }
  }
  const planActs = acts.filter((a) => ['bike', 'run'].includes(sportOf(a)) && localDate(a) >= plan.start && localDate(a) <= plan.end)

  // 12 dernières semaines (toutes activités d'endurance)
  const history = Array.from({ length: 12 }, (_, i) => {
    const m = addDays(mondayOf(today), -7 * (11 - i)), e = addDays(m, 6)
    const wr = acts.filter((a) => localDate(a) >= m && localDate(a) <= e && sportOf(a) !== 'other')
    return { monday: m, hours: wr.reduce((s, a) => s + (a.moving_time || 0), 0) / 3600, km: wr.reduce((s, a) => s + km(a.distance), 0) }
  })

  return {
    zones, pzones, today, sessions, extras, offPlan, weeks, curWeek, started, finished,
    dayIndex: plan.start ? diffDays(plan.start, today) + 1 : 0,
    planZones: zoneSum(planActs), history,
    sessionsDone: sessions.filter((s) => s.status === 'done').length,
    sessionsPast: sessions.filter((s) => s.date < today).length,
    connected: activities.length > 0,
    form: fitness(acts, { fcs, fcsRun, ftp, fcmax, restHr, sex }, today)
  }
}
