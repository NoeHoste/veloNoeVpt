// Moteur de review de séance (identique dans les deux apps).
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

// Détection des blocs d'effort (puissance si capteur, sinon FC)
// pz : zones de puissance (vélo aux watts) → les blocs sont jugés en watts au lieu de la FC
// Course à blocs avec allure cible (reps.pace = [rapide, lent] en s/km) : blocs détectés sur la vitesse,
// jugés à l'allure (la FC est en retard de 30 à 90 s sur des blocs courts)
const fmtPace = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
function findPaceReps(B, reps) {
  const repBins = Math.round(reps.dur / BIN)
  const V = roll(B.V), moving = V.filter((x) => x > 4)
  if (moving.length < 10) return null
  const [fast, slow] = reps.pace
  // seuil calé sur l'allure visée : un bloc est ce qui va à moins de 10 % de l'allure lente de la cible
  // (les récups trottinées sont bien plus lentes) ; plus robuste que la distribution des vitesses
  const thr = 3600 / (slow * 1.1)
  let segs = segments(V, (x) => x >= thr, 6, Math.max(3, Math.round(repBins * 0.5)))
  if (segs.length > reps.n) segs = [...segs].sort((x, y) => mean(slice(V, y.a, y.b)) - mean(slice(V, x.a, x.b))).slice(0, reps.n).sort((x, y) => x.a - y.a)
  const vHi = 3600 / (fast * 0.97), vLo = 3600 / (slow * 1.03) // bande ± 3 %
  const list = segs.map((s) => {
    const vs = nz(slice(B.V, s.a, s.b)), hrs = nz(slice(B.H, s.a, s.b + 6))
    const pace = vs.length ? Math.round(3600 / mean(vs)) : null
    const dev = !pace ? 1 : pace < fast ? (fast - pace) / fast : pace > slow ? (pace - slow) / slow : 0
    return {
      a: s.a, b: s.b, dur: sum(slice(B.D, s.a, s.b)), pace, dev,
      hr: hrs.length ? Math.round(mean(hrs)) : null, hrMax: hrs.length ? Math.max(...hrs) : null,
      // note du bloc : ± 3 % → 1 ; ± 6 % → 0,7 ; sinon 0,4 (lue comme une part « dans la cible »)
      inZone: dev <= 0.03 ? 1 : dev <= 0.06 ? 0.7 * 0.7 : 0.4 * 0.7,
      above: vs.length ? vs.filter((v) => v > vHi).length / vs.length : 0,
      below: vs.length ? vs.filter((v) => v < vLo).length / vs.length : 0,
      w: null, cad: B.has.cad ? Math.round(mean(nz(slice(B.C, s.a, s.b)))) : null
    }
  })
  return { mode: 'v', list, lo: fast, hi: slow, unit: '/km' }
}

