// Plan généré, gardé dans le localStorage (stable tant que les réglages ne changent pas)
import { load, save } from './storage'

const EMPTY = { start: '', end: '', weeks: [], sessions: [] }
let cache = null

export const getPlan = () => (cache ||= load('plan', EMPTY))
export const setPlan = (p) => { cache = p; save('plan', p) }
export const sessionsOn = (date, plan = getPlan()) => plan.sessions.filter((s) => s.date === date)

// ---------- Modifier / décaler / supprimer une séance ----------
// La séance d'origine est gardée dans `orig` pour pouvoir la rétablir.
const byDate = (a, b) => a.date.localeCompare(b.date) || a.sport.localeCompare(b.sport)
const strip = ({ orig, edited, ...s }) => s

export function replaceSession(plan, id, next) {
  return { ...plan, sessions: plan.sessions.map((s) => (s.id === id ? { ...strip(next), id, edited: true, orig: s.orig || strip(s) } : s)).sort(byDate) }
}

export function moveSession(plan, id, date) {
  const s = plan.sessions.find((x) => x.id === id)
  const wk = plan.weeks.find((w) => date >= w.start && date <= w.end)
  return replaceSession(plan, id, { ...s, date, week: wk?.n || s.week, phase: wk?.phase || s.phase })
}

export const deleteSession = (plan, id) => ({ ...plan, sessions: plan.sessions.filter((s) => s.id !== id) })

export function restoreSession(plan, id) {
  const s = plan.sessions.find((x) => x.id === id)
  if (!s?.orig) return plan
  return { ...plan, sessions: plan.sessions.map((x) => (x.id === id ? { ...s.orig, id } : x)).sort(byDate) }
}
