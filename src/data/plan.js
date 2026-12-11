// Plan vélo 12 semaines : progression (14/12/2026 – 07/03/2027)

export const PLAN_START = '2026-12-14'
export const PLAN_END = '2027-03-07'
export const DEFAULT_FCS = 182
export const DEFAULT_FCMAX = 202
export const TEST_B_HR = 150

// Zones en % de la FC au seuil (FCS)
export const ZONE_DEFS = [
  { id: 'Z1', name: 'Z1 récupération', lo: 0, hi: 0.81, rpe: '2–3', use: 'Récup, retour au calme' },
  { id: 'Z2', name: 'Z2 endurance', lo: 0.81, hi: 0.895, rpe: '3–4, on parle en phrases', use: '80 % du temps' },
  { id: 'Z3', name: 'Z3 tempo', lo: 0.895, hi: 0.94, rpe: '5–6', use: 'Tempo, force' },
  { id: 'Z4', name: 'Z4 seuil', lo: 0.94, hi: 1.0, rpe: '7, phrases courtes', use: 'Seuil' },
  { id: 'Z5', name: 'Z5 VO2max', lo: 1.0, hi: 2, rpe: '9, quelques mots', use: 'Côtes de 3–4 min' }
]
export const ZONE_COLORS = ['#5b8def', '#3fbf7f', '#e6c229', '#f08a24', '#e5484d']

// Bornes en bpm pour une FCS donnée (FCS 182 : Z1 < 147, Z2 147–162, Z3 163–170, Z4 171–181, Z5 ≥ 182)
export function zonesFor(fcs) {
  const los = ZONE_DEFS.map((z) => Math.round(fcs * z.lo))
  return ZONE_DEFS.map((z, i) => ({ ...z, bpmLo: los[i], bpmHi: i < los.length - 1 ? los[i + 1] : 250 }))
}
export function zoneLabel(z, i) {
  if (i === 0) return `< ${z.bpmHi}`
  if (i === 4) return `≥ ${z.bpmLo}`
  return `${z.bpmLo}–${z.bpmHi - 1}`
}
export function zoneIndex(hr, zones) {
  for (let i = zones.length - 1; i >= 0; i--) if (hr >= zones[i].bpmLo) return i
  return 0
}

export const KIND = {
  test: { label: 'Test', icon: '📏', color: '#d6409f', hard: true },
  tempo: { label: 'Tempo', icon: '🔶', color: '#e6c229', hard: true },
  seuil: { label: 'Seuil', icon: '🔥', color: '#f08a24', hard: true },
  vo2: { label: 'VO2max', icon: '⛰️', color: '#e5484d', hard: true },
  endu: { label: 'Endurance', icon: '🚴', color: '#3fbf7f' },
  souple: { label: 'Souple', icon: '🌀', color: '#5b8def' },
  longue: { label: 'Longue', icon: '🛣️', color: '#2f6fde' },
  recup: { label: 'Récup', icon: '😌', color: '#8b95a5' },
  libre: { label: 'Libre', icon: '🎉', color: '#8e5bd8' },
  run: { label: 'Course', icon: '🏃', color: '#e07a2f' },
  rest: { label: 'Repos', icon: '😴', color: '#3d4654' }
}

export const WEEKS = [
  { n: 1, start: '2026-12-14', phase: 'Base', block: 1, goal: 'Test de départ + reprise en vraie Z2', hours: 7.25, km: 170 },
  { n: 2, start: '2026-12-21', phase: 'Base', block: 1, goal: 'Volume Z2 + premier tempo', hours: 8.83, km: 210 },
  { n: 3, start: '2026-12-28', phase: 'Base', block: 1, goal: 'Tempo plus long + force', hours: 9.25, km: 220 },
  { n: 4, start: '2027-01-04', phase: 'Récup', block: 1, goal: 'Semaine allégée (−35 %)', hours: 6, km: 140 },
  { n: 5, start: '2027-01-11', phase: 'Seuil', block: 2, goal: 'Premier travail au seuil', hours: 9.33, km: 220 },
  { n: 6, start: '2027-01-18', phase: 'Seuil', block: 2, goal: 'Plus de temps au seuil', hours: 9.5, km: 225 },
  { n: 7, start: '2027-01-25', phase: 'Seuil', block: 2, goal: 'Blocs de seuil longs', hours: 10, km: 240 },
  { n: 8, start: '2027-02-01', phase: 'Récup', block: 2, goal: 'Semaine allégée + test intermédiaire', hours: 6.5, km: 150 },
  { n: 9, start: '2027-02-08', phase: 'VO2max', block: 3, goal: 'Intensité haute + seuil', hours: 9.83, km: 235 },
  { n: 10, start: '2027-02-15', phase: 'VO2max', block: 3, goal: 'Répétitions plus longues', hours: 10, km: 240 },
  { n: 11, start: '2027-02-22', phase: 'VO2max', block: 3, goal: 'Semaine la plus chargée', hours: 10.25, km: 245 },
  { n: 12, start: '2027-03-01', phase: 'Affûtage', block: 3, goal: 'Fraîcheur + tests finaux', hours: 7.75, km: 185 }
]

