// Générateur de plan multi-sport (vélo, course, natation, muscu)
// Périodisation en blocs de 4 semaines (3 de charge + 1 allégée), séances placées pour
// séparer les séances dures, et muscu jambes jamais la veille d'une séance clé.
// Chaque sport a son objectif (lib/goals.js) : il décide des types de séances, du volume
// (montée jusqu'à un pic avant une épreuve), de la sortie longue et de l'affûtage.
import { addDays, diffDays, nextMonday, todayISO } from './dates'
import { ENDURANCE, GYM_SPLITS, GYM_DAYS, KIND, zoneIndex, zonesOf } from '../data/sports'
import { goalOf, raceList, mainRace, planGoalType, taperWeeks, runContext, runPaces, runPeakKm, runLongKm, runMinPeakKm, bikeEventMin, swimMin, gymRx, goalTitle, paceRange, currentVdot, postRaceWeeks, isTrail } from './goals'
import { weekDays } from './setup'
import { dayOrder } from './planStore'
import { triOn, triFormat } from './tri'
import { generateTri, triSession, triRace, triRaceCarbs, triSplits } from './triGen'

const r5 = (v) => Math.round(v / 5) * 5
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const pick = (arr, k) => arr[clamp(k, 0, arr.length - 1)]

// ---------- Repères par niveau (index 0 = débutant … 3 = expert) ----------
const BASE = {
  bike: { endu: [60, 75, 90, 105], longue: [90, 120, 165, 210], q: [60, 70, 80, 90], recup: [40, 45, 50, 60], souple: [45, 50, 60, 60] },
  run: { endu: [30, 40, 45, 55], longue: [40, 60, 80, 95], q: [35, 45, 50, 60], recup: [25, 30, 35, 40], souple: [30, 35, 40, 45] },
  swim: { endu: [30, 40, 50, 60], longue: [40, 50, 65, 75], q: [30, 40, 50, 60], recup: [25, 30, 35, 40], souple: [30, 35, 40, 45], technique: [30, 40, 45, 55] }
}
// Volume hebdomadaire repère (min) sans historique Strava, par niveau
export const WEEKLY = { bike: [180, 330, 480, 660], run: [90, 165, 255, 360], swim: [60, 120, 180, 270] }
// Durée max d'une séance (min) par sport et par rôle, quel que soit le volume demandé
const MAXS = {
  bike: { longue: 360, endu: 210, q: 150, recup: 75, souple: 150 },
  run: { longue: 180, endu: 90, q: 90, recup: 50, souple: 75 },
  swim: { longue: 100, endu: 90, q: 80, recup: 50, souple: 60, technique: 75 }
}
// Hausse de volume jugée raisonnable par rapport à ce qu'on fait déjà (course plus prudente)
export const SAFE_JUMP = { bike: 1.3, run: 1.2, swim: 1.3 }
const RAMP = { bike: 0.08, run: 0.06, swim: 0.08 } // montée max par semaine pendant la mise en route
const RACE_RAMP = { bike: 0.1, run: 0.08, swim: 0.1 } // montée max par semaine de charge vers le pic d'une prépa
const r15 = (v) => Math.round(v / 15) * 15

const isRunRace = (setup, sport) => sport === 'run' && goalOf(setup, 'run').type === 'race' && +goalOf(setup, 'run').km > 0

// Volume hebdo d'un sport :
// - cur : ce qu'on fait déjà (Strava, 12 dernières semaines), sinon null
// - suggested : proposition par défaut (Strava +5 %, sinon repère du niveau ; en prépa course : le pic conseillé)
// - min : volume visé = choix de l'utilisateur (lv.vol) ou la proposition
// En prépa course à pied (peak: true), min est le volume de POINTE : le plan part de start et y monte.
export function weeklyTarget(setup, sport) {
  const lv = setup.levels?.[sport] || {}
  const L = (lv.n || 2) - 1
  const cur = lv.weeklyMin || null
  const kmh = kmPerHour(sport, lv)
  const byKm = lv.volUnit === 'km' && +lv.volKm > 0
  if (isRunRace(setup, sport)) {
    const g = goalOf(setup, 'run')
    const suggested = Math.max(60, r15((runPeakKm(+g.km, L) / kmh) * 60))
    const min = byKm ? Math.max(30, Math.round((lv.volKm / kmh) * 60)) : +lv.vol || suggested
    const from = cur || Math.min(WEEKLY.run[L], min * 0.75)
    const start = lv.fromStart ? min * 0.9 : Math.min(from, min * 0.9)
    return { min, km: byKm ? +lv.volKm : (min / 60) * kmh, kmh, cur, suggested, ramp: 0, rampNeeded: 0, fromStart: !!lv.fromStart, custom: byKm || !!+lv.vol, fromStrava: !!cur, tooHigh: false, peak: true, start, minPeakKm: runMinPeakKm(+g.km) }
  }
  const suggested = Math.max(30, r15(cur ? cur * 1.05 : WEEKLY[sport][L]))
  // Volume choisi en km : converti en minutes avec la vitesse (ou l'allure) d'endurance
  const min = byKm ? Math.max(15, Math.round((lv.volKm / kmh) * 60)) : +lv.vol || suggested
  const from = cur ? cur * 1.05 : min
  const rampNeeded = cur && min > from * 1.05 ? Math.ceil(Math.log(min / from) / Math.log(1 + RAMP[sport])) : 0 // semaines de charge pour y arriver
  // lv.fromStart : l'utilisateur veut son volume dès la 1re semaine, sans montée progressive
  const ramp = lv.fromStart ? 0 : rampNeeded
  return { min, km: byKm ? +lv.volKm : (min / 60) * kmh, kmh, cur, suggested, ramp, rampNeeded, fromStart: !!lv.fromStart && rampNeeded > 0, custom: byKm || !!+lv.vol, fromStrava: !!cur, tooHigh: !!cur && min > cur * SAFE_JUMP[sport] }
}

// Distance parcourue en 1 h d'endurance (km), pour passer d'un volume en km à un volume en temps
export function kmPerHour(sport, lv = {}) {
  const L = (lv.n || 2) - 1
  if (sport === 'bike') return lv.speed || DEFAULT_SPEED[L]
  if (sport === 'run') {
    if (lv.pace) return 3600 / lv.pace
    const E = runPaces(currentVdot(lv).vd).E
    return 7200 / (E[0] + E[1])
  }
  return 2880 / (lv.swimPace || DEFAULT_SWIM[L]) // 100 m en swimPace × 1,25 s
}

// Volume de base de chaque semaine : montée progressive depuis le volume actuel si la cible est bien au-dessus
function volumeCurve(setup, sport, weeks) {
  const { min, cur, ramp } = weeklyTarget(setup, sport)
  if (!ramp) return weeks.map(() => min)
  const from = cur * 1.05
  const n = Math.min(ramp, Math.max(1, Math.round(weeks.length * 0.6)))
  // on ne compte que les semaines de charge : la semaine de récup reprend le niveau atteint
  let i = 0
  return weeks.map((w) => {
    const v = from * Math.pow(min / from, Math.min(1, i / n))
    if (w.phase !== 'Récup') i++
    return v
  })
}

// Montée vers un pic avant une épreuve : semaines de charge de + rate au plus, plateau sur les
// 2 dernières, semaines de récup à −25 %, affûtage, puis reprise après l'épreuve.
const TAPER_V = { 1: [0.55], 2: [0.75, 0.5], 3: [0.8, 0.65, 0.45] }
export function peakCurve(phases, ri, tw, start, peak, rate, post = [{ l: 0.55 }]) {
  start = Math.min(start, peak)
  const loadIdx = phases.map((_, i) => i).filter((i) => i <= ri - tw && phases[i].phase !== 'Récup')
  const nUp = Math.max(1, loadIdx.length - 2)
  const g = Math.max(0, Math.min(rate, Math.pow(peak / start, 1 / nUp) - 1))
  const reach = Math.min(peak, start * Math.pow(1 + g, nUp))
  let j = 0, last = start
  const vols = phases.map((p, i) => {
    if (i > ri) return reach * (post[i - ri - 1]?.l ?? 0.8)
    if (i > ri - tw) return reach * TAPER_V[tw][i - (ri - tw + 1)]
    if (p.phase === 'Récup') return last * 0.75
    last = Math.min(reach, start * Math.pow(1 + g, Math.min(j, nUp)))
    j++
    return last
  })
  return { vols, reach, start, peakWeek: (loadIdx[nUp] ?? loadIdx[loadIdx.length - 1] ?? 0) + 1 }
}

const roleKey = (type) => (['tempo', 'seuil', 'vo2', 'vma', 'q', 'q2', 'allure', 'cotes', 'test'].includes(type) ? 'q' : type)
const baseFor = (sport, type, L) => (BASE[sport][roleKey(type)] || BASE[sport].endu)[L]
const capFor = (sport, type) => MAXS[sport][roleKey(type)] || MAXS[sport].endu
// Durée min réaliste d'une séance (échauffement + série + retour au calme pour les intervalles)
const floorFor = (sport, type) => (roleKey(type) === 'q' ? { bike: 60, run: 45, swim: 30 }[sport] : sport === 'run' ? 20 : 25)

// Facteur d'échelle pour atteindre un volume hebdo avec les séances types d'une semaine de Base
function scaleFor(setup, sport, vol) {
  const lv = setup.levels?.[sport] || {}
  const L = (lv.n || 2) - 1
  const roles = rolesFor((setup.days[sport] || []).length, 'Base', lv.n || 2)
  const typical = roles.reduce((t, r) => t + baseFor(sport, r, L), 0) || 1
  // la sortie longue est plafonnée : on reporte le reste sur les autres séances
  let k = clamp(vol / typical, 0.4, 4)
  for (let it = 0; it < 6; it++) {
    const got = roles.reduce((t, r) => t + Math.min(capFor(sport, r), baseFor(sport, r, L) * k), 0)
    if (got >= vol * 0.98 || roles.every((r) => baseFor(sport, r, L) * k >= capFor(sport, r))) break
    k = clamp(k * vol / got, 0.4, 4)
  }
  return k
}

// Répartit un total hebdo entre les séances quand la sortie longue est fixée par sa propre progression
function distribute(sport, types, total, longMin, L) {
  const others = types.filter((t) => t !== 'longue')
  const rest = Math.max(0, total - (types.includes('longue') ? longMin : 0))
  const base = others.reduce((t, x) => t + baseFor(sport, x, L), 0) || 1
  let k = rest / base
  const dur = (x) => clamp(baseFor(sport, x, L) * k, floorFor(sport, x), capFor(sport, x))
  for (let it = 0; it < 6 && others.length; it++) {
    const got = others.reduce((t, x) => t + dur(x), 0)
    if (Math.abs(got - rest) < rest * 0.03 || got <= 0) break
    k *= rest / got
  }
  return types.map((t) => (t === 'longue' ? longMin : dur(t)))
}

// Aperçu d'une semaine type pour un volume donné : durée moyenne par séance, plafonnée ou non
export function volumePreview(setup, sport, vol = weeklyTarget(setup, sport).min) {
  const lv = setup.levels?.[sport] || {}
  const L = (lv.n || 2) - 1
  const roles = rolesFor((setup.days[sport] || []).length, 'Base', lv.n || 2)
  if (!roles.length) return null
  const k = scaleFor(setup, sport, vol)
  const mins = roles.map((r) => Math.min(capFor(sport, r), Math.max(floorFor(sport, r), baseFor(sport, r, L) * k)))
  const total = mins.reduce((t, m) => t + m, 0)
  return { n: roles.length, avg: r5(total / roles.length), longest: r5(Math.max(...mins)), total: r5(total), capped: total < vol * 0.92, floored: total > vol * 1.12 }
}

