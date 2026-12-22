// Données de base : sports, types de séance, zones FC, splits de muscu, produits de ravito

export const DEFAULT_FCS = 172
export const DEFAULT_FCMAX = 190

// ---------- Sports ----------
export const SPORTS = {
  bike: { label: 'Vélo', color: '#4f8cff', unit: 'km' },
  run: { label: 'Course à pied', short: 'Course', color: '#ff7a45', unit: 'km' },
  swim: { label: 'Natation', color: '#22c3d6', unit: 'm' },
  gym: { label: 'Musculation', short: 'Muscu', color: '#b07cff', unit: '' }
}
// Le triathlon regroupe natation, vélo et course (setup.tri) : libellé et couleur seulement
SPORTS.tri = { label: 'Triathlon', color: '#e2569b', unit: '' }
export const SPORT_IDS = ['bike', 'run', 'swim', 'gym']
export const ENDURANCE = ['bike', 'run', 'swim']
export const sportName = (s) => SPORTS[s]?.short || SPORTS[s]?.label || s

export const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
export const WD_SHORT = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

export const LEVELS = [
  { n: 1, label: 'Débutant', desc: 'Je débute ou je reprends' },
  { n: 2, label: 'Intermédiaire', desc: 'Je pratique régulièrement' },
  { n: 3, label: 'Confirmé', desc: 'Intervalles structurés' },
  { n: 4, label: 'Expert', desc: 'Séances dures, compétition' }
]

// Types de séance (communs aux sports d'endurance)
export const KIND = {
  endu: { label: 'Endurance', hard: false },
  longue: { label: 'Sortie longue', hard: false, long: true },
  tempo: { label: 'Tempo', hard: true },
  seuil: { label: 'Seuil', hard: true },
  vo2: { label: 'VO2max', hard: true },
  vma: { label: 'VMA', hard: true },
  allure: { label: 'Allure objectif', hard: true },
  cotes: { label: 'Côtes', hard: true },
  sprint: { label: 'Sprints', hard: true },
  race: { label: 'Jour J', hard: true, long: true },
  test: { label: 'Test', hard: true },
  souple: { label: 'Souple', hard: false },
  recup: { label: 'Récupération', hard: false },
  technique: { label: 'Technique', hard: false },
  gym: { label: 'Muscu', hard: false }
}
export const isHard = (s) => !!KIND[s?.type]?.hard
export const isKey = (s) => isHard(s) || s?.type === 'longue'

// ---------- Zones FC (en % de la FC au seuil) ----------
export const ZONE_DEFS = [
  { id: 'Z1', name: 'Z1 récupération', lo: 0, hi: 0.81, rpe: '2–3 / 10', feel: 'Très facile' },
  { id: 'Z2', name: 'Z2 endurance', lo: 0.81, hi: 0.895, rpe: '3–4 / 10', feel: 'On parle en phrases' },
  { id: 'Z3', name: 'Z3 tempo', lo: 0.895, hi: 0.94, rpe: '5–6 / 10', feel: 'Soutenu, phrases courtes' },
  { id: 'Z4', name: 'Z4 seuil', lo: 0.94, hi: 1.0, rpe: '7–8 / 10', feel: 'Dur mais tenable' },
  { id: 'Z5', name: 'Z5 VO2max', lo: 1.0, hi: 2, rpe: '9 / 10', feel: 'Quelques mots' }
]
export const ZONE_COLORS = ['#7d8da8', '#3fbf7f', '#e6c229', '#f08a24', '#e5484d']

// Course (Friel) : bornes plus serrées autour d'une FC au seuil plus haute qu'à vélo
const RUN_LO = [0, 0.85, 0.9, 0.95, 1.0]
// La FC au seuil en course est en général 5 à 10 bpm plus haute qu'à vélo
export const RUN_FCS_OFFSET = 6
export function zonesFor(fcs, sport = 'bike') {
  const los = ZONE_DEFS.map((z, i) => Math.round(fcs * (sport === 'run' ? RUN_LO[i] : z.lo)))
  return ZONE_DEFS.map((z, i) => ({ ...z, bpmLo: los[i], bpmHi: i < los.length - 1 ? los[i + 1] : 250 }))
}
// Zones vélo (tableau) qui portent les zones course dans `.run` : chaque écran prend celles de son sport
export function hrZones(fcs, fcsRun) {
  const z = zonesFor(fcs)
  z.run = zonesFor(fcsRun || fcs + RUN_FCS_OFFSET, 'run')
  return z
}
export const zonesOf = (zones, sport) => (sport === 'run' && zones?.run ? zones.run : zones)
export const fcsRunOf = (settings) => +settings?.fcsRun || (+settings?.fcs || DEFAULT_FCS) + RUN_FCS_OFFSET
// FC max théorique selon l'âge (Tanaka 2001)
export const tanaka = (age) => (+age > 0 ? Math.round(208 - 0.7 * +age) : null)
// ---------- Zones de puissance (en % de la FTP), mêmes 5 zones que la FC ----------
// Même forme que les zones FC (bpmLo / bpmHi), mais en watts : le moteur de review les lit pareil
export const POWER_DEFS = [0, 0.56, 0.76, 0.91, 1.06]
export function powerZonesFor(ftp) {
  if (!+ftp) return null
  const los = POWER_DEFS.map((r) => Math.round(ftp * r))
  return ZONE_DEFS.map((z, i) => ({ ...z, unit: 'W', bpmLo: los[i], bpmHi: i < los.length - 1 ? los[i + 1] : 3000 }))
}
export function zoneLabel(z, i) {
  const u = z.unit || 'bpm'
  if (i === 0) return `< ${z.bpmHi} ${u}`
  if (i === 4) return `≥ ${z.bpmLo} ${u}`
  return `${z.bpmLo}–${z.bpmHi - 1} ${u}`
}
// Plage d'une cible « Z2 », « Z1–Z2 » ou « Z4 » en bpm ou en watts, ex. « 150–199 W »
export function zoneRange(target, zones) {
  const m = String(target || '').match(/Z(\d)(?:\s*[–-]\s*Z(\d))?/)
  if (!m || !zones) return null
  const a = zones[+m[1] - 1], b = zones[+(m[2] || m[1]) - 1]
  if (!a || !b) return null
  const u = a.unit || 'bpm'
  if (+(m[2] || m[1]) === 5) return `≥ ${a.bpmLo} ${u}`
  if (+m[1] === 1) return `< ${b.bpmHi} ${u}`
  return `${a.bpmLo}–${b.bpmHi - 1} ${u}`
}
export function zoneIndex(hr, zones) {
  for (let i = zones.length - 1; i >= 0; i--) if (hr >= zones[i].bpmLo) return i
  return 0
}

