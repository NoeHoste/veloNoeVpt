// Bibliothèque de séances : formats de fractionné par sport et par type, variantes des séances faciles et longues.
// Deux principes :
// - la PROGRESSION vient du temps d'effort total (WORK), qui grandit du début à la fin de la prépa sans repartir
//   de zéro à chaque phase ; il dépend du niveau et de l'objectif ;
// - la VARIÉTÉ vient du format : `seq` (combien de fois ce type est déjà passé dans le plan) choisit le format,
//   donc deux séances du même type qui se suivent ne se ressemblent pas.
import { isTrail } from './goals'
import { cssOf, DEFAULT_SWIM, walkWeeks } from './planGen'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const r5 = (v) => Math.round(v / 5) * 5
const at = (list, seq) => list[((seq % list.length) + list.length) % list.length]
const num = (v) => String(Math.round(v * 10) / 10).replace('.', ',')
// Durée lisible d'un bloc : « 45 s », « 1,5 min »
export const fmtBlock = (d) => (d < 1 ? `${Math.round(d * 60)} s` : `${num(d)} min`)

// ---------- Profil de l'objectif ----------
// Épreuve vélo qui grimpe : au moins 10 m de D+ par km
export const isHilly = (g) => +g?.elev > 0 && +g?.km > 0 && g.elev / g.km >= 10
const steep = (g) => isTrail(g) && g.elev / g.km >= 35

// Avancement de la prépa (0 → 1), compté en semaines de charge : jamais de retour en arrière entre deux phases
export function progress(ctx, wi) {
  const ph = ctx?.phases || []
  if (!ph.length || wi == null) return 0.3
  if (ctx.ri >= 0 && wi > ctx.ri) return 0.4 // reprise après l'épreuve
  const end = ctx.ri >= 0 ? ctx.ri - ctx.tw : ph.length - 1
  let done = 0, all = 0
  for (let i = 0; i <= end; i++) if (ph[i].phase !== 'Récup') { all++; if (i < wi) done++ }
  return clamp(done / Math.max(7, all - 1), 0, 1)
}

// ---------- Temps d'effort par séance (min), du début à la fin de la prépa, par niveau ----------
const WORK = {
  bike: { tempo: [[14, 32], [20, 45], [30, 64], [36, 80]], seuil: [[12, 26], [18, 38], [24, 46], [30, 54]], vo2: [[6, 12], [10, 17], [13, 22], [16, 27]] },
  run: { tempo: [[10, 22], [16, 30], [20, 40], [24, 48]], seuil: [[8, 20], [14, 28], [20, 36], [24, 44]], vma: [[5, 11], [8, 15], [11, 18], [14, 22]], cotes: [[4, 8], [6, 12], [8, 16], [10, 20]] }
}
// L'objectif dose l'intensité
function goalMul(sport, type, g) {
  if (g.type === 'health') return 0.7
  if (g.tri) return 0.85
  if (sport === 'bike') {
    if (g.type === 'power') return (type === 'tempo' ? 1 : 1.1) * (g.push || 1)
    if (g.type === 'endurance') return type === 'tempo' ? 1.15 : 0.85
  }
  return 1
}