// Série de la semaine. Triathlon : elle doit tenir dans la durée prévue (le volume est partagé entre 3 sports),
// et la phase Spécifique continue la progression au lieu de repartir de la plus petite série.
function setOf(list, wk, tri, room, recOf) {
  if (!tri) return pick(list, wk.k)
  const size = ([n, d]) => n * d + (n - 1) * recOf(d)
  let i = clamp(wk.k + (wk.phase === 'Spécifique' ? 2 : 0), 0, list.length - 1)
  while (i > 0 && size(list[i]) > room) i--
  let [n, d] = list[i]
  while (n > 2 && size([n, d]) > room) n--
  return [n, d]
}

export const DEFAULT_SPEED = [22, 25, 28, 31] // km/h vélo en endurance
export const DEFAULT_PACE = [405, 360, 320, 285] // s/km course en endurance
export const DEFAULT_SWIM = [155, 130, 112, 98] // s/100 m nage en endurance

// Séries d'intervalles [n, minutes] par progression
const SETS = {
  bike: {
    tempo: [[[2, 8], [2, 10], [3, 10], [3, 12]], [[3, 10], [3, 12], [3, 15], [2, 20]]],
    seuil: [[[3, 6], [3, 8], [4, 8], [3, 10]], [[3, 8], [4, 8], [3, 12], [2, 15], [2, 20]]],
    vo2: [[[4, 3], [5, 3], [5, 3], [5, 4]], [[5, 3], [5, 4], [6, 4], [6, 4]]]
  },
  run: {
    tempo: [[[2, 8], [2, 10], [3, 8], [2, 12]], [[2, 10], [3, 10], [2, 15], [3, 12]]],
    seuil: [[[4, 4], [4, 5], [5, 5], [4, 6]], [[4, 6], [3, 8], [4, 8], [3, 10], [2, 15]]],
    vma: [[[8, 1], [10, 1], [6, 2], [8, 2]], [[10, 1], [8, 2], [6, 3], [5, 4]]]
  }
}
const REC = { tempo: 5, seuil: 4, vo2: 3, vma: 2 }
// Récup entre blocs : vélo, blocs courts (≤ 8 min) → 3 min ; course (Daniels, cruise intervals) :
// seuil 1 min par 5 min d'effort (au moins 1 min, au ½ min), tempo 2 min, VMA = durée du bloc
const recBike = (type, dur) => (type !== 'vo2' && dur <= 8 ? 3 : REC[type] || 4)
const recRun = (type, dur) => (type === 'vma' ? dur : type === 'seuil' ? Math.max(1, Math.round(dur / 5 * 2) / 2) : 2)
const fmtRec = (r) => String(r).replace('.', ',')
// Séries à l'allure de l'épreuve [répétitions, mètres, récup en min], par distance
const ALLURE = {
  5: [[6, 800, 2], [5, 1000, 2.5], [4, 1200, 3], [3, 1600, 3]],
  10: [[5, 1000, 1.5], [4, 1600, 2], [3, 2000, 2], [3, 3000, 3]],
  21: [[3, 2000, 2], [3, 3000, 2], [2, 5000, 3], [3, 4000, 2], [2, 6000, 3]],
  42: [[3, 3000, 2], [2, 5000, 2], [3, 5000, 2], [2, 8000, 3], [2, 10000, 3]]
}
const COTES = [[6, 1], [8, 1], [6, 1.5], [10, 1], [8, 1.5]]
const distKey = (km) => (km <= 7 ? 5 : km <= 15 ? 10 : km <= 30 ? 21 : 42)
const RACE_NAME = { 5: '5 km', 10: '10 km', 21: 'semi', 42: 'marathon' }

// ---------- Plage du plan ----------
export function planRange(setup, today = todayISO()) {
  const start = setup.start || nextMonday(today)
  let weeks = +setup.goal?.weeks || 12
  const race = mainRace(setup, start)
  if (race) weeks = clamp(Math.ceil((diffDays(start, race.date) + 1) / 7), 3, race.goal.tri ? 52 : 30)
  return { start, weeks, end: addDays(start, weeks * 7 - 1), race }
}

const TAPER_LOAD = { 1: [0.65], 2: [0.85, 0.6], 3: [0.9, 0.75, 0.55] }
// B = longueur d'un bloc : 4 (3 semaines de charge + 1 récup) ou 3 (2 + 1, récup plus fréquente après 50 ans)
export function buildWeeks(W, goal, taperW = 1, B = 4) {
  const out = []
  let blockLoad = 1
  const tw = goal === 'event' && W >= 4 ? clamp(taperW, 1, Math.min(3, W - 3)) : 0
  for (let i = 0; i < W; i++) {
    const pos = i % B
    let phase
    if (tw && i >= W - tw) phase = 'Affûtage'
    else if (pos === B - 1 && i < W - tw - 1) phase = 'Récup' // jamais juste avant l'affûtage
    else {
      const f = W > 1 ? i / (W - 1) : 0
      phase = f < 0.4 ? 'Base' : f < 0.75 || goal === 'health' ? 'Développement' : 'Spécifique'
      if (goal === 'health' && f < 0.5) phase = 'Base'
    }
    if (pos === 0) blockLoad = 1 + 0.05 * Math.floor(i / B)
    const load = phase === 'Affûtage' ? TAPER_LOAD[tw][i - (W - tw)] * Math.min(1.3, blockLoad * 1.1) : phase === 'Récup' ? 0.68 * blockLoad : Math.min(1.3, blockLoad * (B === 3 ? [1, 1.1, 1.1] : [1, 1.08, 1.15, 1.15])[pos])
    out.push({ n: i + 1, phase, load })
  }
  // index de progression dans chaque phase
  const seen = {}
  out.forEach((w) => { w.k = seen[w.phase] = (seen[w.phase] ?? -1) + 1 })
  return out
}

// Contexte d'un sport sur le plan : objectif, épreuve éventuelle (semaine ri), phase de chaque semaine
// (affûtage avant SA propre épreuve, récup juste après), allures en course.
export function sportCtx(setup, weeks, sport) {
  const goal = goalOf(setup, sport)
  const race = raceList(setup, weeks[0]?.start || '').find((r) => r.sport === sport && r.date <= weeks[weeks.length - 1].end) || null
  const ri = race ? weeks.findIndex((w) => race.date >= w.start && race.date <= w.end) : -1
  const tw = ri >= 0 ? clamp(taperWeeks(race, setup), 1, Math.max(1, Math.min(3, ri - 1))) : 0
  const post = race ? postRaceWeeks(race, setup) : []
  const k = {}
  const phases = weeks.map((w, i) => {
    let p = { phase: w.phase, load: w.load, k: w.k, raceWeek: false }
    if (ri >= 0) {
      if (i > ri - tw && i <= ri) p = { phase: 'Affûtage', load: TAPER_LOAD[tw][i - (ri - tw + 1)] * 1.15, raceWeek: i === ri }
      else if (i > ri && i - ri - 1 < post.length) {
        const q = post[i - ri - 1]
        p = q.r ? { phase: 'Récup', load: q.l } : { phase: w.phase, load: Math.min(w.load, q.l), k: w.k }
      }
      else if (i === ri - tw && w.phase === 'Récup') p = { phase: ri - tw > weeks.length * 0.4 ? 'Spécifique' : 'Développement', load: 1.15 }
    }
    if (p.k == null || p.phase !== w.phase) p.k = k[p.phase] = (k[p.phase] ?? -1) + 1
    else k[p.phase] = Math.max(k[p.phase] ?? -1, p.k)
    return p
  })
  const W = ri >= 0 ? ri + 1 : weeks.length
  const lv = setup.levels?.[sport] || {}
  const tri = triOn(setup)
  return { sport, goal, race, ri, tw, post, phases, run: sport === 'run' ? runContext(setup, W) : null, tri, css: tri && sport === 'swim' ? cssOf(lv, (lv.n || 2) - 1) : null, splits: tri ? triSplits(setup, W) : null }
}

// Veille d'épreuve : quelques accélérations courtes pour arriver les jambes vives (pas de fatigue)
export function eveActivation(b, sport) {
  if (sport === 'bike') {
    const steps = [
      { label: 'Endurance', min: b.min - 15, zone: 'Z1–Z2', note: 'Tranquille, vérifie ton vélo et ton matériel' },
      { label: '3 × 1 min', min: 9, zone: 'Z4', note: 'Déblocage : 3 × 1 min au seuil, 2 min faciles entre chaque', reps: { n: 3, dur: 1, rec: 2 } },
      { label: 'Retour au calme', min: 6, zone: 'Z1' }
    ]
    return { ...b, title: `Veille d'épreuve : ${b.min} min + 3×1 min`, steps, target: 'Z1–Z2', why: 'La veille, on ne gagne plus rien en forme : on garde les jambes réveillées sans se fatiguer.' }
  }
  if (sport === 'swim') {
    const steps = [...b.steps, { label: '4 × 25 m vite', dist: 100, zone: 'Z4', note: 'Rapide mais relâché, 30 s de récup' }]
    return { ...b, title: `Veille d'épreuve : ${b.title} + 4×25 m`, steps, m: (b.m || 0) + 100, why: 'La veille, on ne gagne plus rien en forme : on garde de bonnes sensations sans se fatiguer.' }
  }
  return { ...b, title: `Veille d'épreuve : ${b.title}`, why: 'La veille, on ne gagne plus rien en forme : un footing court avec quelques lignes droites pour garder les jambes vives.' }
}

// ---------- Rôles des séances d'une semaine ----------
function rolesFor(n, phase, level, raceWeek = phase === 'Affûtage') {
  if (!n) return []
  const q = phase === 'Récup' ? 'endu' : 'q'
  let r
  if (n === 1) r = phase === 'Base' || phase === 'Récup' ? ['endu'] : ['q']
  else r = ['longue', q, 'endu', level >= 3 && phase === 'Spécifique' ? 'q2' : 'souple', 'recup', 'endu', 'recup'].slice(0, n)
  if (phase === 'Récup') r = r.map((x) => (x === 'q2' ? 'souple' : x))
  if (phase === 'Affûtage') r = r.map((x) => (x === 'longue' && raceWeek ? 'endu' : x === 'q2' ? 'souple' : x))
  if (n === 1 && phase === 'Récup') r = ['endu']
  return r
}

// Type de la séance de qualité selon le sport, la phase, le niveau et l'objectif du sport
export function qType(sport, phase, level, goal, wn) {
  const alt = wn % 2 === 0
  const t = goal.type
  if (sport === 'swim') {
    if (t === 'technique') return phase === 'Spécifique' ? 'seuil' : phase === 'Développement' && alt ? 'seuil' : 'technique'
    if (t === 'health') return phase === 'Base' ? 'technique' : 'seuil'
    if (t === 'speed') return phase === 'Base' ? 'technique' : phase === 'Spécifique' && level >= 2 ? 'vo2' : 'seuil'
    return phase === 'Base' ? 'technique' : 'seuil' // distance
  }
  if (sport === 'run') {
    if (t === 'start') return phase === 'Spécifique' && level >= 2 ? 'tempo' : 'endu'
    if (t === 'health') return phase === 'Base' ? 'tempo' : 'seuil'
    if (t === 'race') {
      const d = distKey(+goal.km)
      if (phase === 'Affûtage') return 'allure'
      // trail : des côtes une semaine sur deux, du début à la phase spécifique
      if (isTrail(goal) && alt && level >= 2) return 'cotes'
      if (phase === 'Base') return d <= 10 && alt && level >= 2 ? 'cotes' : 'tempo'
      if (phase === 'Développement') return d <= 10 ? (alt ? 'vma' : 'seuil') : d === 42 && alt ? 'tempo' : 'seuil'
      return level <= 1 && d >= 21 ? (alt ? 'allure' : 'seuil') : 'allure' // Spécifique : allure de l'épreuve
    }
    if (phase === 'Base' || phase === 'Affûtage' && level <= 1) return alt && level >= 2 ? 'cotes' : 'tempo'
    if (phase === 'Développement' || level <= 1) return alt && level >= 2 ? 'vma' : 'seuil'
    return alt ? 'seuil' : 'vma'
  }
  // vélo
  if (t === 'health') return phase === 'Base' ? 'tempo' : 'seuil'
  if (t === 'endurance') return phase === 'Base' ? 'tempo' : phase === 'Développement' ? (alt ? 'tempo' : 'seuil') : 'seuil'
  if (t === 'event') {
    if (phase === 'Base' || phase === 'Affûtage' && level <= 1) return 'tempo'
    if (phase === 'Développement' || level <= 1) return 'seuil'
    return alt ? 'tempo' : level >= 2 ? 'vo2' : 'seuil' // spécifique : tempo long (allure d'épreuve) et VO2
  }
  // power / progresser
  if (phase === 'Base' || phase === 'Affûtage' && level <= 1) return 'tempo'
  if (phase === 'Développement' || level <= 1) return 'seuil'
  return alt ? 'seuil' : 'vo2'
}
// Seconde séance de qualité (confirmés en phase spécifique)
const q2Type = (sport, goal) => (sport === 'run' && goal.type === 'race' && distKey(+goal.km) <= 10 ? 'seuil' : sport === 'bike' && goal.type === 'power' ? 'vo2' : 'seuil')

