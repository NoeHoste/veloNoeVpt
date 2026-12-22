// Rotation des jours : d'une semaine à l'autre, les sports ne tombent pas toujours les mêmes jours.
// Toujours dans les jours dispo, jours préférés respectés. La récupération passe avant la variété :
// on ne garde que les répartitions (presque) aussi reposantes que la meilleure, puis on prend celle
// qui ressemble le moins aux semaines d'avant. Tout est déterministe : mêmes réglages = même plan.
import { spreadDays, prefOf } from './setup'
import { weekday } from './dates'

const SP = ['bike', 'run', 'swim', 'gym']
const TRIES = 80

// petit générateur pseudo-aléatoire à graine fixe
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

// Répartitions possibles : celle d'habitude, puis des variantes sans doublon
export function candidates(sports, avail, freq, pref) {
  const seen = new Set(), out = []
  for (let i = 0; i < TRIES; i++) {
    const d = spreadDays(sports, avail, freq, pref, i ? rng(i * 7919) : null), key = JSON.stringify(d)
    if (!seen.has(key)) { seen.add(key); out.push(d) }
  }
  return out
}

// Coût de récupération d'une semaine placée (jour → [{sport, hard, long}]), dimanche d'avant compris.
// races : [{sport, day}] épreuves de la semaine ; legs : muscu jambes au programme
export function recoveryCost(placed, prev, { avail, legs, races = [] }) {
  const we = avail.some((d) => d >= 6)
  const hard = (l) => l.some((x) => x.hard), long = (l) => l.some((x) => x.long), has = (l, sp) => l.some((x) => x.sport === sp)
  let c = 0, streak = 0
  if (prev) for (let d = 7; d >= 1 && prev[d]?.length; d--) streak++
  for (let d = 1; d <= 7; d++) {
    const a = (d === 1 ? prev?.[7] : placed[d - 1]) || [], b = placed[d] || []
    c += 1.5 * b.length ** 2
    streak = b.length ? streak + 1 : 0
    if (streak > 5) c += 0.8 // trop de jours d'affilée sans repos
    const nh = b.filter((x) => x.hard).length, nl = b.filter((x) => x.long).length
    if (nh > 1) c += 5
    if (nl > 1) c += 4
    if (nh && nl) c += 4
    // la veille compte : deux jours durs de suite, dur avant une longue, dur après une longue
    if (hard(a) && nh) c += 4
    if (long(a) && nh) c += 3
    if (hard(a) && nl) c += 2
    if (long(a) && nl) c += 1.5
    if (has(a, 'run') && has(b, 'run')) c += 2
    if (has(a, 'gym') && has(b, 'gym')) c += 1.5
    if (has(a, 'swim') && has(b, 'swim')) c += 0.7
    if (has(a, 'bike') && has(b, 'bike')) c += 0.7
    if (legs && has(a, 'gym') && b.some((x) => (x.hard || x.long) && x.sport !== 'swim')) c += 1
    if (we && d < 6) b.forEach((x) => { if (x.long) c += x.sport === 'swim' ? 0.5 : 4 })
    // semaine d'épreuve : rien de dur dans les 2 jours avant, pas de séance perdue le jour J ou après
    races.forEach((r) => {
      if (d >= r.day - 2 && d < r.day && (nh || nl)) c += 5
      if (d >= r.day && has(b, r.sport)) c += 2
    })
  }
  // pas de trou trop long dans un sport d'une semaine à l'autre
  if (prev) SP.forEach((sp) => {
    const on = [1, 2, 3, 4, 5, 6, 7].filter((d) => has(placed[d] || [], sp)), before = [7, 6, 5, 4, 3, 2, 1].find((d) => has(prev[d] || [], sp))
    if (on.length && before) c += 0.8 * Math.max(0, on[0] + 7 - before - Math.ceil(7 / on.length) - 3)
  })
  return c
}

// Ressemblance avec les semaines d'avant (la plus récente d'abord)
const REP = [1, 0.5, 0.25]
export const likeness = (days, past) => REP.reduce((t, w, i) => t + (past[i] ? w * SP.reduce((n, sp) => n + (days[sp] || []).filter((d) => (past[i][sp] || []).includes(d)).length, 0) : 0), 0)

// tol : écart de récupération accepté pour varier (petit les semaines les plus chargées)
export function chooseDays({ cands, place, past, prev, tol, ...o }) {
  const l = cands.map((days) => ({ days, c: recoveryCost(place(days), prev, o) }))
  const min = Math.min(...l.map((x) => x.c))
  let best = null, bs = Infinity
  l.forEach((x) => { const s = x.c + likeness(x.days, past); if (x.c <= min + tol && s < bs - 1e-9) { bs = s; best = x.days } })
  return best
}

// Garde une répartition `base` autant que possible avec d'autres dispos (semaine particulière, semaine
// en cours) : seules les séances des jours qui ne sont plus libres bougent.
export function pinDays(s, sports, avail, freq, base, usual = avail) {
  const want = Object.fromEntries(sports.map((sp) => [sp, [...new Set([...prefOf(s, sp, avail), ...(base[sp] || []).filter((d) => avail.includes(d))])].slice(0, freq[sp] || 0)]))
  const days = spreadDays(sports, avail, freq, want)
  // jour ajouté : il soulage un jour qui cumule plusieurs séances
  avail.filter((d) => !usual.includes(d)).forEach((d) => {
    const on = (k) => sports.filter((sp) => days[sp].includes(k))
    if (on(d).length) return
    const from = avail.filter((k) => on(k).length > 1).sort((a, b) => on(b).length - on(a).length)[0]
    const sp = from && on(from).find((x) => !prefOf(s, x, avail).includes(from))
    if (sp) days[sp] = days[sp].map((k) => (k === from ? d : k)).sort()
  })
  return days
}

// Jours de chaque sport dans une semaine d'un plan déjà généré (jour d'origine des séances décalées)
export function daysOf(plan, start, end) {
  const days = { bike: [], run: [], swim: [], gym: [] }
  plan.sessions.flatMap((s) => (s.custom ? s.replaced || [] : [s])).forEach((s) => {
    const date = s.orig?.date || s.date, d = weekday(date)
    if (date >= start && date <= end && days[s.sport] && !days[s.sport].includes(d)) days[s.sport].push(d)
  })
  return Object.values(days).some((l) => l.length) ? days : null
}
