// Besoins du jour : calories, macros et eau, calés sur l'entraînement et l'objectif
import { load, save } from './storage'
import { isHard, isKey, SPORTS } from '../data/sports'
import { fuelFor } from './fueling'
import { getSetup } from './setup'
import { getPlan, sessionsOn } from './planStore'
import { localDate, isBike, isRun, addDays, diffDays, sportOf } from './stats'
import { FOODS, MEALS } from '../data/meals'

export const DEFAULT_PROFILE = { weight: '', height: '', age: '', sex: 'h', goal: 'perf', pace: 0.25, job: 'assis', bed: true, gymDays: [], gymMin: 60, gymType: 'full' }
export const getProfile = () => ({ ...DEFAULT_PROFILE, ...load('nutri.profile', {}) })
export const setProfile = (p) => save('nutri.profile', p)
export const getWeights = () => load('nutri.weights', {})
export const setWeights = (w) => save('nutri.weights', w)

export const GOALS = {
  perte: { label: 'Perdre du gras', protein: 2.2, desc: 'Déficit modéré, concentré sur les jours de repos et les séances faciles. Jamais de déficit la veille ni le jour d\'une séance clé.' },
  perf: { label: 'Performance', protein: 1.8, desc: 'Poids stable, glucides calés sur la charge du jour pour réussir chaque séance.' },
  maintien: { label: 'Maintenir', protein: 1.6, desc: 'Poids stable, alimentation équilibrée.' },
  muscle: { label: 'Prendre du muscle', protein: 2.0, desc: 'Léger surplus et protéines élevées, avec 2–3 séances de muscu par semaine. Surplus limité pour ne pas alourdir le cardio.' }
}
export const JOBS = { assis: ['Assis (études, bureau)', 1.35], debout: ['Debout, marche', 1.5], actif: ['Travail physique', 1.65] }
const MET = {
  bike: { recup: 5, souple: 6.5, endu: 7.5, longue: 7.5, tempo: 8.5, allure: 8.5, seuil: 9, vo2: 9, sprint: 8, race: 9, test: 8.5 },
  run: { recup: 7, souple: 8, endu: 8.5, longue: 9, tempo: 10, seuil: 10.5, vma: 11, allure: 10.5, cotes: 10.5, sprint: 9.5, race: 11, test: 10.5 },
  swim: { recup: 5, technique: 5.5, endu: 7, longue: 7, allure: 8.5, seuil: 8.5, vo2: 9.5, sprint: 8.5, race: 9, test: 8 }
}
const HR_MET = [5, 7.5, 9, 10, 11]
// Dépense NETTE : le métabolisme de base × facteur du métier couvre déjà les 24 h,
// on retire donc la part de repos (1 MET ≈ 1 kcal/kg/h) de chaque séance.
const net = (met, w, h) => Math.max(0, (met - 1) * w * h)

const zoneIdx = (hr, zones) => { for (let i = zones.length - 1; i >= 0; i--) if (hr >= zones[i].bpmLo) return i; return 0 }

// Course : ~1 kcal/kg/km brut, ~0,9 net, presque indépendant de la vitesse ; +10 % par 10 m/km de D+
const runKcal = (w, km, elev = 0) => 0.9 * w * km * (1 + 0.1 * (km > 0 ? elev / km / 10 : 0))
// Keytel 2005 : dépense brute (kcal/min) à partir de la FC, du poids, de l'âge et du sexe
const keytel = (hr, w, age, sex) => (sex === 'f'
  ? (-20.4022 + 0.4472 * hr - 0.1263 * w + 0.074 * age) / 4.184
  : (-55.0969 + 0.6309 * hr + 0.1988 * w + 0.2017 * age) / 4.184)

