// Ravito d'une séance calculé avec les produits de l'utilisateur :
// bidons (iso dosé selon le besoin), gels, barres… le moins de prises possible (~40–45 g chacune,
// espacées de 20 à 75 min avec de l'iso, 45 min sans) plutôt qu'une petite barre toutes les 25 min.
import { fuelProducts, bottleCfg, ownedBottles } from './setup'
import { load, save } from './storage'
import { ISO_NA_PER_G } from '../data/sports'

// Météo prévue pour une séance (par date) : change l'eau et le sodium
export const HEAT = {
  cool: { label: 'Frais', hint: '< 15\u00a0°C', w: 0.8, na: 0.75 },
  mild: { label: 'Doux', hint: '15–24\u00a0°C', w: 1, na: 1 },
  hot: { label: 'Chaud', hint: '25–30\u00a0°C', w: 1.25, na: 1.5 },
  vhot: { label: 'Très chaud', hint: '> 30\u00a0°C', w: 1.45, na: 2 }
}
export const heatOfTemp = (t) => (t < 15 ? 'cool' : t < 25 ? 'mild' : t <= 30 ? 'hot' : 'vhot')
export const getHeat = (date) => load('heat', {})[date] || heatOfTemp(load('heat.temp', {})[date]?.t ?? 20)
// choix à la main : passe devant la prévision
export const setHeat = (date, k) => { const all = load('heat', {}); all[date] = k; save('heat', all) }
export const getTemp = (date) => load('heat.temp', {})[date] || null
export const isManualHeat = (date) => !!load('heat', {})[date]
export const clearHeat = (date) => { const all = load('heat', {}); delete all[date]; save('heat', all) }

