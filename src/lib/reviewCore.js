// Moteur de review de séance (dérivé de planV-lo, a divergé : blocs alignés sur le plan, note plafonnée par le contenu).
// 1) binStreams : réduit les streams Strava en tranches de 5 s de temps en mouvement (mis en cache)
// 2) reviewSession : compare la séance réalisée à la séance prévue (ou l'analyse si elle n'était pas prévue)
//    et produit une note /10, ce qui a été travaillé, les points forts, les axes de progrès.

export const BIN = 5

const sum = (a) => a.reduce((s, v) => s + (v || 0), 0)
const mean = (a) => (a.length ? sum(a) / a.length : 0)
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const pct = (v) => `${Math.round(v * 100)} %`
const nf = (v, d = 1) => v.toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })
export const fmtSecs = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min` }
const fmtRep = (s) => (s >= 90 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`)
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export const zoneOf = (hr, zones) => { for (let i = zones.length - 1; i >= 0; i--) if (hr >= zones[i].bpmLo) return i; return 0 }

// ---------- 1. Streams → tranches de 5 s ----------
export function binStreams(streams, act) {
  const t = streams?.time?.data
  if (!t || t.length < 20) return null
  const g = (k) => streams[k]?.data || null
  const hr = g('heartrate'), w = g('watts'), v = g('velocity_smooth'), cad = g('cadence')
  const outdoor = !act.trainer && v
  const D = [], H = [], W = [], V = [], C = []
  let a = { d: 0, h: 0, hn: 0, w: 0, v: 0, c: 0 }
  const push = () => {
    D.push(Math.round(a.d))
    H.push(a.hn ? Math.round(a.h / a.hn) : 0)
    W.push(w ? Math.round(a.w / a.d) : 0)
    V.push(v ? Math.round((a.v / a.d) * 36) / 10 : 0) // km/h
    C.push(cad ? Math.round(a.c / a.d) : 0)
    a = { d: 0, h: 0, hn: 0, w: 0, v: 0, c: 0 }
  }
  for (let i = 1; i < t.length; i++) {
    const dt = t[i] - t[i - 1]
    if (dt <= 0 || dt > 30) continue
    let moving = true
    if (outdoor) moving = v[i] > 1
    else if (cad || w) moving = (cad && cad[i] > 0) || (w && w[i] > 0)
    if (!moving) continue
    a.d += dt
    if (hr && hr[i] > 40) { a.h += hr[i] * dt; a.hn += dt }
    if (w) a.w += (w[i] || 0) * dt
    if (v) a.v += v[i] * dt
    if (cad) a.c += (cad[i] || 0) * dt
    if (a.d >= BIN) push()
  }
  if (a.d >= 2) push()
  return { D, H, W, V, C, has: { hr: !!hr && H.some((x) => x), w: !!w && W.some((x) => x > 0), v: !!v, cad: !!cad && C.some((x) => x > 0) } }
}

// Sans streams : tranches fictives à partir du résumé (FC moy., puissance moy.)
export function summaryBins(act) {
  const n = Math.max(1, Math.round((act.moving_time || 0) / BIN))
  const f = (x) => Array(n).fill(x || 0)
  return { D: f(BIN), H: f(act.avg_hr ? Math.round(act.avg_hr) : 0), W: f(act.avg_watts), V: f(act.avg_speed ? act.avg_speed * 3.6 : 0), C: f(act.cadence), has: { hr: !!act.avg_hr, w: !!act.avg_watts && !!act.device_watts, v: !!act.avg_speed, cad: !!act.cadence }, summary: true }
}

function mergeBins(list) {
  const out = { D: [], H: [], W: [], V: [], C: [], has: { hr: false, w: false, v: false, cad: false }, summary: false }
  list.forEach((b) => {
    for (const k of ['D', 'H', 'W', 'V', 'C']) out[k].push(...b[k])
    for (const k of Object.keys(out.has)) out.has[k] ||= b.has[k]
    out.summary ||= !!b.summary
  })
  return out
}

const roll = (arr, k = 6) => {
  const out = new Array(arr.length); let s = 0
  for (let i = 0; i < arr.length; i++) { s += arr[i] || 0; if (i >= k) s -= arr[i - k] || 0; out[i] = s / Math.min(i + 1, k) }
  return out
}

// Meilleure moyenne glissante sur `secs` secondes
function bestWindow(arr, secs) {
  const k = Math.round(secs / BIN)
  if (!arr || arr.length < k) return null
  let s = 0, best = -1, at = 0
  for (let i = 0; i < arr.length; i++) {
    s += arr[i] || 0
    if (i >= k) s -= arr[i - k] || 0
    if (i >= k - 1 && s > best) { best = s; at = i - k + 1 }
  }
  return { v: best / k, a: at, b: at + k - 1 }
}

// Seuil d'Otsu : sépare « effort » et « reste » dans une série de puissance
function otsu(vals) {
  const step = 5, hist = {}
  vals.forEach((v) => { const b = Math.round(v / step); hist[b] = (hist[b] || 0) + 1 })
  const keys = Object.keys(hist).map(Number).sort((a, b) => a - b)
  const total = vals.length, sumAll = keys.reduce((s, k) => s + k * hist[k], 0)
  let wB = 0, sB = 0, best = 0, thr = keys[0]
  for (const k of keys) {
    wB += hist[k]; if (wB === total) break
    sB += k * hist[k]
    const mB = sB / wB, mF = (sumAll - sB) / (total - wB)
    const between = wB * (total - wB) * (mB - mF) ** 2
    if (between > best) { best = between; thr = k }
  }
  return (thr + 0.5) * step
}

function segments(series, test, gapBins, minBins) {
  const segs = []; let cur = null, gap = 0
  for (let i = 0; i < series.length; i++) {
    if (test(series[i], i)) { if (!cur) cur = { a: i, b: i }; cur.b = i; gap = 0 }
    else if (cur && ++gap > gapBins) { segs.push(cur); cur = null; gap = 0 }
  }
  if (cur) segs.push(cur)
  return segs.filter((s) => s.b - s.a + 1 >= minBins)
}

const slice = (arr, a, b) => arr.slice(Math.max(0, a), Math.min(arr.length, b + 1))
const nz = (a) => a.filter((x) => x > 0)

// ---------- Blocs d'effort ----------
// 1) on repère les efforts continus au-dessus d'un seuil lié à la cible (watts, allure ou FC),
// 2) on les aligne, dans l'ordre, sur les blocs prévus (reps.list, durées en s) : un effort trop court ou isolé ne compte pas,
// 3) chaque bloc est jugé sur son intensité moyenne, pas sur chaque instant (dehors, la puissance varie sans arrêt).
const fmtPace = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

// Moyenne glissante centrée sur k tranches
const smooth = (arr, k) => {
  const h = Math.floor(k / 2), P = [0]
  arr.forEach((v) => P.push(P[P.length - 1] + (v || 0)))
  return arr.map((_, i) => { const a = Math.max(0, i - h), b = Math.min(arr.length, i + h + 1); return (P[b] - P[a]) / (b - a) })
}