// ---------- Formats ----------
// kind : blocs (durs), micro (on/off en secondes, par séries), pyr (blocs de durées différentes), cont (d'une traite)
// lv : niveau minimum · ok(g) : objectifs concernés · mix : effort alterné, à juger sur la moyenne du bloc
const recLong = (d) => (d <= 8 ? 3 : 5)
const recSeuil = (d) => (d <= 8 ? 3 : 4)
const recCruise = (d) => Math.max(1, Math.round(d / 5 * 2) / 2) // course au seuil : 1 min par 5 min d'effort
const FORMATS = {
  bike: {
    tempo: [
      { id: 'blocs', name: 'Tempo', kind: 'blocs', durs: [6, 8, 10, 12, 15, 20], rec: recLong, zone: 'Z3', note: 'Allure soutenue mais tenable, cadence libre' },
      { id: 'sweet', name: 'Sweet spot', kind: 'blocs', lv: 2, ok: (g) => g.type !== 'health', durs: [8, 10, 12, 15, 20], rec: recLong, zone: 'Z3', pw: [0.86, 0.91], note: 'Tout en haut de la Z3, juste sous le seuil', why: 'Le sweet spot est le meilleur rapport entre progrès et fatigue : il monte la FTP en restant assez facile pour en faire beaucoup.' },
      { id: 'force', name: 'Force', suffix: ' à 55 rpm', kind: 'blocs', ok: (g) => g.type !== 'health' && !g.tri, durs: [3, 4, 5, 6, 8], rec: () => 3, zone: 'Z3', note: '50 à 60 rpm, assis, en côte ou face au vent, buste fixe. Arrête si les genoux tirent', why: 'Pousser un gros braquet à basse cadence travaille le couple : utile en côte et face au vent, sans affoler le cardio.' },
      { id: 'col', name: 'Tempo en montée', kind: 'blocs', ok: isHilly, durs: [8, 10, 12, 15, 20, 25], rec: recLong, zone: 'Z3', note: 'Dans une longue côte (ou home trainer, avant surélevé) : 65 à 80 rpm, assis, 30 s en danseuse toutes les 3 min', why: 'Ton épreuve grimpe : apprendre à monter longtemps à une allure que tu maîtrises fait gagner bien plus de temps que les attaques.' },
      { id: 'relances', name: 'Tempo avec relances', kind: 'blocs', lv: 2, ok: (g) => ['event', 'endurance'].includes(g.type) && !isHilly(g), durs: [8, 10, 12, 15, 20], rec: recLong, zone: 'Z3', note: 'Toutes les 3 min, 10 s de relance debout, puis reprends ton allure sans couper', why: 'Virages, ronds-points, changements de rythme en groupe : tu apprends à relancer puis à récupérer sans ralentir.' },
      { id: 'escalier', name: 'Tempo en escalier', kind: 'pyr', lists: [[3, 4, 3], [4, 5, 4], [5, 6, 5], [6, 8, 6], [8, 10, 8], [10, 12, 10], [12, 16, 12], [15, 20, 15]], rec: () => 3, zone: 'Z3', note: 'Bloc court, long, court : la même intensité partout' }
    ],
    seuil: [
      { id: 'blocs', name: 'Seuil', kind: 'blocs', durs: [4, 6, 8, 10, 12, 15, 20], rec: recSeuil, zone: 'Z4', note: 'Régulier, le dernier bloc comme le premier' },
      { id: 'overunder', name: 'Over-under', kind: 'blocs', lv: 2, ok: (g) => g.type !== 'health', durs: [6, 9, 12, 15], rec: () => 4, zone: 'Z4', pw: [0.92, 1.05], note: 'Dans chaque bloc, alterne 2 min juste sous le seuil et 1 min juste au-dessus', why: 'Passer au-dessus du seuil puis récupérer juste en dessous apprend au corps à recycler le lactate : c\'est ce qui se passe dans une bosse ou un relais.' },
      { id: 'pyr', name: 'Pyramide au seuil', kind: 'pyr', lists: [[3, 5, 3], [4, 6, 4], [4, 6, 6, 4], [5, 8, 8, 5], [6, 8, 10, 8, 6], [8, 10, 12, 10, 8]], rec: () => 3, zone: 'Z4', note: 'Même intensité sur tous les blocs : seule la durée change' },
      { id: 'col', name: 'Seuil en montée', kind: 'blocs', lv: 2, ok: isHilly, durs: [5, 6, 8, 10, 12, 15], rec: () => 4, zone: 'Z4', note: 'En côte : alterne 2 min assis et 30 s en danseuse. Redescends tranquille', why: 'Le seuil en côte, c\'est l\'effort des cols de ton épreuve, un cran plus haut que le jour J.' }
    ],
    vo2: [
      { id: 'blocs', name: 'VO2max', kind: 'blocs', durs: [2, 3, 4, 5], rec: () => 3, zone: 'Z5', note: 'Fort et régulier : le dernier bloc doit être aussi bon que le premier' },
      { id: '3015', name: '30/15', kind: 'micro', lv: 3, on: 30, off: 15, rec: 3, zone: 'Z5', pw: [1.15, 1.25], note: '30 s fort, 15 s souple, sans jamais t\'arrêter de pédaler', why: 'Le 30/15 accumule plus de temps près de ta VO2max que des blocs continus : très efficace chez les cyclistes entraînés.' },
      { id: '1x1', name: 'VO2max courte', kind: 'blocs', lvMax: 2, durs: [1, 1, 1.5], rec: (d) => d, nMax: 14, zone: 'Z5', note: 'Fort mais propre, récup de la même durée en moulinant', why: 'Des efforts courts avec autant de récup : la façon la plus douce d\'apprivoiser l\'intensité.' },
      { id: 'bosses', name: 'Bosses', kind: 'blocs', lv: 2, ok: isHilly, durs: [2, 3, 4], rec: () => 3, zone: 'Z5', note: 'Dans une bosse : le premier tiers assis, le dernier en danseuse, en passant le sommet à fond', why: 'Encaisser une rampe raide puis relancer au sommet : la clé pour ne pas te faire lâcher.' },
      { id: '4020', name: '40/20', kind: 'micro', lv: 3, on: 40, off: 20, rec: 4, zone: 'Z5', pw: [1.1, 1.2], note: '40 s fort, 20 s souple, cadence 95 rpm et plus' }
    ]
  },
  run: {
    tempo: [
      { id: 'blocs', name: 'Tempo', kind: 'blocs', durs: [4, 6, 8, 10, 12, 15], rec: () => 2, zone: 'Z3', p: 'Tp', note: '« Confortablement dur » : tu peux dire quelques mots' },
      { id: 'cont', name: 'Tempo continu', kind: 'cont', lv: 2, zone: 'Z3', p: 'Tp', note: 'D\'une traite. Pars sur la borne lente, finis sur la rapide', why: 'Tenir une allure soutenue d\'une traite, sans pause : autant un travail de tête que de jambes.' },
      { id: 'prog', name: 'Tempo progressif', kind: 'cont', lv: 2, zone: 'Z3', p: 'Tp', note: 'En trois tiers : un peu sous l\'allure tempo, à l\'allure tempo, puis un peu plus vite', why: 'Finir plus vite que tu n\'as commencé : c\'est la meilleure école de la gestion d\'allure.' },
      { id: 'court', name: 'Tempo court', kind: 'blocs', lvMax: 1, durs: [3, 4, 5, 6], rec: () => 2, zone: 'Z3', p: 'Tp', note: 'Un cran au-dessus du footing, sans t\'essouffler' }
    ],
    seuil: [
      { id: 'blocs', name: 'Seuil', kind: 'blocs', durs: [3, 4, 5, 6, 8, 10, 15], rec: recCruise, zone: 'Z4', p: 'T', note: 'Régulier, sans finir à bloc' },
      { id: 'pyr', name: 'Pyramide au seuil', kind: 'pyr', lists: [[2, 3, 2], [2, 4, 2], [3, 4, 3], [3, 5, 5, 3], [4, 6, 6, 4], [4, 6, 8, 6, 4], [5, 7, 9, 7, 5], [6, 8, 12, 8, 6]], rec: () => 1.5, zone: 'Z4', p: 'T', note: 'La même allure sur tous les blocs : seule la durée change' },
      { id: 'alterne', name: 'Seuil alterné', kind: 'blocs', lv: 3, durs: [8, 12, 16], rec: () => 2, zone: 'Z4', p: 'T', mix: true, note: 'Dans chaque bloc, alterne 3 min à l\'allure indiquée et 1 min 10 s/km plus vite, sans pause', why: 'Accélérer puis récupérer sans ralentir vraiment : tu apprends à encaisser les changements de rythme au seuil.' }
    ],
    vma: [
      { id: '3030', name: '30/30', kind: 'micro', on: 30, off: 30, rec: 3, zone: 'Z5', p: 'I', note: '30 s vite, 30 s en trottinant. Les premiers doivent te paraître faciles', why: 'Le 30/30 fait passer du temps à haute intensité sans s\'asphyxier : idéal pour développer la VMA avec peu de casse.' },
      { id: 'longs', name: 'VMA', kind: 'blocs', lv: 2, durs: [1.5, 2, 3, 4], rec: (d) => d, zone: 'Z5', p: 'I', note: 'Le dernier bloc aussi rapide que le premier' },
      { id: 'fartlek', name: 'Fartlek', kind: 'pyr', lists: [[1, 1, 2, 1], [1, 2, 2, 1], [1, 2, 3, 2, 1], [1, 2, 3, 3, 2, 1], [1, 2, 3, 4, 3, 2, 1], [2, 3, 4, 4, 3, 2], [2, 3, 4, 5, 4, 3, 2]], rec: () => 1.5, zone: 'Z5', p: 'I', note: 'Dans la nature, à la sensation : plus le bloc est court, plus tu cours vite', why: 'Le fartlek, c\'est du fractionné en jouant avec le terrain : tu travailles vite sans regarder ta montre.' },
      { id: 'minutes', name: 'VMA courte', kind: 'blocs', durs: [1], nMax: 20, rec: () => 1, zone: 'Z5', p: 'I', note: 'Vite et relâché, récup en trottinant' }
    ],
    cotes: [
      { id: 'courtes', name: 'Côtes', kind: 'blocs', durs: [0.75, 1, 1, 1.5], nMax: 14, rec: (d) => d * 1.5, zone: 'Z5', note: 'Pente de 5 à 8 % : genoux hauts, bras actifs, redescente en trottinant' },
      { id: 'longues', name: 'Côtes longues', kind: 'blocs', lv: 2, durs: [2, 2.5, 3, 4, 5], rec: (d) => d, zone: 'Z4', repZ: 3, note: 'Pente douce (4 à 6 %) : effort régulier, petites foulées', why: 'Une longue côte fait travailler le seuil et la force en même temps, avec beaucoup moins de chocs que sur le plat.' },
      { id: 'sprint', name: 'Côtes explosives', kind: 'blocs', lv: 2, ok: (g) => !isTrail(g), durs: [0.33, 0.5], nMax: 14, scale: 0.55, rec: () => 2, zone: 'Z5', noHr: true, note: 'Côte raide (8 à 10 %), presque à fond, récup complète en marchant', why: 'Très court et très raide : de la force et de la foulée, sans fatigue qui dure.' },
      { id: 'updown', name: 'Montées et descentes', kind: 'blocs', ok: isTrail, durs: [2, 3, 4, 5], rec: (d) => d, zone: 'Z4', repZ: 3, note: 'Monte à l\'effort, puis descends vite mais souple : petits pas, regard 3 m devant. La descente fait partie du travail', why: 'En trail, ce sont les descentes qui cassent les cuisses : les habituer petit à petit est la meilleure protection pour le jour J.' },
      { id: 'marche', name: 'Montées en marche active', kind: 'blocs', ok: steep, durs: [4, 5, 6, 8, 10], rec: (d) => Math.round(d * 0.6), zone: 'Z4', repZ: 3, note: 'Pente raide (15 % et plus) : grands pas, mains sur les cuisses ou bâtons, sans jamais courir. Redescends en trottinant', why: 'Sur un trail aussi raide, tu marcheras souvent : une marche active efficace va presque aussi vite que la course et coûte bien moins.' }
    ]
  }
}
const WHY = {
  bike: {
    tempo: 'Le tempo habitue le corps à tenir une allure soutenue longtemps : c\'est la base de l\'endurance « rapide ».',
    seuil: 'Le seuil repousse le moment où les jambes brûlent : tu tiendras plus vite plus longtemps.',
    vo2: 'Les intervalles VO2max augmentent ton plafond aérobie : la séance la plus dure de la semaine.'
  },
  run: {
    tempo: 'Le tempo habitue le corps à tenir une allure soutenue longtemps.',
    seuil: 'Le seuil repousse le moment où les jambes brûlent : tu tiendras plus vite plus longtemps.',
    vma: 'La VMA développe ta vitesse maximale aérobie : courte, intense, régulière.',
    cotes: 'Les côtes renforcent les jambes et la foulée (c\'est de la muscu spécifique) avec peu de risque de blessure.'
  }
}

