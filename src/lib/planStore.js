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

// ---------- Séance perso ----------
// Ajoute (ou met à jour) une séance perso ; les séances remplacées sont gardées dans `replaced`
// pour pouvoir les remettre si on supprime la séance perso.
export function putCustom(plan, s, replaceIds = []) {
  const old = s.id && plan.sessions.find((x) => x.id === s.id)
  const gone = plan.sessions.filter((x) => replaceIds.includes(x.id))
  const id = s.id || `cu-${Date.now().toString(36)}`
  const next = { ...s, id, replaced: [...(old?.replaced || []), ...gone.flatMap((x) => (x.custom ? x.replaced || [] : [x]))] }
  if (!next.replaced.length) delete next.replaced
  const rest = plan.sessions.filter((x) => x.id !== id && !replaceIds.includes(x.id))
  return { ...plan, sessions: [...rest, next].sort(byDate) }
}

// Supprime une séance perso et remet les séances qu'elle avait remplacées
export function removeCustom(plan, id, restore = true) {
  const s = plan.sessions.find((x) => x.id === id)
  const back = restore ? (s?.replaced || []).filter((r) => !plan.sessions.some((x) => x.id === r.id)) : []
  return { ...plan, sessions: [...plan.sessions.filter((x) => x.id !== id), ...back].sort(byDate) }
}

export function restoreSession(plan, id) {
  const s = plan.sessions.find((x) => x.id === id)
  if (!s?.orig) return plan
  return { ...plan, sessions: plan.sessions.map((x) => (x.id === id ? { ...s.orig, id } : x)).sort(byDate) }
}

// Plan régénéré (après un test, par ex.) : le passé, les séances modifiées et perso restent ;
// le reste est remplacé à partir de `from`
// Remplace seulement les séances d'une période [from, to] par celles d'un plan régénéré (dispos d'une semaine)
export function mergeRange(old, fresh, from, to) {
  const out = (s) => s.date < from || s.date > to
  const keep = old.sessions.filter((s) => out(s) || s.edited || s.custom)
  const ids = new Set(keep.map((s) => s.id))
  keep.filter((s) => s.custom).forEach((s) => (s.replaced || []).forEach((r) => ids.add(r.id)))
  return { ...old, sessions: [...keep, ...fresh.sessions.filter((s) => !out(s) && !ids.has(s.id))].sort(byDate) }
}

export function mergeFuture(old, fresh, from) {
  const keep = old.sessions.filter((s) => s.date < from || s.edited || s.custom)
  const ids = new Set(keep.map((s) => s.id))
  keep.filter((s) => s.custom).forEach((s) => (s.replaced || []).forEach((r) => ids.add(r.id)))
  return { ...fresh, sessions: [...keep, ...fresh.sessions.filter((s) => s.date >= from && !ids.has(s.id))].sort(byDate) }
}