// Pics de FC : seul moyen de compter des efforts courts (côtes, 30 s à 2 min) sans puissance ni allure
function hrPeaks(H, minGap, rise) {
  const S = smooth(H, 3), out = []
  let lo = S[0], hi = -1, at = 0, up = false
  S.forEach((h, i) => {
    if (!h) return
    if (!up) { if (h < lo) lo = h; if (h >= lo + rise) { up = true; hi = h; at = i } }
    else if (h > hi) { hi = h; at = i }
    else if (h <= hi - rise) { if (!out.length || at - out[out.length - 1] >= minGap) out.push(at); up = false; lo = h }
  })
  if (up && (!out.length || at - out[out.length - 1] >= minGap)) out.push(at)
  return out
}

// Aligne les efforts trouvés sur les blocs prévus, dans l'ordre, pour garder le plus de travail utile
function alignReps(segs, plan, chain) {
  const n = segs.length, m = plan.length
  const best = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0)), from = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null))
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    best[i][j] = best[i - 1][j]; from[i][j] = 'seg'
    if (best[i][j - 1] > best[i][j]) { best[i][j] = best[i][j - 1]; from[i][j] = 'rep' }
    const s = segs[i - 1]
    let want = 0
    for (let k = 1; k <= j; k++) { // k > 1 : blocs enchaînés sans récup
      want += plan[j - k]
      const r = s.dur / want
      if (r < (k > 1 ? 0.85 : 0.5)) break
      const credit = clamp(r / 0.9) * (k > 1 ? chain : 1) * clamp((1.8 * want) / s.dur, 0.3)
      const v = best[i - 1][j - k] + credit * (0.4 + 0.6 * s.q) * want
      if (v > best[i][j] + 1e-9) { best[i][j] = v; from[i][j] = { k, credit } }
    }
  }
  const out = []
  for (let i = n, j = m; i > 0 && j > 0;) {
    const f = from[i][j]
    if (f === 'seg') i--
    else if (f === 'rep') j--
    else { out.unshift({ ...segs[i - 1], k: f.k, credit: f.credit, plan: sum(plan.slice(j - f.k, j)) }); i--; j -= f.k }
  }
  return out
}

function findReps(B, zones, reps, pz) {
  const plan = reps.list?.length ? reps.list : Array(reps.n).fill(reps.dur)
  const total = sum(plan), dMin = Math.min(...plan), dMax = Math.max(...plan), dAvg = total / plan.length, rec = reps.rec || 180
  const empty = { mode: null, list: [], n: plan.length, done: 0, v: 0, segs: 0 }
  if (B.summary) return empty
  const zi = Math.min(reps.zone, 4)
  let mode, unit, lo, hi, X, thr, k = clamp(Math.round(dMin / 8 / BIN), 3, 18), segs
  if (reps.mix) k = Math.max(k, 13) // 30/30, over-under : on lisse sur un cycle entier
  let gap = clamp(Math.round(dMin * 0.08 / BIN), 2, 18)
  gap = Math.min(gap, Math.max(2, Math.floor((rec * 0.4) / BIN)))
  if (reps.pace && B.has.v) {
    mode = 'v'; unit = '/km'; [lo, hi] = reps.pace
    X = smooth(B.V, k)
    // seuil à mi-chemin entre l'allure visée et l'allure facile, au plus 12 % plus lent que la cible
    thr = 3600 / Math.min(hi * 1.12, reps.easy > hi ? (hi + reps.easy) / 2 : Infinity)
  } else if (B.has.w) {
    mode = 'w'; X = smooth(B.W, k)
    if (pz) {
      unit = 'W'; lo = reps.mix ? Math.round(pz[3].bpmLo * 0.88) : pz[zi].bpmLo; hi = zi >= 4 || reps.mix ? null : pz[zi].bpmHi - 1
      thr = Math.max(lo * (zi >= 3 ? 0.86 : 0.93), pz[1].bpmLo * 1.2)
    } else {
      // capteur mais zones cardio : le seuil vient de la sortie elle-même, l'intensité est jugée à la FC
      unit = 'bpm'
      const moving = X.filter((x) => x > 30)
      if (moving.length < 10) return empty
      thr = Math.max(otsu(moving), mean(moving.filter((x) => x < otsu(moving))) * 1.12)
    }
  } else if (B.has.hr) { mode = 'hr'; unit = 'bpm' } else return empty
  if (unit === 'bpm') { lo = reps.hrLo ?? zones[reps.mix ? Math.min(zi, 3) : zi].bpmLo; hi = reps.hrHi ?? (zi >= 4 || reps.mix ? null : zones[zi].bpmHi - 1) }
  const peaks = mode === 'hr' && dAvg < 150 && !reps.mix
  if (peaks) {
    const half = Math.max(1, Math.round(dAvg / BIN / 2))
    segs = hrPeaks(B.H, Math.round((dAvg + rec) * 0.55 / BIN), dAvg < 60 ? 4 : 6).filter((i) => B.H[i] >= zones[1].bpmLo).map((i) => ({ a: Math.max(0, i - 2 * half), b: i }))
  } else if (mode === 'hr') {
    // la FC met ~1 min à monter : seuil un peu sous la cible
    thr = zi >= 4 || reps.mix ? zones[3].bpmLo - (reps.mix ? 6 : 2) : lo - 4
    segs = segments(B.H, (x) => x >= thr, Math.max(gap, 4), Math.max(6, Math.round((dMin * 0.5 - 60) / BIN)))
  } else segs = segments(X, (x) => x >= thr, gap, Math.max(3, Math.round((dMin * 0.5) / BIN)))

  const lag = 12
  segs = segs.map((s) => {
    const raw = sum(slice(B.D, s.a, s.b)), long = raw > 150
    const hrs = nz(slice(B.H, mode === 'hr' ? s.a : long ? Math.min(s.a + lag, s.b) : s.a, mode === 'hr' ? s.b : s.b + 6))
    // intensité mesurée sur la meilleure fenêtre de la durée prévue : le footing collé au bloc ne la dilue pas
    const bw = mode !== 'hr' && raw > dMax ? bestWindow(slice(mode === 'v' ? B.V : B.W, s.a, s.b), dMax) : null
    const [wa, wb] = bw ? [s.a + bw.a, s.a + bw.b] : [s.a, s.b]
    const vs = nz(slice(B.V, wa, wb)), ws = B.has.w ? slice(B.W, wa, wb) : null
    const o = {
      a: s.a, b: s.b, dur: peaks ? dAvg : raw + (mode === 'hr' ? (zi >= 4 ? 60 : 45) : 0),
      hr: hrs.length ? Math.round(mean(hrs)) : null, hrMax: hrs.length ? Math.max(...hrs) : null,
      w: ws ? Math.round(mean(ws)) : null, pace: mode === 'v' && vs.length ? Math.round(3600 / mean(vs)) : null,
      cad: B.has.cad ? Math.round(mean(nz(slice(B.C, s.a, s.b)))) : null
    }
    // écart à la cible : < 0 trop facile, > 0 trop dur ; q = qualité du bloc (0 à 1)
    let dev = 0, q = 1
    if (unit === '/km') {
      dev = !o.pace ? -1 : o.pace > hi ? -(o.pace - hi) / hi : o.pace < lo ? (lo - o.pace) / lo : 0
      q = dev < 0 ? clamp(1 - (-dev - 0.03) / 0.07) : clamp(1 - Math.max(0, dev - 0.03) * 6, 0.4)
    } else if (unit === 'W') {
      dev = o.w < lo ? (o.w - lo) / lo : hi && o.w > hi ? (o.w - hi) / hi : 0
      q = dev < 0 ? clamp(1 + (dev + 0.01) * 6) : clamp(1 - Math.max(0, dev - 0.03) * 4, 0.3)
    } else if (zi >= 4 || peaks) {
      // effort court ou VO2 : c'est la FC atteinte qui compte
      const need = dAvg < 60 ? zones[2].bpmLo : dAvg < 150 ? zones[3].bpmLo : lo
      dev = o.hrMax && o.hrMax < need ? (o.hrMax - need) / need : 0
      q = clamp(1 + dev * 10, 0.2)
    } else if (o.hr) {
      dev = o.hr < lo ? (o.hr - lo) / lo : hi && o.hr > hi + 2 ? (o.hr - hi - 2) / hi : 0
      q = dev < 0 ? clamp(1 + dev * 12) : clamp(1 - dev * 10, 0.3)
    }
    return { ...o, dev, q }
  })
  const list = alignReps(segs, plan, zi >= 4 ? 0.6 : 0.85)
  // Les blocs doivent se suivre : un effort isolé, loin de la série, ne compte qu'à moitié
  const maxGap = reps.loose ? rec + 2400 : Math.max(rec * 2.5, rec + 300)
  let runs = []
  list.forEach((r, i) => { if (i && sum(slice(B.D, list[i - 1].b + 1, r.a - 1)) <= maxGap) runs[runs.length - 1].push(r); else runs.push([r]) })
  const main = [...runs].sort((x, y) => sum(y.map((r) => r.plan)) - sum(x.map((r) => r.plan)))[0] || []
  list.forEach((r) => { r.apart = !main.includes(r); if (r.apart) r.credit *= 0.35 })
  return {
    mode, unit, lo, hi, peaks, list, n: plan.length, segs: segs.length,
    count: sum(list.map((r) => r.k)), done: sum(list.map((r) => r.credit * r.plan)) / total,
    v: sum(list.map((r) => r.credit * r.plan * (0.4 + 0.6 * r.q))) / total
  }
}

