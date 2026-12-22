// Générateur du plan de triathlon : volume global réparti entre natation, vélo et course, semaine type
// commune (lib/tri.js), enchaînements vélo + course, séances à l'allure de l'épreuve, affûtage et
// dernière semaine réglée jour par jour. Les séries classiques (seuil, VO2, VMA…) viennent de planGen.js.
// (import croisé avec planGen.js : rien de planGen n'est utilisé au chargement du module)
import { addDays, diffDays, mondayOf, todayISO } from './dates'
import { KIND, fmtMin } from '../data/sports'
import { runContext, runPaces, bikeEventMin, paceRange } from './goals'
import { triFormat, triLevel, triPeak, triShares, layoutDays, TRI, TRI_SPORTS, TRI_TAPER, TRI_TURNS } from './tri'
import { triSlots, weekAvail } from './setup'
import { WEEKLY, DEFAULT_SWIM, planRange, buildWeeks, sportCtx, peakCurve, qType, buildEndurance, buildTest, buildRace, eveActivation, gymWeek, gutTraining, withCarbs, cssOf } from './planGen'
import { dayOrder } from './planStore'

const r5 = (v) => Math.round(v / 5) * 5
const r50 = (v) => Math.round(v / 50) * 50
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const pick = (a, k) => a[clamp(k, 0, a.length - 1)]
const isLong = (F) => F === 'L' || F === 'XL'

// ---------- Repères d'épreuve ----------
// Puissance de l'épreuve en part de la FTP (Friel / Allen & Coggan) : plus c'est long, plus c'est bas
const BIKE_PW = { XS: [0.92, 1], S: [0.9, 0.98], M: [0.84, 0.9], L: [0.76, 0.82], XL: [0.68, 0.74] }
export function bikePw(F, aim, lvl = 2) {
  const down = (aim === 'finish' ? 0.04 : 0) + (lvl <= 1 ? 0.02 : 0)
  return BIKE_PW[F].map((x) => Math.round((x - down) * 100) / 100)
}
const BIKE_ZONE = { XS: 'Z4', S: 'Z4', M: 'Z3', L: 'Z2–Z3', XL: 'Z2' }
const RUN_ZONE = { XS: 'Z4–Z5', S: 'Z4', M: 'Z4', L: 'Z3', XL: 'Z2–Z3' }
// Allure de nage de l'épreuve par rapport à la CSS (s/100 m)
const SWIM_OFF = { XS: [0, 3], S: [1, 4], M: [3, 6], L: [5, 8], XL: [8, 12] }
const SPEED_F = { XS: 1.16, S: 1.14, M: 1.1, L: 1.05, XL: 1 } // vitesse de course ÷ vitesse d'endurance

// Temps prévus le jour J (min) : natation, T1, vélo, T2, course
export function triSplits(setup, W = 12) {
  const t = triFormat(setup), aim = setup.tri?.aim, F = t.id
  const sw = setup.levels?.swim || {}, bk = setup.levels?.bike || {}
  const css = cssOf(sw, (sw.n || 2) - 1), slow = aim === 'finish' ? 1.04 : 1
  const swim = (t.swim / 100) * (css + (SWIM_OFF[F][0] + SWIM_OFF[F][1]) / 2) * slow / 60
  const bike = bikeEventMin({ km: t.bike / SPEED_F[F], elev: setup.tri?.elev }, bk) * slow
  const run = runContext(setup, W).plannedTime / 60
  const k = triLevel(setup) <= 1 || aim === 'finish' ? 1.4 : 1
  const t1 = { XS: 2, S: 2.5, M: 3, L: 5, XL: 7 }[F] * k, t2 = { XS: 1.5, S: 1.5, M: 2, L: 3, XL: 5 }[F] * k
  return { swim, t1, bike, t2, run, total: swim + t1 + bike + t2 + run }
}

// Glucides du jour J : on mange surtout à vélo, la course se fait aux gels
export function triRaceCarbs(sport, F, min, gf, lvl) {
  if (sport === 'swim') return 0
  const hi = gf && lvl >= 2
  const gph = sport === 'bike' ? { XS: 0, S: 30, M: 60, L: hi ? 85 : 60, XL: hi ? 85 : 60 }[F] : { XS: 0, S: 0, M: 30, L: hi ? 60 : 50, XL: hi ? 65 : 55 }[F]
  return r5(gph * min / 60)
}

// ---------- Volume ----------
const RATE = { swim: 0.1, bike: 0.1, run: 0.08 }
function curvesFor(setup, ctxs, W) {
  const p = triPeak(setup), sh = triShares(setup), by = {}
  TRI_SPORTS.forEach((s) => {
    const lv = setup.levels?.[s] || {}, peak = p.min * sh[s], ctx = ctxs[s]
    const cur = +lv.weeklyMin || 0
    // départ : ce qu'on fait déjà ; discipline jamais faite sur Strava : départ prudent ; sans Strava : repère du niveau
    let start = cur ? Math.max(cur, Math.min(30, peak)) : p.cur ? Math.min(peak * 0.5, WEEKLY[s][0]) : Math.min(peak * 0.65, WEEKLY[s][(lv.n || 2) - 1])
    if (setup.tri.fromStart) start = Math.max(start, peak * 0.85)
    by[s] = peakCurve(ctx.phases, ctx.ri >= 0 ? ctx.ri : W, ctx.ri >= 0 ? ctx.tw : 0, start, peak, RATE[s])
  })
  const vols = ctxs.run.phases.map((_, i) => TRI_SPORTS.reduce((t, s) => t + by[s].vols[i], 0))
  return { ...p, by, vols, shares: sh }
}
function frame(setup, today) {
  const { start, weeks: W, end, race } = planRange(setup, today)
  const weeks = buildWeeks(W, race ? 'event' : 'progress', TRI_TAPER[triFormat(setup).id], setup.blocks === 3 ? 3 : 4)
  weeks.forEach((w) => { w.start = addDays(start, (w.n - 1) * 7); w.end = addDays(w.start, 6) })
  const ctxs = Object.fromEntries(TRI_SPORTS.map((s) => [s, sportCtx(setup, weeks, s)]))
  weeks.forEach((w, i) => { w.phase = ctxs.run.phases[i].phase; w.k = ctxs.run.phases[i].k })
  return { start, W, end, race, weeks, ctxs }
}

