// Triathlon : formats, réglages (setup.tri), volume global et sa répartition, semaine type.
// Le triathlon est UN sport à trois disciplines : un seul volume, une seule semaine équilibrée,
// des enchaînements vélo + course. Le contenu des séances et le plan sont dans triGen.js.
// setup.tri = { on, goal: 'race' | 'progress', format, date, name, elev, aim: 'finish' | 'perf', weak, vol, fromStart, freqTouched }

export const TRI = [
  { id: 'XS', label: 'XS', short: 'tri XS', long: 'Triathlon XS', swim: 400, bike: 10, run: 2.5, prep: 6 },
  { id: 'S', label: 'S (sprint)', short: 'tri S', long: 'Triathlon S', swim: 750, bike: 20, run: 5, prep: 8 },
  { id: 'M', label: 'M (olympique)', short: 'tri M', long: 'Triathlon M', swim: 1500, bike: 40, run: 10, prep: 12 },
  { id: 'L', label: '70.3', short: '70.3', long: 'Half Ironman', swim: 1900, bike: 90, run: 21.0975, prep: 16 },
  { id: 'XL', label: 'Ironman', short: 'Ironman', long: 'Ironman', swim: 3800, bike: 180, run: 42.195, prep: 20 }
]
export const TRI_SPORTS = ['swim', 'bike', 'run']
export const DEFAULT_TRI = { on: true, goal: 'race', format: 'M', date: '', name: '', elev: '', aim: 'perf', weak: '' }

export const triOn = (setup) => !!setup?.tri?.on && TRI_SPORTS.every((s) => setup.sports?.includes(s))
export const triFormat = (setup) => TRI.find((t) => t.id === setup?.tri?.format) || TRI[2]
export const triName = (setup) => (setup.tri?.name || '').trim() || triFormat(setup).long
export const triTitle = (setup) => (setup.tri?.goal === 'progress' ? `Progresser en triathlon (${triFormat(setup).label})` : triName(setup))

// Objectif d'une discipline, déduit du triathlon (le reste de l'app lit goalOf comme pour les autres sports)
export function triGoalOf(setup, sport) {
  const t = triFormat(setup), c = setup.tri
  const date = c.goal === 'progress' ? undefined : c.date || undefined
  const base = { tri: t.id, aim: c.aim || 'perf', date, event: triName(setup) }
  if (sport === 'swim') return { ...base, type: 'distance', m: t.swim, name: `${triName(setup)} · natation` }
  if (sport === 'bike') return { ...base, type: 'event', km: t.bike, elev: +c.elev || undefined, name: `${triName(setup)} · vélo` }
  return { ...base, type: 'race', km: t.run, name: `${triName(setup)} · course` }
}

// Semaines d'affûtage : 1 (XS, S), 2 (M, 70.3), 3 (Ironman)
export const TRI_TAPER = { XS: 1, S: 1, M: 2, L: 2, XL: 3 }

// ---------- Volume global ----------
// Volume hebdo de pointe (min) par format et par niveau moyen
const PEAK = { XS: [210, 270, 360, 480], S: [240, 330, 450, 600], M: [300, 420, 570, 750], L: [420, 540, 720, 900], XL: [570, 720, 900, 1080] }
// Minimum raisonnable au pic pour finir sans trop souffrir
export const TRI_MIN = { XS: 150, S: 180, M: 270, L: 390, XL: 540 }
// Part du temps par discipline : plus c'est long, plus le vélo compte
const SHARE = { XS: { swim: 0.25, bike: 0.4, run: 0.35 }, S: { swim: 0.24, bike: 0.42, run: 0.34 }, M: { swim: 0.22, bike: 0.46, run: 0.32 }, L: { swim: 0.19, bike: 0.5, run: 0.31 }, XL: { swim: 0.17, bike: 0.54, run: 0.29 } }