// Efforts soutenus d'une sortie hors plan (≥ 4 min) : de la vraie structure ou de la zone grise ?
function freeBlocks(B, zones, pz) {
  const X = pz ? smooth(B.W, 12) : B.H, z = pz || zones
  if (!X.length) return []
  return segments(X, (x) => x >= z[2].bpmLo, 6, 48).map((s) => {
    const hrs = nz(slice(B.H, s.a, s.b))
    return { dur: sum(slice(B.D, s.a, s.b)), w: B.has.w ? Math.round(mean(slice(B.W, s.a, s.b))) : null, hr: hrs.length ? Math.round(mean(hrs)) : null }
  })
}

function countDrills(B, kind, ftp) {
  if (kind === 'sprints') {
    if (!B.has.w) return null
    const np = Math.pow(mean(roll(B.W).map((x) => x ** 4)), 0.25)
    const thr = Math.max(np * 1.9, ftp ? ftp * 1.5 : 350) // relatif au niveau, pas une valeur fixe
    return segments(B.W, (x) => x >= thr, 2, 1).length
  }
  if (!B.has.cad) return null
  if (kind === 'velo') return segments(B.C, (c) => c >= 102, 2, 8).length
  if (kind === 'force') return segments(B.C, (c, i) => c >= 35 && c <= 66 && (!B.has.w || B.W[i] > 150), 2, 8).length
  return null
}

// Métriques globales (temps par zone de FC, ou de puissance lissée sur 30 s si pw)
function metrics(B, zones, pw) {
  const dur = sum(B.D)
  const zoneSecs = zones.map(() => 0)
  if (pw) roll(B.W).forEach((w, i) => { zoneSecs[zoneOf(w, zones)] += B.D[i] })
  else if (B.has.hr) B.H.forEach((h, i) => { if (h) zoneSecs[zoneOf(h, zones)] += B.D[i] })
  const zt = sum(zoneSecs)
  const share = zoneSecs.map((s) => (zt ? s / zt : 0))
  const hrs = nz(B.H)
  const avgHr = hrs.length ? mean(hrs) : null
  let avgW = null, np = null
  if (B.has.w) { avgW = mean(B.W); np = Math.pow(mean(roll(B.W).map((x) => x ** 4)), 0.25) }
  const cads = B.C.filter((c) => c > 20)
  const avgCad = B.has.cad && cads.length ? mean(cads) : null
  return { dur, zoneSecs, share, avgHr, avgW, np, vi: avgW ? np / avgW : null, avgCad, cads }
}

// Dérive cardiaque (découplage puissance/FC ou vitesse/FC) entre 1re et 2e moitié
function decoupling(B, act) {
  if (!B || B.summary || !B.has.hr) return null
  const dur = sum(B.D)
  if (dur < 50 * 60) return null
  let out = null, basis = null
  if (B.has.w) { out = B.W; basis = 'puissance' }
  else if (B.has.v && !act.trainer && act.distance && (act.elevation || 0) / (act.distance / 1000) < 8) { out = B.V; basis = 'vitesse' }
  if (!out) return null
  const s0 = Math.min(120, Math.floor(B.H.length * 0.15))
  const mid = Math.floor((s0 + B.H.length) / 2)
  const ef = (a, b) => { let o = 0, h = 0; for (let i = a; i < b; i++) if (B.H[i]) { o += out[i]; h += B.H[i] } return h ? o / h : 0 }
  const e1 = ef(s0, mid), e2 = ef(mid, B.H.length)
  return e1 > 0 ? { v: ((e1 - e2) / e1) * 100, basis } : null
}

const KIND_LABEL = {
  recup: 'Récupération', endu: 'Endurance', long: 'Sortie longue', tempo: 'Tempo', seuil: 'Seuil', vo2: 'VO2max',
  test: 'Test', testB: 'Test Z2', run: 'Course à pied', free: 'Sortie libre', rest: 'Repos', other: 'Activité'
}
const STEADY = ['recup', 'endu', 'long', 'testB']
const HARD = ['tempo', 'seuil', 'vo2', 'test']

function verdictOf(s, planned) {
  if (s == null) return 'Pas encore notée'
  if (!planned) return s >= 8 ? 'Très bonne séance' : s >= 6.5 ? 'Séance utile' : s >= 5 ? 'Séance correcte, à mieux cibler' : 'Séance peu utile pour ta progression'
  return s >= 9 ? 'Séance parfaitement respectée' : s >= 7.5 ? 'Très bonne séance, plan respecté' : s >= 6 ? 'Séance correcte, quelques écarts' : s >= 4 ? 'Séance partiellement respectée' : 'Loin de la séance prévue'
}