export const PHASES = {
  Base: { color: '#3fbf7f', desc: 'Construire le moteur : beaucoup d\'endurance facile, un peu de tempo.' },
  Développement: { color: '#f08a24', desc: 'Travail au seuil : tenir plus longtemps à haute intensité.' },
  Spécifique: { color: '#e5484d', desc: 'Intensité haute (VO2max / VMA) et séances proches de l\'objectif.' },
  Récup: { color: '#7d8da8', desc: 'Semaine allégée : le corps assimile le travail des semaines précédentes.' },
  Affûtage: { color: '#b07cff', desc: 'Moins de volume, un peu d\'intensité : arriver frais.' }
}

// Espaces insécables ( ) : « 1 h 30 » ou « 45 min » ne sont jamais coupés en fin de ligne
export const fmtMin = (m) => {
  if (!m) return '—'
  const h = Math.floor(m / 60), r = Math.round(m % 60)
  return h ? `${h} h${r ? ' ' + String(r).padStart(2, '0') : ''}` : `${r} min`
}
// Colle les unités à leur nombre dans un texte libre (titres de séance…) : « 2200 m », « 5×1 min »
export const nb = (t) => String(t ?? '').replace(/(\d) (?=(?:km|m|min|h|s|g|ml|cl|L|kg|bpm|W|kcal|rpm|%)(?![\p{L}]))/gu, '$1 ')

// ---------- Musculation ----------
export const GYM_SPLITS = {
  full: { label: 'Full body', desc: 'Tout le corps à chaque séance', days: ['fullA', 'fullB'] },
  ul: { label: 'Haut / Bas', desc: 'Upper / Lower', days: ['upper', 'lower'] },
  ppl: { label: 'PPL', desc: 'Push / Pull / Legs', days: ['push', 'pull', 'legs'] },
  arnold: { label: 'Arnold split', desc: 'Pecs-Dos / Épaules-Bras / Jambes', days: ['chestBack', 'shArms', 'legs'] },
  bro: { label: 'Bro split', desc: 'Un groupe musculaire par jour', days: ['chest', 'back', 'shoulders', 'arms', 'legs'] },
  pplul: { label: 'PPL + Haut/Bas', desc: 'Push / Pull / Legs / Upper / Lower', days: ['push', 'pull', 'legs', 'upper', 'lower'] }
}

// legs : séance qui charge les jambes (à éloigner des séances clés)
export const GYM_DAYS = {
  fullA: { label: 'Full body A', legs: true },
  fullB: { label: 'Full body B', legs: true },
  upper: { label: 'Haut du corps' },
  lower: { label: 'Bas du corps', legs: true },
  push: { label: 'Push (pecs, épaules, triceps)' },
  pull: { label: 'Pull (dos, biceps)' },
  legs: { label: 'Jambes', legs: true },
  chestBack: { label: 'Pecs + Dos' },
  shArms: { label: 'Épaules + Bras' },
  chest: { label: 'Pecs' },
  back: { label: 'Dos' },
  shoulders: { label: 'Épaules' },
  arms: { label: 'Bras' },
  legsLight: { label: 'Jambes légères', legs: true, light: true },
  core: { label: 'Gainage + mobilité' }
}

// ---------- Ravito : produits proposés ----------
// kind : drink (dans un bidon), gel, bar, food
export const FUEL_PRESETS = [
  { id: 'iso', name: 'Boisson iso (poudre)', kind: 'drink', g: 60, hint: 'g de glucides max par bidon' },
  { id: 'gel30', name: 'Gel 30 g', kind: 'gel', g: 30 },
  { id: 'gel45', name: 'Gel 45 g', kind: 'gel', g: 45 },
  { id: 'gelCaf30', name: 'Gel caféiné 30 g', kind: 'gel', g: 30, caf: true, mg: 75 },
  { id: 'gelCaf45', name: 'Gel caféiné 45 g', kind: 'gel', g: 45, caf: true, mg: 100 },
  { id: 'gel20', name: 'Gel 20–25 g', kind: 'gel', g: 22 },
  { id: 'bar20', name: 'Barre 20 g', kind: 'bar', g: 20 },
  { id: 'bar40', name: 'Barre 40 g', kind: 'bar', g: 40 },
  // Sodium (mg par pastille ou par gélule) : pour les séances de plus de 1 h 30 ou par temps chaud
  { id: 'elec', name: "Pastille d'électrolytes", kind: 'salt', g: 0, na: 500, form: 'tab' },
  { id: 'saltCap', name: 'Gélule de sel', kind: 'salt', g: 0, na: 200, form: 'cap' }
]
// Sodium de la boisson iso : ~7 mg par g de glucides (60 g de poudre ≈ 400 mg)
export const ISO_NA_PER_G = 7