// Pénalité d'un jour pour un rôle, selon ce qui est déjà placé dans la semaine
function penalty(day, role, sport, week, own) {
  const at = (d) => week[((d - 1 + 7) % 7) + 1] || []
  const today = at(day), prev = at(day - 1), next = at(day + 1)
  const hard = (l) => l.some((x) => x.hard), long = (l) => l.some((x) => x.long)
  const ownLong = own.longue, ownQ = own.q
  let p = 0
  if (role === 'longue') {
    p += day >= 6 ? 0 : 3
    if (long(today)) p += 4
    if (hard(today)) p += 3
    if (hard(prev)) p += 1
    if (long(next) || long(prev)) p += 2
    if (sport === 'bike' && day === 6) p -= 0.5
    if (sport === 'run' && day === 7) p -= 0.5
  } else if (role === 'q' || role === 'q2') {
    if (ownLong) { const d = (day - ownLong + 7) % 7; if (d === 6) p += 4; if (d === 1) p += 3 }
    if (role === 'q2' && ownQ) { const d = Math.min((day - ownQ + 7) % 7, (ownQ - day + 7) % 7); if (d <= 1) p += 4; else if (d === 2) p += 1 }
    if (hard(today)) p += 4
    if (hard(prev) || hard(next)) p += 2
    if (long(today)) p += 3
    if (long(prev)) p += 2
    if (long(next)) p += 1.5
  } else {
    if (role === 'recup' && ownLong && (day - ownLong + 7) % 7 === 1) p -= 1
    if (role === 'souple' && ownLong && (ownLong - day + 7) % 7 === 1) p -= 0.5
    if (hard(today) || long(today)) p += 1
  }
  return p + day * 0.001
}

// ---------- Contenu d'une séance d'endurance ----------
function enduranceSession({ sport, type, min, lvl, wk, profile, week, want, ctx, wi, plain }) {
  const L = lvl - 1
  const steps = []
  let title = '', target = '', why = '', reps = null, keys = []
  // allure de l'épreuve hors mode triathlon (séance gardée d'un ancien plan) : équivalent classique
  if (type === 'allure' && sport !== 'run') type = sport === 'swim' ? 'seuil' : 'tempo'
  const zone = { endu: 'Z2', longue: 'Z2', recup: 'Z1', souple: 'Z1–Z2', technique: 'Z1–Z2', tempo: 'Z3', seuil: 'Z4', vo2: 'Z5', vma: 'Z5', sprint: 'Z2' }[type]

  if (sport === 'swim') return swimSession({ type, min, L, wk, profile, want })
  if (sport === 'run') return runSession({ type, min, lvl, wk, ctx, wi, W: week.total, plain })

  const g = ctx?.goal || {}
  if (type === 'sprint') {
    // Séries de sprints courts à fond sur un fond d'endurance : récup longue pour repartir frais
    const [sets, n, sec] = [[2, 4, 10], [2, 5, 12], [3, 5, 15], [3, 6, 15]][L]
    const rec = 3, setRec = 6, warm = 20, cool = 10
    const core = Math.round(sets * n * (sec / 60 + rec) + (sets - 1) * (setRec - rec))
    min = Math.max(min, warm + core + cool)
    const extra = min - warm - core - cool
    title = `Sprints ${sets}×${n}×${sec} s`
    keys.push('sprints')
    steps.push({ label: 'Échauffement', min: warm + Math.floor(extra / 2), zone: 'Z1–Z2', note: 'Progressif, avec 3 accélérations de 10 s pour préparer les jambes' })
    steps.push({ label: `${sets} × ${n} sprints de ${sec} s`, min: core, zone: 'Z5', noHr: true, note: `À fond, départ lancé sur un gros braquet. ${rec} min très facile entre chaque sprint, ${setRec} min entre les séries` })
    steps.push({ label: 'Retour au calme', min: cool + Math.ceil(extra / 2), zone: 'Z1' })
    target = 'Z2'
    why = 'Les sprints courts développent la puissance maximale et le recrutement des fibres rapides. Récup longue : chaque sprint doit être aussi puissant que le premier.'
  } else if (['tempo', 'seuil', 'vo2'].includes(type)) {
    const list = SETS.bike[type] || SETS.bike.tempo
    let [n, dur] = setOf(list[L >= 2 ? 1 : 0], wk, ctx?.tri && !plain, Math.max(min * 1.2, 55) - 35, (d) => recBike(type, d))
    if (wk.phase === 'Affûtage') n = Math.max(2, Math.round(n * 0.6))
    const rec = recBike(type, dur)
    const warm = 20, cool = 15
    // Séance longue (ex. distance choisie à la main) : on ajoute des répétitions plutôt
    // que d'allonger l'échauffement, sans dépasser un temps d'effort raisonnable
    const capWork = { tempo: 60, seuil: 40, vo2: 24 }[type] * (L >= 2 ? 1.25 : 1)
    while (wk.phase !== 'Affûtage' && min - warm - cool - (n * dur + (n - 1) * rec) > 25 + dur + rec && (n + 1) * dur <= capWork) n++
    const core = n * dur + (n - 1) * rec
    if (wk.phase === 'Affûtage') min = Math.min(min, warm + core + cool + 20) // affûtage : pas de rallonge
    min = Math.max(min, warm + core + cool)
    const extra = min - warm - core - cool
    const name = { tempo: 'Tempo', seuil: 'Seuil', vo2: 'VO2max' }[type]
    title = `${name} ${n}×${dur} min, récup ${rec} min`
    const climb = g.type === 'event' && +g.elev >= 1000 && type !== 'vo2'
    steps.push({ label: 'Échauffement', min: warm + Math.floor(extra / 2), zone: 'Z1–Z2', note: 'Progressif, avec 2×1 min un peu plus vite' })
    steps.push({ label: `${n} × ${dur} min`, min: core, zone, note: `Récup ${rec} min en Z1 entre chaque${climb ? '. En côte si tu peux : ton épreuve grimpe' : ''}`, reps: { n, dur, rec } })
    steps.push({ label: 'Retour au calme', min: cool + Math.ceil(extra / 2), zone: 'Z1' })
    reps = { n, dur }
    target = zone
    why = {
      tempo: g.type === 'event' && wk.phase === 'Spécifique' ? "Le tempo long, c'est l'allure d'une cyclosportive bien gérée : apprends à la tenir sans te mettre dans le rouge." : g.type === 'power' ? 'Le tempo (sweet spot) monte la FTP en accumulant du temps sous le seuil, sans trop de fatigue.' : "Le tempo habitue le corps à tenir une allure soutenue longtemps : c'est la base de l'endurance « rapide ».",
      seuil: g.type === 'power' ? 'Le seuil est la séance qui fait le plus monter la FTP : régulier, au watt près.' : 'Le seuil repousse le moment où les jambes brûlent : tu tiendras plus vite plus longtemps.',
      vo2: 'Les intervalles VO2max augmentent ton plafond aérobie : la séance la plus dure de la semaine.'
    }[type]
  } else {
    const lbl = { endu: 'Endurance', longue: 'Sortie longue', recup: 'Récupération', souple: 'Endurance souple' }[type] || 'Endurance'
    title = lbl
    if (type === 'longue' && wk.phase === 'Spécifique' && lvl >= 2) {
      const n = g.type === 'event' ? 3 : 2, dur = 15
      title = `${lbl} avec ${n}×${dur} min de tempo`
      reps = { n, dur }
      steps.push({ label: 'Endurance', min: min - n * dur - 5 * (n - 1) - 15, zone: 'Z2', note: g.type === 'event' ? 'Mange toutes les 30 à 40 min, comme le jour J' : '' })
      steps.push({ label: `${n} × ${dur} min tempo`, min: n * dur + 5 * (n - 1), zone: 'Z3', note: 'Dans la dernière heure, sur du plat. Récup 5 min.' })
      steps.push({ label: 'Retour au calme', min: 15, zone: 'Z1' })
    } else {
      steps.push({ label: 'Échauffement', min: 10, zone: 'Z1' })
      let main = min - 15
      if (type === 'endu' && wk.phase !== 'Affûtage' && !plain) {
        const drill = ['sprints', 'velo', 'force'][wk.n % 3]
        if (drill === 'sprints') { title += ' + 6 sprints de 10 s'; keys.push('sprints'); steps.push({ label: 'Corps de séance', min: main, zone: 'Z2', note: '6 sprints de 10 s à fond au milieu, 3 min de récup entre chaque' }); main = 0 }
        if (drill === 'velo') { title += ' + 5×1 min à 105–110 rpm'; keys.push('velo'); steps.push({ label: 'Corps de séance', min: main, zone: 'Z2', note: 'Vélocité : 5×1 min à 105–110 rpm, 2 min normal entre chaque' }); main = 0 }
        if (drill === 'force') { title += ' + force 5×1 min à 50–60 rpm'; keys.push('force'); steps.push({ label: 'Corps de séance', min: main, zone: 'Z2', note: 'Force : 5×1 min assis en côte à 50–60 rpm, 3 min de récup' }); main = 0 }
      }
      const climbNote = type === 'longue' && g.type === 'event' && +g.elev >= 800 ? `Cherche du dénivelé : ton épreuve fait ${g.elev}\u00a0m D+. ` : ''
      if (main > 0) steps.push({ label: type === 'recup' ? 'Tout en souplesse' : 'Corps de séance', min: main, zone, note: type === 'souple' ? 'Cadence 90+ rpm' : type === 'longue' ? climbNote + 'Régulier, ne force pas dans les bosses' : '' })
      steps.push({ label: 'Retour au calme', min: 5, zone: 'Z1' })
    }
    target = zone
    why = {
      endu: "L'endurance facile construit le moteur. Elle doit rester facile : c'est elle qui fait le plus progresser.",
      longue: g.type === 'event' ? `La sortie longue prépare ton épreuve (${goalTitle('bike', g)}) : elle s'allonge semaine après semaine. Mange et bois dès le début, avec ce que tu prendras le jour J.` : 'La sortie longue développe l\'endurance et apprend au corps à utiliser les graisses. Mange et bois dès le début.',
      recup: 'Récupération active : fait circuler le sang sans fatiguer. Si tu es cuit, remplace-la par du repos.',
      souple: 'Séance facile pour accumuler du volume sans fatigue.'
    }[type] || ''
  }
  return { title, min: r5(min), target, steps, why, reps, keys }
}