// Qualités travaillées, d'après la répartition par zone et les efforts détectés
function workedList(m, extra) {
  const w = []
  const [z1, z2, z3, z4, z5] = m.share
  if (z1 >= 0.25) w.push(['Récupération active', `${pct(z1)} en Z1`, 'Fait circuler le sang et accélère la récupération sans ajouter de fatigue.'])
  if (z2 >= 0.2) w.push(['Endurance de base', `${pct(z2)} en Z2`, 'Plus de mitochondries et de capillaires, meilleure utilisation des graisses : c\'est le moteur de tout le reste.'])
  if (z3 >= 0.08) w.push(['Tempo', `${pct(z3)} en Z3`, 'Endurance musculaire et capacité à tenir un effort soutenu ; coûte plus de glycogène.'])
  if (z4 >= 0.05) w.push(['Seuil', `${pct(z4)} en Z4`, 'Repousse le seuil lactique : tenir une allure élevée plus longtemps.'])
  if (z5 >= 0.03) w.push(['VO2max', `${pct(z5)} en Z5`, 'Puissance aérobie maximale : relève le plafond du moteur.'])
  if (extra.sprints >= 3) w.push(['Explosivité', `${extra.sprints} sprints`, 'Recrutement des fibres rapides et puissance neuromusculaire.'])
  if (extra.velo >= 3) w.push(['Vélocité', `${extra.velo} blocs ≥ 102 rpm`, 'Coup de pédale plus fluide et économique.'])
  if (extra.force >= 3) w.push(['Force spécifique', `${extra.force} blocs < 66 rpm`, 'Couple à basse cadence, utile dans les côtes.'])
  if (m.dur >= 3 * 3600) w.push(['Endurance de fond', fmtSecs(m.dur), 'Résistance à la fatigue sur la durée et entraînement du ravito.'])
  if (extra.elev >= 800) w.push(['Grimpe', `${Math.round(extra.elev)} m D+`, 'Force-endurance en côte.'])
  if (!w.length && m.dur) w.push(['Volume', fmtSecs(m.dur), 'Du temps sur le vélo, toujours bon pour la base aérobie.'])
  return w
}