// Dépense nette d'une activité Strava (kcal)
function actKcal(a, w, zones, age, sex) {
  const h = (a.moving_time || 0) / 3600
  if (isBike(a) && a.kj) return Math.round(Math.max(0, a.kj - w * h)) // ~1 kJ mécanique ≈ 1 kcal dépensée (rendement ~24 %), moins le repos
  if (isRun(a) && a.distance > 0) return Math.round(runKcal(w, a.distance / 1000, a.elevation || 0))
  if (isBike(a) && a.avg_hr && age) return Math.round(Math.max(0, (keytel(a.avg_hr, w, age, sex) - w / 60) * h * 60))
  let met = 5
  if (isBike(a)) met = a.avg_hr ? HR_MET[zoneIdx(a.avg_hr, zones)] : 7
  else if (isRun(a)) met = 9
  else if (sportOf(a) === 'swim') met = 7
  else if (a.sport_type === 'Walk') met = 3.5
  return Math.round(net(met, w, h))
}

const r5 = (v) => Math.round(v / 5) * 5

// Dépense nette d'une séance prévue : vélo avec FTP → kJ ≈ IF × FTP × h × 3,6 ; course → 0,9 × poids × km ;
// sinon MET par type, × un facteur de niveau à vélo (un débutant développe moins de watts)
const IF = { recup: 0.5, souple: 0.6, endu: 0.65, longue: 0.68, tempo: 0.75, allure: 0.77, seuil: 0.8, vo2: 0.78, sprint: 0.7, test: 0.78, race: 0.75 }
function planKcalOf(x, w, setup, ftp) {
  const h = x.min / 60
  if (x.sport === 'bike' && ftp) return Math.round(Math.max(0, (IF[x.type] || 0.65) * ftp * h * 3.6 - w * h))
  if (x.sport === 'run' && x.km) return Math.round(runKcal(w, x.km, x.elev || 0))
  const lvf = x.sport === 'bike' ? [0.85, 0.95, 1.05, 1.15][(setup.levels?.bike?.n || 2) - 1] : 1
  return Math.round(net(MET[x.sport]?.[x.type] || 7.5, w, h) * lvf)
}
// Masse maigre : % de graisse saisi, sinon formule de Boer
export const leanMass = (w, h, sex, bf) => (+bf > 3 && +bf < 60 ? w * (1 - bf / 100) : sex === 'f' ? 0.252 * w + 0.473 * h - 48.3 : 0.407 * w + 0.267 * h - 19.2)

// ---------- Muscu ----------
export const GYM_TYPES = {
  haut: { label: 'Haut du corps', met: 5, carbs: 0 },
  jambes: { label: 'Jambes', met: 6, carbs: 0.5 },
  full: { label: 'Full body', met: 5.5, carbs: 0.5 },
  gainage: { label: 'Gainage / mobilité', met: 3.5, carbs: 0 }
}
const GYM_SPORTS = ['WeightTraining', 'Workout', 'Crossfit', 'HighIntensityIntervalTraining']
export const isGymAct = (a) => GYM_SPORTS.includes(a.sport_type)
export const getGymDays = () => load('nutri.gym', {})
export const setGymDay = (date, v) => { const all = getGymDays(); if (v === undefined) delete all[date]; else all[date] = v; save('nutri.gym', all) }
const gymTypeOf = (g) => (!g ? 'full' : /^legs|lower/.test(g) ? 'jambes' : g.startsWith('full') ? 'full' : g === 'core' ? 'gainage' : 'haut')

// Séance de muscu du jour : Strava > choix du jour > séance du plan
export function resolveGym(date, profile, activities) {
  const o = getGymDays()[date]
  const st = activities.filter((a) => localDate(a) === date && isGymAct(a))
  const planned = sessionsOn(date).find((s) => s.sport === 'gym')
  const type = o?.type || (planned ? gymTypeOf(planned.gymDay) : 'full')
  if (st.length) return { source: 'strava', type, min: Math.round(st.reduce((s, a) => s + (a.moving_time || a.elapsed_time || 0), 0) / 60) }
  if (o) return o.off ? null : { source: 'jour', type, min: o.min || planned?.min || 60 }
  if (planned) return { source: 'plan', type, min: planned.min, title: planned.title }
  return null
}

