import { DAYS, WEEKS, PLAN_START, PLAN_END, zonesFor, zoneIndex } from '../data/plan'

export const isBike = (a) => /Ride$/.test(a.sport_type)
export const isRun = (a) => /Run$/.test(a.sport_type)
export const isCountedRide = (a, excluded = []) => isBike(a) && !excluded.includes(a.id)
export const localDate = (a) => a.start_local.slice(0, 10)

export function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
export const diffDays = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)
export const mondayOf = (iso) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10) }

const fmtDay = new Intl.DateTimeFormat('fr-BE', { weekday: 'short', day: '2-digit', month: '2-digit' })
const fmtLong = new Intl.DateTimeFormat('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })
export const dayLabel = (iso) => fmtDay.format(new Date(iso + 'T12:00:00'))
export const dayLong = (iso) => fmtLong.format(new Date(iso + 'T12:00:00'))
export const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export const km = (m) => (m || 0) / 1000
export const fmtKm = (v, d = 1) => v.toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })
export const fmtDur = (s) => {
  if (!s) return '—'
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60)
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`
}
export const fmtH = (h) => fmtDur(h * 3600)
export const fmtSpeed = (ms) => (ms ? (ms * 3.6).toFixed(1).replace('.', ',') + ' km/h' : '—')

// Temps par zone (secondes) pour une activité : histogramme FC si dispo, sinon approximation via FC moyenne
export function activityZones(a, hist, zones) {
  const out = [0, 0, 0, 0, 0]
  if (hist && Object.keys(hist).length) {
    for (const [b, s] of Object.entries(hist)) out[zoneIndex(+b, zones)] += s
    return { secs: out, exact: true }
  }
  if (a.avg_hr) { out[zoneIndex(a.avg_hr, zones)] += a.moving_time || 0; return { secs: out, exact: false } }
  return null
}

export function computeStats({ activities, excluded, hists, fcs }) {
  const zones = zonesFor(fcs)
  const today = todayISO()
  const rides = activities.filter((a) => isCountedRide(a, excluded))
  const runs = activities.filter(isRun)

  const byDay = {}
  rides.forEach((a) => { const d = localDate(a); (byDay[d] ||= { rides: [], runs: [], min: 0, km: 0 }); byDay[d].rides.push(a); byDay[d].min += (a.moving_time || 0) / 60; byDay[d].km += km(a.distance) })
  runs.forEach((a) => { const d = localDate(a); (byDay[d] ||= { rides: [], runs: [], min: 0, km: 0 }); byDay[d].runs.push(a) })

  const days = DAYS.map((d) => {
    const act = byDay[d.date] || { rides: [], runs: [], min: 0, km: 0 }
    const actualMin = d.type === 'run' ? act.runs.reduce((s, a) => s + (a.moving_time || 0) / 60, 0) : act.min
    const did = d.type === 'run' ? act.runs.length > 0 : act.rides.length > 0
    let status = 'upcoming'
    if (d.date === today) status = did && actualMin >= d.min * 0.8 ? 'done' : 'today'
    else if (d.date < today) {
      if (d.type === 'rest') status = act.rides.length ? 'extra' : 'rest'
      else status = !did ? 'missed' : actualMin >= d.min * 0.8 ? 'done' : 'partial'
    }
    return { ...d, act, actualMin, status }
  })

  // Zones d'une liste d'activités
  const zoneSum = (list) => {
    const secs = [0, 0, 0, 0, 0]; let exact = 0, approx = 0, none = 0
    list.forEach((a) => {
      const z = activityZones(a, hists[a.id], zones)
      if (!z) { none++; return }
      z.secs.forEach((s, i) => (secs[i] += s))
      z.exact ? exact++ : approx++
    })
    const total = secs.reduce((s, v) => s + v, 0)
    return { secs, total, share: secs.map((s) => (total ? s / total : 0)), exact, approx, none }
  }

  const weeks = WEEKS.map((w) => {
    const end = addDays(w.start, 6)
    const wr = rides.filter((a) => localDate(a) >= w.start && localDate(a) <= end)
    const wd = days.filter((d) => d.week === w.n)
    const plannedMin = wd.filter((d) => d.type !== 'run').reduce((s, d) => s + d.min, 0)
    const plannedToDate = wd.filter((d) => d.type !== 'run' && d.date <= today).reduce((s, d) => s + d.min, 0)
    return {
      ...w, end, days: wd,
      hoursDone: wr.reduce((s, a) => s + (a.moving_time || 0), 0) / 3600,
      kmDone: wr.reduce((s, a) => s + km(a.distance), 0),
      elev: wr.reduce((s, a) => s + (a.elevation || 0), 0),
      plannedMin, plannedToDate,
      zones: zoneSum(wr),
      done: wd.filter((d) => d.status === 'done').length,
      sessions: wd.filter((d) => d.type !== 'rest').length,
      current: today >= w.start && today <= end,
      past: end < today
    }
  })

  const planRides = rides.filter((a) => localDate(a) >= PLAN_START && localDate(a) <= PLAN_END)
  const planZones = zoneSum(planRides)
  // 6 semaines avant le plan, pour comparer
  const before = rides.filter((a) => localDate(a) >= addDays(PLAN_START, -42) && localDate(a) < PLAN_START)
  const beforeZones = zoneSum(before)

  const curWeek = weeks.find((w) => w.current) || null
  const started = today >= PLAN_START
  const finished = today > PLAN_END
  const dayIndex = Math.min(84, Math.max(0, diffDays(PLAN_START, today) + 1))

  // 12 dernières semaines (lundi → dimanche) pour l'historique
  const history = Array.from({ length: 12 }, (_, i) => {
    const m = addDays(mondayOf(today), -7 * (11 - i))
    const e = addDays(m, 6)
    const wr = rides.filter((a) => localDate(a) >= m && localDate(a) <= e)
    return { monday: m, hours: wr.reduce((s, a) => s + (a.moving_time || 0), 0) / 3600, km: wr.reduce((s, a) => s + km(a.distance), 0) }
  })

  const sessionsDone = days.filter((d) => d.status === 'done').length
  const sessionsPast = days.filter((d) => d.type !== 'rest' && d.date < today).length

  return {
    zones, today, rides, runs, days, weeks, curWeek, started, finished, dayIndex,
    planZones, beforeZones, history, sessionsDone, sessionsPast,
    planHours: planRides.reduce((s, a) => s + (a.moving_time || 0), 0) / 3600,
    planKm: planRides.reduce((s, a) => s + km(a.distance), 0),
    connected: activities.length > 0
  }
}