function findReps(B, zones, reps, pz) {
  if (reps.pace && B.has.v && !B.has.w && !B.summary) { const r = findPaceReps(B, reps); if (r) return r }
  const repBins = Math.round(reps.dur / BIN)
  let segs, mode
  if (B.has.w) {
    mode = 'w'
    const W30 = roll(B.W)
    const moving = W30.filter((x) => x > 30)
    const thr = Math.max(otsu(moving), median(moving) * 1.08)
    segs = segments(W30, (x) => x >= thr, 6, Math.max(4, Math.round(repBins * 0.5)))
  } else if (B.has.hr) {
    mode = 'hr'
    const thr = reps.zone >= 4 ? zones[3].bpmLo : zones[reps.zone].bpmLo - 2
    segs = segments(B.H, (x) => x >= thr, 9, Math.max(9, Math.round(repBins * 0.4)))
  } else return { mode: null, list: [] }
  if (segs.length > reps.n) {
    const score = (s) => sum(slice(mode === 'w' ? B.W : B.H, s.a, s.b))
    segs = [...segs].sort((x, y) => score(y) - score(x)).slice(0, reps.n).sort((x, y) => x.a - y.a)
  }
  const lagBins = 12 // la FC met ~1 min à monter
  if (mode === 'w' && pz) {
    const zi = Math.min(reps.zone, 4)
    const lo = pz[zi].bpmLo, hi = zi >= 4 ? null : pz[zi].bpmHi - 1
    const list = segs.map((s) => {
      const ws = slice(B.W, s.a, s.b), hrs = nz(slice(B.H, Math.min(s.a + lagBins, s.b), s.b + 6))
      return {
        a: s.a, b: s.b, dur: sum(slice(B.D, s.a, s.b)),
        hr: hrs.length ? Math.round(mean(hrs)) : null, hrMax: hrs.length ? Math.max(...hrs) : null,
        inZone: ws.filter((w) => w >= lo && (hi == null || w <= hi)).length / ws.length,
        above: hi == null ? 0 : ws.filter((w) => w > hi).length / ws.length,
        w: Math.round(mean(ws)),
        cad: B.has.cad ? Math.round(mean(nz(slice(B.C, s.a, s.b)))) : null
      }
    })
    return { mode, list, lo, hi, unit: 'W' }
  }
  const list = segs.map((s) => {
    const dur = sum(slice(B.D, s.a, s.b)) + (mode === 'hr' ? 45 : 0)
    const hrA = mode === 'w' ? Math.min(s.a + lagBins, s.b) : s.a
    const hrs = nz(slice(B.H, hrA, mode === 'w' ? s.b + 6 : s.b))
    const lo = reps.hrLo ?? zones[Math.min(reps.zone, 4)].bpmLo
    const hi = reps.hrHi ?? (reps.zone >= 4 ? 250 : zones[reps.zone].bpmHi - 1)
    return {
      a: s.a, b: s.b, dur,
      hr: hrs.length ? Math.round(mean(hrs)) : null,
      hrMax: hrs.length ? Math.max(...hrs) : null,
      inZone: hrs.length ? hrs.filter((h) => h >= lo && h <= hi).length / hrs.length : null,
      above: hrs.length ? hrs.filter((h) => h > hi).length / hrs.length : null,
      w: B.has.w ? Math.round(mean(slice(B.W, s.a, s.b))) : null,
      cad: B.has.cad ? Math.round(mean(nz(slice(B.C, s.a, s.b)))) : null
    }
  })
  return { mode, list, lo: reps.hrLo ?? zones[Math.min(reps.zone, 4)].bpmLo, hi: reps.hrHi ?? (reps.zone >= 4 ? null : zones[reps.zone].bpmHi - 1), unit: 'bpm' }
}

