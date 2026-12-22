// Objectifs par sport (course, vélo, natation, muscu) et calculs d'allures en course à pied.
// Allures : méthode VDOT de Jack Daniels (formules de Daniels & Gilbert), utilisée aussi par
// la plupart des applis de running pour passer d'un chrono à des allures d'entraînement.
import { addDays, diffDays, todayISO } from './dates'
import { ENDURANCE } from '../data/sports'
import { fmtPace } from './level'
import { TRI, TRI_TAPER, triOn, triGoalOf, triPeak, triShares } from './tri'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// ---------- Définition des objectifs ----------
export const RUN_DISTS = [
  { km: 5, label: '5 km' },
  { km: 10, label: '10 km' },
  { km: 21.0975, label: 'Semi', long: 'Semi-marathon' },
  { km: 42.195, label: 'Marathon' }
]
export const GOAL_TYPES = {
  run: [
    { id: 'race', label: 'Préparer une course', desc: 'Du 5 km au marathon, trail compris, à une date' },
    { id: 'start', label: 'Débuter', desc: 'Jusqu\'à 30 min sans t\'arrêter' },
    { id: 'progress', label: 'Progresser', desc: 'Plus vite, plus loin, sans date' },
    { id: 'health', label: 'Être en forme', desc: 'Courir souvent, surtout tranquille' }
  ],
  bike: [
    { id: 'event', label: 'Préparer une épreuve', desc: 'Cyclo, gran fondo : distance et date' },
    { id: 'power', label: 'Gagner en puissance', desc: 'Monter ta FTP : seuil et intervalles' },
    { id: 'endurance', label: 'Rouler plus longtemps', desc: 'Des sorties de plus en plus longues' },
    { id: 'health', label: 'Être en forme', desc: 'Rouler souvent, peu d\'intensité' }
  ],
  swim: [
    { id: 'distance', label: 'Nager une distance', desc: 'Eau libre, traversée, X m d\'affilée' },
    { id: 'technique', label: 'Mieux nager', desc: 'Glisse et respiration d\'abord' },
    { id: 'speed', label: 'Nager plus vite', desc: 'Seuil et séries rapides' },
    { id: 'health', label: 'Être en forme', desc: 'Nager souvent, sans pression' }
  ],
  gym: [
    { id: 'sport', label: 'Complément du sport', desc: 'Force utile au cardio, moins de blessures' },
    { id: 'strength', label: 'Force', desc: 'Soulever plus lourd, peu de reps' },
    { id: 'muscle', label: 'Prise de muscle', desc: 'Plus de volume, reps moyennes' },
    { id: 'health', label: 'Forme générale', desc: 'Rester tonique, sans performance' }
  ]
}
// Objectifs qui demandent des précisions (distance, date…) : les autres se choisissent en un tap
export const needsDetails = (sport, type) => (sport === 'run' && type === 'race') || (sport === 'bike' && (type === 'event' || type === 'power')) || (sport === 'swim' && type === 'distance')
// Trail : course avec au moins 15 m de D+ par km
export const isTrail = (g) => !!g && +g.elev > 0 && +g.km > 0 && g.elev / g.km >= 15

// Triathlon (setup.tri, lib/tri.js) : la course à pied après le vélo est plus lente qu'à froid
const TRI_SLOW = { XS: 1.03, S: 1.04, M: 1.05, L: 1.08, XL: 1.12 }
// Nom d'une épreuve : le triathlon entier plutôt que sa partie natation, vélo ou course
export const raceTitle = (sport, g) => g?.event || TRI.find((t) => t.id === g?.tri)?.long || goalTitle(sport, g)
// Ancien raccourci triathlon (3 objectifs séparés avec le même format) : sert à passer au mode triathlon
export const triOf = (setup) => {
  const id = setup.goals?.swim?.tri
  return id && setup.goals?.bike?.tri === id && setup.goals?.run?.tri === id ? TRI.find((t) => t.id === id) || null : null
}
export const DEFAULT_GOALS = { run: { type: 'progress' }, bike: { type: 'endurance' }, swim: { type: 'technique' }, gym: { type: 'sport' } }