// Prévision locale (Open-Meteo, gratuit, sans clé) : température à l'heure habituelle de la séance, 16 jours.
// La position n'est demandée qu'au clic et envoyée arrondie (~1 km), rien n'est gardé à part les températures.
const HOUR = { matin: 8, midi: 12, soir: 18 }
export async function fetchForecast(time = {}) {
  const pos = await new Promise((ok, ko) => {
    if (!navigator.geolocation) return ko(new Error('Ton appareil ne donne pas sa position.'))
    navigator.geolocation.getCurrentPosition(ok, () => ko(new Error('Position refusée : choisis la météo à la main.')), { timeout: 10000, maximumAge: 3600e3 })
  })
  const lat = pos.coords.latitude.toFixed(2), lon = pos.coords.longitude.toFixed(2)
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=apparent_temperature&forecast_days=16&timezone=auto`)
  if (!r.ok) throw new Error('Météo indisponible pour le moment.')
  const j = await r.json(), out = {}
  const h = Object.values(time).map((x) => HOUR[x]).find(Boolean) ?? 10
  j.hourly.time.forEach((iso, i) => {
    const d = iso.slice(0, 10), hr = +iso.slice(11, 13)
    if (hr === h) out[d] = { t: Math.round(j.hourly.apparent_temperature[i]), at: Date.now() }
  })
  save('heat.temp', { ...load('heat.temp', {}), ...out })
  return out
}
// Taux de sudation mesuré (ml/h) : (poids avant − poids après) × 1000 + bu, ramené à l'heure
const dec = (v) => parseFloat(String(v ?? '').replace(',', '.')) || 0
export const sweatRate = (t) => {
  const [before, after, drunk, min] = [t.before, t.after, t.drunk, t.min].map(dec)
  return before > 0 && after > 0 && min > 0 ? Math.round(((before - after) * 1000 + drunk) / (min / 60)) : null
}

// Poids pour doser la caféine (profil nutrition s'il existe, sinon 70 kg)
const bodyWeight = () => parseFloat(String(load('nutri.profile', {})?.weight ?? '').replace(',', '.')) || 70

export const fmtClock = (m) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`
const round5 = (v) => Math.round(v / 5) * 5

export const itemsLabel = (items) => {
  const c = {}
  items.forEach((i) => (c[i.name] = (c[i.name] || 0) + 1))
  return Object.entries(c).map(([n, k]) => `${k} × ${n}`).join(' + ')
}

// Combinaisons de 1 ou 2 produits solides
function options(solids, sport) {
  const list = sport === 'run' ? solids.filter((p) => p.kind === 'gel') : solids
  const src = list.length ? list : solids
  const out = src.map((p) => [p])
  src.forEach((a, i) => src.slice(i).forEach((b) => out.push([a, b])))
  return out
}

export function fuelFor(session, setup) {
  if (!session || !['bike', 'run'].includes(session.sport) || !session.min) return null
  const { min, sport } = session
  const carbs = session.carbs || 0
  const products = fuelProducts(setup)
  const iso = products.find((p) => p.kind === 'drink')
  const solids = products.filter((p) => p.kind !== 'drink' && p.kind !== 'salt')
  const salts = products.filter((p) => p.kind === 'salt')
  // Caféine : 3 mg/kg par séance (6 mg/kg le jour J), 400 mg au plus (ISSN 2021)
  const w = bodyWeight()
  let cafMg = Math.min(400, (session.type === 'race' ? 6 : 3) * w)
  const gels = solids.filter((p) => p.kind === 'gel').sort((a, b) => a.g - b.g)
  const h = min / 60
  // Eau : ~7,5 ml/kg/h à vélo, 6,5 en course (ou 80 % du taux de sudation mesuré), +10 % en séance dure,
  // corrigé par la météo ; le but est de perdre au plus ~2 % du poids, sans boire plus que ce qu'on perd
  const heat = getHeat(session.date), hf = HEAT[heat] || HEAT.mild, temp = getTemp(session.date)?.t ?? null
  const sweat = +setup.fuel?.sweat?.[sport]
  const base = sweat ? sweat * 0.8 : (sport === 'bike' ? 7.5 : 6.5) * w
  const rate = Math.round(Math.max(300, Math.min(1000, base * (session.hard ? 1.1 : 1) * hf.w)) / 10) * 10
  const fluid = Math.round((rate * h) / 50) * 50
  const cfg = sport === 'bike' ? setup.fuel?.bottles : setup.fuel?.flasks
  const maxCarry = bottleCfg(cfg).max
  const owned = ownedBottles(cfg).slice(0, 12)
  const firstAt = sport === 'bike' ? 20 : 25

  // Bidons emportés : parmi ceux qu'on a, au plus `maxCarry`, la combinaison la plus légère
  // qui couvre le besoin (sinon celle qui en couvre le plus)
  const need = fluid * 0.9
  let take = []
  if (min >= 45 && maxCarry && owned.length) {
    let best = null
    for (let mask = 1; mask < 1 << owned.length; mask++) {
      const set = owned.filter((_, i) => mask & (1 << i))
      if (set.length > maxCarry) continue
      const v = set.reduce((t, x) => t + x, 0)
      const ok = v >= need - 75 // marge : quelques gorgées en moins plutôt qu'un bidon de plus
      const better = !best || (ok && !best.ok) || (ok && best.ok && (v < best.v || (v === best.v && set.length < best.set.length))) || (!ok && !best.ok && v > best.v)
      if (better) best = { set, v, ok }
    }
    take = best.set.sort((a, b) => b - a)
  }
  const vol = take.reduce((t, x) => t + x, 0)
  const big = take[0] || owned[0] || 500
  const refills = sport === 'bike' && min >= 45 && vol < need - 100 ? Math.ceil((need - vol) / big) : 0
  const carried = take.length

  // Gel imposé avant les intervalles
  // (un gel caféiné s'il y en a : la caféine aide sur les efforts intenses)
  const preGel = gels.find((g) => g.caf && g.mg <= cafMg) || gels.find((g) => !g.caf) || gels[0]
  const pre = session.hard && gels.length && carbs > 0 ? { t: sport === 'run' ? 0 : 15, note: preGel.caf ? 'avant le premier bloc (caféine : effet en ~30 min)' : 'avant le premier bloc', item: preGel } : null
  const preG = pre ? pre.item.g : 0

  // Iso : ~55 % des glucides (tout si sortie courte), plafonné par bidon
  const isoMax = iso ? iso.g : 0
  const isoSlots = iso ? carried + (sport === 'bike' ? refills : 0) : 0
  let dose = 0, isoCount = 0
  if (iso && isoSlots && carbs - preG > 0) {
    let want = solids.length ? Math.max(carbs * 0.55, carbs - preG - Math.floor((min - firstAt) / 40 + 1) * 45) : carbs - preG
    if (min < 120 && carbs - preG <= isoMax * 0.9) want = carbs - preG
    want = Math.min(want, carbs - preG, isoMax * isoSlots)
    isoCount = Math.min(isoSlots, Math.max(1, Math.ceil(want / isoMax)))
    dose = Math.min(isoMax, Math.max(10, round5(want / isoCount)))
  }
  const bottles = take.map((ml, i) => (i < isoCount ? { ml, content: 'iso', g: dose } : { ml, content: 'eau', g: 0 }))
  const refillIso = Math.max(0, isoCount - carried)
  const refill = refills ? { count: refills, isoCount: refillIso, g: refillIso ? dose : 0, ml: big } : null
  const isoCarbs = dose * isoCount

  // Prises solides : peu de prises, chacune d'environ un gros gel (40–45 g)
  const intakes = []
  if (pre) intakes.push({ t: pre.t, items: [pre.item], note: pre.note })
  let remaining = carbs - isoCarbs - preG
  const opts = options(solids, sport)
  const optG = (o) => o.reduce((s, x) => s + x.g, 0)
  const maxOpt = opts.length ? Math.max(...opts.map(optG)) : 0
  const unit = Math.min(45, maxOpt) // taille visée d'une prise
  const from = pre ? Math.max(firstAt, pre.t + 25) : firstAt // pas de prise juste après le gel d'avant-bloc
  const to = min - 15, span = Math.max(0, to - from)
  const times = []
  if (opts.length && remaining >= 10 && span >= 0) {
    let n = Math.max(1, Math.round(remaining / unit))
    if (remaining / n > maxOpt) n = Math.ceil(remaining / maxOpt)
    n = Math.min(n, Math.max(1, Math.floor(span / 20))) // 20 min au moins entre deux prises
    // et pas trop d'écart : 75 min au plus si l'iso apporte déjà des glucides en continu, sinon 45 min
    n = Math.max(n, Math.ceil(span / (isoCarbs ? 75 : 45)))
    n = Math.min(n, Math.max(1, Math.floor(remaining / 10))) // jamais de prise de moins de ~10 g
    for (let i = 0; i < n; i++) times.push(round5(from + (span * (i + 0.5)) / n)) // réparties au milieu de chaque tranche
  }
  // Caféine : dans le budget en mg, seulement dans les derniers 40 % (ou avant les blocs)
  if (pre?.item.caf) cafMg -= pre.item.mg || 75
  let prev = null
  times.forEach((t, i) => {
    if (remaining < 10) return
    const left = times.length - i
    const tgt = remaining / left
    if (tgt < 10) return
    const firstHalf = t < min / 2
    let best = null, bs = Infinity
    for (const o of opts) {
      const g = optG(o)
      let sc = Math.abs(g - tgt)
      const hasSolid = o.some((x) => x.kind !== 'gel'), allSolid = o.every((x) => x.kind !== 'gel')
      if (firstHalf && !hasSolid && solids.some((x) => x.kind !== 'gel')) sc += 4 // plutôt du solide en début de sortie
      if (!firstHalf && allSolid && gels.length) sc += 8 // gels en fin de sortie
      if (o.length === 2) sc += o[0].id === o[1].id ? 4 : 6 // un seul produit par prise si possible
      if (prev && o.map((x) => x.id).join() === prev) sc += 6 // varier les produits d'une prise à l'autre
      const caf = o.filter((x) => x.caf).length, mg = o.reduce((a, x) => a + (x.caf ? x.mg || 75 : 0), 0)
      if (caf && (mg > cafMg || t < min * 0.6 || min < 75)) continue
      if (caf) sc -= 2 // fin de séance : la caféine relance
      if (sc < bs) { bs = sc; best = o }
    }
    if (!best) return
    prev = best.map((x) => x.id).join()
    const cafN = best.filter((x) => x.caf).length
    cafMg -= best.reduce((a, x) => a + (x.caf ? x.mg || 75 : 0), 0)
    remaining -= optG(best)
    intakes.push({ t, items: best, note: cafN ? 'caféine pour finir' : '' })
  })
  intakes.sort((a, b) => a.t - b.t)

  const solid = intakes.reduce((s, x) => s + x.items.reduce((a, b) => a + b.g, 0), 0)
  const total = isoCarbs + solid
  const pack = {}
  intakes.forEach((x) => x.items.forEach((it) => (pack[it.name] = (pack[it.name] || 0) + 1)))

  // Sodium : ~400 mg/h à partir de 1 h 30 (on en perd 0,5 à 1,5 g par litre de sueur ;
  // boire beaucoup d'eau sans sel sur une longue sortie expose à l'hyponatrémie)
  let na = null
  if (min >= 90 || (min >= 60 && hf.na > 1)) {
    const target = Math.round(400 * hf.na * h / 50) * 50
    const fromIso = Math.round(dose * isoCount * ISO_NA_PER_G + (refill?.isoCount || 0) * dose * ISO_NA_PER_G)
    let got = fromIso, tabs = 0, caps = 0
    const tab = salts.find((x) => x.form === 'tab'), cap = salts.find((x) => x.form === 'cap')
    const waterSlots = bottles.filter((b) => b.content === 'eau').length + (refill ? refill.count - refill.isoCount : 0)
    if (tab && target - got > 150) { tabs = Math.min(waterSlots, Math.ceil((target - got) / tab.na)); got += tabs * tab.na }
    if (cap && target - got > 100) { caps = Math.ceil((target - got) / cap.na); got += caps * cap.na }
    if (tabs) pack[tab.name] = tabs
    if (caps) pack[cap.name] = caps
    na = { target, fromIso, got, tabs, caps, capEvery: caps ? Math.max(20, Math.round(min / (caps + 1) / 5) * 5) : 0, missing: target - got > 150 }
  }
  return {
    sport, fluid, rate, bottles, refill, dose, isoCarbs, intakes, total, target: carbs,
    perHour: h ? Math.round(total / h) : 0, pack, sip: Math.round(((rate / 60) * 15) / 10) * 10,
    heat, temp, sweat: !!sweat, naRate: Math.round(400 * hf.na), noProducts: !solids.length && !iso, short: carbs - total > 15, na, cafLeft: Math.round(cafMg)
  }
}