function countDrills(B, kind) {
  if (kind === 'sprints') {
    if (!B.has.w) return null
    const np = Math.pow(mean(roll(B.W).map((x) => x ** 4)), 0.25)
    const thr = Math.max(np * 1.9, 450)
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
  const kind = spec?.kind === 'rest' ? null : spec?.kind
  const z = pz || zones

  const drills = {
    sprints: !isRun && realBins.length ? countDrills(B, 'sprints') : null,
    velo: !isRun && realBins.length ? countDrills(B, 'velo') : null,
    force: !isRun && realBins.length ? countDrills(B, 'force') : null
  }

  // --- Durée / distance
  if (planned && spec.min) {
    const r = m.dur / (spec.min * 60)
    const easy = ['recup', 'endu'].includes(kind) && spec.min <= 75
    let d = r >= 0.9 ? (r <= 1.2 ? 1 : clamp(1 - (r - 1.2) * (easy ? 1.5 : 0.8), 0.5)) : clamp((r - 0.4) / 0.5)
    let note = `${fmtSecs(m.dur)} pour ${fmtSecs(spec.min * 60)} prévues (${Math.round(r * 100)} %)`
    if (spec.km && kmDone > 0) {
      const rk = kmDone / spec.km
      d = (d + (rk >= 0.9 ? 1 : clamp((rk - 0.4) / 0.5))) / 2
      note += ` · ${nf(kmDone)} km / ${spec.km}`
    }
    parts.duration = { v: d, note }
    if (r >= 0.9 && r <= 1.2) good.push('Durée respectée.')
    else if (r < 0.9) improve.push(`Séance écourtée (${Math.round(r * 100)} % du temps prévu). Si c'était la fatigue ou la météo, c'était le bon choix ; sinon, garde de la marge pour finir.`)
    else improve.push(`${Math.round((r - 1) * 100)} % de plus que prévu : ${easy ? 'sur une séance facile, rallonger retarde la récupération.' : 'pas grave, mais la progression vient de la régularité, pas des rallonges.'}`)
  }

  // --- Intensité
  const hasHr = B.has.hr
  const hasI = hasHr || !!pz // de quoi juger l'intensité : FC ou puissance
  let I = null, repInfo = null
  const shareAbove = (zi) => sum(m.share.slice(zi))
  if (planned && !hasI && ctx.rpe) {
    I = STEADY.includes(kind) || kind === 'run' ? (ctx.rpe <= 4 ? 1 : ctx.rpe === 5 ? 0.7 : 0.4) : (ctx.rpe >= 7 ? 1 : 0.6)
    parts.intensity = { v: I, note: `Évaluée au ressenti (RPE ${ctx.rpe}) : pas de FC` }
  } else if (planned && hasI) {
    let base = 1, baseNote = ''
    const allowed = spec.maxZone ?? 1
    let above = shareAbove(allowed + 1)
    // séances avec blocs : le temps des blocs n'est pas compté comme « trop dur »
    if (spec.reps) {
      repInfo = findReps(B, zones, spec.reps, pz)
      const repSecs = sum(repInfo.list.map((r) => r.dur))
      above = Math.max(0, above - repSecs / Math.max(1, m.dur))
    }
    if (kind === 'free') { base = 1; baseNote = 'Sortie au feeling' }
    else if (kind === 'run') {
      const cap = spec.capHr
      base = !cap || !m.avgHr || m.avgHr <= cap ? 1 : clamp(1 - (m.avgHr - cap) * 0.06)
      // allure facile respectée (vallonné, chaleur) : la FC seule ne pénalise pas
      const vAvg = mean(nz(B.V)), paceAvg = vAvg > 0 ? 3600 / vAvg : 0
      if (spec.pace && paceAvg && base < 1 && paceAvg >= spec.pace[0] * 0.97) { base = Math.max(base, 0.9); good.push(`Allure moyenne ${fmtPace(paceAvg)} /km, dans l'allure facile : la FC haute vient sans doute du terrain ou de la chaleur.`) }
      baseNote = `FC moy. ${Math.round(m.avgHr || 0)} bpm${cap ? ` (cible < ${cap})` : ''}`
      if (cap && m.avgHr) (m.avgHr <= cap ? good : improve).push(m.avgHr <= cap ? `FC moyenne ${Math.round(m.avgHr)} bpm, sous ${cap} : allure facile respectée.` : `FC moyenne ${Math.round(m.avgHr)} bpm, au-dessus de ${cap} : ralentis ou ajoute des pauses marchées.`)
    } else {
      const tol = kind === 'recup' ? 0.1 : 0.08
      base = clamp(1 - Math.max(0, above - tol) * (kind === 'recup' ? 3 : 4))
      const zname = z[allowed].id
      baseNote = `${pct(1 - above)} du temps ${spec.reps ? 'hors blocs ' : ''}en ${allowed === 0 ? 'Z1' : 'Z1–' + zname}`
      if (above <= tol) good.push(`Intensité maîtrisée : ${pct(1 - above)} du temps${spec.reps ? ' hors blocs' : ''} en ${allowed === 0 ? 'Z1' : 'Z1–' + zname}.`)
      else improve.push(`${pct(above)} du temps${spec.reps ? ' hors blocs' : ''} au-dessus de ${zname} (objectif < ${pct(tol)}). ${kind === 'recup' ? 'Une récup doit rester vraiment facile : tout petit braquet, même en côte.' : 'Dans les bosses : petit braquet, et accepte de monter lentement.'}`)
      const cap = pz ? spec.capW : hasHr ? spec.capHr : null, unit = pz ? 'W' : 'bpm'
      if (cap && !spec.reps) {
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
    base = clamp(base)
    I = base
    // Blocs (tempo, seuil, VO2max)
    if (spec.reps && repInfo) {
      const { n, dur } = spec.reps
      const L = repInfo.list
      const cnt = Math.min(L.length, n) / n
      const durS = L.length ? mean(L.slice(0, n).map((r) => clamp(r.dur / (dur * 0.85)))) : 0
      const zs = L.filter((r) => r.inZone != null)
      let zoneS = null
      const byPace = repInfo.unit === '/km'
      const rl = (v) => (byPace ? fmtPace(v) : v)
      const hitRep = (r) => (byPace ? r.dev <= 0.03 || (r.pace && r.pace < repInfo.lo) : repInfo.unit === 'W' ? r.w >= repInfo.lo * 0.97 : r.hrMax >= repInfo.lo)
      if (zs.length) zoneS = spec.reps.zone >= 4 && !byPace ? zs.filter(hitRep).length / zs.length : mean(zs.map((r) => clamp(r.inZone / 0.7)))
      const rep = zoneS == null ? 0.6 * cnt + 0.4 * durS : 0.4 * cnt + 0.25 * durS + 0.35 * zoneS
      I = 0.65 * rep + 0.35 * base
      parts.reps = { v: rep, note: `${L.length} bloc${L.length > 1 ? 's' : ''} détecté${L.length > 1 ? 's' : ''} pour ${n} prévus${repInfo.mode === 'hr' ? ' (détection par FC)' : repInfo.unit === 'W' ? ' (jugés en watts)' : byPace ? ' (jugés à l\'allure)' : ''}` }
      if (!L.length) improve.push(`Aucun bloc de ${fmtRep(dur)} détecté : ${B.summary ? 'analyse détaillée indisponible (connexion Strava ou données manquantes).' : 'les blocs étaient-ils assez intenses et continus ?'}`)
      else {
        if (L.length >= n) good.push(`${n} blocs sur ${n} réalisés.`)
        else improve.push(`${L.length} bloc${L.length > 1 ? 's' : ''} sur ${n} : ${n - L.length} manquant${n - L.length > 1 ? 's' : ''} (ou pas assez marqué${n - L.length > 1 ? 's' : ''} pour être détecté${n - L.length > 1 ? 's' : ''}).`)
        const short = L.filter((r) => r.dur < dur * 0.8)
        if (short.length) improve.push(`${short.length} bloc${short.length > 1 ? 's' : ''} plus court${short.length > 1 ? 's' : ''} que ${fmtRep(dur)}.`)
        const u = repInfo.unit
        if (byPace) {
          const ok = L.filter((r) => r.dev <= 0.03).length, fastN = L.filter((r) => r.pace && r.pace < repInfo.lo * 0.97).length, slowN = L.filter((r) => r.pace && r.pace > repInfo.hi * 1.03).length
          if (ok === L.length) good.push(`Tous les blocs à l'allure prévue (${rl(repInfo.lo)}–${rl(repInfo.hi)} /km).`)
          else if (fastN > slowN) improve.push(`${fastN} bloc${fastN > 1 ? 's' : ''} plus rapide${fastN > 1 ? 's' : ''} que ${rl(repInfo.lo)} /km : trop vite ne rend pas plus fort, ça fatigue plus. Tiens l'allure prévue.`)
          else improve.push(`${ok}/${L.length} blocs à l'allure prévue (${rl(repInfo.lo)}–${rl(repInfo.hi)} /km) : ${slowN} trop lent${slowN > 1 ? 's' : ''}. Fatigue, chaleur ou terrain ? Sinon monte d'un cran.`)
        } else if (spec.reps.zone >= 4) {
          const hit = L.filter((r) => (u === 'W' ? r.w : r.hrMax) && hitRep(r)).length
          if (u === 'W') {
            if (hit === L.length) good.push(`Toutes les répétitions à ${repInfo.lo} W ou plus : la zone VO2max a bien été touchée.`)
            else improve.push(`${hit}/${L.length} répétitions à ${repInfo.lo} W ou plus : vise un peu plus haut, régulier du début à la fin.`)
          } else if (hit === L.length) good.push(`FC ≥ ${repInfo.lo} bpm atteinte sur toutes les répétitions : la zone VO2max a bien été touchée.`)
          else improve.push(`FC ≥ ${repInfo.lo} bpm atteinte sur ${hit}/${L.length} répétitions : pars un peu plus fort, régulier, assis.`)
        } else if (zs.length) {
          const inZ = mean(zs.map((r) => r.inZone)), ab = mean(zs.map((r) => r.above || 0))
          if (inZ >= 0.65) good.push(`${pct(inZ)} du temps des blocs dans la cible ${repInfo.lo}–${repInfo.hi} ${u}.`)
          else if (ab > 0.25) improve.push(`Blocs trop intenses : ${pct(ab)} du temps au-dessus de ${repInfo.hi} ${u}. ${u === 'W' ? 'Pars un cran plus bas et tiens la puissance jusqu\'au bout.' : 'Pars plus prudemment, la FC monte en retard.'}`)
          else improve.push(`Seulement ${pct(inZ)} du temps des blocs dans ${repInfo.lo}–${repInfo.hi} ${u} : un peu trop facile, monte d'un cran.`)
        }
        data.push(['Blocs', L.map((r, i) => `#${i + 1} ${fmtRep(r.dur)}${r.pace ? ` · ${fmtPace(r.pace)} /km` : ''}${r.w ? ` · ${r.w} W` : ''}${r.hr ? ` · ${r.hr} bpm` : ''}${r.hrMax && spec.reps.zone >= 4 ? ` (max ${r.hrMax})` : ''}`).join('\n')])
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
        const hard = avgHrT >= z[3].bpmLo - 3
        I = hard ? 1 : 0.6
        parts.test = { v: I, note: `Meilleur effort de ${Math.round(spec.testDur / 60)} min : ${wins ? Math.round(mean(wins)) + ' W · ' : ''}${avgHrT} bpm` }
        if (spec.testDur >= 1800) {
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
        if (!hard) improve.push(`FC moyenne de ${avgHrT} bpm sur le test : effort sans doute pas maximal (fatigue ? motivation ?).`)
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
  } else if (planned && !hasI) {
    parts.intensity = null
    improve.push('Pas de fréquence cardiaque : intensité non vérifiable. Note ton ressenti (RPE) ci-dessous.')
  }

  // --- Exécution
  const ex = []
  if (!isRun && m.avgCad) {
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
  if (repInfo?.mode === 'w' && repInfo.list.length >= 2) {
    const L = repInfo.list, f = L[L.length - 1].w / L[0].w
    ex.push(f >= 0.95 ? 1 : f >= 0.9 ? 0.75 : 0.5)
    if (f >= 0.95) good.push(`Blocs réguliers : le dernier à ${Math.round(f * 100)} % du premier.`)
    else improve.push(`Le dernier bloc est ${Math.round((1 - f) * 100)} % sous le premier : commence un peu plus prudemment.`)
  }
  for (const d of spec?.drills || []) {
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
    const W = [['duration', 0.3], ['intensity', 0.5], ['execution', 0.2]]
    let s = 0, wt = 0
    for (const [k, w] of W) if (parts[k]) { s += parts[k].v * w; wt += w }
    score = wt ? (s / wt) * 10 : 5
  } else {
    let s = 7.5
    const z3 = m.share[2]
    if (ctx.sport === 'other') s = 7.5
    else if (hasI && !isRun) {
      const blocks = inferred === 'tempo' && !B.summary ? findReps(B, zones, { n: 12, dur: 300, zone: 2 }, pz).list.filter((r) => r.dur >= 240) : []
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
    score = clamp(s, 2, 9.5)
  }
  score = Math.round(score * 2) / 2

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
    planned, score, verdict: verdictOf(score, planned), label, kind: effKind, kindLabel: KIND_LABEL[effKind] || 'Séance',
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