export function dayNeeds(date, profile, activities, excluded, zones, today) {
  const dec = (v) => parseFloat(String(v ?? '').replace(',', '.')) || 0
  const w = dec(profile.weight), h = dec(profile.height), age = dec(profile.age)
  if (!w || !h || !age) return null
  const goal = GOALS[profile.goal] ? profile.goal : 'perf'
  const bmr = 10 * w + 6.25 * h - 5 * age + (profile.sex === 'f' ? -161 : 5)
  const base = bmr * (JOBS[profile.job] || JOBS.assis)[1]
  const bmi = w / (h / 100) ** 2

  // Entraînement : réel (Strava) + séances prévues pas encore faites
  const planned = sessionsOn(date).filter((x) => x.sport !== 'gym')
  const acts = activities.filter((a) => localDate(a) === date && !excluded.includes(a.id) && !isGymAct(a))
  const gym = resolveGym(date, profile, activities)
  const gymKcal = gym ? Math.round(net(GYM_TYPES[gym.type].met, w, gym.min / 60)) : 0
  const done = acts.reduce((s, a) => s + actKcal(a, w, zones, age, profile.sex), 0)
  const doneMin = acts.filter((a) => ['bike', 'run', 'swim'].includes(sportOf(a))).reduce((s, a) => s + (a.moving_time || 0) / 60, 0)
  const pendingList = date >= today ? planned.filter((x) => !acts.some((a) => sportOf(a) === x.sport)) : []
  const doneList = planned.filter((x) => acts.some((a) => sportOf(a) === x.sport))
  const pending = pendingList.length > 0
  const setup = getSetup()
  const ftp = +load('settings', {})?.ftp || 0
  const planKcal = pendingList.reduce((t, x) => t + planKcalOf(x, w, setup, ftp), 0)
  const trainMin = doneMin + pendingList.reduce((t, x) => t + x.min, 0)
  const train = done + planKcal + gymKcal
  const hours = trainMin / 60
  const hard = planned.some(isHard)
  const big = hard || hours >= 2.5
  const tomorrowList = sessionsOn(addDays(date, 1)).filter((x) => x.sport !== 'gym')
  const tKey = tomorrowList.find(isKey)
  const tomorrow = tKey || null
  const bigTomorrow = !!tKey
  const day = planned.length ? { title: planned.map((x) => x.title).join(' + '), min: planned.reduce((t, x) => t + x.min, 0), type: 'plan' } : null
  // moment habituel de la séance principale du jour (matin / midi / soir), pour placer les glucides
  const main = [...planned].sort((a, b) => b.min - a.min)[0]
  const when = main ? setup.time?.[main.sport] || null : null
  // Charge en glucides avant une épreuve (ACSM/IOC 2016) : 10 g/kg à J−2 et J−1 si elle dure ≥ 90 min
  // (8 g/kg pour un débutant), 7 g/kg la veille si elle dure 60 à 90 min
  // (triathlon : plusieurs épreuves le même jour, on compte la durée totale)
  const raceOn = (d) => {
    const l = sessionsOn(d).filter((x) => x.type === 'race').sort((a, b) => b.min - a.min)
    return l.length > 1 ? { ...l[0], min: l.reduce((t, x) => t + x.min, 0) } : l[0]
  }
  const r1 = raceOn(addDays(date, 1)), r2 = raceOn(addDays(date, 2)), raceToday = raceOn(date) || null
  const loadRace = r1 && r1.min >= 60 ? r1 : r2 && r2.min >= 90 ? r2 : null
  const loadCpk = !loadRace ? 0 : loadRace.min >= 90 ? ((setup.levels?.[loadRace.sport]?.n || 2) <= 1 ? 8 : 10) : 7

  const maintenance = Math.round(base + train)
  const notes = []
  let adj = 0
  if (goal === 'perte') {
    if (bmi < 20) notes.push(`IMC ${bmi.toFixed(1).replace('.', ',')} : perdre du poids est déconseillé, tu risques de perdre de la puissance. Préfère l'objectif Performance.`)
    if (bmi >= 18.5) {
      // rythme plafonné à 0,7 % du poids par semaine (au-delà, la performance baisse : Garthe 2011)
      const def = Math.min(550, (Math.min(profile.pace, 0.007 * w) * 7700) / 7)
      adj = -Math.round(hours === 0 ? Math.min(600, def * (gym ? 1 : 1.2)) : big || bigTomorrow ? def * 0.3 : hours <= 1.25 ? def : def * 0.7)
      if ((big || bigTomorrow) && !loadRace && !raceToday) notes.push('Séance clé aujourd\'hui ou demain : déficit quasi nul pour garder les jambes.')
    }
  } else if (goal === 'muscle') adj = profile.pace >= 0.5 ? 400 : 250
  if ((loadRace || raceToday) && adj < 0) adj = 0 // jamais de déficit pendant la charge ni le jour J
  // Disponibilité énergétique (apport − entraînement) ÷ masse maigre : jamais sous 30 kcal/kg (RED-S, IOC 2023)
  const ffm = Math.max(25, leanMass(w, h, profile.sex, profile.bf))
  const eaMin = Math.round(train + 30 * ffm)
  if (adj < 0 && maintenance + adj < eaMin) {
    adj = Math.min(0, eaMin - maintenance)
    notes.push(`Déficit réduit aujourd'hui : avec ${Math.round(train)}\u00a0kcal d'entraînement, manger moins ferait passer ton énergie disponible sous 30\u00a0kcal par kg de masse maigre (risque pour les hormones, les os et la récup).`)
  }
  let kcal = maintenance + adj

  // Macros
  const P = Math.min(2.4, GOALS[goal].protein + (gym ? 0.2 : 0)) * w
  if (gym?.type === 'jambes' && bigTomorrow) notes.push(`Muscu jambes la veille de « ${tomorrow.title} » : tes jambes risquent d'être lourdes. Fais plutôt le haut du corps aujourd'hui.`)
  if (gym?.type === 'jambes' && hard) notes.push('Muscu jambes le même jour qu\'une séance dure : fais le vélo d\'abord, la muscu au moins 6 h après.')
  let cpk = hours === 0 ? 3 : hours < 1 ? 4.5 : hours < 1.5 ? 5.5 : hours < 2.5 ? 6.5 : hours < 3.5 ? 7.5 : 9
  if (hard) cpk += 0.5
  if (gym) cpk += GYM_TYPES[gym.type].carbs
  if (bigTomorrow && hours <= 1.5) cpk += 1
  if (goal === 'perte' && !big && !bigTomorrow) cpk -= 0.5
  if (loadCpk) cpk = Math.max(cpk, loadCpk)
  let C = cpk * w
  let F = (kcal - 4 * P - 4 * C) / 9
  const fMin = 0.8 * w, fMax = 1.4 * w
  if (loadCpk) {
    // charge : peu de graisses (0,7 g/kg) pour laisser la place aux glucides, au moins l'entretien en kcal
    F = Math.max(0.7 * w, Math.min(fMax, (maintenance - 4 * P - 4 * C) / 9))
    kcal = Math.round(4 * P + 4 * C + 9 * F)
    notes.push(`Charge en glucides avant « ${loadRace.title} » : ~${Math.round(C / 10) * 10}\u00a0g aujourd'hui (${loadCpk}\u00a0g/kg). Féculents blancs (pâtes, riz, pain blanc), compote, jus de fruits ; peu de fibres et de graisses, rien de nouveau.`)
  } else if (F < fMin) {
    F = fMin
    C = (kcal - 4 * P - 9 * F) / 4
    const cFloor = (hours > 0 || gym ? 3.5 : 2.5) * w
    if (C < cFloor) { C = cFloor; kcal = Math.round(4 * P + 4 * C + 9 * F); notes.push('Énergie remontée pour garder assez de glucides : sans carburant, on ne progresse pas.') }
  } else if (F > fMax) { C += ((F - fMax) * 9) / 4; F = fMax }

  if (raceToday) notes.push(`Jour J : petit-déjeuner 3\u00a0h avant le départ avec ~${r5(2.5 * w)}\u00a0g de glucides (2 à 3\u00a0g/kg), pauvre en fibres et en graisses, que tu as déjà testé. Puis un gel ou une banane 15\u00a0min avant le départ.`)

  // Eau
  const fuels = [...pendingList, ...doneList].map((x) => fuelFor(x, setup)).filter(Boolean)
  const fuelTotal = fuels.reduce((t, f) => t + f.total, 0)
  const onBike = pending && fuels.length ? fuels.reduce((t, f) => t + f.fluid, 0) : Math.round(hours * 500 / 50) * 50
  const waterBase = Math.max(1800, Math.round(30 * w / 50) * 50)
  const waterAfter = Math.round(hours * 300 / 50) * 50
  const water = { base: waterBase, after: waterAfter, onBike, total: waterBase + waterAfter + onBike }

  return {
    date, day, gym, gymKcal, bmr: Math.round(bmr), base: Math.round(base), train, trainDone: done, trainPlanned: planKcal, pending, trainMin, hours, hard, big, bigTomorrow, tomorrow,
    maintenance, adj, kcal: Math.round(kcal), goal, bmi,
    P: Math.round(P), C: Math.round(C), F: Math.round(F),
    cpk: C / w, ppk: P / w, fpk: F / w,
    bikeCarbs: fuelTotal || null, planned,
    water, notes, w, when, ea: Math.round((kcal - train) / ffm), ffm: Math.round(ffm), load: loadRace ? { title: loadRace.title, cpk: loadCpk } : null, raceToday
  }
}

