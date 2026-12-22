// Adaptation du plan (H1) : chaque lundi, la semaine qui commence est ajustée à ce qui a vraiment été fait.
// Jamais le passé, jamais l'affûtage ni la semaine d'une épreuve, ni les séances modifiées, perso ou de test.
import { addDays, mondayOf, diffDays, todayISO } from './dates'
import { rebuildSession } from './planGen'
import { replaceSession, restoreSession } from './planStore'

const ENDU = ['bike', 'run', 'swim']
const r5 = (v) => Math.max(20, Math.round(v / 5) * 5)

export function adaptWeek(plan, stats, setup, activities, today = todayISO()) {
  const monday = mondayOf(today)
  if (!plan.start || today < plan.start || plan.adapted?.[monday]) return null
  const wi = plan.weeks.findIndex((w) => today >= w.start && today <= w.end)
  if (wi <= 0) return null
  const wk = stats.weeks[wi], prev = stats.weeks[wi - 1]
  const mark = (p, reasons = [], extra = {}) => ({ ...p, adapted: { ...(p.adapted || {}), [monday]: { reasons, ...extra } } })
  // il faut des données Strava récentes pour juger (sinon on ne sait pas ce qui a été fait)
  const last = activities.map((a) => a.start_local.slice(0, 10)).filter((d) => d <= today).sort().pop()
  if (!last || diffDays(last, today) > 28) return mark(plan)
  const touchable = (s) => s.date >= today && ENDU.includes(s.sport) && !s.edited && !s.custom && !['race', 'test'].includes(s.type)
  const raceWeek = wk.sessions.some((s) => s.type === 'race') || wk.phase === 'Affûtage' || wk.sessions.some((s) => s.phase === 'Affûtage')
  if (raceWeek) return mark(plan)

  const reasons = []
  let factor = 1
  const sum = (by) => ENDU.reduce((t, k) => t + (by[k]?.min || 0), 0)
  const plannedPrev = sum(prev.by), donePrev = sum(prev.done)
  const plannedNow = wk.sessions.filter((s) => ENDU.includes(s.sport)).reduce((t, s) => t + s.min, 0)
  const idle = diffDays(last, today)
  if (idle >= 8) {
    factor = 0.7
    reasons.push(`${idle - 1} jours sans activité : reprise en douceur, volume réduit de 30 %.`)
  } else if (plannedPrev > 0 && donePrev < plannedPrev * 0.6 && plannedNow > 0) {
    factor = Math.max(0.5, Math.min(1, (donePrev * 1.1) / plannedNow))
    if (factor < 0.95) reasons.push(donePrev < plannedPrev * 0.1 ? `Semaine passée presque pas faite : cette semaine est allégée de ${Math.round((1 - factor) * 100)} % pour repartir sans te blesser.` : `Semaine passée faite à ${Math.round(donePrev / plannedPrev * 100)} % : cette semaine repart de ce que tu as fait + 10 %.`)
    else factor = 1
  }
  let p = plan
  const ids = []
  if (factor < 1) {
    wk.sessions.filter(touchable).forEach((s) => {
      const orig = plan.sessions.find((x) => x.id === s.id)
      p = replaceSession(p, s.id, { ...rebuildSession(orig, { min: Math.min(orig.min, r5(orig.min * factor)) }, setup, plan), adapt: true })
      ids.push(s.id)
    })
  }
  // fatigue élevée : la prochaine séance dure de la semaine passe en endurance
  if (stats.form?.tsb < -30) {
    const hard = wk.sessions.filter(touchable).find((s) => s.hard)
    if (hard) {
      const cur = p.sessions.find((x) => x.id === hard.id)
      const next = rebuildSession(cur, { type: 'endu', min: cur.min }, setup, plan)
      p = replaceSession(p, hard.id, { ...next, adapt: true, why: `Fatigue élevée (fraîcheur ${stats.form.tsb}) : séance dure remplacée par de l'endurance. ${next.why || ''}`.trim() })
      ids.includes(hard.id) || ids.push(hard.id)
      reasons.push(`Fatigue élevée (fraîcheur ${stats.form.tsb}) : « ${hard.title} » passe en endurance.`)
    }
  }
  return mark(p, reasons, { ids })
}

// Annule l'adaptation de la semaine : les séances reprennent leur version d'origine
export function undoAdapt(plan, monday) {
  const a = plan.adapted?.[monday]
  if (!a) return plan
  let p = plan
  ;(a.ids || []).forEach((id) => { const s = p.sessions.find((x) => x.id === id); if (s?.adapt) p = restoreSession(p, id) })
  return { ...p, adapted: { ...p.adapted, [monday]: { ...a, undone: true } } }
}

export const adaptNote = (plan, today = todayISO()) => {
  const a = plan.adapted?.[mondayOf(today)]
  return a && a.reasons?.length && !a.undone ? { ...a, monday: mondayOf(today) } : null
}