export const PHASE_COLORS = { Base: '#3fbf7f', Récup: '#8b95a5', Seuil: '#f08a24', VO2max: '#e5484d', Affûtage: '#8e5bd8' }

// [date, type, séance, durée (min), cible FC, glucides, détail]
const S = [
  // Bloc 1
  ['2026-12-15', 'test', 'Test seuil 30 min (test A)', 75, 'Effort régulier max', '1 iso + 1 gel 15 min avant le test (55 g)', 'testA'],
  ['2026-12-16', 'run', 'Course : 6×(2 min course / 1 min marche)', 18, 'Conversation possible', '—'],
  ['2026-12-17', 'test', 'Endurance + test Z2 (test B) + 6 sprints de 10 s', 75, 'Z2 ; test B à 150 bpm', '1 iso (30 g)', 'testB', 'sprints'],
  ['2026-12-18', 'souple', 'Endurance souple, veille de la longue', 45, 'Z1–Z2, cadence 90+', 'Eau (0 g)'],
  ['2026-12-19', 'longue', 'Longue Z2', 150, 'Z2, jamais au-dessus de 165', '2 iso + 1 barre + 2 gels (140 g)', 'z2'],
  ['2026-12-20', 'endu', 'Endurance (groupe possible)', 90, 'Z2', '1 iso + 1 barre (60 g)', 'z2', 'group'],
  ['2026-12-22', 'tempo', 'Tempo 3×10 min, récup 5 min', 80, 'Z3', '1 iso + 1 gel avant les intervalles (55 g)', 'tempo'],
  ['2026-12-23', 'run', 'Course : 5×(3 min / 1 min marche)', 20, 'Conversation possible', '—'],
  ['2026-12-24', 'endu', 'Endurance + 5×1 min à 105–110 rpm', 90, 'Z2', '1 iso + 1 barre (60 g)', 'velo'],
  ['2026-12-25', 'souple', 'Endurance souple, veille de la longue', 60, 'Z1–Z2, cadence 90+', '1 iso (30 g)'],
  ['2026-12-26', 'longue', 'Longue Z2', 180, 'Z2', '2 iso + 2 barres + 3 gels (195 g)', 'z2'],
  ['2026-12-27', 'endu', 'Endurance', 120, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2026-12-29', 'tempo', 'Tempo 3×15 min, récup 5 min', 90, 'Z3', '1 iso + 1 gel avant les intervalles (55 g)', 'tempo'],
  ['2026-12-30', 'run', 'Course : 4×(5 min / 1 min marche)', 24, 'Conversation possible', '—'],
  ['2026-12-31', 'endu', 'Endurance + force 5×1 min à 50–60 rpm en côte', 90, 'Z2, force en Z3', '1 iso + 1 barre (60 g)', 'force'],
  ['2027-01-01', 'souple', 'Endurance souple, veille de la longue', 60, 'Z1–Z2, cadence 90+', '1 iso (30 g)'],
  ['2027-01-02', 'longue', 'Longue Z2', 195, 'Z2', '2 iso + 2 barres + 3 gels (195 g)', 'z2'],
  ['2027-01-03', 'endu', 'Endurance', 120, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2027-01-05', 'endu', 'Endurance + 4 sprints de 10 s', 60, 'Z2', '1 iso (30 g)', 'sprints'],
  ['2027-01-06', 'run', 'Course : 3×(5 min / 1 min marche)', 18, 'Conversation possible', '—'],
  ['2027-01-07', 'souple', 'Endurance souple', 75, 'Z1–Z2', '1 iso (30 g)'],
  ['2027-01-08', 'recup', 'Récupération', 45, 'Z1', 'Eau (0 g)'],
  ['2027-01-09', 'endu', 'Endurance', 120, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2027-01-10', 'recup', 'Récupération', 60, 'Z1', 'Eau (0 g)'],
  // Bloc 2
  ['2027-01-12', 'seuil', 'Seuil 3×8 min, récup 4 min', 80, 'Z4', '1 iso + 1 gel avant les intervalles (55 g)', 'seuil'],
  ['2027-01-13', 'run', 'Course : 3×(7 min / 1 min marche)', 24, 'Conversation possible', '—'],
  ['2027-01-14', 'endu', 'Endurance + 5×1 min à 105–110 rpm', 90, 'Z2', '1 iso + 1 barre (60 g)', 'velo'],
  ['2027-01-15', 'souple', 'Endurance souple, veille de la longue', 60, 'Z1–Z2, cadence 90+', '1 iso (30 g)'],
  ['2027-01-16', 'longue', 'Longue Z2', 210, 'Z2', '3 iso + 2 barres + 4 gels (250 g)', 'z2'],
  ['2027-01-17', 'endu', 'Endurance', 120, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2027-01-19', 'seuil', 'Seuil 4×8 min, récup 4 min', 90, 'Z4', '1 iso + 1 gel avant les intervalles (55 g)', 'seuil'],
  ['2027-01-20', 'run', 'Course : 2×(10 min / 1 min marche) + 5 min', 26, 'Conversation possible', '—'],
  ['2027-01-21', 'endu', 'Endurance + tempo 20 min', 90, 'Z2 + 20 min Z3', '1 iso + 1 barre (60 g)', 'tempo'],
  ['2027-01-22', 'souple', 'Endurance souple, veille de la longue', 60, 'Z1–Z2, cadence 90+', '1 iso (30 g)'],
  ['2027-01-23', 'longue', 'Longue Z2, 20 min de tempo dans la dernière heure', 210, 'Z2 + Z3', '3 iso + 2 barres + 4 gels (250 g)', 'z2'],
  ['2027-01-24', 'endu', 'Endurance', 120, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2027-01-26', 'seuil', 'Seuil 3×12 min, récup 5 min', 90, 'Z4', '1 iso + 1 gel avant les intervalles (55 g)', 'seuil'],
  ['2027-01-27', 'run', 'Course : 20 min en continu', 20, 'Conversation possible', '—'],
  ['2027-01-28', 'endu', 'Endurance + 6 sprints de 10 s', 90, 'Z2', '1 iso + 1 barre (60 g)', 'sprints'],
  ['2027-01-29', 'souple', 'Endurance souple, veille de la longue', 60, 'Z1–Z2, cadence 90+', '1 iso (30 g)'],
  ['2027-01-30', 'longue', 'Longue Z2', 240, 'Z2', '3 iso + 3 barres + 4 gels (280 g)', 'z2'],
  ['2027-01-31', 'endu', 'Endurance', 120, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2027-02-02', 'souple', 'Endurance souple', 60, 'Z2', '1 iso (30 g)'],
  ['2027-02-03', 'run', 'Course : 20 min en continu', 20, 'Conversation possible', '—'],
  ['2027-02-04', 'test', 'Test seuil 30 min (test A)', 75, 'Effort régulier max', '1 iso + 1 gel 15 min avant le test (55 g)', 'testA'],
  ['2027-02-05', 'recup', 'Récupération', 45, 'Z1', 'Eau (0 g)'],
  ['2027-02-06', 'test', 'Endurance + test Z2 (test B)', 150, 'Z2 ; test B à 150 bpm', '2 iso + 1 barre + 2 gels (140 g)', 'testB'],
  ['2027-02-07', 'recup', 'Récupération', 60, 'Z1', 'Eau (0 g)'],
  // Bloc 3
  ['2027-02-09', 'vo2', 'VO2max 5×3 min en côte, récup 3 min', 80, 'Z5, à la sensation', '1 iso + 1 gel avant les intervalles (55 g)', 'vo2'],
  ['2027-02-10', 'run', 'Course : 25 min en continu', 25, 'Conversation possible', '—'],
  ['2027-02-11', 'seuil', 'Seuil 2×15 min, récup 5 min', 90, 'Z4', '1 iso + 1 gel avant les intervalles (55 g)', 'seuil'],
  ['2027-02-12', 'souple', 'Endurance souple, veille de la longue', 60, 'Z1–Z2, cadence 90+', '1 iso (30 g)'],
  ['2027-02-13', 'longue', 'Longue Z2', 240, 'Z2', '3 iso + 3 barres + 4 gels (280 g)', 'z2'],
  ['2027-02-14', 'endu', 'Endurance', 120, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2027-02-16', 'vo2', 'VO2max 5×4 min en côte, récup 4 min', 90, 'Z5, à la sensation', '1 iso + 1 gel avant les intervalles (55 g)', 'vo2'],
  ['2027-02-17', 'run', 'Course : 25 min + 4 accélérations de 20 s', 28, 'Conversation possible', '—'],
  ['2027-02-18', 'seuil', 'Seuil 2×20 min, récup 5 min', 90, 'Z4 bas', '1 iso + 1 gel avant les intervalles (55 g)', 'seuil'],
  ['2027-02-19', 'souple', 'Endurance souple, veille de la longue', 60, 'Z1–Z2, cadence 90+', '1 iso (30 g)'],
  ['2027-02-20', 'longue', 'Longue Z2', 240, 'Z2', '3 iso + 3 barres + 4 gels (280 g)', 'z2'],
  ['2027-02-21', 'endu', 'Endurance', 120, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2027-02-23', 'vo2', 'VO2max 6×4 min en côte, récup 4 min', 90, 'Z5, à la sensation', '1 iso + 1 gel avant les intervalles (55 g)', 'vo2'],
  ['2027-02-24', 'run', 'Course : 30 min en continu', 30, 'Conversation possible', '—'],
  ['2027-02-25', 'seuil', 'Seuil 3×12 min, récup 4 min', 90, 'Z4', '1 iso + 1 gel avant les intervalles (55 g)', 'seuil'],
  ['2027-02-26', 'souple', 'Endurance souple, veille de la longue', 60, 'Z1–Z2, cadence 90+', '1 iso (30 g)'],
  ['2027-02-27', 'longue', 'Longue avec 3×10 min de tempo', 270, 'Z2 + Z3', '4 iso + 3 barres + 5 gels (335 g)', 'z2'],
  ['2027-02-28', 'endu', 'Endurance', 105, 'Z2', '1 iso + 1 barre + 1 gel (85 g)', 'z2'],
  ['2027-03-02', 'endu', 'Endurance + 3×2 min au seuil', 75, 'Z2 + Z4', '1 iso (30 g)', 'seuil'],
  ['2027-03-03', 'run', 'Course : 30 min en continu', 30, 'Conversation possible', '—'],
  ['2027-03-04', 'test', 'Test seuil 30 min (test A)', 75, 'Effort régulier max', '1 iso + 1 gel 15 min avant le test (55 g)', 'testA'],
  ['2027-03-05', 'recup', 'Récupération', 45, 'Z1', 'Eau (0 g)'],
  ['2027-03-06', 'test', 'Endurance + test Z2 (test B)', 180, 'Z2 ; test B à 150 bpm', '2 iso + 2 barres + 3 gels (195 g)', 'testB'],
  ['2027-03-07', 'libre', 'Sortie libre / groupe', 90, 'Au feeling', '1 iso + 1 barre (60 g)', 'group']
]

const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

// Tous les jours du plan (lundis = repos)
export const DAYS = (() => {
  const byDate = Object.fromEntries(S.map(([date, type, title, min, target, carbs, ...keys]) => [date, { date, type, title, min, target, carbs, keys }]))
  const out = []
  WEEKS.forEach((w) => {
    for (let i = 0; i < 7; i++) {
      const date = addDays(w.start, i)
      out.push({ week: w.n, ...(byDate[date] || { date, type: 'rest', title: 'Repos', min: 0, target: '—', carbs: '—', keys: [] }) })
    }
  })
  return out
})()

export const fmtMin = (m) => {
  if (!m) return '—'
  const h = Math.floor(m / 60), r = Math.round(m % 60)
  return h ? `${h} h${r ? ' ' + String(r).padStart(2, '0') : ''}` : `${r} min`
}

// Détail des séances (§7 et §8)
export const SESSIONS = {
  z2: {
    title: 'Endurance Z2 et longues sorties',
    items: [
      ['Intensité', 'Toute la sortie en Z2, cadence 85–95 rpm. Dans les bosses, petit braquet et FC jusqu\'à 168 maximum, puis on redescend.'],
      ['Pourquoi', 'C\'est la séance qui fait le plus progresser à ton niveau, à condition qu\'elle reste lente. Avoir l\'impression de « ne pas s\'entraîner » est normal.'],
      ['Avec tempo (S6, S11)', 'Les blocs de Z3 se font dans la dernière heure, sur du plat.'],
      ['Lumière', 'Les longues sorties partent au plus tard 4 h 30 avant la nuit (coucher ~16 h 30 en décembre, ~18 h 30 début mars).']
    ]
  },
  tempo: {
    title: 'Tempo (Z3) : 3×10 min → 3×15 min',
    items: [
      ['Échauffement', '20 min en Z2, avec 2×1 min un peu plus vite.'],
      ['Blocs', 'En Z3, RPE 5–6, récupération 5 min en Z1. Les 3 premières minutes à la sensation, sans dépasser 170.'],
      ['Retour au calme', '10–15 min en Z1–Z2.']
    ]
  },
  seuil: {
    title: 'Seuil (Z4) : 3×8 → 4×8 → 3×12 → 2×15 → 2×20 min',
    items: [
      ['Échauffement', '20 min en Z2, avec 3×30 s rapides.'],
      ['Blocs', 'En Z4, RPE 7 : dur mais tenable, régulier du début à la fin. Récupération 4–5 min en Z1.'],
      ['2×20 min', 'Rester dans le bas de la zone (171–176 pour une FCS de 182).'],
      ['Terrain', 'Plat ou faux-plat régulier, sans carrefours. Retour au calme 15 min.']
    ]
  },
  vo2: {
    title: 'VO2max en côte : 5×3 → 5×4 → 6×4 min',
    items: [
      ['Échauffement', '25 min en Z2, avec 2×1 min en Z4.'],
      ['Répétitions', 'Côte ou faux-plat montant de 3–4 min (à défaut, plat face au vent). RPE 9, assis, cadence 85+, allure régulière : la dernière aussi rapide que la première.'],
      ['Contrôle FC', 'La FC doit atteindre la FCS ou plus dans la dernière minute. Récupération en redescendant, en Z1.'],
      ['Arrêt', 'Si la vitesse s\'effondre nettement sur une répétition, c\'est la dernière de la séance.']
    ]
  },
  sprints: { title: 'Sprints', items: [['Exercice', '6×10 s à fond (4 en S4), 3 min de récup entre chaque, en milieu de sortie.']] },
  velo: { title: 'Vélocité', items: [['Exercice', '5×1 min à 105–110 rpm en Z2, 2 min normal entre chaque.']] },
  force: { title: 'Force', items: [['Exercice', '5×1 min à 50–60 rpm assis en côte, RPE 6, 3 min de récup.']] },
  group: {
    title: 'Sortie en groupe',
    items: [
      ['Règle', 'Une sortie en groupe compte comme séance dure.'],
      ['Jours de Z2', 'Rester dans les roues, pas de relais, plafond 165 bpm hors petites bosses. Groupe trop rapide → rouler seul.']
    ]
  },
  testA: {
    title: 'Test A : seuil 30 min',
    items: [
      ['Échauffement', '15 min en Z1–Z2, avec 2×1 min rapides.'],
      ['Test', '30 min seul, effort le plus élevé possible mais régulier. Les 5 premières minutes un peu en dessous de ce qui semble possible. Appuie sur « tour » à 10 min.'],
      ['Résultat', 'FCS = FC moyenne des 20 dernières minutes. Note la vitesse moyenne et la distance des 30 min.'],
      ['Retour au calme', '15 min.'],
      ['Conditions', 'Même parcours plat en aller-retour, même vélo, même pression, même moment, même repas 2–3 h avant, 48 h sans séance dure. Note température et vent.']
    ]
  },
  testB: {
    title: 'Test B : efficacité en Z2',
    items: [
      ['Protocole', 'Après 15 min d\'échauffement, 30 min sur le même parcours à 150 bpm constants (±3). Garde 150 à chaque test, même si les zones changent.'],
      ['Résultat', 'Note la vitesse moyenne. Plus de km/h pour la même FC = meilleure endurance.']
    ]
  }
}

export const GUIDE = [
  {
    id: 'principes', title: 'Principes du plan', icon: '🧭',
    items: [
      ['Le plus gros gain', 'Rouler plus lentement la plupart du temps : ~80 % du temps en Z2, et 1 à 2 séances d\'intensité par semaine.'],
      ['Structure', '3 blocs de 4 semaines (3 de charge + 1 allégée). Bloc 1 base et tempo, bloc 2 seuil, bloc 3 VO2max et seuil, puis affûtage et tests.'],
      ['Semaine type', 'Lundi repos · mardi qualité · mercredi course · jeudi endurance (2e qualité au bloc 3) · vendredi souple · samedi longue · dimanche endurance.'],
      ['Flexibilité', 'Les jours peuvent être échangés dans la semaine, tant que la séance dure reste séparée de la longue par au moins un jour.']
    ]
  },
  {
    id: 'adapt', title: 'Règles d\'adaptation', icon: '🔁',
    items: [
      ['Séance manquée', 'Ne pas la rattraper. On enlève d\'abord la souple du vendredi, puis l\'endurance du dimanche, jamais la longue ni la qualité.'],
      ['Fatigue', 'FC au réveil > normale + 7 bpm, ou impossible d\'atteindre la Z4 en intervalles → la séance devient 1 h en Z1–Z2.'],
      ['Malade', 'Pas d\'entraînement avec fièvre ou symptômes sous le cou. Reprendre par 2–3 jours en Z2.'],
      ['Mauvais temps', 'Décaler au lendemain ou échanger deux jours. Longue impossible le week-end → 2 h et allonger d\'autant le jeudi. Verglas ou vent > 50 km/h : on ne roule pas.'],
      ['Après le test S1', 'Si la FCS mesurée s\'écarte de plus de 3 bpm de 182, recalcule les zones (Réglages → FCS).']
    ]
  },
  {
    id: 'carbs', title: 'Glucides et hydratation', icon: '🍌',
    items: [
      ['Repères', 'Bidon d\'iso 500 ml ≈ 30 g, gel ≈ 25 g, barre ≈ 30 g. Vérifie l\'étiquette et ajuste.'],
      ['Timing', 'Commence à 30 min, puis toutes les 20–25 min. Barres dans la première moitié, gels dans la seconde et 10–15 min avant chaque bloc. Iso en continu.'],
      ['Intestin', 'S1–S4 : si 60 g/h passe mal, reste à 50 g/h. Monte pour être à l\'aise à 70–75 g/h dès S9.'],
      ['Hydratation', '400–600 ml/h en hiver, 600–750 ml/h dès mars ou s\'il fait doux. Bidon isotherme pour l\'iso tiède.'],
      ['Avant', '2–3 h avant une longue : 80–150 g de glucides (pâtes, riz, pain, flocons d\'avoine).'],
      ['Après', 'Dans l\'heure : ~75 g de glucides + 25–30 g de protéines.']
    ]
  },
  {
    id: 'run', title: 'Course à pied', icon: '🏃',
    items: [
      ['Progression', 'De l\'alternance course/marche (S1) à 30 min en continu (S11–S12) : le cardio ira plus vite que les tendons et les os.'],
      ['Allure', 'Assez lente pour parler en phrases. Plat, terre ou herbe si possible. Vraies chaussures de running.'],
      ['Placement', 'Jamais le lendemain de la longue, jamais la veille du test.'],
      ['Prudence', 'Douleur tibia, genou, Achille ou pied le lendemain → refaire la séance de la semaine précédente. Douleur 3 jours → arrêt et avis médical.'],
      ['Muscu', 'Pas de mollets ni de jambes lourdes dans les 24 h après une course.']
    ]
  },
  {
    id: 'group', title: 'Sorties en groupe', icon: '👥',
    items: SESSIONS.group.items
  }
]

export const CARB_TABLE = [
  ['< 1 h 15 en Z1–Z2', '0–30 g', '0–30 g', 'Eau ou 1 iso'],
  ['1 h 15–1 h 30 avec intensité', '30–40 g', '~55 g', '1 iso + 1 gel avant les intervalles'],
  ['1 h 30 en Z2', '~40 g', '~60 g', '1 iso + 1 barre'],
  ['2 h', '~40–45 g', '~85 g', '1 iso + 1 barre + 1 gel'],
  ['2 h 30', '~55 g', '~140 g', '2 iso + 1 barre + 2 gels'],
  ['3 h–3 h 15', '~60–65 g', '~195 g', '2 iso + 2 barres + 3 gels'],
  ['3 h 30', '~70 g', '~250 g', '3 iso + 2 barres + 4 gels'],
  ['4 h', '~70 g', '~280 g', '3 iso + 3 barres + 4 gels'],
  ['4 h 30', '~75 g', '~335 g', '4 iso + 3 barres + 5 gels']
]

export const TEST_WEEKS = [
  { key: 'S1', week: 1, a: '2026-12-15', b: '2026-12-17' },
  { key: 'S8', week: 8, a: '2027-02-04', b: '2027-02-06' },
  { key: 'S12', week: 12, a: '2027-03-04', b: '2027-03-06' }
]
