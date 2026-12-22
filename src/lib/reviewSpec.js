// Ce que chaque séance du plan attend, pour la review (vélo et course)
import { getPlan, sessionsOn } from './planStore'
import { localDate, addDays, sportOf } from './stats'
import { isKey, zonesOf } from '../data/sports'

// pz : zones de puissance (vélo aux watts) → plafond en watts au lieu de la FC
export function specFor(s, zones, pz) {
  if (!s) return null
  zones = zonesOf(zones, s.sport)
  // Séance perso : le plafond de FC est le haut de la plage choisie par l'utilisateur
  if (s.custom && s.hr) {
    const sp = specFor({ ...s, custom: false }, zones, pz)
    return sp.capHr ? { ...sp, capHr: s.hr[1] + 3 } : sp
  }
  const pw = s.sport === 'bike' && pz
  const b = { title: s.title, min: s.min, km: s.km || undefined }
  const keys = s.keys || []
  const drills = ['sprints', 'velo', 'force'].filter((k) => keys.includes(k))
  // allure des blocs (course, hors côtes et efforts alternés type 30/30 : la moyenne du bloc n'est pas l'allure visée ;
  // aux watts, la moyenne d'un 30/15 tombe en Z4) : la review juge les blocs à l'allure si la vitesse est là
  const rPace = s.sport === 'run' && s.type !== 'cotes' && !s.mix ? s.steps?.find((x) => x.reps && x.pace)?.pace : null
  const reps = (zone) => (s.reps ? { n: s.reps.n, dur: s.reps.dur * 60, zone, ...(rPace ? { pace: rPace } : {}) } : null)
  const cap = pw ? { capW: pz[2].bpmLo + 10 } : { capHr: zones[2].bpmLo + 5 }
  switch (s.type) {
    case 'tempo': return { ...b, kind: 'tempo', maxZone: 1, reps: reps(2) }
    case 'seuil': {
      const r = reps(3)
      if (r && r.dur >= 1200 && !pw) r.hrHi = zones[3].bpmLo + 5
      return { ...b, kind: 'seuil', maxZone: 1, reps: r }
    }
    case 'vo2': case 'vma': case 'cotes': return { ...b, kind: 'vo2', maxZone: 1, reps: reps(s.repZ ?? (s.mix && pw ? 3 : 4)) }
    case 'allure': { // séance (Ironman à vélo : allure en Z2, jugée comme de l'endurance)
      if (s.target === 'Z2') return { ...b, kind: 'endu', maxZone: 1, ...cap }
      // séance à l'allure de l'épreuve : jugée comme tempo, seuil ou VO2 selon la zone visée
      const z = /Z5/.test(s.target) ? 4 : /Z4/.test(s.target) ? 3 : 2
      return { ...b, kind: ['tempo', 'tempo', 'tempo', 'seuil', 'vo2'][z], maxZone: 1, reps: reps(z) }
    }
    case 'race': return { ...b, kind: 'free' }
    case 'test': return s.sport === 'swim' ? { ...b, kind: 'free' } : { ...b, kind: 'test', testDur: s.sport === 'run' ? 1800 : 1200, ftp: pw ? Math.round(pz[3].bpmLo / 0.91) : null }
    case 'recup': return s.sport === 'run' ? { ...b, kind: 'run', capHr: zones[1].bpmLo + 5 } : { ...b, kind: 'recup', maxZone: 0 }
    default:
      if (s.sport === 'run') return { ...b, kind: 'run', ...cap, pace: s.pace || null }
      if (s.type === 'souple') return { ...b, kind: 'endu', maxZone: 1, cad: [88, 102] }
      if (s.type === 'longue') return { ...b, kind: 'long', maxZone: 1, ...cap, reps: s.repZ === 1 ? null : reps(s.repZ ?? 2), cad: [85, 95] }
      return { ...b, kind: 'endu', maxZone: 1, ...cap, drills, cad: drills.includes('force') ? [75, 100] : [85, 95] }
  }
}

const OTHER = {
  WeightTraining: ['Musculation', 'Force et gainage : meilleure transmission de puissance et prévention des blessures.'],
  Workout: ['Séance', 'Travail complémentaire.'],
  Walk: ['Marche', 'Activité douce : favorise la récupération.'],
  Hike: ['Randonnée', 'Endurance douce, mais de la fatigue en plus pour les jambes.'],
  Swim: ['Natation', 'Cardio sans impact, bonne récupération active.'],
  Yoga: ['Yoga', 'Mobilité et récupération.']
}

function nextOf(date) {
  const list = sessionsOn(addDays(date, 1)).filter((s) => s.sport !== 'gym')
  if (!list.length) return getPlan().start ? { title: 'Repos', min: 0, rest: true, hard: false } : null
  const s = list.find(isKey) || list[0]
  return { title: s.title, min: s.min, rest: false, hard: isKey(s) }
}

export function groupsForDate(date, activities, excluded = [], zones, pz = null) {
  const planned = sessionsOn(date).filter((s) => s.sport === 'bike' || s.sport === 'run')
  const acts = activities.filter((a) => localDate(a) === date && !excluded.includes(a.id)).sort((a, b) => a.start.localeCompare(b.start))
  if (!acts.length) return []
  const next = nextOf(date)
  const groups = []
  const taken = new Set()
  planned.forEach((s) => {
    const mine = acts.filter((a) => sportOf(a) === s.sport && !taken.has(a.id))
    if (!mine.length) return
    mine.forEach((a) => taken.add(a.id))
    groups.push({ key: `${date}:plan:${s.sport}`, date, spec: specFor(s, zones, pz), acts: mine, sport: s.sport, next, pz: s.sport === 'bike' ? pz : null })
  })
  const anyPlan = sessionsOn(date).length > 0
  acts.filter((a) => !taken.has(a.id)).forEach((a) => {
    const sp = sportOf(a)
    const sport = sp === 'bike' || sp === 'run' ? sp : 'other'
    const [label, why] = OTHER[a.sport_type] || [a.name, 'Activité complémentaire.']
    groups.push({
      key: `${date}:${a.id}`, date, spec: null, acts: [a], sport, next, otherLabel: label, otherWhy: why, pz: sport === 'bike' ? pz : null,
      restDay: !anyPlan && sport !== 'other', extraOnPlanned: taken.size > 0
    })
  })
  return groups
}

export const groupForActivity = (a, activities, excluded, zones, pz) =>
  groupsForDate(localDate(a), activities, excluded, zones, pz).find((g) => g.acts.some((x) => x.id === a.id)) || null