// ---------- 2. Review ----------
// spec : séance prévue (null si hors plan) → { kind, title, min, km?, maxZone, capHr?, avgHr?, reps?, testDur?, drills?, cad?, hrTarget?, ftp? }
// ctx  : { acts, bins, zones, pz?, rpe, ef: {now, ref, n, basis}, prev, next, restDay, sport }
//        pz : zones de puissance → à vélo avec capteur, l'intensité est jugée en watts
export function reviewSession(spec, ctx) {
  const { acts, zones } = ctx
  const planned = !!spec && spec.kind !== 'rest'
  const realBins = (ctx.bins || []).filter(Boolean)
  const B = mergeBins(acts.map((a, i) => ctx.bins?.[i] || summaryBins(a)))
  const pz = ctx.sport !== 'run' && ctx.pz && B.has.w ? ctx.pz : null
  const m = metrics(B, pz || zones, !!pz)
  const longest = acts.reduce((x, a, i) => (!x || a.moving_time > acts[x.i].moving_time ? { i } : x), null)
  const dec = longest ? decoupling(ctx.bins?.[longest.i], acts[longest.i]) : null
  const kmDone = sum(acts.map((a) => (a.distance || 0) / 1000))
  const elev = sum(acts.map((a) => a.elevation || 0))
  const maxHr = Math.max(0, ...acts.map((a) => a.max_hr || 0)) || null
  const isRun = ctx.sport === 'run'
  const outdoor = acts.some((a) => !a.trainer)
  const good = [], improve = [], next = [], progress = [], data = []
  const parts = {}
  const caps = [] // plafonds de la note : le contenu passe avant la durée
  const kind = spec?.kind === 'rest' ? null : spec?.kind
  const z = pz || zones

  const ftp = pz ? pz[3].bpmLo / 0.91 : 0
  const drills = {
    sprints: !isRun && realBins.length ? countDrills(B, 'sprints', ftp) : null,
    velo: !isRun && realBins.length ? countDrills(B, 'velo') : null,
    force: !isRun && realBins.length ? countDrills(B, 'force') : null
  }

  // --- Durée / distance
  if (planned && spec.min) {
    const r = m.dur / (spec.min * 60)
    const easy = ['recup', 'endu'].includes(kind) && spec.min <= 75
    let d = r >= 0.9 ? (r <= 1.2 ? 1 : clamp(1 - (r - 1.2) * (easy ? 1.5 : 0.8), 0.2)) : clamp((r - 0.4) / 0.5)
    let full = r
    let note = `${fmtSecs(m.dur)} pour ${fmtSecs(spec.min * 60)} prévues (${Math.round(r * 100)} %)`
    if (spec.km && kmDone > 0) {
      const rk = kmDone / spec.km
      full = Math.max(r, Math.min(rk, 1)) // distance faite plus vite que prévu : pas une séance écourtée
      d = (d + (rk >= 0.9 ? 1 : clamp((rk - 0.4) / 0.5))) / 2
      note += ` · ${nf(kmDone)} km / ${spec.km}`
    }
    parts.duration = { v: d, note }
    caps.push(full < 0.9 ? (full / 0.9) * 10 : r > 1.5 ? Math.max(5, 10 - (r - 1.5) * (easy ? 4 : 3.5)) : 10)
    if (r >= 0.9 && r <= 1.2) good.push('Durée respectée.')
    else if (r < 0.9) improve.push(`Séance écourtée (${Math.round(r * 100)} % du temps prévu). Si c'était la fatigue ou la météo, c'était le bon choix ; sinon, garde de la marge pour finir.`)
    else improve.push(`${Math.round((r - 1) * 100)} % de plus que prévu : ${easy ? 'sur une séance facile, rallonger retarde la récupération.' : 'pas grave, mais la progression vient de la régularité, pas des rallonges.'}`)
  }

  // --- Intensité
  const hasHr = B.has.hr && !B.summary
  const hasI = !B.summary && (hasHr || !!pz || !!(spec?.reps?.pace && B.has.v)) // de quoi juger l'intensité : FC, puissance ou allure des blocs
  let I = null, repInfo = null
  const shareAbove = (zi) => sum(m.share.slice(zi))
  if (planned && !hasI && ctx.rpe) {
    I = STEADY.includes(kind) || kind === 'run' ? (ctx.rpe <= 4 ? 1 : ctx.rpe === 5 ? 0.7 : 0.4) : (ctx.rpe >= 7 ? 1 : 0.6)
    parts.intensity = { v: I, note: `Évaluée au ressenti (RPE ${ctx.rpe}) : pas de données détaillées` }
    caps.push(8) // un ressenti ne prouve pas que la séance a été suivie
  } else if (planned && hasI) {
    let base = 1, baseNote = ''
    const allowed = spec.maxZone ?? 1
    let above = shareAbove(allowed + 1)
    // séances avec blocs : le temps des blocs n'est pas compté comme « trop dur »
    if (spec.reps) {
      repInfo = findReps(B, zones, spec.reps, pz)
      // hors blocs : on retire les blocs eux-mêmes (et la minute qui suit, où la FC redescend)
      const inRep = new Set(), S = pz ? smooth(B.W, 12) : B.H
      repInfo.list.forEach((r) => { for (let i = r.a - 3; i <= r.b + (pz ? 6 : 15); i++) inRep.add(i) })
      above = sum(B.D.map((d, i) => (!inRep.has(i) && S[i] && zoneOf(S[i], z) > allowed ? d : 0))) / Math.max(1, m.dur)
    }
    if (kind === 'free') { base = 1; baseNote = 'Sortie au feeling' }
    else if (kind === 'run') {
      // temps passé trop haut, pas la FC moyenne : moitié à fond, moitié marche n'est pas un footing facile
      const cap = spec.capHr
      const out = new Set()
      repInfo?.list.forEach((r) => { for (let i = r.a; i <= r.b + 15; i++) out.add(i) })
      const rest = B.H.map((h, i) => (h && !out.has(i) ? i : -1)).filter((i) => i >= 0)
      const over = cap ? rest.filter((i) => B.H[i] > cap) : []
      const po = rest.length ? over.length / rest.length : 0
      base = clamp(1 - Math.max(0, po - 0.1) * 2.5)
      // allure facile respectée pendant ces moments (vallonné, chaleur) : la FC seule ne pénalise pas
      const vOver = mean(over.map((i) => B.V[i]).filter((v) => v > 0)), pOver = vOver > 0 ? 3600 / vOver : 0
      const away = spec.reps ? ' hors blocs' : ''
      if (base < 0.9 && spec.pace && pOver && pOver >= spec.pace[0] * 0.97) { base = 0.9; good.push(`FC haute mais allure facile respectée (${fmtPace(pOver)}\u00a0/km) : sans doute le terrain ou la chaleur.`) }
      else if (cap && hasHr) (po <= 0.1 ? good : improve).push(po <= 0.1 ? `Allure facile respectée : ${pct(1 - po)} du temps${away} sous ${cap} bpm.` : `${pct(po)} du temps${away} au-dessus de ${cap} bpm : ralentis, ou ajoute des pauses marchées.`)
      baseNote = hasHr ? `${pct(1 - po)} du temps${away} sous ${cap} bpm` : 'Allure seulement : pas de FC'
    } else {
      const tol = (kind === 'recup' ? 0.1 : 0.08) + (pz && outdoor ? 0.05 : 0) + (spec.sprints ? (spec.sprints * 75) / Math.max(1, m.dur) : 0)
      base = clamp(1 - Math.max(0, above - tol) * 2.5)
      const zname = z[allowed].id
      baseNote = `${pct(1 - above)} du temps ${spec.reps ? 'hors blocs ' : ''}en ${allowed === 0 ? 'Z1' : 'Z1–' + zname}`
      if (above <= tol) good.push(`Intensité maîtrisée : ${pct(1 - above)} du temps${spec.reps ? ' hors blocs' : ''} en ${allowed === 0 ? 'Z1' : 'Z1–' + zname}.`)
      else improve.push(`${pct(above)} du temps${spec.reps ? ' hors blocs' : ''} au-dessus de ${zname} (objectif < ${pct(tol)}). ${kind === 'recup' ? 'Une récup doit rester vraiment facile : tout petit braquet, même en côte.' : isRun ? 'Ralentis, trottine ou marche : ce sont les blocs qui font progresser.' : 'Dans les bosses : petit braquet, et accepte de monter lentement.'}`)
      const cap = pz ? spec.capW : hasHr ? spec.capHr : null, unit = pz ? 'W' : 'bpm'
      if (cap && !spec.reps && !spec.sprints) {
        const series = pz ? roll(B.W) : B.H
        const secsOver = sum(series.map((h, i) => (h > cap ? B.D[i] : 0)))
        if (secsOver > 120) { base -= Math.min(0.25, secsOver / 2400); improve.push(`${fmtSecs(secsOver)} au-dessus de ${cap} ${unit} (plafond de la séance).`) }
        else good.push(`Plafond de ${cap} ${unit} respecté.`)
      }
      if (spec.avgHr && m.avgHr && !pz) {
        const [lo, hi] = spec.avgHr, a = m.avgHr
        if (a >= lo && a <= hi) good.push(`FC moyenne ${Math.round(a)} bpm, dans la cible ${lo}–${hi}.`)
        else { base -= Math.min(0.3, (a > hi ? a - hi : lo - a) * 0.03); improve.push(`FC moyenne ${Math.round(a)} bpm, ${a > hi ? 'au-dessus' : 'en dessous'} de la cible ${lo}–${hi}.`) }
      }
      if (spec.watts && m.avgW && B.has.w) {
        const [lo, hi] = spec.watts
        if (m.avgW >= lo - 5 && m.avgW <= hi + 5) good.push(`Puissance moyenne ${Math.round(m.avgW)} W, dans la cible ${lo}–${hi} W.`)
        else improve.push(`Puissance moyenne ${Math.round(m.avgW)} W pour une cible de ${lo}–${hi} W.`)
      }
    }
    // Endurance vraiment trop facile : ça ne fait pas de mal, mais ce n'est plus de l'endurance
    if (['endu', 'long', 'run'].includes(kind) && spec.maxZone !== 0 && !spec.easy) {
      const x = pz ? m.avgW : hasHr ? m.avgHr : null
      if (x && x < z[1].bpmLo * (pz ? 0.75 : 0.85)) { base = Math.min(base, 0.6); improve.push(`Très facile (${Math.round(x)} ${pz ? 'W' : 'bpm'} en moyenne) : ça compte comme de la récupération. Vise le bas de la Z2.`) }
    }
    base = clamp(base)
    I = base
    // Blocs (tempo, seuil, VO2max)
    if (spec.reps && repInfo) {
      const { n, list: L, unit: u } = repInfo, dur = spec.reps.dur
      const cnt = Math.min(n, repInfo.count || 0), s = (x) => (x > 1 ? 's' : ''), byPace = u === '/km'
      const goal = byPace ? `${fmtPace(repInfo.lo)}–${fmtPace(repInfo.hi)}\u00a0/km` : repInfo.hi ? `${repInfo.lo}–${repInfo.hi}\u00a0${u}` : `${repInfo.lo}\u00a0${u} ou plus`
      const how = repInfo.peaks ? ' (comptés sur les pics de FC)' : repInfo.mode === 'hr' ? ' (détection par FC)' : u === 'W' ? ' (jugés en watts)' : byPace ? ' (jugés à l\'allure)' : ''
      parts.reps = { v: repInfo.v, note: `${cnt} bloc${s(cnt)} sur ${n}${how}` }
      // Sortie longue avec blocs : l'endurance reste l'essentiel, le plafond est plus haut
      const low = spec.kind === 'long' || spec.kind === 'run' ? 6 : 3
      caps.push(low + (10 - low) * Math.pow(repInfo.v, 1.4))
      if (!L.length) improve.push(`Aucun bloc de ${fmtRep(dur)} trouvé : c'est le cœur de la séance. Les efforts étaient-ils assez intenses et continus ?`)
      else {
        if (cnt >= n) good.push(`${n} bloc${s(n)} sur ${n} réalisé${s(n)}.`)
        else improve.push(`${cnt} bloc${s(cnt)} sur ${n} : il en manque ${n - cnt} (ou trop court${s(n - cnt)}, ou pas assez intense${s(n - cnt)}).`)
        const short = L.filter((r) => r.dur < r.plan * 0.8).length, apart = L.filter((r) => r.apart).length, joined = L.some((r) => r.k > 1)
        if (short) improve.push(`${short} bloc${s(short)} plus court${s(short)} que prévu.`)
        if (apart) improve.push(`${apart} effort${s(apart)} loin de la série : ça compte beaucoup moins qu'un bloc fait à la suite des autres.`)
        if (joined) improve.push('Blocs enchaînés sans vraie récup : garde les pauses prévues, elles permettent de tenir l\'intensité.')
        if (cnt >= n && repInfo.segs > n + 1 && !repInfo.peaks) improve.push(`${repInfo.segs - n} efforts de plus que prévu : garde-les pour la prochaine séance.`)
        const easyN = L.filter((r) => r.dev < -0.03).length, hardN = L.filter((r) => r.dev > 0.03).length
        if (!easyN && !hardN) good.push(repInfo.peaks ? 'Intensité atteinte sur tous les efforts repérés.' : `Intensité des blocs dans la cible (${goal}).`)
        else if (easyN >= hardN) improve.push(`${easyN} bloc${s(easyN)} trop facile${s(easyN)} pour la cible (${goal}). Fatigue, chaleur ou terrain ? Sinon monte d'un cran.`)
        else improve.push(`${hardN} bloc${s(hardN)} trop dur${s(hardN)} pour la cible (${goal}) : pars un cran plus bas et tiens jusqu'au bout.`)
        data.push(['Blocs', L.map((r, i) => `#${i + 1}${repInfo.peaks ? '' : ' ' + fmtRep(r.dur)}${r.pace ? ` · ${fmtPace(r.pace)} /km` : ''}${r.w ? ` · ${r.w} W` : ''}${r.hr ? ` · ${r.hr} bpm` : ''}${r.hrMax && spec.reps.zone >= 4 ? ` (max ${r.hrMax})` : ''}`).join('\n')])
      }
    }
    // Sprints à fond : comptés au capteur de puissance
    if (spec.sprints) {
      if (drills.sprints == null) next.push('Sprints non vérifiables sans capteur de puissance : la note porte sur le reste de la séance.')
      else {
        const n = Math.min(drills.sprints, spec.sprints), v = n / spec.sprints
        parts.reps = { v, note: `${n} sprint${n > 1 ? 's' : ''} sur ${spec.sprints}` }
        caps.push(3 + 7 * Math.pow(clamp(v / 0.9), 1.4));
        (v >= 0.9 ? good : improve).push(`${n} sprint${n > 1 ? 's' : ''} sur ${spec.sprints} détecté${n > 1 ? 's' : ''}.`)
      }
    }
    // Test 20/30 min
    if (kind === 'test' && spec.testDur) {
      const series = B.has.w ? B.W : B.H
      const bw = bestWindow(series, spec.testDur)
      if (!bw || B.summary) { I = clamp(m.dur >= spec.testDur ? 0.7 : 0.4); improve.push('Analyse du test indisponible sans données détaillées.') }
      else {
        const hrs = nz(slice(B.H, bw.a, bw.b))
        const wins = B.has.w ? slice(B.W, bw.a, bw.b) : null
        const avgHrT = Math.round(mean(hrs))
        const hard = (hrs.length > 0 && avgHrT >= zones[3].bpmLo - 3) || (!!pz && !!wins && mean(wins) >= ftp * 0.95)
        I = hard ? 1 : 0.6
        parts.test = { v: I, note: `Meilleur effort de ${Math.round(spec.testDur / 60)} min : ${[wins && Math.round(mean(wins)) + ' W', hrs.length && avgHrT + ' bpm'].filter(Boolean).join(' · ')}` }
        if (spec.testDur >= 1800 && hrs.length) {
          const last20 = nz(slice(B.H, bw.b - Math.round(1200 / BIN) + 1, bw.b))
          const fcs = Math.round(mean(last20))
          data.push(['FCS estimée', `${fcs} bpm (FC moy. des 20 dernières min)`])
          next.push(`Reporte ta FC au seuil (${fcs} bpm) dans la fiche de la séance (Résultat du test) : zones et allures seront recalculées.`)
        }
        if (wins) {
          const avg = mean(wins)
          if (spec.ftp) {
            const ftp = Math.round(avg * (spec.testDur >= 1800 ? 1 : 0.95))
            data.push(['FTP estimée', `${ftp} W (${ftp >= spec.ftp ? '+' : ''}${Math.round((ftp / spec.ftp - 1) * 100)} % vs ${spec.ftp} W)`])
          } else data.push(['Puissance du test', `${Math.round(avg)} W`])
          const third = Math.floor(wins.length / 3)
          const p1 = mean(wins.slice(0, third)), p3 = mean(wins.slice(-third))
          const ratio = p3 / p1
          if (ratio >= 0.95 && ratio <= 1.08) good.push('Test bien géré : allure régulière du début à la fin.')
          else if (ratio < 0.95) improve.push(`Départ trop rapide : le dernier tiers est ${Math.round((1 - ratio) * 100)} % sous le premier. La prochaine fois, pars 5 % plus bas et accélère à la fin.`)
          else improve.push(`Dernier tiers ${Math.round((ratio - 1) * 100)} % au-dessus du premier : tu avais de la marge, pars un peu plus fort.`)
        }
        if (!hard && hrs.length) improve.push(`FC moyenne de ${avgHrT} bpm sur le test : effort sans doute pas maximal (fatigue ? motivation ?).`)
        if (ctx.prev?.testW && wins) progress.push(`Puissance du test : ${Math.round(mean(wins))} W contre ${ctx.prev.testW} W le ${ddmm(ctx.prev.date)} (${mean(wins) >= ctx.prev.testW ? '+' : ''}${Math.round((mean(wins) / ctx.prev.testW - 1) * 100)} %).`)
      }
    }
    // Test Z2 à FC fixe
    if (kind === 'testB' && spec.hrTarget && !B.summary) {
      const t = spec.hrTarget
      const idx = B.H.map((h, i) => (Math.abs(h - t) <= 3 && i > 120 ? i : -1)).filter((i) => i >= 0)
      const secs = sum(idx.map((i) => B.D[i]))
      if (secs >= 6 * 60) {
        const spd = mean(idx.map((i) => B.V[i]).filter((v) => v > 0))
        const ww = B.has.w ? mean(idx.map((i) => B.W[i])) : null
        data.push([`À ${t} bpm`, `${fmtSecs(secs)} · ${spd ? nf(spd) + ' km/h' : ''}${ww ? ` · ${Math.round(ww)} W` : ''}`])
        good.push(`${fmtSecs(secs)} tenues autour de ${t} bpm : test Z2 exploitable.`)
        if (ctx.prev?.testBSpeed && spd) progress.push(`Vitesse à ${t} bpm : ${nf(spd)} km/h contre ${nf(ctx.prev.testBSpeed)} le ${ddmm(ctx.prev.date)}.`)
        ctx.out && (ctx.out.testBSpeed = Math.round(spd * 10) / 10)
      } else { I *= 0.7; improve.push(`Seulement ${fmtSecs(secs)} autour de ${t} bpm : il faut ~20 min stables pour que le test soit comparable.`) }
    }
    parts.intensity = { v: I, note: (baseNote || 'FC') + (pz ? ' (zones de puissance)' : '') }
    if (kind !== 'free') caps.push(spec.reps ? 6 + 4 * I : 3 + 7 * I)
  } else if (planned && !hasI) {
    parts.intensity = null
    improve.push(B.summary ? 'Pas encore de données détaillées : la note arrive dès qu\'elles sont chargées. Sinon, note ton ressenti (RPE) ci-dessous.' : 'Pas de fréquence cardiaque : intensité non vérifiable. Note ton ressenti (RPE) ci-dessous.')
  }

  // --- Exécution
  const ex = []
  if (!isRun && m.avgCad && spec?.cad !== false && !B.summary) {
    const [lo, hi] = spec?.cad || [80, 100]
    const c = m.avgCad
    ex.push(c >= lo && c <= hi ? 1 : Math.abs(c - (c < lo ? lo : hi)) <= 5 ? 0.7 : 0.4)
    if (c >= lo && c <= hi) good.push(`Cadence moyenne ${Math.round(c)} rpm, dans la cible ${lo}–${hi}.`)
    else if (c < lo) improve.push(`Cadence moyenne ${Math.round(c)} rpm : vise ${lo}–${hi} rpm en mouliant plus, ça soulage les genoux et les muscles.`)
    else improve.push(`Cadence moyenne ${Math.round(c)} rpm, un peu haute pour cette séance.`)
  }
  if (dec && (!kind || STEADY.includes(kind) || kind === 'free')) {
    const d = dec.v
    ex.push(d < 5 ? 1 : d < 8 ? 0.7 : 0.4)
    data.push(['Dérive cardiaque', `${nf(d)} % (${dec.basis}/FC, 2e moitié vs 1re)`])
    if (d < 5) good.push(`Dérive cardiaque de ${nf(d)} % (< 5 %) : bonne endurance aérobie, hydratation et ravito OK.`)
    else if (d < 8) improve.push(`Dérive cardiaque de ${nf(d)} % : correct, mais boire et manger plus régulièrement aide à rester sous 5 %.`)
    else improve.push(`Dérive cardiaque de ${nf(d)} % : fatigue, chaleur, déshydratation ou départ trop rapide. Pars plus doucement et suis le ravito.`)
  }
  if (m.vi && outdoor && (!kind || STEADY.includes(kind)) && B.has.w) {
    ex.push(m.vi <= 1.1 ? 1 : m.vi <= 1.2 ? 0.75 : 0.5)
    if (m.vi > 1.2) improve.push(`Effort irrégulier (indice de variabilité ${nf(m.vi, 2)}) : lisse les relances et les bosses.`)
  }
  if (repInfo?.mode === 'w' && repInfo.list.length >= 2 && !spec.reps.list) {
    const L = repInfo.list, f = L[L.length - 1].w / L[0].w
    ex.push(f >= 0.95 ? 1 : f >= 0.9 ? 0.75 : 0.5)
    if (f >= 0.95) good.push(`Blocs réguliers : le dernier à ${Math.round(f * 100)} % du premier.`)
    else improve.push(`Le dernier bloc est ${Math.round((1 - f) * 100)} % sous le premier : commence un peu plus prudemment.`)
  }
  for (const d of spec?.sprints ? [] : spec?.drills || []) {
    const n = drills[d]
    if (n == null) continue
    const need = d === 'sprints' ? 4 : 5
    ex.push(n >= need ? 1 : n >= 2 ? 0.7 : 0.4)
    const name = { sprints: 'sprints', velo: 'blocs de vélocité (≥ 102 rpm)', force: 'blocs de force (< 66 rpm)' }[d]
    if (n >= need) good.push(`${n} ${name} détectés.`)
    else improve.push(`${n} ${name} détecté${n > 1 ? 's' : ''} sur ~${need + 1} prévus.`)
  }
  parts.execution = ex.length ? { v: mean(ex), note: 'Cadence, régularité, dérive' } : null

  // --- Ressenti
  if (ctx.rpe) {
    if ((STEADY.includes(kind) || kind === 'run') && ctx.rpe >= 6) improve.push(`RPE ${ctx.rpe} sur une séance facile : signe de fatigue. Priorise le sommeil et garde la prochaine séance vraiment facile.`)
    if (HARD.includes(kind) && ctx.rpe <= 5) next.push(`RPE ${ctx.rpe} seulement : tu as de la marge, vise le haut de la zone la prochaine fois.`)
    if (HARD.includes(kind) && ctx.rpe >= 10) next.push('RPE 10 : très dur. Vérifie que tu arrives reposé aux séances clés (sommeil, FC au réveil).')
  }

  // --- Progression (efficacité aérobie vs sorties comparables)
  if (ctx.ef?.ref && ctx.ef.now) {
    const d = (ctx.ef.now / ctx.ef.ref - 1) * 100
    const what = ctx.ef.basis === 'W' ? 'watts par battement' : 'vitesse par battement'
    if (d >= 2) progress.push(`Efficacité aérobie +${nf(d)} % (${what}) par rapport à tes ${ctx.ef.n} dernières sorties comparables : ton moteur progresse.`)
    else if (d <= -4) progress.push(`Efficacité aérobie ${nf(d)} % (${what}) vs tes ${ctx.ef.n} dernières sorties comparables : fatigue, vent ou chaleur ? Surveille ta FC au réveil.`)
    else progress.push(`Efficacité aérobie stable (${d >= 0 ? '+' : ''}${nf(d)} %) vs tes ${ctx.ef.n} dernières sorties comparables.`)
  }
  if (repInfo?.list.length && ctx.prev?.repW && repInfo.mode === 'w') {
    const w = mean(repInfo.list.map((r) => r.w))
    progress.push(`Blocs à ${Math.round(w)} W de moyenne contre ${ctx.prev.repW} W à la dernière séance du même type (${ddmm(ctx.prev.date)}).`)
  } else if (repInfo?.list.length && ctx.prev?.repHr && repInfo.mode === 'hr') {
    progress.push(`FC moyenne des blocs : ${Math.round(mean(repInfo.list.map((r) => r.hr || 0)))} bpm contre ${ctx.prev.repHr} bpm le ${ddmm(ctx.prev.date)}.`)
  }
  if (ctx.out) {
    if (repInfo?.list.length) { ctx.out.repW = repInfo.mode === 'w' ? Math.round(mean(repInfo.list.map((r) => r.w))) : null; ctx.out.repHr = Math.round(mean(repInfo.list.map((r) => r.hr || 0))) || null }
    if (kind === 'test' && B.has.w && spec.testDur) { const bw = bestWindow(B.W, spec.testDur); if (bw && !B.summary) ctx.out.testW = Math.round(bw.v) }
  }

  // --- Hors plan : classement + note d'exécution
  let label = planned ? spec.title : null
  let inferred = null
  if (!planned) {
    const [z1, z2, z3, z4, z5] = m.share
    if (isRun) inferred = 'run'
    else if (!hasI) inferred = 'free'
    else if (z4 + z5 >= 0.08) inferred = z5 >= 0.04 ? 'vo2' : 'seuil'
    else if (z3 >= 0.2) inferred = 'tempo'
    else if (z1 >= 0.7) inferred = 'recup'
    else inferred = m.dur >= 150 * 60 ? 'long' : 'endu'
    label = { recup: 'Sortie de récupération', endu: 'Sortie d\'endurance', long: 'Sortie longue', tempo: m.share[2] < 0.35 ? 'Sortie en zone grise' : 'Sortie tempo', seuil: 'Sortie avec efforts au seuil', vo2: 'Sortie avec efforts intenses', run: 'Course à pied', free: 'Sortie' }[inferred]
    if (ctx.sport === 'other') label = ctx.otherLabel || 'Activité'
  }

  // --- Note
  let score
  if (planned) {
    // Séance avec blocs : les blocs font la moitié de la note
    // (un tiers en sortie longue, où l'endurance compte autant)
    const W = parts.reps && (kind === 'long' || kind === 'run') ? [['duration', 0.25], ['reps', 0.3], ['intensity', 0.3], ['execution', 0.15]] : parts.reps ? [['duration', 0.15], ['reps', 0.5], ['intensity', 0.2], ['execution', 0.15]] : [['duration', 0.3], ['intensity', 0.5], ['execution', 0.2]]
    let s = 0, wt = 0
    for (const [k, w] of W) if (parts[k]) { s += parts[k].v * w; wt += w }
    score = wt ? Math.min((s / wt) * 10, ...caps) : 5
    // Une séance facile ressentie comme dure n'était pas facile
    if ((STEADY.includes(kind) || kind === 'run') && ctx.rpe >= 7) score = Math.max(1, score - (ctx.rpe - 6) * 0.5)
    score = Math.max(1, score)
    // Pas de fausse note : épreuve, ou rien pour juger l'intensité
    if (kind === 'free' || !parts.intensity) score = null
  } else {
    let s = 7.5
    const z3 = m.share[2]
    if (ctx.sport === 'other') s = 7.5
    else if (hasI && !isRun) {
      const blocks = inferred === 'tempo' && !B.summary ? freeBlocks(B, zones, pz) : []
      if (blocks.length >= 2) {
        label = `Sortie avec ${blocks.length} blocs tempo`
        good.push(`${blocks.length} blocs structurés détectés (${blocks.map((r) => fmtRep(r.dur)).join(', ')}) : du vrai travail de tempo, pas de la zone grise.`)
        data.push(['Blocs', blocks.map((r, i) => `#${i + 1} ${fmtRep(r.dur)}${r.w ? ` · ${r.w} W` : ''}${r.hr ? ` · ${r.hr} bpm` : ''}`).join('\n')])
      } else if (inferred === 'tempo' && z3 < 0.35) { s -= 1.5; improve.push(`${pct(z3)} du temps en Z3 sans structure : c'est la « zone grise », trop dure pour récupérer, pas assez pour progresser vite. Soit facile, soit vraiment dur.`) }
      else if (inferred === 'recup' || inferred === 'endu' || inferred === 'long') { s += 0.5; good.push(`Intensité cohérente : ${pct(m.share[0] + m.share[1])} du temps en Z1–Z2.`) }
      else if (inferred === 'seuil' || inferred === 'vo2') good.push(`Efforts intenses : ${pct(m.share[3] + m.share[4])} du temps en Z4–Z5.`)
    }
    if (ex.length) s += (mean(ex) - 0.7) * 3
    if (ctx.restDay) {
      const easy = m.dur <= 75 * 60 && (!hasI || m.share[0] + m.share[1] >= 0.9)
      if (easy) { good.push('Jour de repos prévu, mais sortie courte et facile : ça reste de la récupération active.'); s -= 0.5 }
      else { s -= 2; improve.push('C\'était un jour de repos : le repos fait partie de l\'entraînement, c\'est là que le corps assimile.') }
    }
    if (ctx.extraOnPlanned && !isRun && ctx.sport !== 'other') next.push('Activité en plus de la séance du jour : compte-la dans ta fatigue.')
    score = B.summary && ctx.sport !== 'other' ? null : clamp(s, 2, 9.5)
  }
  if (score != null) score = Math.round(score * 2) / 2

  // --- Prochaine fois / récup
  const effKind = kind || inferred
  if (ctx.next && ctx.next.title) {
    const hardNext = ctx.next.hard
    if (ctx.next.rest) next.push('Demain : repos. C\'est là que tu progresses, profites-en.')
    else if (hardNext && (HARD.includes(effKind) || m.dur >= 150 * 60)) next.push(`Demain : ${ctx.next.title}. Ce soir, repas riche en glucides et couche-toi tôt pour arriver frais.`)
    else next.push(`Demain : ${ctx.next.title}${ctx.next.min ? ` (${fmtSecs(ctx.next.min * 60)})` : ''}.`)
  }
  if (!isRun && ctx.sport !== 'other' && (m.dur >= 90 * 60 || HARD.includes(effKind))) next.push('Dans l\'heure qui suit : 25–30 g de protéines + des glucides (ex. shake whey + banane), et bois ~1,5× le poids perdu.')

  if (B.summary) data.push(['Données', 'Résumé Strava seulement (analyse détaillée dès que les streams sont chargés)'])
  if (m.avgHr) data.push(['FC moyenne / max', `${Math.round(m.avgHr)} / ${maxHr || '—'} bpm`])
  if (m.np && B.has.w) data.push(['Puissance moy. / normalisée', `${Math.round(m.avgW)} / ${Math.round(m.np)} W`])
  if (pz) data.push(['Zones', `Puissance (Z2 ${pz[1].bpmLo}–${pz[1].bpmHi - 1} W, seuil ${pz[3].bpmLo}–${pz[3].bpmHi - 1} W)`])
  if (m.avgCad && !isRun) data.push(['Cadence moyenne', `${Math.round(m.avgCad)} rpm`])

  return {
    planned, score, verdict: kind === 'free' ? 'Épreuve terminée, bravo' : verdictOf(score, planned), label, kind: effKind, kindLabel: KIND_LABEL[effKind] || 'Séance',
    summary: `${fmtSecs(m.dur)}${kmDone ? ` · ${nf(kmDone)} km` : ''}${elev > 50 ? ` · ${Math.round(elev)} m D+` : ''}`,
    parts, share: m.share, worked: ctx.sport === 'other' ? [[label, fmtSecs(m.dur), ctx.otherWhy || 'Activité complémentaire au vélo.']] : workedList(m, { ...drills, elev }),
    good, improve, progress, next, data, limited: B.summary
  }
}