// ---------- Rôle → type de séance ----------
function triType(sport, role, ph, wn, { F, lvl, aim, goal, nRun, nSwim }) {
  const P = ph.phase, k = ph.k, alt = wn % 2 === 0, easy = aim === 'finish' || lvl <= 1
  if (P === 'Récup') return role === 'q' ? { swim: 'technique', bike: 'souple', run: 'endu' }[sport] : role === 'q2' ? 'souple' : role === 'brick' ? (nRun > 2 ? null : 'endu') : role
  if (role === 'brick') return P === 'Base' || F === 'XL' || (easy && P === 'Développement') || (P === 'Développement' && alt) ? 'endu' : 'allure'
  if (P === 'Affûtage') return role === 'q' ? 'allure' : role === 'q2' ? 'souple' : role === 'longue' && sport === 'run' ? 'endu' : role
  if (role === 'q2') return 'tempo'
  if (role !== 'q') return sport === 'swim' && nSwim === 1 ? 'technique' : role
  if (sport === 'swim') {
    if (nSwim === 1 && alt) return 'longue'
    if (P === 'Base') return nSwim >= 3 || alt ? 'seuil' : 'technique'
    if (P === 'Développement') return !easy && k % 3 === 2 ? 'vo2' : 'seuil'
    return alt ? 'seuil' : 'allure'
  }
  if (sport === 'bike') {
    if (P === 'Base') return 'tempo'
    if (P === 'Développement') return !easy && k % (isLong(F) ? 3 : 2) === 1 ? 'vo2' : 'seuil'
    if (F === 'XL') return alt ? 'seuil' : 'tempo'
    return alt ? (!easy && !isLong(F) ? 'vo2' : 'seuil') : 'allure'
  }
  // longue distance : pas de séance de vitesse la semaine où la course longue contient l'allure d'épreuve
  // débutant en alternance course / marche : pas encore d'intensité
  if (lvl <= 1 && P === 'Base') return 'endu'
  if (P === 'Spécifique' && isLong(F) && alt && lvl < 4) return 'endu'
  if (P === 'Spécifique' && k % 3 === 2) return 'seuil'
  const t = qType('run', P, lvl, goal, wn - 1)
  return easy && t === 'vma' ? 'seuil' : t
}

// ---------- Contenu propre au triathlon ----------
// Renvoie une séance au format d'enduranceSession, ou null si la séance classique convient
export function triSession({ sport, type, min, lvl, wk, lv, ctx, wi, want, brick, plain, seq }) {
  if (!ctx?.tri || type === 'sprint') return null
  if (sport === 'swim') return triSwim({ type, min, L: lvl - 1, wk, lv, ctx, want, plain, seq })
  if (sport === 'bike') return triBike({ type, min, lvl, wk, ctx, plain, seq })
  if (brick && (type === 'endu' || type === 'allure')) return brickRun({ type, min, wk, ctx, wi })
  return null
}

const T = (ctx) => TRI.find((t) => t.id === ctx.goal.tri)
const warmCool = (min, core, warm, cool) => { const extra = Math.max(0, min - warm - core - cool); return [r5(warm + extra / 2), Math.max(cool, r5(cool + extra / 2))] }

// Séries à l'allure du triathlon [répétitions, minutes, récup]
const TRI_SETS = {
  XS: [[3, 4, 2], [4, 5, 2], [3, 6, 3], [3, 8, 3]],
  S: [[3, 6, 3], [3, 8, 3], [4, 8, 3], [3, 10, 3], [3, 12, 4]],
  M: [[3, 10, 4], [3, 12, 4], [3, 15, 5], [2, 20, 5], [3, 20, 5]],
  L: [[3, 12, 4], [3, 15, 5], [2, 20, 5], [3, 20, 5], [2, 30, 5]],
  XL: [[3, 15, 5], [3, 20, 5], [2, 30, 5], [3, 25, 5], [2, 40, 5]]
}
const LONG_SETS = {
  XS: [[2, 6, 4], [3, 6, 4], [3, 8, 4]],
  S: [[2, 8, 5], [3, 8, 5], [3, 10, 5], [2, 15, 5]],
  M: [[2, 12, 5], [2, 15, 5], [3, 15, 5], [2, 20, 5], [3, 20, 5]],
  L: [[2, 20, 10], [3, 20, 10], [2, 30, 10], [3, 30, 10], [2, 45, 10]],
  XL: [[2, 30, 10], [2, 45, 10], [3, 40, 10], [2, 60, 15], [2, 75, 15]]
}
const coreOf = ([n, d, r]) => n * d + (n - 1) * r
// Plus grosse série permise par la progression qui tient dans `max` minutes
function fit(list, k, max) {
  for (let i = clamp(k, 0, list.length - 1); i >= 0; i--) if (coreOf(list[i]) <= max) return list[i]
  const [n, d, r] = list[0]
  return coreOf([2, d, r]) <= max || n <= 2 ? [2, d, r] : [n, d, r]
}