// ---------- Course à pied : séances avec allures cibles ----------
const mid = (p) => (p[0] + p[1]) / 2
function runSession({ type, min, lvl, wk, ctx, wi, W, plain }) {
  const L = lvl - 1
  const g = ctx.goal, rc = ctx.run
  const P = runPaces(rc.vdAt(wi))
  const steps = []
  let title = '', why = '', reps = null, pace = null
  const zone = { endu: 'Z2', longue: 'Z2', recup: 'Z1', souple: 'Z1–Z2', tempo: 'Z3', seuil: 'Z4', vma: 'Z5', cotes: 'Z5', sprint: 'Z2' }[type] || 'Z2'
  const d = g.type === 'race' ? distKey(+g.km) : null
  const rp = rc.flatPace
  const tf = ctx.tri ? triFormat({ tri: { format: g.tri } }) : null
  const rname = tf ? tf.short : RACE_NAME[d || 10]
  const warm = 15, cool = 10
  const start = g.type === 'start'
  const walkSpan = start ? Math.max(2, Math.round(W * 0.75)) : Math.max(3, Math.round(W / 2))

  if (type === 'sprint') {
    // Sprints courts (80–150 m) à ~95 %, récup complète en marchant : vitesse et foulée
    const [n, sec] = [[6, 15], [8, 15], [10, 20], [10, 25]][L]
    const rec = 2
    const core = Math.round(n * (sec / 60 + rec))
    min = Math.max(min, warm + core + cool)
    const extra = min - warm - core - cool
    title = `Sprints ${n}×${sec} s`
    steps.push({ label: 'Échauffement', min: warm + Math.floor(extra / 2), zone: 'Z1–Z2', note: 'Footing + gammes (montées de genoux, talons-fesses) et 3 accélérations progressives', pace: P.E })
    steps.push({ label: `${n} sprints de ${sec} s`, min: core, zone: 'Z5', noHr: true, note: `Vite mais relâché (~95 %), sur du plat. ${rec} min de récup en marchant entre chaque` })
    steps.push({ label: 'Retour au calme', min: cool + Math.ceil(extra / 2), zone: 'Z1', pace: P.R })
    pace = P.E
    why = 'Les sprints courts améliorent la vitesse, la foulée et l\'économie de course, sans grosse fatigue : récup complète, chaque sprint doit être aussi rapide que le premier.'
  } else if (['tempo', 'seuil', 'vma'].includes(type)) {
    const list = SETS.run[type]
    let [n, dur] = setOf(list[L >= 2 ? 1 : 0], wk, tf && !plain, Math.max(min * 1.2, 42) - 25, (d) => recRun(type, d))
    if (wk.phase === 'Affûtage') n = Math.max(2, Math.round(n * 0.6))
    const rec = recRun(type, dur)
    const capWork = { tempo: 60, seuil: 40, vma: 20 }[type] * (L >= 2 ? 1.25 : 1)
    while (wk.phase !== 'Affûtage' && min - warm - cool - (n * dur + (n - 1) * rec) > 25 + dur + rec && (n + 1) * dur <= capWork) n++
    const core = n * dur + (n - 1) * rec
    if (wk.phase === 'Affûtage') min = Math.min(min, warm + core + cool + 20) // affûtage : pas de rallonge
    min = Math.max(min, warm + core + cool)
    const extra = min - warm - core - cool
    pace = { tempo: P.Tp, seuil: P.T, vma: P.I }[type]
    title = `${{ tempo: 'Tempo', seuil: 'Seuil', vma: 'VMA' }[type]} ${n}×${dur} min, récup ${fmtRec(rec)} min`
    steps.push({ label: 'Échauffement', min: warm + Math.floor(extra / 2), zone: 'Z1–Z2', note: 'Footing + 3 accélérations progressives', pace: P.E })
    steps.push({ label: `${n} × ${dur} min`, min: core, zone, note: `Récup ${fmtRec(rec)} min en trottinant entre chaque`, reps: { n, dur, rec }, pace })
    steps.push({ label: 'Retour au calme', min: cool + Math.ceil(extra / 2), zone: 'Z1', pace: P.R })
    reps = { n, dur }
    why = {
      tempo: "Le tempo habitue le corps à tenir une allure soutenue longtemps : « confortablement dur », tu peux dire quelques mots.",
      seuil: 'Le seuil repousse le moment où les jambes brûlent : tu tiendras plus vite plus longtemps. Régulier, sans finir à bloc.',
      vma: 'La VMA développe ta vitesse maximale aérobie : courte, intense, régulière. Le dernier bloc doit être aussi rapide que le premier.'
    }[type]
  } else if (type === 'allure') {
    const list = ALLURE[d || 10]
    const p = rp || P.T[0]
    let i = clamp(wk.phase === 'Affûtage' ? 0 : wk.k - (L === 0 ? 1 : 0), 0, list.length - 1)
    // triathlon : une série plus courte plutôt que 2 grosses répétitions si la séance est courte
    if (tf && !plain) while (i > 0 && list[i][0] * (list[i][1] / 1000 * p / 60 + list[i][2]) > Math.max(min, 45) - 18) i--
    let [n, m, rec] = list[i]
    if (wk.phase === 'Affûtage') n = Math.max(2, n - 1)
    const dur = Math.round(((m / 1000) * p) / 6) / 10 // minutes, 1 décimale
    let core = n * dur + (n - 1) * rec
    // pas plus de ~40 % de la séance (60 % au marathon) à l'allure de l'épreuve
    const maxCore = tf && !plain ? Math.max(min, 45) - 20 : Math.max(min, 60) * (d === 42 ? 0.75 : 0.7)
    while (core > maxCore && n > 2) { n--; core = n * dur + (n - 1) * rec }
    if (wk.phase === 'Affûtage') min = Math.min(min, warm + core + cool + 20)
    min = Math.max(min, warm + core + cool)
    const extra = min - warm - core - cool
    pace = [p, p]
    title = `Allure ${rname} ${n}×${m >= 1000 && m % 1000 === 0 ? `${m / 1000} km` : `${m} m`}`
    steps.push({ label: 'Échauffement', min: r5(warm + extra / 2), zone: 'Z1–Z2', note: 'Footing + 3 accélérations progressives', pace: P.E })
    steps.push({ label: `${n} × ${m >= 1000 && m % 1000 === 0 ? `${m / 1000} km` : `${m} m`}`, min: Math.round(core), zone: d <= 5 ? 'Z5' : d === 10 ? 'Z4–Z5' : d === 21 ? 'Z4' : 'Z3', note: rec ? `À l'allure de ton objectif. Récup ${String(rec).replace('.', ',')} min en trottinant` : "À l'allure de ton objectif, d'une traite", reps: { n, dur, rec }, pace })
    steps.push({ label: 'Retour au calme', min: r5(cool + extra / 2), zone: 'Z1', pace: P.R })
    reps = { n, dur }
    why = `Séance à l'allure de ton objectif (${paceRange(pace)}) : le corps apprend à la tenir et tu la mémorises. ${wk.phase === 'Affûtage' ? 'Peu de volume : juste pour garder les jambes vives.' : 'Elle grandit semaine après semaine.'}`
  } else if (type === 'cotes') {
    let [n, dur] = pick(COTES, wk.k)
    const rec = Math.round(dur * 1.5 * 10) / 10
    const core = n * dur + (n - 1) * rec
    if (wk.phase === 'Affûtage') min = Math.min(min, warm + core + cool + 20) // affûtage : pas de rallonge
    min = Math.max(min, warm + core + cool)
    const extra = min - warm - core - cool
    title = `Côtes ${n}×${String(dur).replace('.', ',')} min`
    steps.push({ label: 'Échauffement', min: r5(warm + extra / 2), zone: 'Z1–Z2', note: "Footing jusqu'au pied d'une côte de 5 à 8 %", pace: P.E })
    steps.push({ label: `${n} × ${String(dur).replace('.', ',')} min en côte`, min: Math.round(core), zone: 'Z5', note: 'Montée dynamique (genoux hauts, bras actifs), redescente en trottinant', reps: { n, dur, rec } })
    steps.push({ label: 'Retour au calme', min: r5(cool + extra / 2), zone: 'Z1', pace: P.R })
    reps = { n, dur }
    why = 'Les côtes renforcent les jambes et la foulée (c\'est de la muscu spécifique) et préparent les séances de vitesse, avec peu de risque de blessure.'
  } else if ((type === 'endu' || type === 'longue' || type === 'recup' && start) && (start || lvl === 1) && wk.n <= walkSpan) {
    // Débutant : alternance course / marche, la part de course grandit chaque semaine
    const seq = start ? [1, 2, 3, 4, 5, 6, 8, 10, 12, 15] : [3, 4, 5, 6, 8, 10]
    const run = seq[Math.min(seq.length - 1, Math.floor(((wk.n - 1) / Math.max(1, walkSpan - 1)) * (seq.length - 1)))]
    const walk = run <= 3 ? 2 : 1
    const n = Math.max(run >= 8 ? 2 : 3, Math.round((min - 5) / (run + walk)))
    min = n * (run + walk) + 5
    title = `Course/marche ${n}×(${run} min course + ${walk} min marche)`
    steps.push({ label: 'Marche rapide', min: 5, zone: 'Z1' })
    steps.push({ label: `${n} × (${run} min / ${walk} min)`, min: n * (run + walk), zone: 'Z2', note: 'Course lente : tu dois pouvoir parler. Marche active entre chaque.', pace: [P.E[1], P.E[1] + 30] })
    why = start ? "L'alternance laisse aux tendons et aux os le temps de s'adapter : le cardio progresse plus vite qu'eux. La part de course grandit chaque semaine." : "L'alternance laisse aux tendons et aux os le temps de s'adapter : le cardio progresse plus vite qu'eux."
  } else if (start && type === 'longue' && wk.n === W) {
    title = 'Objectif : 30 min sans t\'arrêter'
    min = Math.max(min, 40)
    steps.push({ label: 'Marche rapide', min: 5, zone: 'Z1' })
    steps.push({ label: '30 min de course continue', min: 30, zone: 'Z2', note: 'Tout doucement : si tu peux parler, c\'est la bonne allure.', pace: [P.E[1], P.E[1] + 30] })
    steps.push({ label: 'Marche', min: min - 35, zone: 'Z1' })
    why = "C'est le jour de ton objectif : courir 30 minutes d'affilée. Lent, c'est parfait."
  } else {
    const lbl = { endu: 'Footing', longue: 'Sortie longue', recup: 'Footing récupération', souple: 'Footing souple' }[type] || 'Footing'
    title = lbl
    pace = type === 'recup' ? P.R : type === 'longue' ? P.L : P.E
    const mpKm = type === 'longue' && g.type === 'race' && wk.phase === 'Spécifique' && d >= 21 && wk.n % 2 === 0 ? pick(d === 42 ? [6, 8, 10, 12, 14, 16] : [3, 4, 5, 6, 8], wk.k) : 0
    if (mpKm && rp) {
      let blk = (mpKm * rp) / 60
      if (blk > min * (tf ? 0.35 : 0.5)) blk = min * (tf ? 0.35 : 0.5)
      const km = Math.round((blk * 60) / rp)
      blk = (km * rp) / 60
      title = `Sortie longue dont ${km} km à allure ${rname}`
      steps.push({ label: 'Endurance', min: r5(min - blk - 5), zone: 'Z2', pace: P.L })
      steps.push({ label: `${km} km à allure ${rname}`, min: Math.round(blk), zone: d === 42 ? 'Z3' : 'Z4', note: 'Sur la fin, quand la fatigue est là : comme le jour J. Teste ton ravito.', pace: [rp, rp] })
      steps.push({ label: 'Retour au calme', min: 5, zone: 'Z1', pace: P.R })
      reps = { n: 1, dur: Math.round(blk) }
    } else if (type === 'longue' && wk.phase === 'Spécifique' && lvl >= 2 && g.type !== 'race' && g.type !== 'health') {
      const n = 2, dur = 10
      title = `Sortie longue avec ${n}×${dur} min de tempo`
      reps = { n, dur }
      steps.push({ label: 'Endurance', min: min - n * dur - 5 - 15, zone: 'Z2', pace: P.L })
      steps.push({ label: `${n} × ${dur} min tempo`, min: n * dur + 5, zone: 'Z3', note: 'Dans le dernier tiers. Récup 5 min.', pace: P.Tp })
      steps.push({ label: 'Retour au calme', min: 15, zone: 'Z1', pace: P.R })
    } else {
      let note = type === 'longue' ? 'Régulier, à l\'aise : tu dois pouvoir parler' : type === 'recup' ? 'Vraiment lent : la récup se fait à petite allure' : 'Allure conversation'
      if (type === 'longue' && g.type === 'race' && d <= 10 && wk.phase === 'Spécifique') note = 'Les 10 dernières minutes un peu plus vite (progressif)'
      if (type === 'longue' && isTrail(g)) note = `Sur sentier avec du dénivelé si tu peux (ton trail fait ${g.elev}\u00a0m D+) : à l'effort, marche dans les montées raides`
      if (type === 'endu' && !plain && wk.phase !== 'Affûtage' && lvl >= 2 && wk.n % 2) { title += ' + 6 lignes droites'; note += '. À la fin : 6 accélérations de 20 s, retour en marchant' }
      if (type === 'endu' && wk.phase === 'Affûtage' && ctx.phases?.[wi]?.raceWeek) { title += ' + 4 lignes droites'; note = 'Footing court pour garder les jambes vives : 4 accélérations de 15 s à la fin' }
      steps.push({ label: type === 'recup' ? 'Tout en souplesse' : 'Footing', min, zone, note, pace })
    }
    why = {
      endu: "L'endurance facile construit le moteur. Elle doit rester facile : c'est elle qui fait le plus progresser. Environ 80 % de ta semaine se court à cette allure.",
      longue: tf ? 'La course longue construit la solidité des jambes pour courir après le vélo. En triathlon elle reste raisonnable : le vélo apporte déjà beaucoup d\'endurance, sans les chocs.' : g.type === 'race' ? `La sortie longue est la clé de ta prépa (${goalTitle('run', g)}) : elle s'allonge peu à peu jusqu'à ~${runLongKm(+g.km, L)}\u00a0km. Lente, sauf les blocs indiqués.` : "La sortie longue développe l'endurance et apprend au corps à utiliser les graisses.",
      recup: 'Récupération active : fait circuler le sang sans fatiguer. Si tu es cuit, remplace-la par du repos.',
      souple: 'Footing facile pour accumuler du volume sans fatigue.'
    }[type] || ''
  }
  return { title, min: r5(min), target: type === 'sprint' ? 'Z2' : steps.find((x) => x.reps)?.zone || zone, steps, why, reps, keys: [], pace }
}