// Formats possibles pour un profil, dans l'ordre de rotation (les formats propres à l'objectif passent en premier)
export function formatsFor(sport, type, lvl, g = {}) {
  const l = FORMATS[sport][type].filter((f) => lvl >= (f.lv || 1) && lvl <= (f.lvMax || 4) && (!f.ok || f.ok(g)))
  const own = (f) => (f.ok && (f.ok === isHilly || f.ok === isTrail || f.ok === steep) ? 0 : 1)
  return [...l].sort((a, b) => own(a) - own(b))
}

// Bloc le plus long raisonnable, par niveau (min)
const MAX_BLOCK = { bike: [12, 15, 25, 30], run: [6, 12, 15, 20] }
const total = (l, rec) => l.reduce((t, x) => t + x, 0) + (l.length - 1) * rec
// Met `W` minutes d'effort dans un format, sans dépasser `room` minutes récups comprises
function shape(fm, W, f, lvl, room, sport) {
  W *= fm.scale || 1
  if (fm.kind === 'cont') {
    const d = clamp(Math.round(W * 0.85), 8, Math.max(8, Math.floor(room)))
    return { n: 1, dur: d, rec: 0, core: d, work: d, name: `${d} min` }
  }
  if (fm.kind === 'micro') {
    const one = (fm.on + fm.off) / 60
    let per = clamp(Math.round(5 + f * 5 + lvl), 6, 13), sets = clamp(Math.round(W * 60 / fm.on / per), 1, 4)
    if (sets === 1) per = clamp(Math.round(W * 60 / fm.on), 6, 14)
    const core = () => sets * per * one + (sets - 1) * fm.rec
    while (core() > room && sets > 1) sets--
    while (core() > room && per > 5) per--
    return { n: sets, dur: Math.round(per * one * 10) / 10, rec: fm.rec, core: core(), work: sets * per * fm.on / 60, name: `${sets}×(${per}×${fm.on}/${fm.off})` }
  }
  if (fm.kind === 'pyr') {
    const rec = fm.rec()
    let l = fm.lists[0]
    fm.lists.forEach((x) => { const s = total(x, 0); if (s <= W * 1.12 && total(x, rec) <= room && s >= total(l, 0)) l = x })
    return { n: l.length, dur: Math.min(...l), show: total(l, 0) / l.length, rec, core: total(l, rec), work: total(l, 0), name: `${l.join('-')} min` }
  }
  // blocs : de plus en plus longs au fil de la prépa, entre 2 et nMax répétitions
  const nMax = fm.nMax || 8, durs = fm.durs.filter((d, j) => !j || d <= MAX_BLOCK[sport][lvl - 1]), fit = durs.filter((d) => W / d >= 1.8 && W / d <= nMax + 0.5)
  const list = fit.length ? fit : [W < durs[0] * 1.8 ? durs[0] : durs[durs.length - 1]]
  let i = Math.round(clamp(f * 0.9 + 0.1, 0, 1) * (list.length - 1))
  const nOf = (d) => clamp(Math.round(W / d), 2, nMax)
  const coreOf = (n, d) => n * d + (n - 1) * fm.rec(d)
  while (i > 0 && coreOf(nOf(list[i]), list[i]) > room) i--
  const dur = list[i]
  let n = nOf(dur)
  while (n > 2 && coreOf(n, dur) > room) n--
  return { n, dur, rec: fm.rec(dur), core: coreOf(n, dur), work: n * dur, name: `${n}×${dur === 0.33 ? '20 s' : fmtBlock(dur)}` }
}