// ---------- Repas ----------
export function mealMacros(items, f = 1) {
  return items.reduce((s, [k, g]) => {
    const [, kc, p, c, fat] = FOODS[k]; const q = (g * f) / 100
    return { kcal: s.kcal + kc * q, P: s.P + p * q, C: s.C + c * q, F: s.F + fat * q }
  }, { kcal: 0, P: 0, C: 0, F: 0 })
}

// Répartition de la journée en créneaux
export function slotPlan(n, profile) {
  const training = n.hours > 0 || !!n.gym
  const shares = training
    ? { pdj: 0.25, dej: 0.3, col: 0.15, din: 0.25, soir: 0.05 }
    : { pdj: 0.25, dej: 0.33, col: 0.1, din: 0.27, soir: 0.05 }
  if (!(profile.bed ?? true)) { shares.din += shares.soir; delete shares.soir }
  return shares
}

// Cible de chaque créneau (G5, G6) :
// - protéines : ~0,35 g/kg à chaque repas principal (0,4 g/kg pour la collation du soir), le reste au prorata ;
// - glucides : ~10 % du total déplacés vers le repas d'avant et celui d'après la séance ;
// - lipides : au prorata. Cmeals = glucides des repas (sans ceux du ravito).
export const AROUND = { matin: [null, 'pdj'], midi: ['pdj', 'dej'], soir: ['col', 'din'] }
export function slotTargets(n, shares, Cmeals) {
  const slots = Object.keys(shares)
  const P = {}, C = {}, F = {}
  const fixed = { pdj: 0.35, dej: 0.35, din: 0.35, soir: 0.4 }
  let base = slots.reduce((t, k) => t + (fixed[k] || 0) * n.w, 0)
  const k = base > n.P ? n.P / base : 1
  const restP = Math.max(0, n.P - base * k)
  slots.forEach((s) => { P[s] = (fixed[s] || 0) * n.w * k + restP * shares[s]; C[s] = Cmeals * shares[s]; F[s] = n.F * shares[s] })
  const [pre, post] = n.hours > 0 && n.when ? AROUND[n.when] : [null, null]
  const go = [pre, post].filter((s) => s && slots.includes(s))
  if (go.length) {
    const move = Cmeals * 0.1, others = slots.filter((s) => !go.includes(s))
    const tot = others.reduce((t, s) => t + C[s], 0)
    if (tot > move) {
      others.forEach((s) => { C[s] -= move * C[s] / tot })
      go.forEach((s) => { C[s] += move / go.length })
    }
  }
  return Object.fromEntries(slots.map((s) => [s, { P: P[s], C: C[s], F: F[s], kcal: 4 * P[s] + 4 * C[s] + 9 * F[s], pre: s === pre, post: s === post }]))
}