// Distance d'une séance de course : somme des étapes à leur allure
function runKm(steps, P) {
  const sec = steps.reduce((t, x) => t + (x.min || 0) * 60 / (x.pace ? mid(x.pace) : x.reps ? P.I[1] * 1.1 : mid(P.R)), 0)
  return Math.round(sec * 10) / 10
}

// Allure seuil en natation (CSS, s/100 m) : saisie (test 400 m / 200 m), sinon ~8 s plus vite que l'allure
// d'endurance (Strava ou niveau). Les séances sont données à l'allure aux 100 m : la FC est peu fiable dans l'eau.
export const cssOf = (lv = {}, L = 1) => Math.round(+lv.css || (lv.swimPace || DEFAULT_SWIM[L]) - 8)
const sp = (css, a, b) => [css + a, css + b]
function swimSession({ type, min, L, wk, profile, want }) {
  const pace = profile.swimPace || DEFAULT_SWIM[L]
  const css = cssOf(profile, L)
  const total = want ? Math.max(500, Math.round(want / 100) * 100) : Math.max(800, Math.round((min * 60) / (pace * 1.25)) * 100)
  const warm = total >= 2000 ? 400 : total < 800 ? 100 : 300, cool = total < 800 ? 100 : 200
  const steps = [{ label: 'Échauffement', dist: warm, zone: 'Z1', note: 'Nage variée, souple' }]
  let title, reps = null, why
  let main = total - warm - cool
  if (type === 'technique') {
    steps.push({ label: '8 × 50 m éducatifs', dist: 400, zone: 'Z1–Z2', note: 'Rattrapé, poings fermés, 6 battements / 1 bras — 15 s de récup' })
    main -= 400
    const n = Math.max(2, Math.round(main / 100))
    steps.push({ label: `${n} × 100 m`, dist: n * 100, zone: 'Z2', note: 'Allure souple, focus sur la glisse, 15 s de récup', swimPace: sp(css, 10, 14) })
    title = `Technique + ${n}×100 m`
    why = 'La technique est le premier levier de progrès en natation : mieux glisser coûte moins d\'énergie.'
  } else if (type === 'sprint') {
    const n = [6, 8, 10, 12][L]
    steps.push({ label: `${n} × 25 m sprint`, dist: n * 25, zone: 'Z5', note: 'À fond, départ poussée au mur — 40 s de récup', swimPace: sp(css, -12, -8) })
    main -= n * 25
    if (main >= 100) steps.push({ label: `${Math.round(main / 50) * 50} m souple`, dist: Math.round(main / 50) * 50, zone: 'Z2', note: 'Récupère en nageant long et relâché', swimPace: sp(css, 10, 14) })
    title = `Sprints ${n}×25 m`
    why = 'Des sprints très courts pour la puissance et la fréquence de bras, avec une vraie récup entre chaque.'
  } else if (type === 'seuil' || type === 'vo2') {
    const sets = type === 'seuil' ? [[8, 100, 20], [6, 150, 20], [5, 200, 20], [4, 300, 30]] : [[12, 50, 30], [10, 100, 40], [8, 100, 30], [6, 150, 45]]
    let [n, d, r] = pick(sets, wk.k)
    if (L === 0) n = Math.max(4, Math.round(n * 0.7))
    steps.push({ label: `${n} × ${d} m`, dist: n * d, zone: type === 'seuil' ? 'Z4' : 'Z5', note: `${type === 'seuil' ? 'Allure seuil (soutenue, régulière)' : 'Rapide'} — ${r} s de récup`, swimPace: type === 'seuil' ? sp(css, 0, 3) : sp(css, -6, -3) })
    main -= n * d
    if (main >= 200) steps.push({ label: `${main} m pull-buoy`, dist: main, zone: 'Z2', note: 'Souple, travail des bras', swimPace: sp(css, 8, 12) })
    title = `${type === 'seuil' ? 'Seuil' : 'Vitesse'} ${n}×${d} m`
    reps = { n, dur: Math.round((d / 100) * pace / 60) }
    why = type === 'seuil' ? "Le seuil (CSS) est l'allure que tu peux tenir longtemps : c'est elle qui fait progresser le plus vite." : 'Des répétitions rapides pour gagner en vitesse et en puissance de nage.'
  } else {
    const n = Math.max(2, Math.round(main / 200))
    steps.push({ label: type === 'longue' ? `${n * 200} m continu` : `${n} × 200 m`, dist: n * 200, zone: type === 'recup' ? 'Z1' : 'Z2', note: type === 'longue' ? 'Régulier, respiration tous les 3 temps' : '20 s de récup, allure régulière', swimPace: type === 'recup' ? sp(css, 14, 20) : sp(css, 8, 12) })
    main = n * 200
    // le titre donne le bloc principal ; la distance affichée à côté est le total (échauffement et retour au calme compris)
    title = type === 'longue' ? `Nage longue · ${n * 200} m continu` : type === 'recup' ? 'Nage récupération' : `Endurance ${n}×200 m`
    why = "L'endurance en natation améliore l'efficacité respiratoire et la régularité."
  }
  steps.push({ label: 'Retour au calme', dist: cool, zone: 'Z1', note: 'Dos ou brasse coulée' })
  const dist = steps.reduce((s, x) => s + (x.dist || 0), 0)
  return { title, min: r5((dist / 100) * pace * 1.25 / 60), dist, target: steps[1].zone, steps, why, reps, keys: [], css }
}

// Glucides visés pendant la séance (g)
// Glucides visés pendant une séance. Au-delà de ~60 g/h, il faut un mélange glucose + fructose
// (deux transporteurs intestinaux) : `gf` = les produits de l'utilisateur en contiennent.
export function carbsFor(sport, type, min, lvl, gf = false) {
  if (sport === 'swim' || sport === 'gym') return 0
  const h = min / 60, hard = !!KIND[type]?.hard
  let gph
  if (sport === 'bike') gph = min < 60 ? 0 : min <= 75 ? (hard ? 40 : 20) : min <= 105 ? 40 : min <= 150 ? 60 : gf ? (lvl >= 3 ? 90 : 80) : 60
  else gph = min < 60 ? 0 : min <= 80 ? (hard ? 30 : 20) : min <= 120 ? 40 : gf ? (lvl >= 3 ? 70 : 60) : 55
  if (lvl <= 1) gph = Math.min(gph, 60)
  return r5(gph * h)
}
const gfOf = (setup) => !!setup?.fuel?.gf
// Recalcule les glucides d'une séance avec les produits de l'utilisateur
export const withCarbs = (s, setup) => (s.sport === 'swim' || s.sport === 'gym' ? s : s.type === 'race' && triOn(setup) ? { ...s, carbs: triRaceCarbs(s.sport, triFormat(setup).id, s.min, gfOf(setup), setup.levels?.[s.sport]?.n || 2) } : { ...s, carbs: carbsFor(s.sport, s.type, s.min, setup.levels?.[s.sport]?.n || 2, gfOf(setup)) })
// Entraîner l'intestin : sur les sorties longues des 8 semaines avant une épreuve, le débit de glucides
// monte de 5 g/h par semaine vers celui du jour J
export function gutTraining(sessions, ctxs) {
  Object.values(ctxs).forEach((ctx) => {
    if (ctx.ri < 0) return
    const race = sessions.find((x) => x.sport === ctx.sport && x.type === 'race')
    const R = race && race.min ? (race.carbs / race.min) * 60 : 0
    if (R <= 40) return
    sessions.forEach((x, i) => {
      const wi = x.week - 1, before = ctx.ri - wi
      if (x.sport !== ctx.sport || !x.long || x.type === 'race' || x.min < 90 || before < 1 || before > 8) return
      const rate = R - 5 * (before - 1), cur = (x.carbs / x.min) * 60
      if (rate <= cur + 2) return
      sessions[i] = { ...x, carbs: r5(rate * x.min / 60), gut: Math.round(rate), why: `${x.why} Entraîne ton ravito de course : vise ${Math.round(rate)}\u00a0g de glucides par heure (jour J : ${Math.round(R)}\u00a0g/h).` }
    })
  })
  return sessions
}

// Distance prévue (km pour vélo/course, m pour natation)
function distanceFor(sport, type, min, profile, L) {
  if (sport === 'bike') {
    const v = profile.speed || DEFAULT_SPEED[L]
    const f = { recup: 0.85, souple: 0.92, longue: 0.97, tempo: 1.02, seuil: 1.02, allure: 1.04, vo2: 0.95, sprint: 0.95 }[type] || 1
    return Math.round(((v * f * min) / 60) * 2) / 2
  }
  if (sport === 'run') {
    const p = 3600 / kmPerHour('run', profile)
    const f = { recup: 1.1, souple: 1.05, longue: 1.03, tempo: 0.93, seuil: 0.92, vma: 0.95, allure: 0.92, cotes: 1.05, sprint: 1.08 }[type] || 1
    return Math.round(((min * 60) / (p * f)) * 10) / 10
  }
  return null
}

// ---------- Construction d'une séance (aussi utilisée pour recalculer une séance modifiée) ----------
export function buildEndurance({ sport, type, min, lvl, wk, lv, W, date, dist, ctx, wi, plain, brick }) {
  const L = lvl - 1
  // triathlon : contenu propre (natation, allure de l'épreuve, sortie longue, course enchaînée), sinon la séance classique
  const s = triSession({ sport, type, min, lvl, wk, lv, ctx, wi, want: sport === 'swim' ? dist : null, brick, plain }) || enduranceSession({ sport, type, min, lvl, wk, profile: lv, week: { total: W }, want: sport === 'swim' ? dist : null, ctx, wi, plain })
  const d = sport === 'swim' ? s.dist : sport === 'run' ? runKm(s.steps, runPaces(ctx.run.vdAt(wi))) : distanceFor(sport, type, s.min, lv, L)
  return {
    date, week: wk.n, phase: wk.phase, sport, type,
    title: s.title, min: s.min, km: sport === 'swim' ? null : dist || d, m: sport === 'swim' ? d : null,
    target: s.target, steps: s.steps, why: s.why, reps: s.reps, keys: s.keys, pace: s.pace || null,
    hard: !!KIND[type]?.hard, long: type === 'longue', ...(s.repZ != null ? { repZ: s.repZ } : {}),
    carbs: carbsFor(sport, type, s.min, lvl)
  }
}

