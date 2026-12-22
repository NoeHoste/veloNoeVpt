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
  // déroulé des blocs : récup, pyramide (« 6-8-12-8-6 min »), allure facile autour des blocs
  const st = s.steps?.find((x) => x.reps) || s.steps?.find((x) => x.eff)
  const pyr = /(\d+(?:-\d+)+) min/.exec(st?.label || s.title || '')
  const list = pyr ? pyr[1].split('-').map((x) => +x * 60) : null
  const easyPace = s.steps?.find((x) => x.zone === 'Z2' && x.pace)?.pace?.[0]
  const loose = s.type === 'longue' || /montée|cotes/i.test(s.title + s.type) // le terrain décide de l'écart entre les blocs
  const reps = (zone, pace = rPace) => (s.reps ? { n: s.reps.n, dur: s.reps.dur * 60, zone, list, mix: !!s.mix, loose, rec: (st?.reps?.rec ?? 3) * 60, ...(pace ? { pace, easy: easyPace } : {}) } : null)
  // cadence : basse voulue (force) → pas jugée ; en montée → plus large
  const cad = /rpm|force/i.test(s.title) && !drills.length ? { cad: false } : /montée/i.test(s.title) ? { cad: [65, 100] } : {}
  const cap = pw ? { capW: pz[2].bpmLo + 10 } : { capHr: zones[2].bpmLo + 5 }
  switch (s.type) {
    case 'tempo': return { ...b, ...cad, kind: 'tempo', maxZone: 1, reps: reps(2) }
    case 'seuil': {
      const r = reps(3)
      if (r && r.dur >= 1200 && !pw) r.hrHi = zones[3].bpmLo + 5
      return { ...b, ...cad, kind: 'seuil', maxZone: 1, reps: r }
    }
    case 'vo2': case 'vma': case 'cotes': return { ...b, ...cad, kind: 'vo2', maxZone: 1, reps: reps(s.repZ ?? (s.mix && pw ? 3 : 4)) }
    case 'allure': { // séance (Ironman à vélo : allure en Z2, jugée comme de l'endurance)
      if (s.target === 'Z2') return { ...b, kind: 'endu', maxZone: 1, ...cap }
      // séance à l'allure de l'épreuve : jugée comme tempo, seuil ou VO2 selon la zone visée
      const z = /Z5/.test(s.target) ? 4 : /Z4/.test(s.target) ? 3 : 2
      return { ...b, kind: ['tempo', 'tempo', 'tempo', 'seuil', 'vo2'][z], maxZone: 1, reps: reps(z) }
    }
    case 'race': return { ...b, kind: 'free' }
    case 'test': return s.sport === 'swim' ? { ...b, kind: 'free' } : { ...b, kind: 'test', testDur: s.sport === 'run' ? 1800 : 1200, ftp: pw ? Math.round(pz[3].bpmLo / 0.91) : null }
    case 'recup': return s.sport === 'run' ? { ...b, kind: 'run', easy: true, capHr: zones[1].bpmLo + 5 } : { ...b, kind: 'recup', maxZone: 0 }
    default:
      if (s.sport === 'run') {
        // sortie longue avec blocs (tempo ou allure de course) : les blocs sont vérifiés aussi
        const x = s.reps && s.steps?.find((y) => y.pace && /Z[345]/.test(y.zone || ''))
        return { ...b, kind: 'run', ...cap, easy: s.type === 'souple' || /marche/.test(s.title), pace: s.steps?.find((y) => y.zone === 'Z2' && y.pace)?.pace || s.pace || null, reps: x ? reps(+x.zone[1] - 1, x.pace) : null }
      }
      if (s.type === 'sprint') { // Sprints 2×4×10 s
        const x = /(\d+)×(\d+)×/.exec(s.title)
        return { ...b, kind: 'endu', maxZone: 1, easy: true, sprints: x ? x[1] * x[2] : 6, cad: false }
      }
      if (s.type === 'souple') return { ...b, kind: 'endu', maxZone: 1, cad: [88, 102] }
      if (s.type === 'longue') return { ...b, kind: 'long', maxZone: 1, ...cap, reps: s.repZ === 1 ? null : reps(s.repZ ?? 2), cad: /montée/.test(s.title) ? [70, 100] : [80, 100] }
      return { ...b, kind: 'endu', maxZone: 1, ...cap, drills, cad: drills.includes('force') ? [75, 100] : [80, 100] }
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

// sessions : séances avec leur statut (computeStats) → une séance faite la veille ou le lendemain est jugée comme prévue
export function groupsForDate(date, activities, excluded = [], zones, pz = null, sessions = []) {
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
  sessions.filter((s) => s.doneOn === date && (s.sport === 'bike' || s.sport === 'run')).forEach((s) => {
    const mine = acts.filter((a) => !taken.has(a.id) && s.acts?.some((x) => x.id === a.id))
    if (!mine.length) return
    mine.forEach((a) => taken.add(a.id))
    groups.push({ key: `${date}:moved:${s.sport}`, date, spec: specFor(s, zones, pz), acts: mine, sport: s.sport, next, pz: s.sport === 'bike' ? pz : null })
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

export const groupForActivity = (a, activities, excluded, zones, pz, sessions) =>
  groupsForDate(localDate(a), activities, excluded, zones, pz, sessions).find((g) => g.acts.some((x) => x.id === a.id)) || null