export function triShares(setup) {
  const s = { ...SHARE[triFormat(setup).id] }, weak = setup.tri?.weak
  if (!s[weak]) return s
  // point faible : +6 points, pris aux deux autres au prorata
  const rest = 1 - s[weak], up = 0.06
  TRI_SPORTS.forEach((k) => { s[k] = k === weak ? s[k] + up : s[k] * (1 - up / rest) })
  return s
}
export const triLevel = (setup) => {
  const n = (k) => setup.levels?.[k]?.n || 2
  return Math.max(1, Math.min(4, Math.round(n('swim') * 0.25 + n('bike') * 0.4 + n('run') * 0.35)))
}
const r30 = (v) => Math.round(v / 30) * 30
// Volume de pointe : choix de l'utilisateur, sinon proposition selon le format, le niveau, l'ambition,
// les jours libres et ce qui est déjà fait (pas plus de 1,8 × le volume Strava)
export function triPeak(setup) {
  const f = triFormat(setup).id
  const cur = TRI_SPORTS.reduce((t, k) => t + (+setup.levels?.[k]?.weeklyMin || 0), 0) || null
  let v = PEAK[f][triLevel(setup) - 1] * (setup.tri?.aim === 'finish' ? 0.85 : 1) * (setup.tri?.goal === 'progress' ? 0.85 : 1)
  const d = setup.avail?.length || 0
  if (d && d <= 3) v = Math.min(v, 420)
  else if (d === 4) v = Math.min(v, 600)
  if (cur) v = Math.min(v, Math.max(cur * 1.8, TRI_MIN[f]))
  const suggested = r30(v)
  return { min: +setup.tri?.vol || suggested, suggested, cur, custom: !!+setup.tri?.vol, floor: TRI_MIN[f] }
}

// ---------- Séances par semaine ----------
// Proposition selon les jours libres et le format, +1 pour le point faible si la place existe
export function triFreq(nDays, format = 'M', weak = '') {
  const big = format === 'L' || format === 'XL'
  const f = nDays <= 3 ? { swim: Math.min(2, nDays), bike: 2, run: 2 } : nDays === 4 ? { swim: 2, bike: 2, run: 3 } : nDays === 5 ? { swim: 2, bike: 3, run: 3 } : { swim: big || nDays === 7 ? 3 : 2, bike: 3, run: 3 }
  if (weak && nDays >= 4) f[weak] = Math.min(nDays, f[weak] + 1)
  return f
}

// ---------- Semaine type ----------
// Rôles par discipline selon le nombre de séances. « brick » = course enchaînée après la sortie longue à vélo.
export const triRoles = (sport, n) => ({
  swim: ['q', 'longue', 'technique', 'endu', 'recup', 'endu', 'recup'],
  bike: ['longue', 'q', 'endu', 'q2', 'recup', 'endu', 'recup'],
  run: n === 2 ? ['longue', 'brick'] : ['longue', 'q', 'brick', 'endu', 'recup', 'endu', 'recup']
})[sport].slice(0, n)

const LOAD_BIKE = { XS: 1.5, S: 1.7, M: 2.1, L: 3, XL: 4 }, LOAD_RUN = { XS: 0.9, S: 1, M: 1.3, L: 1.7, XL: 2.2 }
const LONG_RUN_WE = { XS: 1, S: 1.5, M: 2.5, L: 4, XL: 7 } // coût d'une course longue en semaine
const cache = new Map()