function triBike({ type, min, lvl, wk, ctx, plain, seq = wk.n }) {
  const t = T(ctx), F = t.id, zone = BIKE_ZONE[F], pw = bikePw(F, ctx.goal.aim, lvl)
  const taper = wk.phase === 'Affûtage'
  const repZ = +zone.slice(-1) - 1
  if (type === 'allure') {
    const warm = 15, cool = 10
    const s = taper ? [isLong(F) ? 2 : 3, { XS: 3, S: 4, M: 6, L: 10, XL: 12 }[F], 3] : fit(TRI_SETS[F], wk.k + (lvl >= 3 ? 1 : 0), Math.max(min, { XS: 50, S: 60, M: 70, L: 75, XL: 80 }[F]) - warm - cool)
    const core = coreOf(s), [w, c] = warmCool(min, core, warm, cool)
    return {
      title: `Allure ${t.short} ${s[0]}×${s[1]} min`, min: r5(w + core + c), target: zone, keys: [], reps: { n: s[0], dur: s[1] }, repZ,
      steps: [
        { label: 'Échauffement', min: w, zone: 'Z1–Z2', note: 'Progressif, avec 3 × 30 s en vélocité' },
        { label: `${s[0]} × ${s[1]} min à l'allure de l'épreuve`, min: core, zone, pw, reps: { n: s[0], dur: s[1], rec: s[2] }, note: `En position de course (prolongateurs si tu en as), 85–95 rpm, sans à-coups. Récup ${s[2]} min facile` },
        { label: 'Retour au calme', min: c, zone: 'Z1', note: 'En souplesse, jambes prêtes à courir' }
      ],
      why: `C'est l'intensité que tu tiendras le jour J sur ${t.bike}\u00a0km : apprends à la reconnaître et à rester régulier, pour descendre du vélo avec des jambes capables de courir.`
    }
  }
  // Force à basse cadence en Base : gagner en couple sans charger le cardio
  if (type === 'tempo' && wk.phase === 'Base' && wk.n % 2 && !plain) {
    const [n, d] = pick([[4, 4], [4, 5], [5, 5], [6, 5]], wk.k + (lvl >= 3 ? 1 : 0)), rec = 3, core = coreOf([n, d, rec]), [w, c] = warmCool(min, core, 15, 10)
    const [name, how] = [['Force', 'assis, en côte ou face au vent, buste fixe'], ['Force assis / debout', 'en côte : dernière minute de chaque bloc debout, sans changer de braquet'], ['Force en position', 'mains en bas ou sur les prolongateurs, sur le plat']][seq % 3]
    return {
      title: `${name} ${n}×${d} min à 55 rpm`, min: r5(w + core + c), target: 'Z3', keys: [], reps: { n, dur: d },
      steps: [
        { label: 'Échauffement', min: w, zone: 'Z1–Z2' },
        { label: `${n} × ${d} min gros braquet`, min: core, zone: 'Z3', reps: { n, dur: d, rec }, note: `50 à 60 rpm, ${how}. Récup ${rec} min à 95 rpm. Arrête si les genoux tirent` },
        { label: 'Retour au calme', min: c, zone: 'Z1', note: 'En vélocité' }
      ],
      why: 'La force à basse cadence rend chaque coup de pédale moins coûteux : tu économises tes jambes pour la course à pied.'
    }
  }
  if (type === 'longue' && !plain) {
    const spe = wk.phase === 'Spécifique', dev = wk.phase === 'Développement'
    const blocks = lvl >= 2 && ((spe && (ctx.goal.aim !== 'finish' || wk.k % 2 === 0)) || (dev && wk.k % 2 === 1))
    const food = min >= 90 ? 'Mange et bois dès les 20 premières minutes, avec les produits du jour J' : 'Bois régulièrement'
    const climb = +ctx.goal.elev >= 800 ? ` Cherche du dénivelé : ton épreuve fait ${ctx.goal.elev}\u00a0m D+.` : ''
    const why = `La sortie longue est la base du triathlon : le vélo prend environ la moitié du temps de course.${blocks ? ' Les blocs à l\'allure de l\'épreuve t\'apprennent à gérer ton effort et ton ravito.' : ''} Garde des jambes pour la suite.`
    if (blocks) {
      const s = fit(LONG_SETS[F], dev ? Math.min(1, wk.k >> 1) : 1 + wk.k, (min - 25) * 0.7)
      const core = coreOf(s), before = Math.max(15, r5((min - core) * 0.6)), after = Math.max(5, r5(min - core - before))
      return {
        title: `Sortie longue dont ${s[0]}×${s[1]} min à allure ${t.short}`, min: r5(before + core + after), target: 'Z2', keys: [], reps: { n: s[0], dur: s[1] }, repZ, why,
        steps: [
          { label: 'Endurance', min: before, zone: 'Z2', note: `${food}.${climb}` },
          { label: `${s[0]} × ${s[1]} min à l'allure de l'épreuve`, min: core, zone, pw, reps: { n: s[0], dur: s[1], rec: s[2] }, note: `En position de course, régulier. Récup ${s[2]} min en Z2` },
          { label: 'Fin facile', min: after, zone: 'Z1–Z2', note: 'Cadence 90–95 rpm, bois un coup, prépare ta transition' }
        ]
      }
    }
    const v = [['Sortie longue', 'Passe du temps en position de course'], ['Sortie longue vallonnée', 'Cherche des bosses, monte assis en restant à l\'aise'], ['Sortie longue en vélocité', '90 rpm et plus tout du long : tes jambes seront plus fraîches pour courir']][seq % 3]
    return {
      title: v[0], min: r5(min), target: 'Z2', keys: [], reps: null, why,
      steps: [
        { label: 'Échauffement', min: 10, zone: 'Z1' },
        { label: 'Endurance régulière', min: r5(min - 15), zone: 'Z2', note: `${food}. ${v[1]}.${climb}` },
        { label: 'Fin en vélocité', min: 5, zone: 'Z1', note: '95 rpm et plus' }
      ]
    }
  }
  return null
}