// Séance de fractionné complète (vélo et course) : { title, min, target, steps, why, reps, work, pace… }
export function intervals({ sport, type, min, lvl, wk, ctx, wi, seq = wk.n, plain, P }) {
  const g = ctx?.goal || {}, run = sport === 'run'
  const taper = wk.phase === 'Affûtage'
  let f = taper ? 1 : progress(ctx, wi)
  // débutant en course : la progression commence quand la course / marche est finie
  const walk = run && !plain ? walkWeeks(ctx, lvl, ctx.phases?.length || 0) : 0
  if (walk && !taper) f = clamp((wk.n - walk - 1) / Math.max(4, (ctx.ri >= 0 ? ctx.ri + 1 - ctx.tw : ctx.phases.length) - walk), 0, 1)
  const [lo, hi] = WORK[sport][type][lvl - 1]
  const W = (lo + (hi - lo) * f) * goalMul(sport, type, g) * (taper ? 0.5 : 1)
  const warm = run ? 15 : 20, cool = run ? 10 : 15
  // affûtage : que des formats simples, sans descente ni gros braquet (courbatures)
  const list = formatsFor(sport, type, lvl, g).filter((x) => !taper || !['updown', 'marche', 'overunder', 'force', 'relances'].includes(x.id))
  const fm = plain ? FORMATS[sport][type].find((x) => x.id === (type === 'vma' ? 'minutes' : 'blocs') || x.id === 'courtes') : at(list, seq)
  const s = shape(fm, W, f, lvl, Math.max(min * 1.2, run ? 45 : 60) - warm - cool, sport)
  const core = Math.round(s.core)
  if (taper) min = Math.min(min, warm + core + cool + 20)
  min = Math.max(min, warm + core + cool)
  const extra = min - warm - core - cool
  // temps en plus : un vrai bloc d'endurance après le fractionné, plutôt qu'un échauffement interminable
  const z2 = extra > 20 ? r5(extra) : 0
  const w = warm + (z2 ? 0 : Math.floor(extra / 2)), c = cool + (z2 ? 0 : Math.ceil(extra / 2))
  const pace = fm.p ? P[fm.p] : null
  const mix = fm.kind === 'micro' || !!fm.mix
  const recTxt = s.rec && s.n > 1 ? `. Récup ${fmtBlock(s.rec)}${run ? (type === 'cotes' ? ' en redescendant' : ' en trottinant') : ' en Z1'} entre chaque ${fm.kind === 'micro' ? 'série' : 'bloc'}` : ''
  const steps = [
    { label: 'Échauffement', min: w, zone: 'Z1–Z2', note: run ? (type === 'cotes' ? 'Footing jusqu\'au pied de la côte, puis 3 accélérations progressives' : type === 'vma' ? 'Footing, gammes, puis 4 lignes droites de 15 s' : 'Footing + 3 accélérations progressives') : 'Progressif, avec 2×1 min un peu plus vite', ...(run ? { pace: P.E } : {}) },
    { label: `${fm.name} ${s.name}${fm.suffix || ''}`, min: core, zone: fm.zone, note: fm.note + recTxt, reps: { n: s.n, dur: s.show || s.dur, rec: s.rec }, eff: s.work, ...(pace ? { pace } : {}), ...(fm.pw ? { pw: fm.pw } : {}), ...(fm.noHr ? { noHr: true } : {}) },
    ...(z2 ? [{ label: 'Endurance', min: z2, zone: 'Z2', note: run ? 'Footing facile, jambes relâchées' : 'Facile, cadence fluide : du volume sans fatigue en plus', ...(run ? { pace: P.E } : {}) }] : []),
    { label: 'Retour au calme', min: c, zone: 'Z1', ...(run ? { pace: P.R } : {}) }
  ]
  return {
    title: `${fm.name} ${s.name}${fm.suffix || ''}`, min: r5(w + core + z2 + c), target: fm.zone, steps, why: `${fm.why || WHY[sport][type]}${taper ? ' Peu de volume cette fois : juste de quoi garder les jambes vives.' : ''}`,
    reps: { n: s.n, dur: s.dur }, work: Math.round(s.work * 10) / 10, keys: [], pace, fmt: fm.id, ...(mix ? { mix: true } : {}), ...(fm.repZ != null ? { repZ: fm.repZ } : {})
  }
}

