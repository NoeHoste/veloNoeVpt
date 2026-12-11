// Calcul générique du ravito : bidons (iso dosé selon le besoin, uniquement dans les 550 ml),
// gels 30/45, barres 20, une prise toutes les `every` minutes.

export const BAR = { name: 'barre', g: 20 }
export const GEL30 = { name: 'gel 30', g: 30 }
export const GEL45 = { name: 'gel 45', g: 45 }
const OPTIONS = [[BAR], [GEL30], [BAR, BAR], [GEL45], [GEL30, BAR], [GEL45, BAR], [GEL45, GEL30]]

export const ISO_SIZE = 550
export const fmtClock = (m) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`
const round5 = (v) => Math.round(v / 5) * 5
const plural = (n) => n.replace('barre', 'barres').replace('gel', 'gels')

export const itemsLabel = (items) => {
  const c = {}
  items.forEach((i) => (c[i.name] = (c[i.name] || 0) + 1))
  return Object.entries(c).map(([n, k]) => (k > 1 ? `${k} ${plural(n)}` : `1 ${n}`)).join(' + ')
}
export const packLabel = (pack) => Object.entries(pack).filter(([, k]) => k > 0).map(([n, k]) => `${k} × ${k > 1 ? plural(n) : n}`).join(' · ')

/**
 * min      durée (min)        carbs   glucides visés (g)      rate  ml/h
 * bottles  bidons dispo (ml)  isoMax  g max d'iso / 550 ml    every / firstAt  rythme des prises
 * pre      { t, note } : gel 30 imposé (avant intervalles / test)
 * refillIso : les bidons à remplir en route reçoivent un sachet d'iso
 * isoShare : part visée des glucides apportée par l'iso
 */
export function buildFuel({ min, carbs, rate, bottles, isoMax = 90, every = 45, firstAt = 30, pre = null, refillIso = false, isoShare = 0.55, indoor = false }) {
  const h = min / 60
  const fluid = Math.round((rate * h) / 50) * 50

  // Plus petite combinaison de bidons qui couvre le besoin (avec au moins un 550 si on a besoin d'iso)
  const needIso = carbs > (pre ? 30 : 0)
  let best = null
  for (let mask = 1; mask < 1 << bottles.length; mask++) {
    const set = bottles.filter((_, i) => mask & (1 << i))
    const sum = set.reduce((s, v) => s + v, 0)
    if (needIso && !set.includes(ISO_SIZE)) continue
    if (sum >= fluid * 0.9 && (!best || sum < best.sum)) best = { set, sum }
  }
  if (!best) best = { set: [...bottles], sum: bottles.reduce((s, v) => s + v, 0) }
  const gap = fluid - best.sum
  const refillCount = gap > 150 ? Math.ceil((gap * 0.9) / ISO_SIZE) : 0

  // Horaires des prises
  const times = []
  for (let t = pre ? pre.t : firstAt; t <= min - 20; t += every) times.push(t)
  if (pre && !times.length) times.push(pre.t)
  const preG = pre ? GEL30.g : 0
  const free = times.length - (pre ? 1 : 0)

  // Dose d'iso : ~isoShare des glucides, plus si peu de prises, plafonnée à isoMax par bidon
  const isoBottles = best.set.filter((ml) => ml === ISO_SIZE).length
  const slots = isoBottles + (refillIso ? refillCount : 0)
  let dose = 0, isoSlots = 0
  if (needIso && slots) {
    const solidCap = free * 40
    let iso = Math.max(carbs * isoShare, carbs - preG - solidCap)
    if (min < 120 && carbs - preG <= isoMax * 0.9) iso = carbs - preG // sortie courte : l'iso suffit
    iso = Math.min(iso, carbs - preG, isoMax * slots)
    isoSlots = Math.min(slots, Math.max(1, Math.ceil(iso / isoMax)))   // le moins de bidons d'iso possible
    dose = Math.min(isoMax, Math.max(10, round5(iso / isoSlots)))
  }
  let isoLeft = Math.min(isoSlots, isoBottles)
  const chosen = [...best.set].sort((a, b) => a - b).map((ml) => {
    if (ml === ISO_SIZE && dose && isoLeft-- > 0) return { ml, content: 'iso', g: dose }
    return { ml, content: 'eau', g: 0 }
  })
  const refillIsoCount = Math.max(0, isoSlots - isoBottles)
  const refill = refillCount ? { count: refillCount, isoCount: refillIsoCount, g: refillIsoCount ? dose : 0 } : null
  const isoCarbs = dose * isoSlots

  // Prises solides
  const intakes = []
  let remaining = carbs - isoCarbs - preG
  times.forEach((t, i) => {
    if (pre && i === 0) { intakes.push({ t, items: [GEL30], note: pre.note }); return }
    const left = times.length - i
    const tgt = remaining / left
    if (tgt < 12) return
    const firstHalf = t < min / 2
    let pick = null, bestScore = Infinity
    for (const opt of OPTIONS) {
      const g = opt.reduce((s, x) => s + x.g, 0)
      const hasBar = opt.includes(BAR), onlyBars = opt.every((x) => x === BAR)
      let score = Math.abs(g - tgt)
      if (firstHalf && !hasBar) score += 10   // barres en début de sortie (digestion plus facile)
      if (!firstHalf && onlyBars) score += 10 // gels en fin de sortie
      if (score < bestScore) { bestScore = score; pick = opt }
    }
    remaining -= pick.reduce((s, x) => s + x.g, 0)
    intakes.push({ t, items: pick, note: '' })
  })

  const solid = intakes.reduce((s, x) => s + x.items.reduce((a, b) => a + b.g, 0), 0)
  const total = isoCarbs + solid
  const pack = { 'gel 45': 0, 'gel 30': 0, barre: 0 }
  intakes.forEach((x) => x.items.forEach((it) => pack[it.name]++))
  const sip = Math.round(((rate / 60) * 12) / 10) * 10

  return { indoor, fluid, rate, bottles: chosen, refill, dose, isoCarbs, intakes, total, target: carbs, perHour: h ? Math.round(total / h) : 0, pack, sip }
}