// Course enchaînée : juste après le vélo (moins de 10 min de transition)
function brickRun({ type, min, wk, ctx, wi }) {
  const t = T(ctx), F = t.id, P = runPaces(ctx.run.vdAt(wi)), rp = ctx.run.flatPace
  min = Math.max(10, r5(min))
  const block = rp && min >= 15 && (type === 'allure' || (F === 'XL' && wk.phase === 'Spécifique'))
  const go = 'Change de chaussures et pars aussitôt. Petits pas, cadence élevée : les jambes lourdes, c\'est normal, ça passe en 1 à 2\u00a0km'
  const why = 'L\'enchaînement est LA séance du triathlon : courir juste après le vélo apprend aux muscles à changer de geste. Même court, il rend la course du jour J bien plus facile.'
  if (!block) return { title: `Enchaîné · ${min} min de course`, min, target: 'Z2', reps: null, keys: [], pace: P.E, why, steps: [{ label: 'Transition puis départ', min: 5, zone: 'Z2', pace: P.E, note: go }, { label: 'Footing relâché', min: min - 5, zone: 'Z2', pace: P.E, note: 'Allure conversation, redresse-toi' }] }
  const end = min >= 25 ? 5 : 0, blk = min - 5 - end
  const zone = RUN_ZONE[F], z = +zone.slice(-1)
  return {
    title: `Enchaîné · ${min} min dont ${blk} à allure ${t.short}`, min, target: zone, keys: [], pace: [rp, rp], why, repZ: z - 1, reps: z >= 3 ? { n: 1, dur: blk } : null,
    steps: [
      { label: 'Transition puis départ', min: 5, zone: 'Z2', pace: [rp + 10, rp + 20], note: go },
      { label: `${blk} min à l'allure de l'épreuve`, min: blk, zone, pace: [rp, rp], reps: { n: 1, dur: blk, rec: 0 }, note: 'L\'allure exacte de ta course à pied le jour J : ne te laisse pas emporter, elle paraît lente après le vélo' },
      ...(end ? [{ label: 'Retour au calme', min: end, zone: 'Z1', pace: P.R }] : [])
    ]
  }
}