// ---------- Quelle séance de qualité, selon l'objectif et la phase ----------
// On parcourt la liste au fil des semaines de la phase (k)
const Q = {
  bike: {
    power: { Base: ['tempo', 'sprint', 'tempo', 'seuil'], 'Développement': ['seuil', 'vo2'], 'Spécifique': ['vo2', 'seuil'] },
    endurance: { Base: ['tempo'], 'Développement': ['tempo', 'seuil', 'tempo'], 'Spécifique': ['tempo', 'tempo', 'seuil'] },
    event: { Base: ['tempo', 'tempo', 'seuil'], 'Développement': ['seuil', 'tempo', 'vo2'], 'Spécifique': ['tempo', 'vo2', 'seuil'] },
    health: { Base: ['endu', 'tempo'], 'Développement': ['tempo', 'vo2', 'endu'] }
  },
  run: {
    progress: { Base: ['tempo', 'cotes', 'vma'], 'Développement': ['vma', 'seuil', 'cotes'], 'Spécifique': ['seuil', 'vma'] },
    health: { Base: ['endu', 'tempo'], 'Développement': ['vma', 'endu', 'tempo'] },
    5: { Base: ['tempo', 'cotes', 'vma'], 'Développement': ['vma', 'seuil'], 'Spécifique': ['allure', 'vma'] },
    10: { Base: ['tempo', 'cotes'], 'Développement': ['vma', 'seuil', 'tempo'], 'Spécifique': ['allure', 'seuil', 'allure', 'vma'] },
    21: { Base: ['tempo', 'cotes'], 'Développement': ['seuil', 'vma', 'seuil', 'tempo'], 'Spécifique': ['allure', 'seuil'], 'Affûtage': ['seuil', 'allure'] },
    42: { Base: ['tempo', 'cotes'], 'Développement': ['seuil', 'tempo'], 'Spécifique': ['allure', 'seuil', 'allure', 'tempo'], 'Affûtage': ['allure', 'seuil', 'allure'] },
    trail: { Base: ['cotes', 'tempo'], 'Développement': ['cotes', 'seuil', 'cotes', 'vma'], 'Spécifique': ['cotes', 'cotes', 'seuil'], 'Affûtage': ['cotes', 'tempo'] }
  },
  swim: {
    technique: { Base: ['technique'], 'Développement': ['technique', 'seuil'], 'Spécifique': ['technique', 'seuil'] },
    speed: { Base: ['technique', 'vo2'], 'Développement': ['seuil', 'vo2'], 'Spécifique': ['vo2', 'sprint', 'seuil'] },
    distance: { Base: ['technique', 'seuil'], 'Développement': ['seuil'], 'Spécifique': ['seuil', 'seuil', 'vo2'] },
    health: { Base: ['technique', 'endu'], 'Développement': ['technique', 'seuil'] }
  }
}
export function qType(sport, phase, level, goal, k = 0) {
  if (goal.type === 'start') return 'endu'
  const d = +goal.km, key = sport === 'run' && goal.type === 'race' ? (isTrail(goal) ? 'trail' : d <= 7 ? 5 : d <= 15 ? 10 : d <= 30 ? 21 : 42) : goal.type
  const t = Q[sport][key] || Q[sport][{ bike: 'power', run: 'progress', swim: 'distance' }[sport]]
  let type
  if (phase === 'Affûtage') type = (t['Affûtage'] && at(t['Affûtage'], k)) || (sport === 'run' ? (goal.type === 'race' ? 'allure' : 'tempo') : sport === 'swim' ? 'seuil' : k % 2 ? 'seuil' : 'tempo')
  else type = at(t[phase] || t['Développement'], k)
  // débutant : pas de VO2max longue ni de vitesse en natation, le seuil et le tempo suffisent
  if (level <= 1) {
    if (sport === 'bike' && ['vo2', 'sprint'].includes(type)) return goal.type === 'health' ? 'tempo' : 'seuil'
    if (sport === 'run' && type === 'cotes' && phase === 'Base') return 'tempo'
    if (sport === 'swim' && ['vo2', 'sprint'].includes(type)) return 'seuil'
  }
  return type
}
// 2e séance de qualité : toujours un autre type que la première
export function q2Type(sport, phase, goal, first) {
  const race = sport === 'run' && goal.type === 'race'
  const order = sport === 'swim' ? (goal.type === 'technique' ? ['technique', 'seuil'] : goal.type === 'speed' ? ['vo2', 'seuil'] : ['seuil', 'technique'])
    : sport === 'bike' ? (goal.type === 'endurance' ? ['tempo', 'seuil'] : goal.type === 'power' ? ['vo2', 'seuil', 'tempo'] : ['seuil', 'tempo'])
      : race && +goal.km > 15 ? ['tempo', 'seuil'] : ['seuil', 'tempo', 'vma']
  if (phase === 'Base') return first === 'tempo' ? (sport === 'run' ? 'cotes' : sport === 'bike' ? 'seuil' : 'technique') : sport === 'swim' ? order.find((t) => t !== first) : 'tempo'
  return order.find((t) => t !== first)
}