// Objectifs qui ont une date (épreuve) : le plan se termine le jour de la plus lointaine
export const hasDate = (sport, g) => !!g && ((sport === 'run' && g.type === 'race') || (sport === 'bike' && g.type === 'event') || (sport === 'swim' && g.type === 'distance' && g.date))
export const goalOf = (setup, sport) => (sport !== 'gym' && triOn(setup) ? triGoalOf(setup, sport) : { ...DEFAULT_GOALS[sport], ...(setup.goals?.[sport] || {}) })

// Anciens réglages (un seul objectif global) → objectifs par sport
export function migrateGoals(s) {
  if (s.goals) return s.goals
  const g = s.goal || {}
  const out = {}
  ;(s.sports || []).forEach((sp) => {
    if (g.type === 'health') out[sp] = { type: 'health' }
    else out[sp] = { ...DEFAULT_GOALS[sp], ...(sp === 'run' ? { type: 'progress' } : {}) }
  })
  if (g.type === 'event' && g.eventDate) {
    const sp = ENDURANCE.find((x) => (s.sports || []).includes(x))
    const nm = (g.eventName || '').toLowerCase()
    if (sp === 'run') out.run = { type: 'race', km: /semi/.test(nm) ? 21.0975 : /marathon/.test(nm) ? 42.195 : /\b5 ?k/.test(nm) ? 5 : 10, date: g.eventDate, name: g.eventName }
    if (sp === 'bike') out.bike = { type: 'event', date: g.eventDate, name: g.eventName }
    if (sp === 'swim') out.swim = { type: 'distance', m: 1500, date: g.eventDate, name: g.eventName }
  }
  return out
}

// Épreuves datées du plan, de la plus proche à la plus lointaine : [{sport, date, goal}]
export function raceList(setup, from = '') {
  return ENDURANCE.filter((sp) => setup.sports?.includes(sp))
    .map((sp) => ({ sport: sp, goal: goalOf(setup, sp) }))
    .filter((x) => hasDate(x.sport, x.goal) && x.goal.date && x.goal.date > from)
    .map((x) => ({ ...x, date: x.goal.date }))
    .sort((a, b) => a.date.localeCompare(b.date))
}
export const mainRace = (setup, from) => raceList(setup, from).slice(-1)[0] || null

// Type d'objectif global (périodisation) : course datée, forme ou progression
export function planGoalType(setup, from) {
  if (mainRace(setup, from)) return 'event'
  const endu = ENDURANCE.filter((sp) => setup.sports?.includes(sp))
  if (endu.length && endu.every((sp) => ['health', 'start'].includes(goalOf(setup, sp).type))) return 'health'
  return 'progress'
}

// Semaines d'affûtage selon l'épreuve principale
export function taperWeeks(race, setup) {
  if (!race) return 1
  const g = race.goal
  if (g.tri && TRI_TAPER[g.tri]) return TRI_TAPER[g.tri]
  // trail : compté en km-effort (100 m de D+ ≈ 1 km)
  if (isTrail(g)) { const e = +g.km + g.elev / 100; return e >= 65 ? 3 : e >= 20 ? 2 : 1 }
  if (race.sport === 'run') return g.km >= 30 ? 3 : g.km >= 15 ? 2 : 1
  if (race.sport === 'bike') return bikeEventMin(g, setup?.levels?.bike) >= 240 ? 2 : 1
  return 1
}

// Reprise après une épreuve : charge des semaines qui suivent (r = semaine de récup, sans séance dure).
// Marathon : 2 semaines sans intensité (0,4 puis 0,6) puis 0,8 ; semi ou cyclo ≥ 5 h : 0,5 puis 0,8 ;
// épreuve plus courte : une semaine de récup à 0,6.
export function postRaceWeeks(race, setup) {
  const g = race?.goal || {}
  if (race?.sport === 'run' && g.km >= 30) return [{ r: true, l: 0.4 }, { r: true, l: 0.6 }, { r: false, l: 0.8 }]
  if ((race?.sport === 'run' && g.km >= 15) || (race?.sport === 'bike' && bikeEventMin(g, setup?.levels?.bike) >= 300)) return [{ r: true, l: 0.5 }, { r: false, l: 0.8 }]
  return [{ r: true, l: 0.6 }]
}