// ---------- Natation ----------
const DRILLS = [
  ['Position', 'battements sur le côté bras tendu, puis nage complète : corps allongé, regard vers le fond'],
  ['Appuis', '25 m poings fermés, 25 m normal : sens l\'eau sur l\'avant-bras, coude haut'],
  ['Respiration', 'respire tous les 3 temps, souffle dans l\'eau en continu'],
  ['Rattrapé', 'un bras attend l\'autre devant : allonge ta nage'],
  ['Eau libre', '6 coups de bras en levant les yeux juste au-dessus de l\'eau, puis nage normale']
]
function triSwim({ type, min, L, wk, lv, ctx, want, plain, seq = wk.n }) {
  const t = T(ctx), F = t.id, css = cssOf(lv, L), pace = lv.swimPace || DEFAULT_SWIM[L]
  const sp = (a, b) => [css + a, css + b]
  const total = want ? Math.max(500, r50(want)) : Math.max(700, r50((min * 60) / (pace * 1.25) * 100))
  const warm = type === 'longue' ? 200 : total >= 2400 ? 400 : total >= 1500 ? 300 : 200, cool = type !== 'longue' && total >= 1500 ? 200 : 100
  const steps = [{ label: 'Échauffement', dist: warm, zone: 'Z1', note: 'Nage variée, souple' }]
  let left = total - warm - cool
  const add = (x) => { steps.push(x); left -= x.dist }
  const [dn, dt] = DRILLS[wk.n % DRILLS.length]
  const drill = (n) => add({ label: `${n} × 50 m éducatifs`, dist: n * 50, zone: 'Z1–Z2', note: `${dn} : ${dt}. 15 s de récup` })
  const fill = () => {
    const d = Math.floor(left / 50) * 50
    if (d >= 100) add({ label: `${d} m pull-buoy`, dist: d, zone: 'Z2', note: `Souple, travail des bras${L >= 2 ? ', plaquettes si tu en as l\'habitude' : ''}`, swimPace: sp(8, 14) })
  }
  // n × d m : la distance qui suit la progression et laisse au moins 3 répétitions, sans dépasser `work` m
  const set = (dists, work) => {
    const room = Math.min(left, work)
    let i = clamp(wk.k, 0, dists.length - 1)
    while (i > 0 && dists[i][0] * 3 > room) i--
    const [d, r] = dists[i]
    return [Math.max(2, Math.floor(room / d)), d, r]
  }
  let title, why, reps = null, target
  if (type === 'technique') {
    drill(clamp(Math.floor(left * 0.35 / 50), 4, 12))
    const n = Math.max(2, Math.floor(left / 100))
    add({ label: `${n} × 100 m`, dist: n * 100, zone: 'Z2', note: 'Garde l\'éducatif en tête, compte tes coups de bras par longueur, 15 s de récup', swimPace: sp(8, 14) })
    title = `Technique (${dn.toLowerCase()}) + ${n}×100 m`; target = 'Z1–Z2'
    why = 'En triathlon, mieux glisser fait gagner plus que nager plus fort : tu sors de l\'eau frais pour le vélo.'
  } else if (type === 'seuil' || type === 'vo2') {
    if (total >= 1300) drill(4)
    const fast = type === 'vo2'
    // d'une fois à l'autre, la même allure se travaille autrement
    const [name, how] = [['', ''], [' en accélérant', '. La dernière répétition est la plus rapide'], [' avec départ rapide', '. Les 25 premiers mètres de chaque répétition plus vite, comme après une bouée']][plain ? 0 : seq % 3]
    const [n, d, r] = fast ? set([[50, 20], [100, 30], [100, 25]], [400, 600, 1000, 1400][L]) : set([[100, 15], [200, 20], [150, 15], [300, 30], [400, 30]], [800, 1300, 1900, 2600][L])
    add({ label: `${n} × ${d} m`, dist: n * d, zone: fast ? 'Z5' : 'Z4', note: `${fast ? 'Rapide et propre, comme un départ de course' : 'À ton allure seuil (CSS), la même du premier au dernier'}${how} — ${r} s de récup`, swimPace: fast ? sp(-6, -3) : sp(0, 2) })
    fill()
    title = `${fast ? 'Vitesse' : 'Seuil CSS'} ${n}×${d} m${name}`; target = fast ? 'Z5' : 'Z4'
    reps = { n, dur: Math.max(1, Math.round((d / 100) * css / 60)) }
    why = fast ? 'De la vitesse pour bien partir : au départ, tu choisis ta place et tu prends de bons pieds.' : 'La CSS est l\'allure que tu peux tenir longtemps : la monter rend l\'allure de l\'épreuve facile.'
  } else if (type === 'allure') {
    if (total >= 1900) drill(4)
    const D = { XS: [[100, 10], [200, 15]], S: [[100, 10], [150, 10], [250, 15], [250, 10]], M: [[200, 15], [300, 20], [400, 20], [500, 20]], L: [[200, 15], [300, 20], [400, 20], [500, 20], [600, 20]], XL: [[300, 15], [500, 20], [800, 20], [1000, 30]] }[F]
    const [n, d, r] = set(D, Math.max(t.swim * (F === 'XL' ? 1 : 1.3), 400) * (wk.phase === 'Affûtage' ? 0.5 : 1))
    add({ label: `${n} × ${d} m allure ${t.short}`, dist: n * d, zone: F === 'XL' || F === 'L' ? 'Z3' : 'Z4', note: `Les 50 premiers mètres plus vite (départ), puis cale-toi. Lève les yeux 1 fois par longueur — ${r} s de récup`, swimPace: sp(...SWIM_OFF[F]) })
    fill()
    title = `Allure ${t.short} ${n}×${d} m`; target = isLong(F) ? 'Z3' : 'Z4'
    reps = { n, dur: Math.max(1, Math.round((d / 100) * css / 60)) }
    why = `L'allure de tes ${t.swim.toLocaleString('fr-BE')}\u00a0m : tu dois en sortir prêt à pédaler, pas vidé.`
  } else if (type === 'longue') {
    const [name, how] = [['continu', 'Régulier. Lève les yeux tous les 6 à 8 coups de bras, respire des deux côtés.'], ['avec départ rapide', 'Les 100 premiers mètres vite, comme au départ, puis cale-toi sans t\'arrêter.'], ['en accélérant', 'La deuxième moitié un peu plus rapide que la première.'], ['en orientation', 'Vise un repère toutes les 4 à 6 respirations, comme pour une bouée.']][seq % 4]
    const cont = clamp(Math.floor(left / 100) * 100, 200, Math.max(1200, r50(t.swim * 1.15)))
    add({ label: `${cont} m continu`, dist: cont, zone: 'Z2', note: `${how} Dès que l\'eau est assez chaude : en eau libre avec ta combinaison, jamais seul`, swimPace: sp(SWIM_OFF[F][0] + 3, SWIM_OFF[F][1] + 5) })
    fill()
    title = `Nage longue · ${cont} m ${name}`; target = 'Z2'
    why = `Nager longtemps sans mur ni pause, comme le jour J (${t.swim.toLocaleString('fr-BE')}\u00a0m) : confiance, régularité et orientation.`
  } else {
    const rec = type === 'recup', d = left >= 1200 ? 300 : 200, n = Math.max(2, Math.floor(left / d))
    add({ label: `${n} × ${d} m`, dist: n * d, zone: rec ? 'Z1' : 'Z2', note: rec ? 'Très souple, 20 s de récup' : 'Un sur deux avec pull-buoy (jambes au repos), 20 s de récup', swimPace: rec ? sp(14, 20) : sp(6, 11) })
    title = rec ? 'Nage récupération' : `Endurance ${n}×${d} m`; target = rec ? 'Z1' : 'Z2'
    why = rec ? 'Zéro impact : parfait pour récupérer du vélo et de la course.' : 'De l\'endurance dans l\'eau sans fatiguer les jambes : du volume presque gratuit pour le vélo et la course.'
  }
  steps.push({ label: 'Retour au calme', dist: cool, zone: 'Z1', note: 'Dos ou brasse coulée' })
  const dist = steps.reduce((s, x) => s + (x.dist || 0), 0)
  return { title, min: r5((dist / 100) * pace * 1.25 / 60), dist, target, steps, why, reps, keys: [], css }
}

