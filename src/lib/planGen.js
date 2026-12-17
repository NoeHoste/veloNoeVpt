// Générateur de plan multi-sport (vélo, course, natation, muscu)
// Périodisation en blocs de 4 semaines (3 de charge + 1 allégée), séances placées pour
// séparer les séances dures, et muscu jambes jamais la veille d'une séance clé.
import { addDays, diffDays, nextMonday, todayISO } from './dates'
import { ENDURANCE, GYM_SPLITS, GYM_DAYS, KIND } from '../data/sports'

const r5 = (v) => Math.round(v / 5) * 5
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const pick = (arr, k) => arr[Math.min(k, arr.length - 1)]

// ---------- Repères par niveau (index 0 = débutant … 3 = expert) ----------
const BASE = {
  bike: { endu: [60, 75, 90, 105], longue: [90, 120, 165, 210], q: [60, 70, 80, 90], recup: [40, 45, 50, 60], souple: [45, 50, 60, 60] },
  run: { endu: [30, 40, 45, 55], longue: [40, 60, 80, 95], q: [35, 45, 50, 60], recup: [25, 30, 35, 40], souple: [30, 35, 40, 45] },
  swim: { endu: [30, 40, 50, 60], longue: [40, 50, 65, 75], q: [30, 40, 50, 60], recup: [25, 30, 35, 40], souple: [30, 35, 40, 45], technique: [30, 40, 45, 55] }
}
// Volume hebdomadaire repère (min) sans historique Strava, par niveau
const WEEKLY = { bike: [180, 330, 480, 660], run: [90, 165, 255, 360], swim: [60, 120, 180, 270] }
// Durée max d'une séance (min) par sport et par rôle, quel que soit le volume demandé
const MAXS = {
  bike: { longue: 360, endu: 210, q: 150, recup: 75, souple: 150 },
  run: { longue: 180, endu: 90, q: 90, recup: 50, souple: 75 },
  swim: { longue: 100, endu: 90, q: 80, recup: 50, souple: 60, technique: 75 }
}
// Hausse de volume jugée raisonnable par rapport à ce qu'on fait déjà (course plus prudente)
export const SAFE_JUMP = { bike: 1.3, run: 1.2, swim: 1.3 }
const RAMP = { bike: 0.08, run: 0.06, swim: 0.08 } // montée max par semaine pendant la mise en route
const r15 = (v) => Math.round(v / 15) * 15