// ---------- Variantes des séances faciles ----------
// { t: ajouté au titre, note, keys, lv, ok } : la séance reste facile, c'est le jeu qui change
const E_BIKE = [
  { id: 'velo', t: ' + 5×1 min à 105–110 rpm', keys: ['velo'], note: 'Vélocité : 5×1 min à 105–110 rpm, 2 min normal entre chaque' },
  { id: 'vallon', t: ' vallonnée', note: 'Parcours avec des bosses : monte assis, sans sortir de la Z2 plus de quelques minutes' },
  { id: 'force', t: ' + force 5×1 min à 50–60 rpm', keys: ['force'], ok: (g) => g.type !== 'health', note: 'Force : 5×1 min assis en côte à 50–60 rpm, 3 min de récup' },
  { id: 'pos', t: ' + 3×10 min en position basse', lv: 2, ok: (g) => g.type !== 'health', note: '3×10 min mains en bas du guidon, coudes fléchis, 5 min redressé entre chaque : gagne en aéro sans forcer' },
  { id: 'sprints', t: ' + 6 sprints de 10 s', keys: ['sprints'], lv: 2, ok: (g) => g.type !== 'health', note: '6 sprints de 10 s à fond au milieu, 3 min de récup entre chaque' },
  { id: 'regul', t: ' régulière', note: 'Cherche l\'effort le plus constant possible : mêmes watts ou même FC du début à la fin' },
  { id: 'decouverte', t: ' découverte', ok: (g) => ['health', 'endurance'].includes(g.type), note: 'Choisis une route que tu ne connais pas, sans objectif de vitesse' },
  { id: 'jambe', t: ' + pédalage rond', note: '6×30 s en ne poussant que d\'une jambe (l\'autre accompagne), puis 5 min à 95 rpm' }
]
const E_RUN = [
  { id: 'lignes', t: ' + 6 lignes droites', lv: 2, note: 'Allure conversation. À la fin : 6 accélérations de 20 s, retour en marchant' },
  { id: 'vallon', t: ' vallonné', note: 'Parcours avec des bosses : garde le même effort, donc ralentis en montée' },
  { id: 'prog', t: ' progressif', lv: 2, note: 'Pars très lent, finis les 10 dernières minutes sur la borne rapide de ton allure' },
  { id: 'cadence', t: ' + cadence', note: '5×1 min en faisant des pas plus courts et plus rapides (5 à 10 de plus par minute), sans accélérer' },
  { id: 'gammes', t: ' + gammes', lv: 2, note: 'Au milieu, 10 min d\'éducatifs : montées de genoux, talons-fesses, pas chassés, foulées bondissantes' },
  { id: 'nature', t: ' nature', note: 'Sur chemin ou en forêt, à la sensation : laisse la montre dans la poche' }
]
const R_BIKE = ['Récupération', 'Récupération en vélocité', 'Récupération + 10 min de mobilité'], R_RUN = ['Footing récupération', 'Footing récupération sur sol souple', 'Footing récupération + 10 min de mobilité']
const R_NOTE = {
  bike: ['Petit braquet, à plat', 'Petit braquet, 95 rpm et plus, sans appuyer', 'Très facile, puis étire hanches, mollets et dos'],
  run: ['Vraiment lent : la récup se fait à petite allure', 'Herbe ou chemin : moins de chocs, toujours très lent', 'Très lent, puis étire hanches, mollets et chevilles']
}
export const recupVariant = (sport, seq) => ({ title: at(sport === 'run' ? R_RUN : R_BIKE, seq), note: at(R_NOTE[sport], seq) })
export function easyVariant(sport, lvl, g, seq) {
  let l = (sport === 'run' ? E_RUN : E_BIKE).filter((v) => lvl >= (v.lv || 1) && (!v.ok || v.ok(g)))
  // trail et épreuves qui grimpent : une sortie vallonnée sur deux ou trois
  if (isTrail(g) || (sport === 'bike' && isHilly(g))) { const v = l.find((x) => x.id === 'vallon'); l = l.filter((x) => x.id !== 'vallon').flatMap((x, i) => (i % 2 ? [x] : [v, x])) }
  return at(l, seq)
}
// Endurance souple : un petit thème, jamais d'intensité
export const SOUPLE = {
  bike: [['Endurance souple', 'Cadence 90+ rpm'], ['Endurance souple en vélocité', '3×5 min à 100 rpm, sans appuyer'], ['Endurance souple en position', 'Travaille ta position : épaules basses, coudes souples']],
  run: [['Footing souple', 'Allure conversation'], ['Footing souple sur chemin', 'Sol souple, à la sensation'], ['Footing souple en binôme', 'À une allure où tu peux discuter tout du long']]
}

// Sorties longues sans bloc d'intensité
const D_UP = (g, km, f) => Math.max(100, Math.round((g.elev / g.km) * km * (0.5 + 0.4 * f) / 50) * 50)
export function longVariant(sport, lvl, g, seq, { km = 0, f = 0 } = {}) {
  if (sport === 'run') {
    if (isTrail(g)) {
      const up = D_UP(g, km, f)
      return at([
        { t: `Sortie longue trail · ~${up} m D+`, note: 'Sur sentier, à l\'effort : marche dans les montées raides, relance sur le plat' },
        { t: `Sortie longue trail · descentes`, note: `~${up} m D+ si tu peux. Monte tranquille et travaille chaque descente : petits pas, relâché` },
        { t: `Rando-course · ~${up} m D+`, note: 'Marche active en montée, course sur le plat et en descente. Prends ton sac, ta poche à eau et tes bâtons si tu en auras' }
      ], seq)
    }
    const l = [
      { t: 'Sortie longue', note: 'Régulier, à l\'aise : tu dois pouvoir parler' },
      { t: 'Sortie longue vallonnée', note: 'Parcours avec des bosses : garde le même effort, ralentis en montée' },
      ...(lvl >= 2 && g.type !== 'health' ? [{ t: 'Sortie longue progressive', fast: true, note: 'Pars lentement et finis le dernier quart sur la borne rapide de ton allure' }] : []),
      ...(g.type === 'health' || lvl <= 1 ? [{ t: 'Sortie longue nature', note: 'En forêt ou sur chemin, à la sensation. Une pause photo ne compte pas comme un arrêt' }] : [])
    ]
    return at(l, seq)
  }
  const up = isHilly(g) && km ? D_UP(g, km, f) : 0
  if (up) return at([
    { t: `Sortie longue · ~${up} m D+`, note: 'Monte assis et à ton rythme, récupère dans les descentes' },
    { t: 'Sortie longue régulière', note: 'Plutôt plate : effort constant, sans pointe' },
    { t: 'Sortie longue en montagnes russes', note: `Enchaîne beaucoup de petites bosses (~${up} m D+), sans jamais forcer` }
  ], seq)
  return at([
    { t: 'Sortie longue', note: 'Régulier, ne force pas dans les bosses' },
    { t: 'Sortie longue vallonnée', note: 'Cherche des bosses, monte assis en restant à l\'aise' },
    { t: 'Sortie longue en vélocité', note: '90 rpm et plus tout du long, petit braquet : tes jambes seront plus fraîches à la fin' },
    ...(['health', 'endurance'].includes(g.type) ? [{ t: 'Sortie longue découverte', note: 'Une nouvelle destination, avec une vraie pause au milieu si tu veux' }] : [])
  ], seq)
}
// Sorties longues avec blocs [répétitions, minutes], du plus petit au plus gros
export const LONG_BLOCKS = {
  bike: { event: [[2, 12], [3, 12], [3, 15], [2, 25], [3, 20], [2, 30], [3, 25]], other: [[2, 10], [2, 12], [2, 15], [3, 12], [2, 20], [3, 15], [2, 25]] },
  run: [[2, 8], [2, 10], [3, 8], [3, 10], [2, 15], [3, 12]]
}
// Plus gros bloc permis par l'avancement qui tient dans `max` minutes (récups de 5 min)
export function longBlock(list, f, max) {
  let i = Math.round(f * (list.length - 1))
  while (i > 0 && list[i][0] * list[i][1] + (list[i][0] - 1) * 5 > max) i--
  return list[i]
}