// ---------- Durées ----------
// Sortie longue de pointe (min) par format et par niveau de la discipline
const LONG_BIKE = { XS: [60, 75, 90, 105], S: [75, 90, 105, 120], M: [105, 130, 155, 180], L: [165, 195, 225, 255], XL: [240, 285, 320, 345] }
const LONG_RUN = { XS: [40, 45, 55, 65], S: [45, 55, 65, 75], M: [60, 75, 85, 95], L: [85, 100, 115, 125], XL: [125, 140, 155, 165] }
// Nage longue de pointe : la distance de l'épreuve + 10 % d'une traite, plus 300 m d'échauffement et de retour au calme
const longSwim = (t, lv, L) => Math.min(90, ((t.swim * 1.1 + 300) / 100) * (lv.swimPace || DEFAULT_SWIM[L]) * 1.25 / 60)
const BRICK = { XS: [10, 12, 15], S: [10, 15, 20], M: [15, 20, 30], L: [15, 25, 40], XL: [15, 30, 50] } // Base, Développement, Spécifique
const W_ROLE = { swim: { q: 1, longue: 1.1, technique: 0.9, endu: 0.9, recup: 0.6 }, bike: { q: 1.15, q2: 1.1, endu: 0.9, recup: 0.6 }, run: { q: 1, endu: 0.85, recup: 0.6 } }
const LO = { swim: 30, bike: 45, run: 25 }, HI = { swim: { XS: 50, S: 55, M: 65, L: 75, XL: 90 }, bike: { XS: 75, S: 80, M: 90, L: 105, XL: 135 }, run: { XS: 50, S: 55, M: 65, L: 75, XL: 80 } }
const PCT = { bike: [1, 1, 0.65, 0.55, 0.48], run: [1, 1, 0.65, 0.48, 0.42] }
const GROW = { run: 1.1, swim: 1.15, bike: 1.2 } // hausse max par rapport à la plus longue des 4 semaines d'avant

// Répartit `total` minutes entre des séances au prorata de leur poids, bornées
function split(total, items) {
  const at = (k) => items.map((x) => clamp(x.w * k, x.lo, Math.max(x.lo, x.hi)))
  let a = 0, b = 1000
  for (let i = 0; i < 40; i++) { const k = (a + b) / 2; if (at(k).reduce((t, v) => t + v, 0) < total) a = k; else b = k }
  return at(a)
}

// Aperçu du volume pour l'onboarding
export function triVolume(setup, today = todayISO()) {
  const { W, ctxs, race } = frame(setup, today)
  const c = curvesFor(setup, ctxs, W)
  const top = Math.max(...c.vols)
  return { ...c, W, race, start: c.vols[0], reach: top, peakWeek: c.vols.indexOf(top) + 1, taper: ctxs.run.ri >= 0 ? ctxs.run.tw : 0 }
}

// ---------- Génération ----------
// Semaines où les jours tournent : { from, to } (lundis). Un plan en cours ne change jamais sa semaine
// commencée : la rotation démarre (ou s'arrête) le lundi suivant.
function varySpan(setup, old, today) {
  const cur = mondayOf(today), on = setup.vary !== false, o = old?.tri && old.sessions?.length ? old : null
  if (!o) return on ? { from: '', to: '9' } : null
  if (on) return o.vary?.to === '9' ? o.vary : { from: addDays(cur, 7), to: '9' }
  return o.vary ? { ...o.vary, to: o.vary.to === '9' ? cur : o.vary.to } : null
}
const turnOf = (span, monday) => (span && monday >= span.from && monday <= span.to ? Math.round(diffDays('2024-01-01', monday) / 7) % TRI_TURNS : 0)

