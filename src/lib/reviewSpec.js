// Ce que chaque séance du plan 12 semaines attend, pour la review
import { DAYS, KIND, TEST_B_HR } from '../data/plan'
import { isCountedRide, isBike, isRun, localDate, addDays } from './stats'

// Blocs prévus, lus dans le titre : « 3×10 min », « tempo 20 min », « 20 min de tempo »
function parseReps(title, zone) {
  if (/rpm/.test(title)) return null
  const m = /(\d+)\s*×\s*(\d+)\s*min/.exec(title)
  if (m) return { n: +m[1], dur: +m[2] * 60, zone }
  const t = /tempo (\d+) min|(\d+) min de tempo/.exec(title)
  if (t) return { n: 1, dur: +(t[1] || t[2]) * 60, zone: 2 }
  return null
}

export function specFor(day, zones) {
  if (!day) return null
  const b = { title: day.title, min: day.min }
  const keys = day.keys || []
  const drills = ['sprints', 'velo', 'force'].filter((k) => keys.includes(k))
  switch (day.type) {
    case 'rest': return { ...b, kind: 'rest' }
    case 'run': return { ...b, kind: 'run', capHr: zones[2].bpmLo + 5 }
    case 'test':
      if (keys.includes('testA')) return { ...b, kind: 'test', testDur: 1800, maxZone: 4 }
      return { ...b, kind: 'testB', maxZone: 1, hrTarget: TEST_B_HR, drills }
    case 'tempo': return { ...b, kind: 'tempo', maxZone: 1, reps: parseReps(day.title, 2) }
    case 'seuil': {
      const reps = parseReps(day.title, 3)
      if (reps && reps.dur >= 1200) reps.hrHi = zones[3].bpmLo + 5 // 2×20 : bas de la zone
      return { ...b, kind: 'seuil', maxZone: 1, reps }
    }
    case 'vo2': return { ...b, kind: 'vo2', maxZone: 1, reps: parseReps(day.title, 4) }
    case 'recup': return { ...b, kind: 'recup', maxZone: 0 }
    case 'libre': return { ...b, kind: 'free' }
    case 'souple': return { ...b, kind: 'endu', maxZone: 1, cad: [88, 102] }
    case 'longue': return { ...b, kind: 'long', maxZone: 1, capHr: /165/.test(day.target) ? 165 : 168, reps: parseReps(day.title, 2), cad: [85, 95] }
    default: {
      const zone = /seuil/.test(day.title) ? 3 : 2
      return { ...b, kind: 'endu', maxZone: 1, capHr: 168, reps: parseReps(day.title, zone), drills, cad: drills.includes('force') ? [75, 100] : [85, 95] }
    }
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
  const d = DAYS.find((x) => x.date === addDays(date, 1))
  if (!d) return null
  return { title: d.title, min: d.min, rest: d.type === 'rest', hard: !!KIND[d.type]?.hard || d.type === 'longue' }
}

export function groupsForDate(date, activities, excluded = [], zones) {
  const day = DAYS.find((d) => d.date === date)
  const acts = activities.filter((a) => localDate(a) === date).sort((a, b) => a.start.localeCompare(b.start))
  if (!acts.length) return []
  const next = nextOf(date)
  let planned = []
  if (day && day.type === 'run') planned = acts.filter(isRun)
  else if (day && day.type !== 'rest') planned = acts.filter((a) => isCountedRide(a, excluded))
  const groups = []
  if (planned.length) groups.push({ key: `${date}:plan`, date, spec: specFor(day, zones), acts: planned, sport: day.type === 'run' ? 'run' : 'bike', next })
  acts.filter((a) => !planned.includes(a)).forEach((a) => {
    const sport = isRun(a) ? 'run' : isBike(a) ? 'bike' : 'other'
    const [label, why] = OTHER[a.sport_type] || [a.name, 'Activité complémentaire.']
    groups.push({
      key: `${date}:${a.id}`, date, spec: null, acts: [a], sport, next, otherLabel: label, otherWhy: why,
      restDay: day?.type === 'rest' && sport !== 'other', extraOnPlanned: planned.length > 0
    })
  })
  return groups
}

export const groupForActivity = (a, activities, excluded, zones) =>
  groupsForDate(localDate(a), activities, excluded, zones).find((g) => g.acts.some((x) => x.id === a.id)) || null