// Volume hebdo d'un sport :
// - cur : ce qu'on fait déjà (Strava, 12 dernières semaines), sinon null
// - suggested : proposition par défaut (Strava +5 %, sinon repère du niveau)
// - min : volume visé = choix de l'utilisateur (lv.vol) ou la proposition
export function weeklyTarget(setup, sport) {
  const lv = setup.levels?.[sport] || {}
  const L = (lv.n || 2) - 1
  const cur = lv.weeklyMin || null
  const suggested = Math.max(30, r15(cur ? cur * 1.05 : WEEKLY[sport][L]))
  const kmh = kmPerHour(sport, lv)
  // Volume choisi en km : converti en minutes avec la vitesse (ou l'allure) d'endurance
  const byKm = lv.volUnit === 'km' && +lv.volKm > 0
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
  if (sport === 'run') return 3600 / (lv.pace || DEFAULT_PACE[L])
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

const roleKey = (type) => (['tempo', 'seuil', 'vo2', 'vma', 'q', 'q2'].includes(type) ? 'q' : type)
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

// ---------- Plage du plan ----------
export function planRange(setup, today = todayISO()) {
  const start = setup.start || nextMonday(today)
  let weeks = +setup.goal?.weeks || 12
  if (setup.goal?.type === 'event' && setup.goal.eventDate > start) weeks = clamp(Math.ceil((diffDays(start, setup.goal.eventDate) + 1) / 7), 3, 26)
  return { start, weeks, end: addDays(start, weeks * 7 - 1) }
}

function buildWeeks(W, goal) {
  const out = []
  let blockLoad = 1
  for (let i = 0; i < W; i++) {
    const pos = i % 4
    let phase
    if (goal === 'event' && i === W - 1 && W >= 4) phase = 'Affûtage'
    else if (pos === 3 && i < W - 1) phase = 'Récup'
    else {
      const f = W > 1 ? i / (W - 1) : 0
      phase = f < 0.4 ? 'Base' : f < 0.75 || goal === 'health' ? 'Développement' : 'Spécifique'
      if (goal === 'health' && f < 0.5) phase = 'Base'
    }
    if (pos === 0) blockLoad = 1 + 0.05 * Math.floor(i / 4)
    const load = phase === 'Affûtage' ? 0.65 : phase === 'Récup' ? 0.68 * blockLoad : Math.min(1.3, blockLoad * [1, 1.08, 1.15, 1.15][pos])
    out.push({ n: i + 1, phase, load })
  }
  // index de progression dans chaque phase
  const seen = {}
  out.forEach((w) => { w.k = seen[w.phase] = (seen[w.phase] ?? -1) + 1 })
  return out
}

// ---------- Rôles des séances d'une semaine ----------
function rolesFor(n, phase, level) {
  if (!n) return []
  const q = phase === 'Récup' ? 'endu' : 'q'
  let r
  if (n === 1) r = phase === 'Base' || phase === 'Récup' ? ['endu'] : ['q']
  else r = ['longue', q, 'endu', level >= 3 && phase === 'Spécifique' ? 'q2' : 'souple', 'recup', 'endu', 'recup'].slice(0, n)
  if (phase === 'Récup') r = r.map((x) => (x === 'q2' ? 'souple' : x))
  if (phase === 'Affûtage') r = r.map((x) => (x === 'longue' ? 'endu' : x === 'q2' ? 'souple' : x))
  if (n === 1 && phase === 'Récup') r = ['endu']
  return r
}

function qType(sport, phase, level, goal) {
  if (sport === 'swim') return phase === 'Base' ? 'technique' : phase === 'Spécifique' && level >= 2 ? 'vo2' : 'seuil'
  if (phase === 'Base' || phase === 'Affûtage' && level <= 1) return 'tempo'
  if (phase === 'Développement' || level <= 1 || goal === 'health') return 'seuil'
  return sport === 'run' ? 'vma' : 'vo2'
}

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
function enduranceSession({ sport, type, min, lvl, wk, profile, week, want }) {
  const L = lvl - 1
  const steps = []
  let title = '', target = '', why = '', reps = null, keys = []
  const zone = { endu: 'Z2', longue: 'Z2', recup: 'Z1', souple: 'Z1–Z2', technique: 'Z1–Z2', tempo: 'Z3', seuil: 'Z4', vo2: 'Z5', vma: 'Z5' }[type]

  if (sport === 'swim') return swimSession({ type, min, L, wk, profile, want })

  if (['tempo', 'seuil', 'vo2', 'vma'].includes(type)) {
    const list = SETS[sport]?.[type === 'vo2' && sport === 'run' ? 'vma' : type] || SETS.bike.tempo
    let [n, dur] = pick(list[L >= 2 ? 1 : 0], wk.k)
    if (wk.phase === 'Affûtage') n = Math.max(2, Math.round(n * 0.6))
    const rec = sport === 'run' && type === 'vma' ? dur : REC[type] || 4
    const warm = sport === 'run' ? 15 : 20, cool = sport === 'run' ? 10 : 15
    // Séance longue (ex. distance choisie à la main) : on ajoute des répétitions plutôt
    // que d'allonger l'échauffement, sans dépasser un temps d'effort raisonnable
    const capWork = { tempo: 60, seuil: 40, vo2: 24, vma: 20 }[type] * (L >= 2 ? 1.25 : 1)
    while (min - warm - cool - (n * dur + (n - 1) * rec) > 25 + dur + rec && (n + 1) * dur <= capWork) n++
    const core = n * dur + (n - 1) * rec
    min = Math.max(min, warm + core + cool)
    const extra = min - warm - core - cool
    const name = { tempo: 'Tempo', seuil: 'Seuil', vo2: 'VO2max', vma: 'VMA' }[type]
    title = `${name} ${n}×${dur} min, récup ${rec} min`
    steps.push({ label: 'Échauffement', min: warm + Math.floor(extra / 2), zone: 'Z1–Z2', note: sport === 'run' ? 'Footing + 3 accélérations progressives' : 'Progressif, avec 2×1 min un peu plus vite' })
    steps.push({ label: `${n} × ${dur} min`, min: core, zone, note: `Récup ${rec} min ${sport === 'run' ? 'en trottinant' : 'en Z1'} entre chaque`, reps: { n, dur, rec } })
    steps.push({ label: 'Retour au calme', min: cool + Math.ceil(extra / 2), zone: 'Z1' })
    reps = { n, dur }
    target = zone
    why = {
      tempo: "Le tempo habitue le corps à tenir une allure soutenue longtemps : c'est la base de l'endurance « rapide ».",
      seuil: 'Le seuil repousse le moment où les jambes brûlent : tu tiendras plus vite plus longtemps.',
      vo2: 'Les intervalles VO2max augmentent ton plafond aérobie : la séance la plus dure de la semaine.',
      vma: 'La VMA développe la vitesse maximale aérobie : courte, intense, régulière.'
    }[type]
  } else if (sport === 'run' && lvl === 1 && (type === 'endu' || type === 'longue') && wk.n <= Math.max(3, Math.round(week.total / 2))) {
    // Débutant en course : alternance course / marche
    const run = Math.min(10, 2 + wk.n)
    const n = Math.max(3, Math.round(min / (run + 1)))
    min = n * (run + 1)
    title = `Course/marche ${n}×(${run} min course + 1 min marche)`
    steps.push({ label: `${n} × (${run} min / 1 min)`, min, zone: 'Z2', note: 'Course lente : tu dois pouvoir parler. Marche active entre chaque.' })
    target = 'Z2'
    why = "L'alternance laisse aux tendons et aux os le temps de s'adapter : le cardio progresse plus vite qu'eux."
  } else {
    const lbl = { endu: 'Endurance', longue: sport === 'bike' ? 'Sortie longue' : 'Sortie longue', recup: 'Récupération', souple: 'Endurance souple' }[type] || 'Endurance'
    title = lbl
    if (type === 'longue' && wk.phase === 'Spécifique' && lvl >= 2) {
      const n = 2, dur = sport === 'bike' ? 15 : 10
      title = `${lbl} avec ${n}×${dur} min de tempo`
      reps = { n, dur }
      steps.push({ label: 'Endurance', min: min - n * dur - 5 - 15, zone: 'Z2' })
      steps.push({ label: `${n} × ${dur} min tempo`, min: n * dur + 5, zone: 'Z3', note: 'Dans la dernière heure, sur du plat. Récup 5 min.' })
      steps.push({ label: 'Retour au calme', min: 15, zone: 'Z1' })
    } else {
      steps.push({ label: 'Échauffement', min: 10, zone: 'Z1' })
      let main = min - 15
      if (type === 'endu' && wk.phase !== 'Affûtage') {
        const drill = sport === 'bike' ? ['sprints', 'velo', 'force'][wk.n % 3] : wk.n % 2 ? 'lignes' : null
        if (drill === 'sprints') { title += ' + 6 sprints de 10 s'; keys.push('sprints'); steps.push({ label: 'Corps de séance', min: main, zone: 'Z2', note: '6 sprints de 10 s à fond au milieu, 3 min de récup entre chaque' }); main = 0 }
        if (drill === 'velo') { title += ' + 5×1 min à 105–110 rpm'; keys.push('velo'); steps.push({ label: 'Corps de séance', min: main, zone: 'Z2', note: 'Vélocité : 5×1 min à 105–110 rpm, 2 min normal entre chaque' }); main = 0 }
        if (drill === 'force') { title += ' + force 5×1 min à 50–60 rpm'; keys.push('force'); steps.push({ label: 'Corps de séance', min: main, zone: 'Z2', note: 'Force : 5×1 min assis en côte à 50–60 rpm, 3 min de récup' }); main = 0 }
        if (drill === 'lignes') { title += ' + 6 lignes droites'; steps.push({ label: 'Corps de séance', min: main, zone: 'Z2', note: 'À la fin : 6 accélérations de 20 s, retour en marchant' }); main = 0 }
      }
      if (main > 0) steps.push({ label: type === 'recup' ? 'Tout en souplesse' : 'Corps de séance', min: main, zone, note: type === 'souple' && sport === 'bike' ? 'Cadence 90+ rpm' : type === 'longue' ? 'Régulier, ne force pas dans les bosses' : '' })
      steps.push({ label: 'Retour au calme', min: 5, zone: 'Z1' })
    }
    target = zone
    why = {
      endu: "L'endurance facile construit le moteur. Elle doit rester facile : c'est elle qui fait le plus progresser.",
      longue: 'La sortie longue développe l\'endurance et apprend au corps à utiliser les graisses. Mange et bois dès le début.',
      recup: 'Récupération active : fait circuler le sang sans fatiguer. Si tu es cuit, remplace-la par du repos.',
      souple: 'Séance facile pour accumuler du volume sans fatigue.'
    }[type] || ''
  }
  return { title, min: r5(min), target, steps, why, reps, keys }
}

function swimSession({ type, min, L, wk, profile, want }) {
  const pace = profile.swimPace || DEFAULT_SWIM[L]
  const total = want ? Math.max(500, Math.round(want / 100) * 100) : Math.max(800, Math.round((min * 60) / (pace * 1.25)) * 100)
  const warm = total >= 2000 ? 400 : total < 800 ? 100 : 300, cool = total < 800 ? 100 : 200
  const steps = [{ label: 'Échauffement', dist: warm, zone: 'Z1', note: 'Nage variée, souple' }]
  let title, reps = null, why
  let main = total - warm - cool
  if (type === 'technique') {
    steps.push({ label: '8 × 50 m éducatifs', dist: 400, zone: 'Z1–Z2', note: 'Rattrapé, poings fermés, 6 battements / 1 bras — 15 s de récup' })
    main -= 400
    const n = Math.max(2, Math.round(main / 100))
    steps.push({ label: `${n} × 100 m`, dist: n * 100, zone: 'Z2', note: 'Allure souple, focus sur la glisse, 15 s de récup' })
    title = `Technique + ${n}×100 m`
    why = 'La technique est le premier levier de progrès en natation : mieux glisser coûte moins d\'énergie.'
  } else if (type === 'seuil' || type === 'vo2') {
    const sets = type === 'seuil' ? [[8, 100, 20], [6, 150, 20], [5, 200, 20], [4, 300, 30]] : [[12, 50, 30], [10, 100, 40], [8, 100, 30], [6, 150, 45]]
    let [n, d, r] = pick(sets, wk.k)
    if (L === 0) n = Math.max(4, Math.round(n * 0.7))
    steps.push({ label: `${n} × ${d} m`, dist: n * d, zone: type === 'seuil' ? 'Z4' : 'Z5', note: `${type === 'seuil' ? 'Allure seuil (soutenue, régulière)' : 'Rapide'} — ${r} s de récup` })
    main -= n * d
    if (main >= 200) steps.push({ label: `${main} m pull-buoy`, dist: main, zone: 'Z2', note: 'Souple, travail des bras' })
    title = `${type === 'seuil' ? 'Seuil' : 'Vitesse'} ${n}×${d} m`
    reps = { n, dur: Math.round((d / 100) * pace / 60) }
    why = type === 'seuil' ? "Le seuil (CSS) est l'allure que tu peux tenir longtemps : c'est elle qui fait progresser le plus vite." : 'Des répétitions rapides pour gagner en vitesse et en puissance de nage.'
  } else {
    const n = Math.max(2, Math.round(main / 200))
    steps.push({ label: type === 'longue' ? `${n * 200} m continu` : `${n} × 200 m`, dist: n * 200, zone: type === 'recup' ? 'Z1' : 'Z2', note: type === 'longue' ? 'Régulier, respiration tous les 3 temps' : '20 s de récup, allure régulière' })
    main = n * 200
    // le titre donne le bloc principal ; la distance affichée à côté est le total (échauffement et retour au calme compris)
    title = type === 'longue' ? `Nage longue · ${n * 200} m continu` : type === 'recup' ? 'Nage récupération' : `Endurance ${n}×200 m`
    why = "L'endurance en natation améliore l'efficacité respiratoire et la régularité."
  }
  steps.push({ label: 'Retour au calme', dist: cool, zone: 'Z1', note: 'Dos ou brasse coulée' })
  const dist = steps.reduce((s, x) => s + (x.dist || 0), 0)
  return { title, min: r5((dist / 100) * pace * 1.25 / 60), dist, target: steps[1].zone, steps, why, reps, keys: [] }
}

// Glucides visés pendant la séance (g)
export function carbsFor(sport, type, min, lvl) {
  if (sport === 'swim' || sport === 'gym') return 0
  const h = min / 60, hard = !!KIND[type]?.hard
  let gph
  if (sport === 'bike') gph = min < 60 ? 0 : min <= 75 ? (hard ? 40 : 20) : min <= 105 ? 40 : min <= 150 ? 60 : 70
  else gph = min < 60 ? 0 : min <= 80 ? (hard ? 30 : 20) : min <= 120 ? 40 : 55
  if (lvl <= 1) gph = Math.min(gph, 60)
  if (lvl >= 4 && min > 150) gph += 10
  return r5(gph * h)
}

// Distance prévue (km pour vélo/course, m pour natation)
function distanceFor(sport, type, min, profile, L) {
  if (sport === 'bike') {
    const v = profile.speed || DEFAULT_SPEED[L]
    const f = { recup: 0.85, souple: 0.92, longue: 0.97, tempo: 1.02, seuil: 1.02, vo2: 0.95 }[type] || 1
    return Math.round(((v * f * min) / 60) * 2) / 2
  }
  if (sport === 'run') {
    const p = profile.pace || DEFAULT_PACE[L]
    const f = { recup: 1.1, souple: 1.05, longue: 1.03, tempo: 0.93, seuil: 0.92, vma: 0.95 }[type] || 1
    return Math.round(((min * 60) / (p * f)) * 10) / 10
  }
  return null
}

// ---------- Construction d'une séance (aussi utilisée pour recalculer une séance modifiée) ----------
function buildEndurance({ sport, type, min, lvl, wk, lv, W, date, dist }) {
  const L = lvl - 1
  const s = enduranceSession({ sport, type, min, lvl, wk, profile: lv, week: { total: W }, want: sport === 'swim' ? dist : null })
  const d = sport === 'swim' ? s.dist : distanceFor(sport, type, s.min, lv, L)
  return {
    date, week: wk.n, phase: wk.phase, sport, type,
    title: s.title, min: s.min, km: sport === 'swim' ? null : dist || d, m: sport === 'swim' ? d : null,
    target: s.target, steps: s.steps, why: s.why, reps: s.reps, keys: s.keys,
    hard: !!KIND[type]?.hard, long: type === 'longue',
    carbs: carbsFor(sport, type, s.min, lvl)
  }
}

function buildGym({ g, min, wk, date, warn = '' }) {
  const gd = GYM_DAYS[g] || GYM_DAYS.fullA
  const light = wk.phase === 'Récup' || wk.phase === 'Affûtage'
  return {
    date, week: wk.n, phase: wk.phase, sport: 'gym', type: 'gym', gymDay: g,
    title: gd.label, min, legs: !!gd.legs,
    steps: [], // pas d'exercices imposés : chacun fait ses propres séances
    target: light ? 'Allégée' : 'Normale',
    why: gd.light ? "Séance jambes allégée : garde de la marge pour ne pas arriver fatigué aux séances de cardio."
      : light ? 'Semaine allégée : un peu moins de volume que d\'habitude, charges maintenues.'
      : gd.legs ? 'Jambes : garde 1 à 2 répétitions en réserve pour ne pas plomber les séances de cardio des jours suivants.'
      : 'Fais ta séance habituelle, en gardant 1 à 2 répétitions en réserve.',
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
  bike: ['recup', 'souple', 'endu', 'longue', 'tempo', 'seuil', 'vo2'],
  run: ['recup', 'endu', 'longue', 'tempo', 'seuil', 'vma'],
  swim: ['recup', 'technique', 'endu', 'longue', 'seuil', 'vo2']
}

// Recalcule une séance à partir d'une modification { type, dist } (endurance) ou { gymDay, min } (muscu)
export function rebuildSession(s, patch, setup, plan, date = s.date) {
  const wk = plan.weeks.find((w) => date >= w.start && date <= w.end) || plan.weeks.find((w) => w.n === s.week) || { n: s.week, phase: s.phase, k: 0, load: 1 }
  if (s.sport === 'gym') return { ...s, ...buildGym({ g: patch.gymDay || s.gymDay, min: +patch.min || s.min, wk, date, warn: s.warn }) }
  const lv = setup.levels?.[s.sport] || {}
  const lvl = lv.n || 2
  const type = patch.type || s.type
  const dist = +patch.dist || (s.sport === 'swim' ? s.m : s.km)
  const min = minutesFor(s.sport, type, dist, lv)
  return { ...s, ...buildEndurance({ sport: s.sport, type, min, lvl, wk, lv, W: plan.weeks.length, date, dist }) }
}

// ---------- Génération ----------
export function generatePlan(setup, today = todayISO()) {
  const { start, weeks: W, end } = planRange(setup, today)
  const goal = setup.goal?.type || 'progress'
  const weeks = buildWeeks(W, goal)
  const sessions = []
  const sports = ENDURANCE.filter((s) => setup.sports.includes(s) && (setup.days[s] || []).length)
  const gymOn = setup.sports.includes('gym') && (setup.days.gym || []).length
  let gymIdx = 0

  // Volume de base de chaque semaine par sport (choix de l'utilisateur, avec montée progressive)
  const curve = {}
  sports.forEach((s) => { curve[s] = volumeCurve(setup, s, weeks) })

  weeks.forEach((wk, wi) => {
    wk.start = addDays(start, (wk.n - 1) * 7)
    wk.end = addDays(wk.start, 6)
    const placed = {} // jour (1–7) → [{sport, hard, long, legs}]
    const put = (d, x) => (placed[d] ||= []).push(x)

    sports.forEach((sport) => {
      const lv = setup.levels?.[sport] || {}
      const lvl = lv.n || 2, L = lvl - 1
      const roles = rolesFor(setup.days[sport].length, wk.phase, lvl)
      const free = [...setup.days[sport]].sort((a, b) => a - b)
      const own = {}
      const order = ['longue', 'q', 'q2', 'endu', 'souple', 'recup']
      const assigned = []
      ;[...roles].sort((a, b) => order.indexOf(a) - order.indexOf(b)).forEach((role) => {
        let best = null, bp = Infinity
        free.forEach((d) => { const p = penalty(d, role, sport, placed, own); if (p < bp) { bp = p; best = d } })
        free.splice(free.indexOf(best), 1)
        own[role === 'q2' ? 'q2' : role] = best
        const type = role === 'q' ? qType(sport, wk.phase, lvl, goal) : role === 'q2' ? 'seuil' : role
        const t = { ...KIND[type] }
        put(best, { sport, hard: !!t.hard, long: !!t.long })
        assigned.push({ day: best, type })
      })

      const vol = curve[sport][wi], target = weeklyTarget(setup, sport)
      const scale = scaleFor(setup, sport, vol)
      // Si le plan monte depuis le volume actuel, la progression par blocs ne dépasse pas le volume visé
      const load = target.ramp && wk.phase !== 'Récup' ? Math.min(wk.load, Math.max(1, target.min / vol)) : wk.load
      assigned.forEach(({ day, type }) => {
        const date = addDays(wk.start, day - 1)
        const grow = type === 'longue' ? Math.pow(load, 1.4) : load
        const min = Math.max(sport === 'run' ? 20 : 25, r5(Math.min(capFor(sport, type), baseFor(sport, type, L) * scale * grow)))
        sessions.push({ id: `${date}-${sport}`, ...buildEndurance({ sport, type, min, lvl, wk, lv, W, date }) })
      })
    })

    // Muscu
    if (gymOn) {
      const split = GYM_SPLITS[setup.gym.split] || GYM_SPLITS.full
      const legsOpt = setup.gym.legs || 'yes'
      let rot = split.days.map((d) => {
        if (!GYM_DAYS[d].legs) return d
        if (legsOpt === 'no') return d.startsWith('full') ? 'upper' : d === 'lower' ? 'core' : null
        if (legsOpt === 'light' && (d === 'legs' || d === 'lower')) return 'legsLight'
        return d
      }).filter(Boolean)
      if (!rot.length) rot = ['upper']
      const days = [...setup.days.gym].sort((a, b) => a - b)
      const list = days.map(() => rot[gymIdx++ % rot.length])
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
        const d = days[i], date = addDays(wk.start, d - 1), gd = GYM_DAYS[g]
        const nextL = placed[(d % 7) + 1] || []
        const warn = gd.legs && nextL.some((x) => (x.hard || x.long) && x.sport !== 'swim') ? 'Séance clé demain : allège les jambes (−1 série, pas d\'échec).' : ''
        sessions.push({ id: `${date}-gym`, ...buildGym({ g, min: setup.gym.min || 60, wk, date, warn }) })
        put(d, { sport: 'gym', legs: !!gd.legs })
      })
    }
  })

  sessions.sort((a, b) => a.date.localeCompare(b.date) || ['swim', 'run', 'bike', 'gym'].indexOf(a.sport) - ['swim', 'run', 'bike', 'gym'].indexOf(b.sport))
  return { v: 1, created: today, start, end, weeks, sessions }
}