export function generateTri(setup, today = todayISO(), old = null) {
  const vary = varySpan(setup, old, today)
  const { start, W, end, race, weeks, ctxs } = frame(setup, today)
  const cv = curvesFor(setup, ctxs, W), t = triFormat(setup), F = t.id, aim = setup.tri.aim
  const top = Math.max(...cv.vols)
  weeks.forEach((w, i) => { w.load = Math.round((cv.vols[i] / top) * 120) / 100 })
  const lvOf = (s) => setup.levels?.[s] || {}, nOf = (s) => lvOf(s).n || 2
  const D = race?.date, from = D ? addDays(D, -6) : null // les 6 derniers jours sont réglés à part

  // Courbe des sorties longues
  const longs = {}
  TRI_SPORTS.forEach((s) => {
    const ctx = ctxs[s], L = nOf(s) - 1
    const peak = s === 'bike' ? LONG_BIKE[F][L] : s === 'run' ? LONG_RUN[F][L] : longSwim(t, lvOf(s), L)
    const p = peak * (aim === 'finish' && s !== 'swim' ? 0.9 : 1)
    const st = +lvOf(s).longest ? clamp(+lvOf(s).longest, p * 0.4, p * 0.85) : p * 0.65
    longs[s] = peakCurve(ctx.phases, ctx.ri >= 0 ? ctx.ri : W, ctx.ri >= 0 ? ctx.tw : 0, st, p, s === 'run' ? 0.09 : 0.12).vols
    // derniers jours avant la semaine de course : encore un peu plus court
    if (ctx.ri > 0 && ctx.phases[ctx.ri - 1].phase === 'Affûtage') longs[s][ctx.ri - 1] *= 0.8
  })

  let sessions = []
  const done = { swim: [], bike: [], run: [] }
  const capOf = (s, day0, wi) => {
    const prev = done[s].filter((x) => x.date >= addDays(day0, -28) && x.date < day0).map((x) => x.min)
    const base = Math.max(wi < 4 ? +lvOf(s).longest30 || 0 : 0, ...prev, 0)
    return base ? base * GROW[s] : Infinity
  }
  const count = {}
  const make = (sport, type, min, date, wi, o = {}) => {
    const ctx = ctxs[sport], ph = ctx.phases[wi], wk = { ...weeks[wi], phase: ph.phase, k: ph.k }
    const key = `${sport}:${type}`
    count[key] = (count[key] ?? -1) + 1 // rang parmi les séances du même type : choisit le format
    const a = { seq: count[key], sport, type, min, lvl: nOf(sport), wk, lv: lvOf(sport), W, date, ctx, wi, brick: o.brick }
    const b = type === 'test' ? buildTest(a) : buildEndurance(a)
    done[sport].push({ date, min: b.min })
    return { id: `${date}-${sport}`, ...b, ...(o.brick ? { brick: true } : {}) }
  }

  let gymIdx = 0
  const lastTest = {} // au moins 7 semaines entre deux tests d'une discipline
  weeks.forEach((w, wi) => {
    const slots = triSlots(setup, w.start, turnOf(vary, w.start)), ph = ctxs.run.phases[wi]
    const nRun = slots.filter((x) => x.sport === 'run').length, nSwim = slots.filter((x) => x.sport === 'swim').length
    // Tests de terrain au début d'un bloc (après une récup), 2 disciplines au plus, à tour de rôle
    const tested = []
    if (setup.tests !== false && wi > 0 && ctxs.run.phases[wi - 1].phase === 'Récup' && ['Base', 'Développement'].includes(ph.phase) && (!D || wi < W - 4)) {
      const can = ['bike', 'swim', 'run'].filter((s) => nOf(s) > 1 && wi - (lastTest[s] ?? -9) >= 7 && slots.some((x) => x.sport === s && x.role === 'q'))
      const no = ctxs.run.phases.slice(0, wi).filter((x) => x.phase === 'Récup').length - 1
      for (let j = 0; j < Math.min(2, can.length); j++) tested.push(can[(no * 2 + j) % can.length])
      tested.forEach((s) => { lastTest[s] = wi })
    }
    const placed = {}
    const bikeLong = slots.find((x) => x.sport === 'bike' && x.role === 'longue')
    TRI_SPORTS.forEach((s) => {
      const lvl = nOf(s)
      const list = slots.filter((x) => x.sport === s).map((x) => {
        const type = x.role === 'q' && tested.includes(s) ? 'test' : triType(s, x.role, ph, w.n, { F, lvl, aim, goal: ctxs[s].goal, nRun, nSwim })
        return { ...x, type }
      }).filter((x) => x.type)
      if (!list.length) return
      const total = cv.by[s].vols[wi], cap = capOf(s, w.start, wi)
      const pct = pick(PCT[s] || PCT.bike, list.length) + (s === 'run' && isLong(F) && list.length > 2 ? 0.08 : 0)
      const lg = list.some((x) => x.role === 'longue') ? Math.max(LO[s], Math.min(longs[s][wi], s === 'swim' ? Infinity : total * pct, cap)) : 0
      const bk = list.some((x) => x.role === 'brick') ? (() => {
        const i = { Base: 0, Récup: 0, Développement: 1, Spécifique: 2, Affûtage: 0 }[ph.phase], tab = BRICK[F]
        const v = i === 2 ? tab[1] + (tab[2] - tab[1]) * Math.min(1, (ph.k + 1) / 3) : tab[i]
        const m = v * [0.8, 1, 1.1, 1.2][lvl - 1]
        return Math.min(nRun <= 2 ? Math.max(m, Math.min(45, total * 0.35)) : m, Math.max(10, total * 0.45), cap)
      })() : 0
      const rest = list.filter((x) => x.role !== 'longue' && x.role !== 'brick')
      const mins = split(Math.max(0, total - lg - bk), rest.map((x) => ({ w: W_ROLE[s][x.role] || 1, lo: !KIND[x.type]?.hard || s === 'swim' ? LO[s] : s === 'bike' ? 55 : [35, 45, 50, 50][lvl - 1], hi: Math.min(HI[s][F], cap, lg ? Math.max(lg * (s === 'swim' ? 1.2 : 1), LO[s]) : Infinity) })))
      list.forEach((x) => {
        const date = addDays(w.start, x.day - 1)
        const min = r5(x.role === 'longue' ? lg : x.role === 'brick' ? bk : mins[rest.indexOf(x)])
        const isBrick = x.brick && !!bikeLong && !(ph.phase === 'Récup' && nRun > 2)
        ;(placed[x.day] ||= []).push({ sport: s, hard: !!KIND[x.type]?.hard, long: x.role === 'longue' })
        if (from && date >= from) return
        sessions.push(make(s, x.type, min, date, wi, { brick: isBrick }))
      })
    })
    // Muscu : pas dans les 6 derniers jours, pas de jambes dans les 10 derniers
    if (setup.sports.includes('gym')) {
      const g = gymWeek({ setup, gw: w, days: layoutDays(slots).gym, placed, idx: gymIdx })
      gymIdx = g.idx
      sessions.push(...g.sessions.filter((x) => !D || (x.date < from && !(x.legs && x.date >= addDays(D, -10)))))
    }
  })

  // Dernière semaine : peu de volume, quelques rappels d'intensité, repos à J−2, déblocage à J−1
  if (D) {
    const k = { XS: 0.75, S: 0.85, M: 1, L: 1.1, XL: 1.2 }[F]
    const put = (n, sport, type, min, o) => {
      const date = addDays(D, -n), wi = weeks.findIndex((w) => date >= w.start && date <= w.end)
      if (wi < 0 || (n > 1 && !weekAvail(setup, weeks[wi].start).includes(((new Date(date + 'T12:00:00').getDay() + 6) % 7) + 1))) return
      // toujours l'esprit affûtage, même si J−6 tombe la semaine d'avant
      const s = make(sport, type, min, date, ctxs[sport].ri >= 0 ? ctxs[sport].ri : wi, o)
      sessions.push({ ...s, week: weeks[wi].n, ...(o?.eve ? eveActivation(s, sport) : {}) })
    }
    put(6, 'swim', 'seuil', 30 * k)
    put(5, 'bike', 'allure', 50 * k, { brick: true })
    put(5, 'run', 'allure', 15, { brick: true })
    put(4, 'run', 'endu', 30 * k)
    put(3, 'swim', 'allure', 28 * k)
    if (isLong(F)) put(3, 'bike', 'souple', 45)
    put(1, 'bike', 'souple', 30, { eve: true })
    TRI_SPORTS.forEach((s) => {
      const ctx = ctxs[s], wi = ctx.ri
      if (wi < 0) return
      const wk = { ...weeks[wi], phase: ctx.phases[wi].phase, k: ctx.phases[wi].k }
      sessions.push({ id: `${D}-${s}`, ...buildRace({ sport: s, wk, date: D, lvl: nOf(s), lv: lvOf(s), ctx }) })
    })
  }
  sessions = gutTraining(sessions.map((x) => withCarbs(x, setup)), ctxs)
  sessions.sort((a, b) => a.date.localeCompare(b.date) || dayOrder(a, b))
  return { v: 2, tri: F, ...(vary ? { vary } : {}), created: today, start, end, weeks, sessions }
}