// A4 : test de terrain (début de bloc, après une semaine de récup) pour remettre à jour FTP, VDOT, seuils, CSS
export function buildTest({ sport, wk, date, lvl, lv, ctx, wi }) {
  const L = lvl - 1
  const base = { date, week: wk.n, phase: wk.phase, sport, type: 'test', hard: true, long: false, keys: [], reps: null }
  if (sport === 'bike') {
    const steps = [
      { label: 'Échauffement', min: 20, zone: 'Z1–Z2', note: 'Avec 3 × 1 min vite, 1 min facile entre' },
      { label: '5 min à fond', min: 5, zone: 'Z5', note: 'Vide les réserves rapides : le test de 20 min sera plus juste' },
      { label: 'Récupération', min: 10, zone: 'Z1' },
      { label: '20 min à fond', min: 20, zone: 'Z4–Z5', note: 'Le plus régulier possible : pars un peu en dessous, accélère dans les 5 dernières minutes' },
      { label: 'Retour au calme', min: 10, zone: 'Z1' }
    ]
    return { ...base, title: 'Test FTP 20 min', min: 65, km: distanceFor('bike', 'endu', 65, lv, L), target: 'Z4', steps, carbs: carbsFor('bike', 'seuil', 65, lvl),
      why: 'Test de 20 min : FTP ≈ 95 % de ta puissance moyenne, et ta FC moyenne des 10 dernières minutes ≈ ta FC au seuil à vélo. Entre le résultat dans la fiche pour recaler tes zones et la suite du plan.' }
  }
  if (sport === 'run') {
    const P = runPaces(ctx.run.vdAt(wi))
    const steps = [
      { label: 'Échauffement', min: 15, zone: 'Z1–Z2', pace: P.E, note: 'Puis 4 accélérations progressives de 20 s' },
      { label: '30 min à fond, seul', min: 30, zone: 'Z4', pace: P.T, note: 'Le plus régulier possible, sur du plat : note la distance et la FC moyenne des 20 dernières minutes' },
      { label: 'Retour au calme', min: 10, zone: 'Z1', pace: P.E }
    ]
    return { ...base, title: 'Test 30 min', min: 60, km: runKm(steps, P), target: 'Z4', steps, pace: P.T, carbs: 0,
      why: 'Test de 30 min (Friel) : la distance donne ta forme du moment (VDOT, donc tes allures), la FC moyenne des 20 dernières minutes ta FC au seuil en course. Entre le résultat dans la fiche.' }
  }
  const css = cssOf(lv, L)
  const steps = [
    { label: 'Échauffement', dist: 400, zone: 'Z1', note: 'Nage variée, puis 4 × 25 m vite' },
    { label: '400 m à fond', dist: 400, zone: 'Z5', note: 'Chronomètre-le' },
    { label: 'Récupération', dist: 200, zone: 'Z1', note: 'Souple, 5 à 10 min en tout' },
    { label: '200 m à fond', dist: 200, zone: 'Z5', note: 'Chronomètre-le' },
    { label: 'Retour au calme', dist: 200, zone: 'Z1' }
  ]
  return { ...base, title: 'Test CSS 400 + 200 m', min: Math.round(1400 / 100 * css * 1.3 / 60), km: null, m: 1400, target: 'Z4', steps, carbs: 0,
    why: 'Test CSS : allure seuil = (temps du 400 − temps du 200) ÷ 2 aux 100 m. Entre tes deux chronos dans la fiche : toutes tes allures de natation suivront.' }
}