// Choix d'un repas pour un créneau, mis à l'échelle de la cible kcal
export function pickMeal(slot, n, targetKcal, offset = 0) {
  const want = n.big || n.bigTomorrow || n.load || n.hours >= 1.5 ? 'hc' : 'lc'
  const pre = slot !== 'din' && n.pending && n.hours > 0 ? 'pre' : null
  const post = slot === 'col' && (n.gym || (n.hours > 0 && !n.pending)) ? 'post' : null
  const all = MEALS.filter((m) => m.slot === slot)
  const score = (m) => (m.tags.includes(want) ? 2 : 0) + (pre && m.tags.includes(pre) ? 1 : 0) + (post && m.tags.includes(post) ? 2 : 0)
  const seed = +n.date.replace(/-/g, '') % 97
  const ranked = [...all].sort((a, b) => score(b) - score(a) || ((MEALS.indexOf(a) + seed) % 7) - ((MEALS.indexOf(b) + seed) % 7))
  const m = ranked[offset % ranked.length]
  const base = mealMacros(m.items)
  const f = Math.max(0.6, Math.min(1.8, targetKcal / base.kcal))
  const items = m.items.map(([k, g]) => [k, g * f])
  return { ...m, f, items, macros: mealMacros(m.items, f), count: ranked.length }
}