// ---------- Jour J ----------
export function triRace({ sport, base, ctx, lvl }) {
  const t = T(ctx), F = t.id, s = ctx.splits, g = ctx.goal
  const plan = `Prévision : natation ${fmtMin(Math.round(s.swim))}, vélo ${fmtMin(Math.round(s.bike))}, course ${fmtMin(Math.round(s.run))}, transitions ${Math.round(s.t1 + s.t2)}\u00a0min, soit environ ${fmtMin(r5(s.total))}.`
  if (sport === 'swim') {
    const min = Math.max(5, Math.round(s.swim))
    const zone = isLong(F) ? 'Z2–Z3' : 'Z3–Z4'
    return { ...base, min, km: null, m: t.swim, target: zone, carbs: 0, why: `${plan} Place-toi sur le côté si tu nages moins vite que la moyenne.`,
      steps: [{ label: `${t.swim.toLocaleString('fr-BE')}\u00a0m`, dist: t.swim, zone, swimPace: SWIM_OFF[F].map((x) => ctx.css + x), note: '100 m rapides pour te dégager, puis ton allure. Prends les pieds d\'un nageur un peu plus rapide, lève les yeux tous les 6 à 8 coups de bras. Bats des jambes sur les 100 derniers mètres.' }] }
  }
  if (sport === 'bike') {
    const min = Math.max(15, Math.round(s.bike)), zone = BIKE_ZONE[F]
    const calm = isLong(F) ? 20 : 5
    return { ...base, min, km: t.bike, m: null, target: zone, why: `${plan} À vélo, chaque pointe se paie en course : reste régulier, même dans les bosses.`,
      steps: [
        { label: `T1 · ~${Math.round(s.t1)}\u00a0min`, min: 0, zone: 'Z1', note: 'Enlève la combinaison, attache ton casque AVANT de toucher le vélo, dossard dans le dos' },
        { label: 'Mise en route', min: calm, zone: 'Z2', note: 'Laisse redescendre le cœur, bois, trouve ta cadence' },
        { label: `${t.bike}\u00a0km à ton allure`, min: Math.max(5, min - calm - 5), zone, pw: bikePw(F, g.aim, lvl), note: `${F === 'XS' ? 'Quelques gorgées suffisent.' : 'Mange et bois à intervalles réguliers, comme à l\'entraînement.'}${+g.elev ? ` ${g.elev}\u00a0m D+ : dans les montées, dépasse ta cible de 5 à 10 % au plus.` : ''}` },
        { label: 'Fin en vélocité', min: 5, zone: 'Z2', note: '95 rpm, prépare T2 dans ta tête' }
      ] }
  }
  const rc = ctx.run, raceMin = Math.max(5, Math.round(s.run)), p = rc.racePace, first = Math.max(1, Math.min(5, raceMin >> 2))
  const zone = RUN_ZONE[F]
  return { ...base, min: raceMin, km: t.run, m: null, target: zone, pace: [p, p], why: `${plan} Allure visée en course : ${paceRange([p, p])}, déjà corrigée de la fatigue du vélo.`,
    steps: [
      { label: `T2 · ~${Math.round(s.t2)}\u00a0min`, min: 0, zone: 'Z1', note: 'Pose le vélo, enlève le casque ensuite, chaussures, casquette, gel' },
      { label: 'Départ retenu', min: first, zone, pace: [p + 5, p + 15], note: 'Petits pas, cadence haute : tu te sentiras lent, tu ne l\'es pas' },
      { label: `Course · ${String(Math.round(t.run * 10) / 10).replace('.', ',')}\u00a0km`, min: raceMin - first, zone, pace: [p, p], note: isLong(F) ? 'Marche 10 à 20 s à chaque ravito pour bien boire et manger. Accélère seulement dans le dernier quart.' : 'Régulier jusqu\'aux deux tiers, puis donne ce qui reste.' }
    ] }
}