// Séance du jour J
export function buildRace({ sport, wk, date, lvl, lv, ctx }) {
  const g = ctx.goal
  const base = { date, week: wk.n, phase: wk.phase, sport, type: 'race', title: `Jour J · ${goalTitle(sport, g)}`, hard: true, long: true, keys: [], reps: null }
  if (ctx.tri) return triRace({ sport, base, ctx, lvl })
  if (sport === 'run') {
    const km = +g.km, rc = ctx.run, d = distKey(km)
    const raceMin = Math.round(rc.plannedTime / 60)
    const warm = d <= 10 ? 15 : d === 21 ? 10 : 0
    const zone = { 5: 'Z5', 10: 'Z4–Z5', 21: 'Z4', 42: 'Z3' }[d]
    const note = {
      5: 'Le 1er km pas plus vite que prévu, tiens au 2e et 3e, accélère sur le dernier.',
      10: 'Régulier : ne pars pas trop vite, relance après le 7e km.',
      21: 'Les 3 premiers km 5 s/km plus lent que prévu, régulier ensuite, tout ce qui reste après le 16e.',
      42: 'Pars à l\'allure prévue, jamais plus vite. Mange et bois dès le 5e km, puis toutes les 20 à 30 min.'
    }[d]
    const how = isTrail(g) ? `${g.elev}\u00a0m D+ : cours à l'effort, pas à l'allure. Marche dans les montées raides et relance sur le plat.` : note
    const steps = [
      ...(warm ? [{ label: 'Échauffement', min: warm, zone: 'Z1–Z2', note: d <= 10 ? 'Footing + 4 accélérations, fini 10 min avant le départ' : 'Footing très léger', pace: runPaces(rc.planned).E }] : []),
      { label: `Course · ${String(Math.round(km * 10) / 10).replace('.', ',')}\u00a0km`, min: raceMin, zone, note: how, pace: [rc.racePace, rc.racePace] }
    ]
    const min = warm + raceMin
    return { ...base, min, km, m: null, target: zone, steps, pace: [rc.racePace, rc.racePace], why: `Objectif ${fmtT(rc.plannedTime)} (${paceRange([rc.racePace, rc.racePace])}). La veille : repas habituel riche en glucides, rien de nouveau. Fais confiance à ta prépa.`, carbs: carbsFor('run', 'race', raceMin, lvl) }
  }
  if (sport === 'bike') {
    const min = Math.max(60, r5(bikeEventMin(g, lv)))
    const steps = [{ label: 'Épreuve', min, zone: 'Z2–Z3', note: `Pars prudemment, monte les cols à ton rythme. Mange toutes les 30 à 40 min dès le départ.${+g.elev ? ` ${g.elev}\u00a0m D+.` : ''}` }]
    return { ...base, min, km: +g.km || null, m: null, target: 'Z2–Z3', steps, why: 'Le jour J : gère ton effort sur la durée, le ravito fait la différence sur les longues épreuves.', carbs: carbsFor('bike', 'race', min, lvl) }
  }
  const m = +g.m || 1500
  const min = r5(swimMin(m, lv))
  const steps = [{ label: 'Échauffement', dist: 200, zone: 'Z1', note: 'Quelques longueurs souples' }, { label: `${m}\u00a0m`, dist: m, zone: 'Z3', note: 'Pars calme, trouve ton rythme de respiration, accélère sur la fin.' }]
  return { ...base, min, km: null, m: m + 200, target: 'Z3', steps, why: 'Le jour J : régularité et respiration, tu as fait le travail.', carbs: 0 }
}
const fmtT = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60); return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}` }

function buildGym({ g, min, wk, date, warn = '', goal = 'sport' }) {
  const gd = GYM_DAYS[g] || GYM_DAYS.fullA
  const light = wk.phase === 'Récup' || wk.phase === 'Affûtage'
  const rx = gymRx(goal, wk.phase)
  return {
    date, week: wk.n, phase: wk.phase, sport: 'gym', type: 'gym', gymDay: g,
    title: gd.label, min, legs: !!gd.legs,
    steps: [], // pas d'exercices imposés : chacun fait ses propres séances
    rx: { sets: rx.sets, reps: rx.reps, rest: rx.rest, rir: rx.rir }, gymGoal: goal,
    target: `${rx.sets} × ${rx.reps}`,
    why: gd.light ? "Séance jambes allégée : garde de la marge pour ne pas arriver fatigué aux séances de cardio."
      : light ? 'Semaine allégée : un peu moins de volume que d\'habitude, charges maintenues.'
      : gd.legs && goal === 'sport' ? 'Jambes : garde 1 à 2 répétitions en réserve pour ne pas plomber les séances de cardio des jours suivants.'
      : rx.why,
    warn, hard: false, long: false, carbs: 0, keys: []
  }
}

// Durée (min) pour parcourir une distance (km, ou m en natation) selon le type de séance
export function minutesFor(sport, type, dist, lv = {}) {
  const L = (lv.n || 2) - 1
  if (sport === 'swim') return r5(((dist / 100) * (lv.swimPace || DEFAULT_SWIM[L]) * 1.25) / 60)
  const per1 = distanceFor(sport, type, 60, lv, L) // distance en 1 h
  return Math.max(15, r5((dist / per1) * 60))
}

// Types proposés quand on modifie une séance
export const EDIT_TYPES = {
  bike: ['recup', 'souple', 'endu', 'longue', 'tempo', 'seuil', 'vo2', 'sprint'],
  run: ['recup', 'endu', 'longue', 'tempo', 'seuil', 'vma', 'sprint', 'allure', 'cotes'],
  swim: ['recup', 'technique', 'endu', 'longue', 'seuil', 'vo2', 'sprint']
}

// (triathlon : l'allure de l'épreuve existe aussi à vélo et en natation)
export const editTypes = (sport, setup) => (sport !== 'run' && triOn(setup) ? [...EDIT_TYPES[sport], 'allure'] : EDIT_TYPES[sport])

// Recalcule une séance à partir d'une modification { type, dist } (endurance) ou { gymDay, min } (muscu)
// Semaine, contexte du sport et niveau pour une date (wi0 : semaine de repli si la date sort du plan)
function ctxAt(sport, setup, plan, date, fallback = {}) {
  const wi1 = plan.weeks.findIndex((w) => date >= w.start && date <= w.end)
  const wi = wi1 >= 0 ? wi1 : Math.max(0, fallback.week ? plan.weeks.findIndex((w) => w.n === fallback.week) : plan.weeks[0] && date < plan.weeks[0].start ? 0 : plan.weeks.length - 1)
  const gw = plan.weeks[wi] || { n: fallback.week || 0, phase: fallback.phase || 'Base', k: 0, load: 1 }
  const ctx = sport === 'gym' ? null : plan.weeks[0]?.start ? sportCtx(setup, plan.weeks, sport) : { goal: goalOf(setup, sport), phases: [], tri: false, run: sport === 'run' ? runContext(setup, Math.max(1, plan.weeks.length)) : null }
  const p = ctx?.phases[wi]
  const wk = p ? { ...gw, phase: p.phase, k: p.k, load: p.load } : gw
  const lv = setup.levels?.[sport] || {}
  return { wi, gw, wk, ctx, lv, lvl: lv.n || 2 }
}

export function rebuildSession(s, patch, setup, plan, date = s.date) {
  if (s.sport === 'gym') {
    const { gw } = ctxAt('gym', setup, plan, date, s)
    return { ...s, ...buildGym({ g: patch.gymDay || s.gymDay, min: +patch.min || s.min, wk: gw, date, warn: s.warn, goal: goalOf(setup, 'gym').type }) }
  }
  const { wi, wk, ctx, lv, lvl } = ctxAt(s.sport, setup, plan, date, s)
  const type = patch.type || s.type
  // patch.min (adaptation automatique) : on garde le type et on change la durée ; la distance suit
  const byMin = +patch.min > 0 && !patch.dist
  const dist = byMin ? (s.sport === 'swim' && s.m ? Math.round(s.m * patch.min / s.min / 100) * 100 : null) : +patch.dist || (s.sport === 'swim' ? s.m : s.km)
  if (type === 'race') return withCarbs({ ...s, ...buildRace({ sport: s.sport, wk, date, lvl, lv, ctx }) }, setup)
  const min = byMin ? +patch.min : minutesFor(s.sport, type, dist, lv)
  return withCarbs({ ...s, ...buildEndurance({ sport: s.sport, type, min, lvl, wk, lv, W: plan.weeks.length, date, dist, ctx, wi, brick: s.brick }) }, setup)
}

// ---------- Séance perso (créée par l'utilisateur) ----------
// Type déduit de la plage de FC (milieu de la plage) : la review, la nutrition et le ravito
// la traitent comme une séance du plan.
export function customType(sport, hr, min, zones) {
  zones = zonesOf(zones, sport)
  const zi = zoneIndex((hr[0] + hr[1]) / 2, zones)
  if (zi === 0) return 'recup'
  if (zi === 1) return min >= (sport === 'bike' ? 150 : sport === 'run' ? 90 : 60) ? 'longue' : 'endu'
  if (zi === 2) return 'tempo'
  if (zi === 3) return 'seuil'
  return sport === 'run' ? 'vma' : 'vo2'
}
export const customTarget = (hr, zones) => {
  const a = zoneIndex(hr[0], zones) + 1, b = zoneIndex(hr[1], zones) + 1
  return a === b ? `Z${a}` : `Z${a}–Z${b}`
}
// Durée estimée (min) pour une distance et une plage de FC
// Avec un dénivelé (GPX) : course en km-effort (100 m de D+ ≈ 1 km de plat),
// vélo + temps de montée (min par 1000 m de D+ selon le niveau)
const CLIMB_MIN = [65, 55, 48, 42]
export function customMinutes(sport, dist, hr, setup, zones, elev = 0) {
  if (!(dist > 0)) return 0
  const lv = setup.levels?.[sport] || {}
  const type = customType(sport, hr, 60, zones)
  if (sport === 'run' && elev > 0) return minutesFor(sport, type, dist + elev / 100, lv)
  const base = minutesFor(sport, type, dist, lv)
  return sport === 'bike' && elev > 0 ? r5(base + (elev / 1000) * CLIMB_MIN[(lv.n || 2) - 1]) : base
}

// Séance perso « toute faite » : l'utilisateur choisit un type (Z2, tempo, fractionné, sprints…) et une durée
// (une distance en natation) ; le déroulé vient des mêmes fonctions que le générateur.
// Libellés et durées proposées (min, ou m en natation) par type
export const CUSTOM_TYPES = {
  bike: [['endu', 'Z2 endurance', 90], ['recup', 'Récup', 45], ['souple', 'Souple', 60], ['longue', 'Sortie longue', 180], ['tempo', 'Tempo', 75], ['seuil', 'Seuil', 75], ['vo2', 'Fractionné VO2max', 75], ['allure', 'Allure triathlon', 75], ['sprint', 'Sprints', 75]],
  run: [['endu', 'Footing Z2', 45], ['recup', 'Récup', 30], ['longue', 'Sortie longue', 90], ['tempo', 'Tempo', 50], ['seuil', 'Seuil', 55], ['vma', 'Fractionné VMA', 50], ['sprint', 'Sprints', 45], ['cotes', 'Côtes', 50], ['allure', 'Allure objectif', 60]],
  swim: [['endu', 'Endurance', 2000], ['recup', 'Récup', 1500], ['technique', 'Technique', 2000], ['longue', 'Nage longue', 3000], ['seuil', 'Seuil', 2500], ['vo2', 'Fractionné', 2000], ['allure', 'Allure triathlon', 2000], ['sprint', 'Sprints', 1800]]
}
export const customTypes = (sport, setup) => (CUSTOM_TYPES[sport] || []).filter(([t]) => t !== 'allure' || (sport === 'run' ? goalOf(setup, 'run').type === 'race' : triOn(setup)))

// { sport, ctype, title, min, dist (m, natation), date } → séance au format du plan (custom, sans plage de FC)
export function buildCustomTyped({ sport, ctype, title, min, dist, date }, setup, plan) {
  const { wi, wk, ctx, lv, lvl } = ctxAt(sport, setup, plan, date)
  const swim = sport === 'swim'
  const b = withCarbs(buildEndurance({ sport, type: ctype, min: swim ? 30 : min, lvl, wk, lv, W: Math.max(1, plan.weeks.length), date, dist: swim ? dist : null, ctx, wi, plain: true }), setup)
  const name = (title || '').trim()
  return {
    ...b, custom: true, ctype, cmin: swim ? dist : min, cname: name, hr: null, elev: 0, title: name || b.title,
    why: `${name ? `${b.title}. ` : ''}${b.why} Séance que tu as créée toi-même : ravito, hydratation et nutrition du jour sont calculés comme pour une séance du plan.`
  }
}

// { sport, title, dist (km, ou m en natation), min, hr: [bas, haut], date } → séance au format du plan
export function buildCustom({ sport, title, dist, min, hr, date, elev = 0, gpx = null }, setup, plan, zones) {
  const wk = plan.weeks.find((w) => date >= w.start && date <= w.end)
  const lvl = setup.levels?.[sport]?.n || 2
  const type = customType(sport, hr, min, zones)
  const target = customTarget(hr, zonesOf(zones, sport))
  const name = (title || '').trim() || `${KIND[type].label} perso`
  const swim = sport === 'swim'
  // parcours vallonné (≥ 400 m de D+ par heure) : un peu plus de glucides (+10 g/h, 90 g/h au plus)
  let carbs = carbsFor(sport, type, min, lvl, gfOf(setup))
  const hilly = !swim && elev > 0 && elev / (min / 60) >= 400
  if (hilly && carbs > 0) carbs = Math.round(Math.min(carbs + 10 * min / 60, 90 * min / 60) / 5) * 5
  return {
    date, week: wk?.n || 0, phase: wk?.phase || '', sport, type, custom: true, hr, elev: elev || 0, ...(gpx ? { gpx } : {}),
    title: name, min, km: swim ? null : dist, m: swim ? dist : null, target, pace: null,
    steps: [{ label: name, min, zone: target, note: `Entre ${hr[0]} et ${hr[1]}\u00a0bpm${elev ? ` · ${elev}\u00a0m de D+` : ''}` }],
    why: `Séance que tu as créée toi-même${gpx ? ` depuis un GPX (${dist}\u00a0km, ${elev}\u00a0m de D+)` : ''} : ravito, hydratation et nutrition du jour sont calculés comme pour une séance du plan${hilly ? ', avec un peu plus de glucides pour le dénivelé' : ''}.`,
    reps: null, keys: [], hard: !!KIND[type]?.hard, long: type === 'longue',
    carbs
  }
}

// Volume prévu semaine par semaine pour un sport (aperçu de l'onboarding) :
// { vols (min), start, reach (pic atteint), peakWeek } en prépa d'épreuve, sinon null
export function goalVolume(setup, sport, today = todayISO()) {
  if (!isRunRace(setup, sport)) return null
  const { start, weeks: W } = planRange(setup, today)
  const weeks = buildWeeks(W, planGoalType(setup, start), taperWeeks(mainRace(setup, start), setup), setup.blocks === 3 ? 3 : 4)
  weeks.forEach((w) => { w.start = addDays(start, (w.n - 1) * 7); w.end = addDays(w.start, 6) })
  const ctx = sportCtx(setup, weeks, sport)
  if (ctx.ri < 0) return null
  const t = weeklyTarget(setup, sport)
  return { ...peakCurve(ctx.phases, ctx.ri, ctx.tw, t.start, t.min, RACE_RAMP[sport], ctx.post), weeks: ctx.ri + 1, taper: ctx.tw, run: ctx.run }
}

// Séances de muscu d'une semaine : rotation du split, jambes loin des séances clés du lendemain
export function gymWeek({ setup, gw, days: wd, placed, idx }) {
  const out = []
  const split = GYM_SPLITS[setup.gym.split] || GYM_SPLITS.full
  const legsOpt = setup.gym.legs || 'yes'
  const gymGoal = goalOf(setup, 'gym').type
  let rot = split.days.map((d) => {
    if (!GYM_DAYS[d].legs) return d
    if (legsOpt === 'no') return d.startsWith('full') ? 'upper' : d === 'lower' ? 'core' : null
    if (legsOpt === 'light' && (d === 'legs' || d === 'lower')) return 'legsLight'
    return d
  }).filter(Boolean)
  if (!rot.length) rot = ['upper']
  const days = [...wd].sort((a, b) => a - b)
  const list = days.map(() => rot[idx++ % rot.length])
  // Meilleure permutation : jambes loin des séances clés du lendemain
  const cost = (perm) => perm.reduce((c, g, i) => {
    const d = days[i], gd = GYM_DAYS[g]
    const nextL = placed[(d % 7) + 1] || [], cur = placed[d] || []
    let p = Math.abs(list.indexOf(g) - i) * 0.01
    if (gd.legs) {
      if (nextL.some((x) => (x.hard || x.long) && x.sport !== 'swim')) p += gd.light ? 2 : 5
      if (cur.some((x) => (x.hard || x.long) && x.sport !== 'swim')) p += 2
    }
    return c + p
  }, 0)
  let best = list, bc = cost(list)
  const permute = (arr, l = 0) => {
    if (l === arr.length - 1 || arr.length <= 1) { const c = cost(arr); if (c < bc) { bc = c; best = [...arr] } return }
    for (let i = l; i < arr.length; i++) { [arr[l], arr[i]] = [arr[i], arr[l]]; permute(arr, l + 1); [arr[l], arr[i]] = [arr[i], arr[l]] }
  }
  if (list.length <= 7) permute([...list])
  best.forEach((g, i) => {
    const d = days[i], date = addDays(gw.start, d - 1), gd = GYM_DAYS[g]
    const nextL = placed[(d % 7) + 1] || []
    const warn = gd.legs && nextL.some((x) => (x.hard || x.long) && x.sport !== 'swim') ? 'Séance clé demain : allège les jambes (−1 série, pas d\'échec).' : ''
    out.push({ id: `${date}-gym`, ...buildGym({ g, min: setup.gym.min || 60, wk: gw, date, warn, goal: gymGoal }) })
    ;(placed[d] ||= []).push({ sport: 'gym', legs: !!gd.legs })
  })
  return { sessions: out, idx }
}

// ---------- Génération ----------
export function generatePlan(setup, today = todayISO()) {
  if (triOn(setup)) return generateTri(setup, today)
  const { start, weeks: W, end } = planRange(setup, today)
  const main = mainRace(setup, start)
  const goal = planGoalType(setup, start)
  const weeks = buildWeeks(W, goal, taperWeeks(main, setup), setup.blocks === 3 ? 3 : 4)
  weeks.forEach((wk) => { wk.start = addDays(start, (wk.n - 1) * 7); wk.end = addDays(wk.start, 6) })
  let sessions = []
  const sports = ENDURANCE.filter((s) => setup.sports.includes(s) && (setup.days[s] || []).length)
  const gymOn = setup.sports.includes('gym') && (setup.days.gym || []).length
  let gymIdx = 0

  // Contexte, volume de chaque semaine et sortie longue par sport
  const ctxs = {}, curve = {}, longs = {}
  sports.forEach((s) => {
    const ctx = ctxs[s] = sportCtx(setup, weeks, s)
    const lv = setup.levels?.[s] || {}
    const L = (lv.n || 2) - 1
    const t = weeklyTarget(setup, s)
    const hasLong = rolesFor((setup.days[s] || []).length, 'Base', lv.n || 2).includes('longue')
    if (t.peak && ctx.ri >= 0) curve[s] = { fixed: true, vols: peakCurve(ctx.phases, ctx.ri, ctx.tw, t.start, t.min, RACE_RAMP[s], ctx.post).vols }
    else curve[s] = { fixed: false, vols: volumeCurve(setup, s, weeks) }
    // Sortie longue qui progresse vers ce que demande l'épreuve
    if (!hasLong || ctx.ri < 0) return
    const g = ctx.goal
    let from = 0, peak = 0
    if (s === 'run' && g.type === 'race') {
      const Lp = runPaces(ctx.run.cur).L, pl = mid(Lp) / 60
      peak = Math.min(MAXS.run.longue, runLongKm(+g.km, L) * pl)
      from = lv.longest ? Math.min(lv.longest, peak * 0.85) : Math.min(BASE.run.longue[L], peak * 0.7)
    } else if (s === 'bike' && g.type === 'event' && +g.km) {
      peak = clamp(bikeEventMin(g, lv) * 0.8, BASE.bike.longue[L], MAXS.bike.longue)
      from = lv.longest ? Math.min(lv.longest, peak * 0.8) : Math.min(BASE.bike.longue[L], peak * 0.7)
    } else if (s === 'swim' && g.type === 'distance' && +g.m) {
      peak = clamp(swimMin(+g.m * 1.1, lv), BASE.swim.longue[L], MAXS.swim.longue)
      from = Math.min(BASE.swim.longue[L], peak * 0.7)
    }
    // Part max de la semaine pour la sortie longue : course 35 / 40 / 50 % (5–10 km / semi / marathon),
    // +5 points si 3 jours ou moins ; vélo 55 % (65 % si 3 jours ou moins) ; natation 65 %
    const few = (setup.days[s] || []).length <= 3
    const pct = s === 'run' ? (+g.km >= 30 ? 0.5 : +g.km >= 15 ? 0.4 : 0.35) + (few ? 0.05 : 0) : s === 'bike' ? (few ? 0.65 : 0.55) : 0.65
    if (peak) longs[s] = { vols: peakCurve(ctx.phases, ctx.ri, ctx.tw, from, peak, s === 'run' ? 0.1 : 0.12, ctx.post).vols, pct }
  })

  // C1 : aucune séance ne dépasse de plus de 10 % (course), 15 % (natation) ou 20 % (vélo) la plus longue
  // des 4 semaines d'avant (prévue dans le plan, ou mesurée sur Strava les premières semaines)
  const done = {} // sport → [{date, min}]
  const GROW = { run: 1.1, swim: 1.15, bike: 1.2 }
  const longCap = (sport, start, wi) => {
    const from = addDays(start, -28)
    const prev = (done[sport] || []).filter((x) => x.date >= from && x.date < start).map((x) => x.min)
    const l30 = +setup.levels?.[sport]?.longest30 || 0
    const base = Math.max(wi < 4 ? l30 : 0, ...prev, 0)
    return base ? base * GROW[sport] : Infinity
  }
  const capWeek = (sport, mins, types, cap) => {
    if (!isFinite(cap)) return mins
    let extra = 0
    const out = mins.map((m) => { if (m > cap) { extra += m - cap; return cap } return m })
    // le surplus va aux autres séances (sans dépasser leur plafond ni la limite)
    for (let it = 0; it < 3 && extra > 1; it++) {
      const room = out.map((m, i) => Math.max(0, Math.min(cap, capFor(sport, types[i])) - m))
      const tot = room.reduce((a, b) => a + b, 0)
      if (!tot) break
      const give = Math.min(extra, tot)
      out.forEach((m, i) => { out[i] = m + give * room[i] / tot })
      extra -= give
    }
    return out
  }

  weeks.forEach((gw, wi) => {
    const placed = {} // jour (1–7) → [{sport, hard, long, legs}]
    const wdays = weekDays(setup, gw.start) // jours de chaque sport cette semaine (dispos de la semaine si changées)
    const put = (d, x) => (placed[d] ||= []).push(x)

    sports.forEach((sport) => {
      // après sa propre épreuve, le sport repasse sur un objectif sans date
      const ctx = ctxs[sport].ri >= 0 && wi > ctxs[sport].ri ? { ...ctxs[sport], goal: { type: { run: 'progress', bike: 'endurance', swim: 'technique' }[sport] } } : ctxs[sport]
      const ph = ctx.phases[wi]
      const wk = { ...gw, phase: ph.phase, load: ph.load, k: ph.k }
      const lv = setup.levels?.[sport] || {}
      const lvl = lv.n || 2, L = lvl - 1
      if (!(wdays[sport] || []).length) return
      const roles = rolesFor(wdays[sport].length, wk.phase, lvl, ph.raceWeek)
      const free = [...wdays[sport]].sort((a, b) => a - b)
      const own = {}
      const order = ['longue', 'q', 'q2', 'endu', 'souple', 'recup']
      const assigned = []
      ;[...roles].sort((a, b) => order.indexOf(a) - order.indexOf(b)).forEach((role) => {
        let best = null, bp = Infinity
        free.forEach((d) => { const p = penalty(d, role, sport, placed, own); if (p < bp) { bp = p; best = d } })
        free.splice(free.indexOf(best), 1)
        own[role === 'q2' ? 'q2' : role] = best
        let type = role === 'q' ? qType(sport, wk.phase, lvl, ctx.goal, wk.n) : role === 'q2' ? q2Type(sport, ctx.goal) : role
        // test au 1er jour de qualité d'un bloc qui suit une récup, en Base et Développement, loin de l'épreuve
        const isTestWeek = wi > 0 && ctx.phases[wi - 1].phase === 'Récup' && ['Base', 'Développement'].includes(wk.phase) && (ctx.ri < 0 || wi < ctx.ri - 3)
        // au plus 2 sports testés par bloc, à tour de rôle (3 tests la même semaine, c'est trop)
        const tSports = ['bike', 'run', 'swim'].filter((x) => sports.includes(x) && !(x === 'run' && ['start', 'health'].includes(goalOf(setup, 'run').type)))
        const blockNo = ctx.phases.slice(0, wi).filter((x) => x.phase === 'Récup').length
        const turn = [0, 1].slice(0, Math.min(2, tSports.length)).map((j) => tSports[(blockNo * 2 - 2 + j) % tSports.length])
        if (role === 'q' && isTestWeek && setup.tests !== false && turn.includes(sport) && !(sport === 'run' && ['start', 'health'].includes(ctx.goal.type))) type = 'test'
        const t = { ...KIND[type] }
        put(best, { sport, hard: !!t.hard, long: !!t.long })
        assigned.push({ day: best, type })
      })

      const vol = curve[sport].vols[wi], target = weeklyTarget(setup, sport)
      let mins
      if (curve[sport].fixed || longs[sport]) {
        // Total de la semaine (déjà modulé par la courbe en prépa) et sortie longue à part
        const total = curve[sport].fixed ? vol : vol * (target.ramp && wk.phase !== 'Récup' ? Math.min(wk.load, Math.max(1, target.min / vol)) : wk.load)
        const lg = longs[sport] ? Math.max(floorFor(sport, 'longue'), Math.min(longs[sport].vols[wi], total * longs[sport].pct, capFor(sport, 'longue'))) : 0
        const types = assigned.map((a) => a.type)
        const lgMin = lg || (types.includes('longue') ? clamp(baseFor(sport, 'longue', L) * scaleFor(setup, sport, total), floorFor(sport, 'longue'), capFor(sport, 'longue')) : 0)
        mins = distribute(sport, types, total, lgMin, L)
        // la sortie longue reste la plus longue séance de la semaine
        const li = types.indexOf('longue'), maxO = Math.max(0, ...mins.filter((_, i) => i !== li))
        if (li >= 0 && mins[li] < maxO * 1.15) mins = distribute(sport, types, total, Math.min(capFor(sport, 'longue'), maxO * 1.15), L)
      } else {
        const scale = scaleFor(setup, sport, vol)
        // Si le plan monte depuis le volume actuel, la progression par blocs ne dépasse pas le volume visé
        const load = target.ramp && wk.phase !== 'Récup' ? Math.min(wk.load, Math.max(1, target.min / vol)) : wk.load
        mins = assigned.map(({ type }) => baseFor(sport, type, L) * scale * (type === 'longue' ? Math.pow(load, 1.4) : load))
      }
      if (GROW[sport]) mins = capWeek(sport, mins, assigned.map((a) => a.type), longCap(sport, wk.start, wi))
      assigned.forEach(({ day, type }, i) => {
        const date = addDays(wk.start, day - 1)
        const min = Math.max(floorFor(sport, type === 'q' ? 'endu' : type), r5(Math.min(capFor(sport, type), mins[i])))
        ;(done[sport] ||= []).push({ date, min })
        sessions.push({ id: `${date}-${sport}`, ...(type === 'test' ? buildTest({ sport, wk, date, lvl, lv, ctx, wi }) : buildEndurance({ sport, type, min, lvl, wk, lv, W: ctx.ri >= 0 ? ctx.ri + 1 : W, date, ctx, wi })) })
      })
    })

    // Muscu
    if (gymOn && (wdays.gym || []).length) {
      const r = gymWeek({ setup, gw, days: wdays.gym, placed, idx: gymIdx })
      gymIdx = r.idx
      sessions.push(...r.sessions)
    }
  })

  // Jours J : la séance d'épreuve remplace tout ce jour-là ; la veille et l'avant-veille restent faciles
  sports.forEach((sport) => {
    const ctx = ctxs[sport]
    if (ctx.ri < 0) return
    const date = ctx.race.date, gw = weeks[ctx.ri]
    const wk = { ...gw, phase: ctx.phases[ctx.ri].phase, k: ctx.phases[ctx.ri].k }
    const lv = setup.levels?.[sport] || {}
    const lvl = lv.n || 2
    const isMain = main && main.sport === sport && main.date === date
    sessions = sessions.filter((s) => !(s.date === date && s.type !== 'race' && (s.sport !== 'gym' || s.legs)) && !(s.sport === sport && s.date > date && s.date <= gw.end) && !(isMain && s.date > date))
    // muscu jambes la veille ou l'avant-veille : remplacée par du haut du corps (ou du gainage)
    const upper = (GYM_SPLITS[setup.gym?.split]?.days || []).find((d) => !GYM_DAYS[d].legs) || 'upper'
    sessions = sessions.map((s) => (s.sport === 'gym' && s.legs && s.date < date && s.date >= addDays(date, -2)
      ? { ...s, ...buildGym({ g: upper, min: s.min, wk: { ...gw, phase: s.phase }, date: s.date, goal: goalOf(setup, 'gym').type }), warn: 'Épreuve dans 2 jours : pas de jambes cette fois.' }
      : s))
    ;[1, 2].forEach((k) => {
      const d = addDays(date, -k)
      sessions = sessions.map((s) => {
        // la veille : séance courte et facile dans le sport de l'épreuve ; sinon seules les séances dures ou longues sont allégées
        if (s.date !== d || s.sport === 'gym' || !(s.hard || s.long || (k === 1 && s.sport === sport))) return s
        const sLv = setup.levels?.[s.sport] || {}
        const m = s.sport === 'bike' ? 45 : s.sport === 'run' ? 25 : 30
        const sw = { ...wk, phase: s.phase, k: 0 }
        const eve = k === 1 && s.sport === sport
        const b = buildEndurance({ sport: s.sport, type: eve ? 'endu' : 'recup', min: m, lvl: sLv.n || 2, wk: sw, lv: sLv, W, date: d, ctx: ctxs[s.sport], wi: ctx.ri })
        return { ...s, ...(eve ? eveActivation(b, s.sport) : b) }
      })
    })
    sessions = sessions.filter((s) => s.id !== `${date}-${sport}`)
    sessions.push({ id: `${date}-${sport}`, ...buildRace({ sport, wk, date, lvl, lv, ctx }) })
  })

  sessions = gutTraining(sessions.map((x) => withCarbs(x, setup)), ctxs)
  sessions.sort((a, b) => a.date.localeCompare(b.date) || dayOrder(a, b))
  return { v: 2, created: today, start, end, weeks, sessions }
}