// Place toutes les séances de la semaine en même temps (descente locale depuis plusieurs départs).
// Renvoie [{sport, role, day}] ; la course enchaînée est le même jour que la sortie longue à vélo.
// turn (0 à TRI_TURNS − 1) : rotation de semaines types. Chacune s'éloigne des précédentes, sans casser
// les règles de récupération, et tient compte du dimanche d'avant. like : semaine à garder autant que possible.
export const TRI_TURNS = 4
export function triLayout({ avail, freq, pref = {}, format = 'M', gym = 0, turn = 0, like = null }) {
  const key = JSON.stringify([avail, freq, pref, format, gym, turn, like])
  if (cache.has(key)) return cache.get(key)
  const past = Array.from({ length: turn }, (_, i) => triLayout({ avail, freq, pref, format, gym, turn: turn - 1 - i }))
  const out = compute({ avail, freq, pref, format, gym, past, next: turn === TRI_TURNS - 1 ? past[turn - 1] : null, like })
  if (cache.size > 60) cache.clear()
  cache.set(key, out)
  return out
}
function compute({ avail, freq, pref, format, gym, past = [], next = null, like = null }) {
  if (!avail.length) return []
  const N = (k) => Math.min(freq[k] || 0, avail.length)
  const roles = Object.fromEntries(TRI_SPORTS.map((k) => [k, triRoles(k, N(k))]))
  const hasBrick = roles.run.includes('brick') && roles.bike.includes('longue')
  const items = []
  const add = (sport, role, x) => items.push({ sport, role, load: 1, key: '', ...x })
  roles.bike.forEach((r) => add('bike', r, r === 'longue' ? { load: LOAD_BIKE[format] + (hasBrick ? 0.4 : 0), key: 'LB', brick: hasBrick } : r === 'q' || r === 'q2' ? { load: 1.1, key: 'BQ' } : { load: r === 'recup' ? 0.6 : 1 }))
  roles.run.forEach((r) => { if (r === 'brick' && hasBrick) return; add('run', r, r === 'longue' ? { load: LOAD_RUN[format], key: 'LR' } : r === 'q' || r === 'brick' ? { load: 1.1, key: 'RQ' } : { load: r === 'recup' ? 0.5 : 0.8 }) })
  roles.swim.forEach((r) => add('swim', r, { load: 0.8 }))
  for (let i = 0; i < Math.min(gym, avail.length); i++) add('gym', 'gym', { load: 0.9 })

  // déjà vu les semaines d'avant : pénalité (sauf jour préféré)
  const rep = {}
  ;[...past.slice(0, 3).map((l, i) => [l, [0.8, 0.4, 0.2][i]]), ...(next && past.length > 1 ? [[next, 0.6]] : []), ...(like ? [[like, -3]] : [])].forEach(([l, w]) => l.forEach((x) => { if (!(pref[x.sport] || []).includes(x.day)) rep[x.sport + x.day] = (rep[x.sport + x.day] || 0) + w }))
  const has = (l, ...ks) => ks.some((q) => l.includes(q))
  // jours qui se suivent : on protège les séances clés des jambes, surtout en course
  const pair = (c, d, nx) => {
    if (has(d.keys, 'RQ') && has(nx.keys, 'LR')) c += 5
    if (has(d.keys, 'LR') && has(nx.keys, 'RQ')) c += 6
    if (has(d.keys, 'BQ') && has(nx.keys, 'LR', 'LB')) c += 2.5
    if (has(d.keys, 'RQ') && has(nx.keys, 'LB')) c += 2.5
    if (has(d.keys, 'LR', 'LB') && has(nx.keys, 'BQ')) c += 3
    if (has(d.keys, 'LB') && has(nx.keys, 'RQ')) c += 4
    if (has(d.keys, 'LB') && has(nx.keys, 'LR')) c += 1
    if (has(d.keys, 'LR') && has(nx.keys, 'LB')) c += 1.5
    if (has(d.keys, 'RQ') && has(nx.keys, 'BQ') || has(d.keys, 'BQ') && has(nx.keys, 'RQ')) c += 1.5
    if (d.s.run && nx.s.run) c += d.brick || nx.brick ? 0.7 : 2
    if (d.s.swim && nx.s.swim) c += 2
    if (d.s.bike && nx.s.bike) c += 0.7
    if (d.s.gym && nx.s.gym) c += 2
    if (d.s.gym && has(nx.keys, 'LR', 'RQ', 'BQ', 'LB')) c += 1.5
    return c
  }
  // un jour d'une semaine déjà placée, au même format que dans `cost`
  const KEY = { bike: { longue: 'LB', q: 'BQ', q2: 'BQ' }, run: { longue: 'LR', q: 'RQ' } }
  const dayAt = (l, k) => { const o = l.filter((x) => x.day === k); return { keys: o.map((x) => KEY[x.sport]?.[x.role] || (x.role === 'brick' && !x.brick ? 'RQ' : '')).filter(Boolean), s: Object.fromEntries(o.map((x) => [x.sport, 1])), brick: o.some((x) => x.brick) } }
  const before = past[0] && dayAt(past[0], 7), after = next && dayAt(next, 1)

  const cost = (at) => {
    const D = Array.from({ length: 8 }, () => ({ load: 0, n: 0, keys: [], s: {} }))
    let c = 0
    items.forEach((x, i) => {
      const d = D[at[i]]
      d.load += x.load; d.n++
      if (x.key) d.keys.push(x.key)
      d.s[x.sport] = (d.s[x.sport] || 0) + 1
      if (x.brick) { d.s.run = (d.s.run || 0) + 1; d.brick = true }
      if (x.key === 'LB' && at[i] < 6) c += 10
      if (x.key === 'LB' && at[i] === 7) c += 0.4
      if (x.key === 'LR' && at[i] < 6) c += LONG_RUN_WE[format]
      const p = (pref[x.sport] || []).filter((k) => avail.includes(k))
      if (p.length && !p.includes(at[i])) c += 8
      c += at[i] * 0.001 + (rep[x.sport + at[i]] || 0)
    })
    let used = 0
    for (let k = 1; k <= 7; k++) {
      const d = D[k]
      if (d.n) used++
      c += 2 * (d.load / (k >= 6 ? 1.5 : 1)) ** 2
      if (d.n > 2) c += 6 * (d.n - 2) ** 2
      Object.values(d.s).forEach((v) => { if (v > 1) c += 100 * (v - 1) })
      if (d.keys.length > 1) c += 7 * (d.keys.length - 1)
      if (d.s.gym && d.keys.includes('LB')) c += 3
      if (d.s.swim && d.keys.includes('LB')) c += 1.5
      // du dimanche au lundi : semaines voisines de la rotation si on les connaît
      if (k < 7) c = pair(c, d, D[k + 1])
      else if (before) { c = pair(c, before, D[1]); if (after) c = pair(c, d, after) } else c = pair(c, d, D[1])
    }
    if (used === 7) c += 6 // garder un jour de repos
    return c
  }
  let best = null, bc = Infinity
  for (let st = 0; st < avail.length + 2; st++) {
    let at = items.map((x, i) => avail[(i * (1 + (st % 3)) + st) % avail.length]), c = cost(at)
    for (let it = 0; it < 60; it++) {
      let nb = null, nc = c - 1e-9
      const test = (a) => { const v = cost(a); if (v < nc) { nc = v; nb = a } }
      items.forEach((_, i) => {
        avail.forEach((d) => { if (d !== at[i]) { const a = [...at]; a[i] = d; test(a) } })
        for (let j = i + 1; j < items.length; j++) if (at[i] !== at[j]) { const a = [...at]; a[i] = at[j]; a[j] = at[i]; test(a) }
      })
      if (!nb) break
      at = nb; c = nc
    }
    if (c < bc) { bc = c; best = at }
  }
  const slots = items.map((x, i) => ({ sport: x.sport, role: x.role, day: best[i], brick: !!x.brick }))
  const lb = slots.find((x) => x.brick)
  if (lb) slots.push({ sport: 'run', role: 'brick', day: lb.day, brick: true })
  return slots
}
export const layoutDays = (slots) => {
  const days = { bike: [], run: [], swim: [], gym: [] }
  slots.forEach((x) => days[x.sport].push(x.day))
  Object.values(days).forEach((l) => l.sort((a, b) => a - b))
  return days
}