// Efficacité aérobie d'une sortie, comparée aux sorties similaires des 90 derniers jours
export function efFor(a, all) {
  if (!a || !a.avg_hr || (a.moving_time || 0) < 40 * 60 || !/Ride$/.test(a.sport_type)) return null
  const basis = a.device_watts && a.avg_watts ? 'W' : !a.trainer && a.avg_speed ? 'kmh' : null
  if (!basis) return null
  const val = (x) => (basis === 'W' ? (x.np || x.avg_watts) : x.avg_speed * 3.6) / x.avg_hr
  const vpk = (x) => (x.elevation || 0) / Math.max(1, (x.distance || 0) / 1000)
  const t0 = Date.parse(a.start), from = t0 - 90 * 86400000
  const refs = all.filter((x) => x.id !== a.id && Date.parse(x.start) < t0 && Date.parse(x.start) > from && /Ride$/.test(x.sport_type) &&
    x.avg_hr && (x.moving_time || 0) >= 40 * 60 && !!x.trainer === !!a.trainer && Math.abs(x.avg_hr - a.avg_hr) <= 8 &&
    (basis === 'W' ? x.device_watts && x.avg_watts : x.avg_speed && Math.abs(vpk(x) - vpk(a)) < 5)).slice(0, 8)
  if (refs.length < 3) return null
  return { now: val(a), ref: median(refs.map(val)), n: refs.length, basis }
}