// Nom lisible d'un objectif : « Semi-marathon en 1:45:00 », « Cyclosportive 120 km »
export function goalTitle(sport, g) {
  if (!g) return ''
  if (sport === 'run' && g.type === 'race') {
    if (!g.name && !(+g.km > 0)) return 'Course à préciser'
    const d = RUN_DISTS.find((x) => Math.abs(x.km - g.km) < 0.05)
    const name = g.name || `${isTrail(g) ? 'Trail ' : ''}${d && !isTrail(g) ? d.long || d.label : `${String(Math.round(g.km * 10) / 10).replace('.', ',')}\u00a0km`}${isTrail(g) ? ` · ${g.elev}\u00a0m D+` : ''}`
    return g.time ? `${name} en ${fmtTime(g.time)}` : name
  }
  if (sport === 'bike' && g.type === 'event') return g.name || !(+g.km > 0) ? g.name || 'Épreuve à préciser' : `Épreuve de ${g.km}\u00a0km${g.elev ? ` · ${g.elev}\u00a0m D+` : ''}`
  if (sport === 'swim' && g.type === 'distance') return g.name || !(+g.m > 0) ? g.name || 'Distance à préciser' : `${(+g.m).toLocaleString('fr-BE')}\u00a0m${g.date ? '' : ' sans t\'arrêter'}`
  if (sport === 'bike' && g.type === 'power' && g.ftp) return `FTP à ${g.ftp}\u00a0W`
  return (GOAL_TYPES[sport] || []).find((x) => x.id === g.type)?.label || ''
}