export function fmtItem([k, g]) {
  const name = FOODS[k][0]
  if (k === 'oeufs') return `${Math.max(1, Math.round(g / 50))} œufs`
  if (k === 'banane') return `${Math.max(0.5, Math.round(g / 60) / 2).toString().replace('.', ',')} banane${g > 180 ? 's' : ''} (${r5(g)} g)`
  if (k === 'huile') return `${Math.max(1, Math.round(g / 10))} c. à s. d'huile d'olive`
  if (k === 'whey') return `${r5(g)} g de whey (~${Math.round(g / 30 * 10) / 10} scoop)`.replace('.', ',')
  return `${r5(g)} g ${/^[aeiouyéèœh]/i.test(name) ? "d'" : 'de '}${name}`
}

// ---------- Poids ----------
export function weightTrend(weights, today) {
  const avg = (end) => {
    const v = Object.entries(weights).filter(([d]) => d <= end && d > addDays(end, -7)).map(([, x]) => x)
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null
  }
  const now = avg(today), before = avg(addDays(today, -7))
  return { now, before, perWeek: now != null && before != null ? now - before : null }
}

export function projection(profile, today) {
  const w = parseFloat(String(profile.weight ?? '').replace(',', '.')) || 0
  const weeks = Math.max(0, diffDays(today, getPlan().end || addDays(today, 84)) / 7)
  if (!w) return null
  const delta = profile.goal === 'perte' ? -profile.pace * weeks : profile.goal === 'muscle' ? (profile.pace >= 0.5 ? 0.35 : 0.2) * weeks : 0
  return { weeks: Math.round(weeks), target: w + delta, delta }
}