// ---------- Natation ----------
export const DRILLS = [
  ['Position', 'battements sur le côté bras tendu, puis nage complète : corps allongé, regard vers le fond'],
  ['Appuis', '25 m poings fermés, 25 m normal : sens l\'eau sur l\'avant-bras, coude haut'],
  ['Respiration', 'respire tous les 3 temps, souffle dans l\'eau en continu'],
  ['Rattrapé', 'un bras attend l\'autre devant : allonge ta nage'],
  ['Eau libre', '6 coups de bras en levant les yeux juste au-dessus de l\'eau, puis nage normale'],
  ['Rotation', '6 battements sur le côté, 1 coup de bras, 6 battements de l\'autre côté']
]
// Mètres d'effort par séance, du début à la fin, par niveau
const SWIM_WORK = { seuil: [[400, 900], [700, 1400], [1000, 2100], [1400, 2900]], vo2: [[200, 400], [400, 800], [600, 1200], [800, 1700]] }
const SWIM_SETS = {
  seuil: [
    { name: 'Seuil', d: [50, 100, 100, 150], r: 15 }, { name: 'Seuil', d: [200, 200, 300, 400], r: 20 },
    { name: 'Pyramide au seuil', pyr: [[50, 100, 50], [100, 200, 100], [100, 200, 200, 100], [100, 200, 300, 200, 100], [200, 300, 400, 300, 200], [200, 400, 600, 400, 200]], r: 20 },
    { name: 'Seuil dégressif', pyr: [[150, 100, 50], [200, 150, 100, 50], [300, 200, 100], [400, 300, 200, 100], [500, 400, 300, 200, 100], [600, 500, 400, 300, 200]], r: 20 }
  ],
  vo2: [{ name: 'Vitesse', d: [50, 50, 50], r: 30 }, { name: 'Vitesse', d: [100, 100, 100], r: 40 }, { name: 'Vitesse', d: [25, 25, 50], r: 20 }, { name: 'Vitesse', d: [75, 75, 150], r: 35 }]
}
const sp = (css, a, b) => [css + a, css + b]
export function swimSession({ type, min, L, wk, profile, want, ctx, wi, seq = wk.n, plain }) {
  const pace = profile.swimPace || DEFAULT_SWIM[L], css = cssOf(profile, L)
  const g = ctx?.goal || {}, f = wk.phase === 'Affûtage' ? 1 : progress(ctx, wi), taper = wk.phase === 'Affûtage'
  // objectif « nager X m » sans date : la distance est à nager d'une traite la dernière semaine
  let isGoal = type === 'longue' && !plain && !want && g.type === 'distance' && +g.m > 0 && !g.date && wi != null && ctx.phases?.length === wi + 1
  let dist0 = want ? Math.max(500, Math.round(want / 100) * 100) : Math.max(800, Math.round((min * 60) / (pace * 1.25)) * 100)
  // … seulement si les nages longues en sont assez proches (au moins 70 %)
  if (isGoal && dist0 - 400 < +g.m * 0.7) isGoal = false
  if (isGoal) dist0 = +g.m + 400
  const warm = isGoal ? 200 : dist0 >= 2000 ? 400 : dist0 < 800 ? 100 : L === 0 ? 200 : 300, cool = isGoal ? 200 : dist0 < 1200 ? 100 : 200
  const steps = [{ label: 'Échauffement', dist: warm, zone: 'Z1', note: at(['Nage variée, souple', 'Alterne 50 m crawl et 50 m dos', 'Souple, les 50 derniers mètres un peu plus vite'], seq) }]
  let left = dist0 - warm - cool, title, reps = null, why, work = 0
  const add = (x) => { steps.push(x); left -= x.dist }
  const [dn, dt] = at(DRILLS.filter((x) => x[0] !== 'Eau libre' || g.type === 'distance'), seq)
  const drill = (n) => add({ label: `${n} × 50 m éducatifs`, dist: n * 50, zone: 'Z1–Z2', note: `${dn} : ${dt}. 15 s de récup` })
  const fill = () => { const d = Math.floor(left / 100) * 100; if (d >= 100) add({ label: `${d} m ${at(['pull-buoy', 'souple', 'en nages alternées'], seq)}`, dist: d, zone: 'Z2', note: at(['Souple, travail des bras', 'Relâché, compte tes coups de bras', 'Un 50 m sur deux en dos ou en brasse'], seq), swimPace: sp(css, 8, 14) }) }
  if (type === 'technique') {
    drill(clamp(Math.floor(left * 0.4 / 50), 4, 14))
    const [d, how] = at([[100, 'Garde l\'éducatif en tête, 15 s de récup'], [50, 'Compte tes coups de bras : un de moins par longueur, 15 s de récup'], [150, 'Les 50 du milieu en pull-buoy, 20 s de récup']], seq)
    const dd = left >= d * 2 ? d : 50, n = Math.max(2, Math.floor(left / dd))
    add({ label: `${n} × ${dd} m`, dist: n * dd, zone: 'Z2', note: how, swimPace: sp(css, 10, 14) })
    title = `Technique (${dn.toLowerCase()}) + ${n}×${dd} m`
    why = 'La technique est le premier levier de progrès en natation : mieux glisser coûte moins d\'énergie. Un seul thème par séance, c\'est plus efficace.'
  } else if (type === 'sprint') {
    const n = [6, 8, 10, 12][L] + Math.round(f * 4)
    add({ label: `${n} × 25 m sprint`, dist: n * 25, zone: 'Z5', note: 'À fond, départ poussée au mur, 40 s de récup', swimPace: sp(css, -12, -8) })
    if (left >= 100) { const d = Math.round(left / 50) * 50; add({ label: `${d} m souple`, dist: d, zone: 'Z2', note: 'Récupère en nageant long et relâché', swimPace: sp(css, 10, 14) }) }
    title = `Sprints ${n}×25 m`
    why = 'Des sprints très courts pour la puissance et la fréquence de bras, avec une vraie récup entre chaque.'
  } else if (type === 'seuil' || type === 'vo2') {
    if (left >= 900 && !plain) drill(4)
    const [lo, hi] = SWIM_WORK[type][L]
    const W = Math.min(left, (lo + (hi - lo) * f) * (g.type === 'health' ? 0.75 : 1) * (taper ? 0.55 : 1))
    const fm = plain ? SWIM_SETS[type][0] : at(SWIM_SETS[type], seq), fast = type === 'vo2'
    const zone = fast ? 'Z5' : 'Z4', swimPace = fast ? sp(css, -6, -3) : sp(css, 0, 3), how = fast ? 'Rapide et propre' : 'Allure seuil (CSS), la même du début à la fin'
    if (fm.pyr) {
      let l = fm.pyr[0]
      fm.pyr.forEach((x) => { const s = x.reduce((a, b) => a + b, 0); if (s <= W * 1.08 && s <= left && s > l.reduce((a, b) => a + b, 0)) l = x })
      work = l.reduce((a, b) => a + b, 0)
      add({ label: `${l.join('-')} m`, dist: work, zone, note: `${how}, ${fm.r} s de récup`, swimPace })
      title = `${fm.name} ${l.join('-')} m`; reps = { n: l.length, dur: Math.max(1, Math.round((work / l.length / 100) * css / 60)) }
    } else {
      const d = Math.min([200, 300, 400, 400][L], fm.d[Math.round(f * (fm.d.length - 1))]), dd = W / d >= 2 ? d : Math.min(d, 50), n = Math.max(2, Math.round(W / dd))
      const m = n * dd <= left ? n : Math.max(2, Math.floor(left / dd))
      work = m * dd
      add({ label: `${m} × ${dd} m`, dist: work, zone, note: `${how}, ${fm.r} s de récup`, swimPace })
      title = `${fm.name} ${m}×${dd} m`; reps = { n: m, dur: Math.max(1, Math.round((dd / 100) * css / 60)) }
    }
    fill()
    why = fast ? 'Des répétitions rapides pour gagner en vitesse et en puissance de nage.' : 'Le seuil (CSS) est l\'allure que tu peux tenir longtemps : c\'est elle qui fait progresser le plus vite.'
  } else if (type === 'longue') {
    // Bloc d'une traite : il vise la distance de l'objectif, et reste modeste si l'objectif est la technique ou la vitesse
    const goalM = g.type === 'distance' && +g.m > 0 ? +g.m * (0.45 + 0.6 * f) : (g.type === 'health' ? [400, 900, 1300, 1800] : [300, 800, 1200, 1600])[L] * (0.5 + 0.5 * f)
    const cont = isGoal ? +g.m : plain ? Math.max(100, Math.floor(left / 100) * 100) : clamp(Math.round(goalM / 50) * 50, 100, Math.max(100, Math.floor(left / 50) * 50))
    const how = at(['Régulier, respiration tous les 3 temps', 'Deuxième moitié un peu plus rapide que la première', 'Lève les yeux une fois par longueur, comme en eau libre'], seq)
    add({ label: `${cont.toLocaleString('fr-BE')} m continu`, dist: cont, zone: 'Z2', note: isGoal ? 'Pars vraiment calme : les 200 premiers mètres doivent te sembler trop lents.' : how, swimPace: sp(css, 8, 12) })
    if (!isGoal && left >= 200) { const d = L === 0 ? 50 : at([200, 100, 300], seq), dd = left >= 2 * d ? d : 100, n = Math.floor(left / dd); add({ label: `${n} × ${dd} m`, dist: n * dd, zone: 'Z2', note: at(['Un sur deux en pull-buoy, 20 s de récup', 'Souple, en comptant tes coups de bras, 15 s de récup', 'Nage longue et relâchée, 20 s de récup'], seq), swimPace: sp(css, 8, 14) }) }
    title = isGoal ? `Objectif : ${cont.toLocaleString('fr-BE')} m sans t'arrêter` : `Nage longue · ${cont} m continu`
    why = isGoal ? 'C\'est le jour de ton objectif : tu as la distance dans les bras, il suffit de rester calme.' : g.type === 'distance' && +g.m ? `Le bloc d'une traite grandit vers tes ${(+g.m).toLocaleString('fr-BE')} m. Lent, c'est parfait.` : 'Nager longtemps sans pause améliore la respiration et la régularité.'
  } else {
    const rec = type === 'recup', tail = !rec && !plain && g.type === 'speed' && wk.phase !== 'Récup' && !taper && seq % 2 === 0 && left >= 800 ? 200 : 0
    const main = left - tail
    const [d, name, how] = rec || plain ? [200, '', rec && !plain && !taper ? at(['20 s de récup, très souple', 'Un 50 m sur deux en dos ou en brasse, 20 s de récup', 'Avec palmes si tu en as : sens la glisse, 20 s de récup'], seq) : '20 s de récup, allure régulière'] : at([[200, '', '20 s de récup, allure régulière'], [100, ' en nages alternées', 'Un sur trois en dos ou en brasse, 15 s de récup'], [300, ' avec pull-buoy', 'Un sur deux avec pull-buoy, 20 s de récup'], [200, ' progressive', 'Chaque 200 m un peu plus rapide que le précédent, par séries de 3']], seq)
    const dd = main >= 2 * d ? d : 100, n = Math.max(2, Math.floor(main / dd))
    add({ label: `${n} × ${dd} m`, dist: n * dd, zone: rec ? 'Z1' : 'Z2', note: how, swimPace: rec ? sp(css, 14, 20) : sp(css, 8, 12) })
    if (tail) add({ label: '8 × 25 m vite', dist: 200, zone: 'Z4', note: 'Rapide et relâché, 30 s de récup' })
    title = rec ? (plain || taper ? 'Nage récupération' : at(['Nage récupération', 'Nage récupération dos et brasse', 'Nage récupération avec palmes'], seq)) : `Endurance${name} ${n}×${dd} m${tail ? ' + 8×25 m vite' : ''}`
    why = rec ? 'Zéro impact : parfait pour récupérer.' : 'L\'endurance en natation améliore l\'efficacité respiratoire et la régularité.'
  }
  steps.push({ label: 'Retour au calme', dist: cool, zone: 'Z1', note: 'Dos ou brasse coulée' })
  const dist = steps.reduce((s, x) => s + (x.dist || 0), 0)
  return { title, min: r5((dist / 100) * pace * 1.25 / 60), dist, target: type === 'technique' ? 'Z1–Z2' : steps.reduce((z, x) => (x.zone.slice(-1) > z.slice(-1) ? x.zone : z), 'Z1'), steps, why, reps, work, keys: [], css }
}