// ---------- Temps : « 45:00 », « 1:45:00 », « 1h45 » ↔ secondes ----------
export function parseTime(str) {
  const t = String(str || '').trim().toLowerCase().replace(/\s/g, '')
  if (!t) return 0
  let m = t.match(/^(\d+)h(\d{1,2})?(?:m(?:in)?)?(\d{1,2})?s?$/)
  if (m) return (+m[1]) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)
  m = t.match(/^(\d+)(?:min|')$/)
  if (m) return +m[1] * 60
  const parts = t.split(/[:.']/).map((x) => +x)
  if (parts.some((x) => isNaN(x))) return 0
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return 0
}
export function fmtTime(sec) {
  if (!sec) return '—'
  sec = Math.round(sec)
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
// Plage d'allure « 5:10–5:40 /km » (lo = le plus rapide)
export const paceRange = (p) => (!p ? '' : p[0] === p[1] ? `${fmtPace(p[0])}\u00a0/km` : `${fmtPace(p[0])}–${fmtPace(p[1])}\u00a0/km`)

// ---------- VDOT ----------
export const vo2 = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v // v en m/min
const pctMax = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t) // t en min
export const vdotOf = (km, sec) => { const t = sec / 60; return vo2((km * 1000) / t) / pctMax(t) }
// niveau conseillé d'après la forme (VDOT) : < 35 débutant, < 45 intermédiaire, < 55 confirmé, sinon expert
export const levelOfVdot = (vd) => (vd < 35 ? 1 : vd < 45 ? 2 : vd < 55 ? 3 : 4)
const vAt = (vd, f) => { const a = 0.000104, b = 0.182258, c = -(4.6 + f * vd); return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a) }
const paceAt = (vd, f) => 60000 / vAt(vd, f) // s/km
// Temps prévu (s) sur une distance pour un VDOT donné
export function raceTime(vd, km) {
  let lo = km * 1.5, hi = km * 20 // minutes
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (vdotOf(km, m * 60) > vd) lo = m; else hi = m }
  return Math.round(lo * 60)
}
// VDOT d'un footing à une allure donnée (allure d'endurance ≈ 70 % de la VO2max)
const vdotFromEasy = (pace, f = 0.72) => { const v = 60000 / pace; return (vo2(v) + 0) / f }

// Allures d'entraînement (s/km) : [rapide, lente]
export function runPaces(vd) {
  const p = (f) => Math.round(paceAt(vd, f))
  return {
    E: [p(0.70), p(0.62)], // endurance fondamentale
    R: [p(0.62), p(0.56)], // récupération
    L: [p(0.72), p(0.64)], // sortie longue
    M: [Math.round(raceTime(vd, 42.195) / 42.195), Math.round(raceTime(vd, 42.195) / 42.195)], // allure marathon
    Tp: [p(0.85), p(0.82)], // tempo
    T: [p(0.89), p(0.87)], // seuil
    I: [p(0.98), p(0.96)], // VMA / VO2max
    H: [p(1.0), p(0.95)] // côtes (à l'effort, indicatif)
  }
}

const LEVEL_PACE = [405, 360, 320, 285] // s/km en endurance par niveau (repli sans Strava ni chrono)
// Forme actuelle en course : chrono récent saisi > allure Strava > niveau
export function currentVdot(lv = {}) {
  if (+lv.raceKm > 0 && +lv.raceTime > 0) return { vd: vdotOf(+lv.raceKm, +lv.raceTime), src: 'chrono' }
  // meilleurs efforts Strava, puis relation FC / allure, puis allure médiane (voir lib/measures.js)
  if (+lv.vdotEff > 0) return { vd: +lv.vdotEff, src: 'effort' }
  if (+lv.vdotHr > 0) return { vd: +lv.vdotHr, src: 'fc' }
  if (lv.pace) return { vd: vdotFromEasy(lv.pace), src: 'strava' }
  return { vd: vdotFromEasy(LEVEL_PACE[(lv.n || 2) - 1]), src: 'niveau' }
}
// Gain de VDOT réaliste par semaine d'entraînement selon la FORME RÉELLE (VDOT), pas le niveau déclaré :
// plus on part de bas, plus on progresse vite (VDOT 30 : 0,32/sem ; 40 : 0,24 ; 50 : 0,17 ; 60 et plus : 0,11).
// Avant, le gain dépendait du niveau choisi : « Débutant » rendait un objectif plus atteignable qu'« Expert ».
export const gainPerWeek = (vd) => (vd <= 30 ? 0.32 : vd >= 60 ? 0.11 : vd <= 40 ? 0.32 - (vd - 30) * 0.008 : vd <= 50 ? 0.24 - (vd - 40) * 0.007 : 0.17 - (vd - 50) * 0.006)

// Contexte course à pied d'un plan : forme actuelle, objectif, VDOT de chaque semaine
// weeks : nombre de semaines du plan (ou de la préparation)
// Volume de pointe et prédiction : les tables VDOT supposent assez de kilomètres. Sous ~70 km/sem
// au pic, le marathon réel est plus lent que l'« équivalent » d'un 10 km (Vickers & Vertosick 2016) ;
// le semi un peu moins. Facteur appliqué aux temps prévus (pas aux allures d'entraînement).
export function runVolumeFactor(km, peakKm) {
  if (!(km >= 15) || !(peakKm > 0)) return 1
  const f = peakKm < 40 ? 0.08 : peakKm < 55 ? 0.05 : peakKm < 70 ? 0.02 : 0
  return 1 + (km >= 30 ? f : f / 2)
}
function runPeakFor(lv, km, L, vd) {
  if (lv.volUnit === 'km' && +lv.volKm) return +lv.volKm
  if (+lv.vol) { const E = runPaces(vd).E; return (+lv.vol / 60) * 3600 / ((E[0] + E[1]) / 2) }
  return runPeakKm(km, L)
}

export function runContext(setup, W) {
  const lv = setup.levels?.run || {}
  const L = (lv.n || 2) - 1
  const g = goalOf(setup, 'run')
  const cur = currentVdot(lv)
  const gain = gainPerWeek(cur.vd) * Math.max(1, W - 1)
  const tri = triOn(setup)
  // triathlon : le vélo et la natation entretiennent aussi l'endurance, le volume de course compte pour ~1,5 ×
  const triKm = () => { const E = runPaces(cur.vd).E; return triPeak(setup).min * triShares(setup).run * 60 / ((E[0] + E[1]) / 2) * 1.5 }
  const peakKm = tri ? triKm() : g.type === 'race' && +g.km > 0 ? runPeakFor(lv, +g.km, L, cur.vd) : null
  const vf = peakKm ? runVolumeFactor(+g.km, peakKm) : 1
  // trail : 100 m de D+ coûtent à peu près 1 km de plat ; triathlon : course plus lente après le vélo
  const eq = isTrail(g) ? +g.km + g.elev / 100 : +g.km
  const slow = vf * (TRI_SLOW[g.tri] || 1) * (g.aim === 'finish' ? 1.03 : 1)
  const rt = (vd) => raceTime(vd, eq) * slow
  let target = null, planned = null, feas = null, raceVd = null
  if (g.type === 'race' && +g.km > 0) {
    // forme nécessaire pour le temps visé, avec le volume prévu (un petit volume demande plus de forme)
    const want = +g.time > 0 ? vdotOf(eq, +g.time / slow) : null
    const reach = cur.vd + gain
    // raceVd : forme visée le jour J (l'objectif, ou ce qui est atteignable) ; planned : forme
    // d'entraînement, jamais en dessous de la forme actuelle (un objectif « facile » ne ralentit pas les allures)
    raceVd = want ? Math.min(want, reach) : cur.vd + gain * (g.aim === 'finish' ? 0.3 : 0.6)
    planned = Math.max(cur.vd, raceVd)
    target = want
    const need = want ? want - cur.vd : 0
    feas = !want ? 'none' : need <= 0 ? 'easy' : need <= gain ? 'ok' : need <= gain * 1.6 ? 'hard' : 'too'
  } else if (g.type !== 'health' && g.type !== 'start') planned = cur.vd + gain * 0.5
  else planned = cur.vd + gain * 0.2
  return {
    goal: g, L, cur: cur.vd, src: cur.src, target, planned, raceVd, feas, gain, peakKm, volFactor: vf,
    curTime: g.km ? rt(cur.vd) : null,
    plannedTime: raceVd ? (feas === 'easy' || feas === 'ok' ? +g.time : rt(raceVd)) : null,
    reachTime: g.km ? rt(cur.vd + gain) : null,
    // VDOT de la semaine i (0…W-1) : progresse de la forme actuelle vers la forme visée par paliers
    // (Daniels) : changement seulement au début d'un bloc, d'au plus 1 point par bloc, sans dépasser
    // la courbe linéaire. Un test ou un chrono saisi recale la forme actuelle (voir TestResult).
    vdAt: (i) => {
      const B = setup.blocks === 3 ? 3 : 4, b = Math.floor(i / B)
      const lin = cur.vd + (planned - cur.vd) * clamp((b * B) / Math.max(1, W - 1), 0, 1)
      return Math.min(lin, cur.vd + b)
    },
    racePace: raceVd ? Math.round((feas === 'easy' || feas === 'ok' ? +g.time : rt(raceVd)) / +g.km) : null,
    // allure des séances sur le plat (en trail, l'allure de course comprend les montées)
    flatPace: raceVd ? Math.round((feas === 'easy' || feas === 'ok' ? +g.time : rt(raceVd)) / eq) : null
  }
}

// ---------- Volume et sortie longue visés en course (prépa d'une épreuve) ----------
// Volume hebdo de pointe (km) par distance et par niveau
const PEAK_KM = { 5: [20, 30, 40, 55], 10: [25, 35, 50, 65], 21: [30, 42, 55, 75], 42: [42, 55, 70, 95] }
// Sortie longue de pointe (km)
const LONG_KM = { 5: [8, 10, 13, 15], 10: [10, 13, 16, 18], 21: [15, 18, 21, 24], 42: [26, 30, 32, 34] }
const bucket = (km) => (km <= 7 ? 5 : km <= 15 ? 10 : km <= 30 ? 21 : 42)
const interp = (tab, km, L) => {
  const keys = [5, 10, 21, 42]
  if (km <= 5) return tab[5][L]
  if (km >= 42) return tab[42][L] * Math.min(1.15, km / 42.195)
  const i = keys.findIndex((k) => k >= km), a = keys[i - 1], b = keys[i]
  return tab[a][L] + (tab[b][L] - tab[a][L]) * (km - a) / (b - a)
}
export const runPeakKm = (km, L) => Math.round(interp(PEAK_KM, km, L))
export const runLongKm = (km, L) => Math.round(interp(LONG_KM, km, L))
// Volume minimal raisonnable au pic pour finir la distance sans trop souffrir
export const runMinPeakKm = (km) => ({ 5: 15, 10: 20, 21: 28, 42: 40 })[bucket(km)]

// ---------- Vélo : durée estimée d'une épreuve (min) ----------
export function bikeEventMin(g, lv = {}) {
  if (!g || !+g.km) return 0
  const speed = lv.speed || [22, 25, 28, 31][(lv.n || 2) - 1]
  return Math.round(((+g.km / speed) + (+g.elev || 0) / 1500) * 60) // ~1 h de plus par 1500 m de D+
}

// ---------- Vélo : FTP visée ----------
// Gain réaliste de FTP par semaine (part de la FTP) par niveau, et ce que l'écart demande au plan
const FTP_GAIN = [0.008, 0.006, 0.004, 0.0025]
export function ftpPlan(g, lv = {}, W = 12, ftp = 0) {
  if (!(+g?.ftp > 0) || !(ftp > 0)) return null
  const gain = Math.min(0.2, FTP_GAIN[(lv.n || 2) - 1] * Math.max(1, W - 1)), need = g.ftp / ftp - 1
  return { cur: ftp, need, gain, reach: Math.round(ftp * (1 + gain) / 5) * 5, feas: need <= 0 ? 'easy' : need <= gain ? 'ok' : need <= gain * 1.6 ? 'hard' : 'too', push: need <= 0 ? 0.9 : need > gain ? 1.12 : 1 }
}

// ---------- Natation : durée d'une distance (min) ----------
export const swimMin = (m, lv = {}) => Math.round(((m / 100) * (lv.swimPace || [155, 130, 112, 98][(lv.n || 2) - 1]) * 1.1) / 60)

// ---------- Muscu : consignes selon l'objectif et la phase ----------
// [séries, répétitions, repos, intensité]
const GYM_RX = {
  sport: { Base: ['3', '8–12', '1 min 30', '2–3 répétitions en réserve'], Développement: ['3–4', '5–8', '2 min', '2 en réserve'], Spécifique: ['2–3', '4–6', '2 min', '2–3 en réserve, explosif'], Récup: ['2', '8–10', '1 min 30', 'Charges habituelles, −40 % de séries'], Affûtage: ['2', '5', '2 min', 'Léger, rien à l\'échec'] },
  strength: { Base: ['4', '6–8', '2 min', '2 en réserve'], Développement: ['4–5', '4–6', '2–3 min', '1–2 en réserve'], Spécifique: ['5', '2–4', '3 min', '1 en réserve sur les exercices de base'], Récup: ['3', '5', '2 min', 'Décharge : −10 % de charge'], Affûtage: ['3', '3', '3 min', 'Léger, vitesse d\'exécution'] },
  muscle: { Base: ['3', '10–15', '1 min', '2 en réserve'], Développement: ['3–4', '8–12', '1 min 30', '1–2 en réserve'], Spécifique: ['4', '6–10', '1 min 30–2 min', '0–1 en réserve sur la dernière série'], Récup: ['2', '10–12', '1 min 30', 'Décharge : −40 % de séries'], Affûtage: ['2', '10', '1 min 30', 'Léger'] },
  health: { Base: ['2–3', '12–15', '1 min', '3 en réserve'], Développement: ['3', '10–12', '1 min', '2–3 en réserve'], Spécifique: ['3', '8–12', '1 min 30', '2 en réserve'], Récup: ['2', '12', '1 min', 'Tranquille'], Affûtage: ['2', '12', '1 min', 'Tranquille'] }
}
const GYM_WHY = {
  sport: 'Muscu au service du cardio : des charges moyennes à lourdes, peu de séries, jamais à l\'échec. Ça rend plus économe et moins fragile, sans plomber les séances clés.',
  strength: 'Objectif force : charges lourdes, peu de répétitions, longs repos. Ajoute un peu de charge quand toutes les séries passent avec la réserve indiquée.',
  muscle: 'Objectif prise de muscle : volume suffisant, répétitions moyennes, proche de l\'échec. Ajoute une répétition ou un peu de charge chaque semaine.',
  health: 'Forme générale : des mouvements complets, des charges confortables et de la régularité.'
}
export function gymRx(goal, phase) {
  const t = GYM_RX[goal] || GYM_RX.sport
  const [sets, reps, rest, rir] = t[phase] || t.Base
  return { sets, reps, rest, rir, why: GYM_WHY[goal] || GYM_WHY.sport }
}

// Jours avant l'épreuve principale (pour le compte à rebours)
export function nextRace(setup, today = todayISO()) {
  const r = raceList(setup, addDays(today, -1))[0]
  return r ? { ...r, days: diffDays(today, r.date), title: raceTitle(r.sport, r.goal), ...(r.goal.tri ? { sport: 'tri' } : {}) } : null
}
