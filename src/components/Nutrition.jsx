import { useMemo, useState } from 'react'
import Ico from './Icons'
import { GOALS, JOBS, GYM_TYPES, setGymDay, getGymDays, getProfile, setProfile, getWeights, setWeights, dayNeeds, slotPlan, pickMeal, fmtItem, weightTrend, projection } from '../lib/nutrition'
import { SLOTS } from '../data/meals'
import { parseMeal, solvePortions, qtyLabel, rawHint, portionAdvice } from '../lib/portion'
import { load, save } from '../lib/storage'
import { fmtMin, nb } from '../data/sports'
import { getPlan } from '../lib/planStore'
import { addDays, dayLong, ddmm } from '../lib/stats'
import { getLog, dayLog, addEntry, removeEntry, totals, recentEntries } from '../lib/journal'
import MealLog from './MealLog'

const nf = (v, d = 0) => v.toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })
const L = (ml) => `${nf(ml / 1000, 1)} L`
const num = (v) => (v === '' ? '' : +String(v).replace(',', '.'))

// Couleur de la pastille d'objectif (en-tête) et du dégradé de la carte du haut
const GOAL_COLOR = { perte: '#f08a24', perf: '#3fbf7f', maintien: '#4f8cff', muscle: '#b07cff' }

// Conseil sur une ligne, même forme que les séances du calendrier
const TipRow = ({ c, t, children }) => (
  <div className="srow tip-row" style={{ '--c': c }}>
    <span className="srow-main"><b>{t}</b><span className="srow-meta">{children}</span></span>
  </div>
)

function MacroBar({ n }) {
  const k = [['Protéines', n.P, 4, '#5b8def', n.ppk], ['Glucides', n.C, 4, '#f08a24', n.cpk], ['Lipides', n.F, 9, '#e6c229', n.fpk]]
  const tot = k.reduce((s, [, g, f]) => s + g * f, 0)
  return (
    <div className="macros">
      <div className="zbar">{k.map(([l, g, f, c]) => <i key={l} style={{ width: `${(g * f / tot) * 100}%`, background: c }} />)}</div>
      <div className="macro-grid">
        {k.map(([l, g, f, c, pk]) => (
          <div key={l} style={{ '--c': c }}><span>{l}</span><b>{g} g</b><small>{nf(pk, 1)} g/kg · {Math.round(g * f / tot * 100)} %</small></div>
        ))}
      </div>
    </div>
  )
}

function GymPicker({ n, p, date, onChange }) {
  const o = getGymDays()[date]
  const g = n.gym
  const set = (v) => { setGymDay(date, v); onChange() }
  const cur = g ? g.type : 'off'
  return (
    <div className="gym-pick">
      <div className="muted small">Muscu ce jour-là{g?.source === 'strava' ? ' · détectée sur Strava' : g?.source === 'plan' ? ' · prévue au plan' : ''}</div>
      <div className="filters">
        {g?.source !== 'strava' && <button className={'chip ' + (cur === 'off' ? 'on' : '')} onClick={() => set({ off: true })}>Aucune</button>}
        {Object.entries(GYM_TYPES).map(([k, t]) => <button key={k} className={'chip ' + (cur === k ? 'on' : '')} onClick={() => set({ ...(o || {}), off: false, type: k, min: o?.min || g?.min || p.gymMin || 60 })}>{t.label}</button>)}
      </div>
      {g && g.source !== 'strava' && (
        <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>Durée (min)
          <input style={{ width: 90 }} inputMode="numeric" value={g.min} onChange={(e) => set({ ...(o || {}), off: false, type: g.type, min: +e.target.value || 0 })} />
        </label>
      )}
      {o && <button className="link small" onClick={() => set(undefined)}>Revenir au plan</button>}
    </div>
  )
}

function MealCalc({ n, shares, carbsForMeals, onLog }) {
  const slots = Object.keys(shares)
  const h = new Date().getHours()
  const guess = h < 10 ? 'pdj' : h < 15 ? 'dej' : h < 18 ? 'col' : h < 22 ? 'din' : 'soir'
  const [slot, setSlot] = useState(slots.includes(guess) ? guess : 'dej')
  const [text, setText] = useState(() => load('nutri.calc', {})[slots.includes(guess) ? guess : 'dej'] || '')
  const [favs, setFavs] = useState(() => load('nutri.favs', []))
  const sh = shares[slot] || 0
  const target = { kcal: (n.kcal - (n.bikeCarbs || 0) * 4) * sh, P: n.P * sh, C: carbsForMeals * sh, F: n.F * sh }
  const parsed = useMemo(() => parseMeal(text), [text])
  const res = useMemo(() => (parsed.items.length ? solvePortions(parsed.items, target) : null), [parsed, slot, n])
  const advice = res ? portionAdvice(parsed.items, res, target, slot) : []
  const changeText = (v) => { setText(v); const all = load('nutri.calc', {}); all[slot] = v; save('nutri.calc', all) }
  const pickSlot = (k) => { setSlot(k); setText(load('nutri.calc', {})[k] || '') }
  const fav = () => { const t = text.trim(); if (!t) return; const f = [t, ...favs.filter((x) => x !== t)].slice(0, 8); setFavs(f); save('nutri.favs', f) }
  const delFav = (t) => { const f = favs.filter((x) => x !== t); setFavs(f); save('nutri.favs', f) }
  const pctOf = (v, t) => (t ? Math.round((v / t) * 100) : 0)
  const [logged, setLogged] = useState(false)
  const logIt = () => {
    onLog({ slot, name: text.trim(), detail: res.rows.filter((r) => r.g > 0).map((r) => `${r.food.name.replace(/ \(.*\)/, '')} ${qtyLabel(r)}`).join(', '), ...res.tot })
    setLogged(true); setTimeout(() => setLogged(false), 2500)
  }

  return (
    <section className="card">
      <div className="sec-head"><h2>Combien en mettre dans mon assiette ?</h2></div>
      <p className="muted small">Écris ce que tu manges : l'app calcule les quantités pour coller à ton objectif du repas.</p>
      <div className="filters">
        {slots.map((k) => <button key={k} className={'chip ' + (slot === k ? 'on' : '')} onClick={() => pickSlot(k)}>{SLOTS[k]}</button>)}
      </div>
      <div className="calc-target">Objectif {SLOTS[slot].toLowerCase()} : <b>{nf(target.kcal)} kcal</b> · P {nf(target.P)} g · G {nf(target.C)} g · L {nf(target.F)} g</div>
      <div className="calc-input">
        <input value={text} onChange={(e) => changeText(e.target.value)} placeholder="ex. riz poulet brocolis" />
        {text && <button className="icon-btn" title="Garder dans mes repas" aria-label="Garder dans mes repas" onClick={fav}><Ico n="star" /></button>}
      </div>
      {favs.length > 0 && (
        <div className="filters">
          {favs.map((f) => <span key={f} className="chip fav"><button onClick={() => changeText(f)}>{f}</button><button className="x" onClick={() => delFav(f)} aria-label="Retirer"><Ico n="close" size={16} /></button></span>)}
        </div>
      )}
      {parsed.unknown.length > 0 && <p className="muted small">Pas reconnu (ignoré) : {parsed.unknown.join(', ')}</p>}
      {res && (
        <>
          <table className="calc-table">
            <tbody>
              {res.rows.map((r) => (
                <tr key={r.food.id}>
                  <td>{r.food.name}{r.fixed && r.food.cat !== 'x' ? <span className="muted small"> (fixé)</span> : ''}</td>
                  <td><b>{qtyLabel(r)}</b>{rawHint(r) && <div className="muted small">{rawHint(r)}</div>}</td>
                  <td className="muted small">{nf(r.kcal)} kcal</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="calc-tot">
            {[['kcal', res.tot.kcal, target.kcal, ''], ['Protéines', res.tot.P, target.P, ' g'], ['Glucides', res.tot.C, target.C, ' g'], ['Lipides', res.tot.F, target.F, ' g']].map(([l, v, t, u]) => {
              const pc = pctOf(v, t)
              return <div key={l} className={pc >= 85 && pc <= 115 ? 'ok' : 'off'}><span>{l}</span><b>{nf(v)}{u}</b><small>{pc} % de l'objectif</small></div>
            })}
          </div>
          {advice.map((a, i) => <p key={i} className="tip">{a}</p>)}
          <button className="btn ghost small" style={{ marginTop: 10 }} disabled={logged} onClick={logIt}>{logged ? 'Ajouté au journal' : `J'ai mangé ça (${nf(res.tot.kcal)} kcal)`}</button>
        </>
      )}
      {!text && <p className="muted small">Astuce : tu peux imposer une quantité, par ex. « 2 oeufs pain avocat » ou « 150 g poulet riz ». Les féculents et viandes sont en poids cuit, avec l'équivalent cru.</p>}
    </section>
  )
}

export default function Nutrition({ stats, activities, excluded, onEditProfile }) {
  const [p, setP] = useState(getProfile)
  const [offset, setOffset] = useState(0)
  const [rot, setRot] = useState({})
  const [weights, setW] = useState(getWeights)
  const [wIn, setWIn] = useState('')
  const [gymRev, setGymRev] = useState(0)
  const [log, setLog] = useState(getLog)
  const upd = (k, v) => { const n = { ...p, [k]: v }; setP(n); setProfile(n) }
  const today = stats.today
  const date = addDays(today, offset)

  const n = useMemo(() => dayNeeds(date, p, activities, excluded, stats.zones, today), [date, p, activities, excluded, stats.zones, today, gymRev])
  const trend = weightTrend(weights, today)
  const proj = projection(p, today)

  const logWeight = () => {
    const v = num(wIn); if (!v) return
    const w = { ...weights, [today]: v }; setW(w); setWeights(w); setWIn('')
    upd('weight', Math.round(weightTrend(w, today).now * 10) / 10)
  }

  if (!n) {
    return (
      <div className="stack">
        <div className="page-head"><div><div className="muted small cap">{dayLong(date)}</div><h1>Nutrition</h1></div></div>
        <section className="card rest-card">
          <div className="rest-icon"><Ico n="drop" size={26} /></div>
          <div>
            <b>Complète ton profil</b>
            <p className="muted small">Poids, taille et âge servent à calculer tes besoins de chaque jour.</p>
            <button className="btn small" onClick={onEditProfile}>Compléter</button>
          </div>
        </section>
      </div>
    )
  }

  const bikeKcal = (n.bikeCarbs || 0) * 4
  const mealKcal = n.kcal - bikeKcal
  const shares = slotPlan(n, p)
  const g = GOALS[n.goal]
  const perMeal = Math.round(0.4 * n.w)
  const entries = dayLog(date, log)
  const eaten = totals(entries).kcal
  const left = n.kcal - eaten
  const logMeal = (e) => setLog(addEntry(date, e))

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <div className="muted small cap">{dayLong(date)}</div>
          <h1>Nutrition</h1>
        </div>
        <span className="phase-tag" style={{ '--c': GOAL_COLOR[n.goal] || 'var(--ok)' }}>{g.label}</span>
      </div>

      <div className="day-pick">
        <div className="seg">
          {[0, 1, 2].map((o) => <button key={o} className={offset === o ? 'on' : ''} onClick={() => { setOffset(o); setRot({}) }}>{o === 0 ? "Aujourd'hui" : o === 1 ? 'Demain' : ddmm(addDays(today, 2))}</button>)}
        </div>
        <button className="link small" onClick={onEditProfile}>Mon profil ›</button>
      </div>

      <section className="hero-s kcal-hero-card" style={{ '--c': GOAL_COLOR[n.goal] || '#3fbf7f' }}>
        <div className="hero-s-top">
          <span>{n.day ? nb(n.day.title) : n.hours > 0 ? `Séance hors plan (${fmtMin(Math.round(n.trainMin))})` : 'Jour de repos'}{n.gym ? ' · muscu' : ''}</span>
        </div>
        <div className="kcal-hero">
          <div>
            <div className="kcal-big"><b>{nf(n.kcal)}</b> kcal</div>
            <small className="kcal-sub">objectif du jour</small>
          </div>
          <div className={'kcal-ring ' + (left >= 0 ? '' : 'over')} style={{ '--p': Math.min(100, (eaten / n.kcal) * 100) }}>
            <b>{nf(Math.abs(left))}</b><small>{left >= 0 ? 'reste' : 'en trop'}</small>
          </div>
        </div>
        <div className="hero-s-kpis">
          <div><b>{n.P}{'\u00a0'}g</b><small>protéines</small></div>
          <div><b>{n.C}{'\u00a0'}g</b><small>glucides</small></div>
          <div><b>{n.F}{'\u00a0'}g</b><small>lipides</small></div>
          <div><b>{L(n.water.total)}</b><small>eau</small></div>
        </div>
      </section>

      {(n.bikeCarbs > 0 || n.notes.length > 0) && (
        <div className="stack tight-stack">
          {n.bikeCarbs > 0 && <p className="tip">Dont <b>{n.bikeCarbs} g de glucides pendant l'effort</b> (ravito). Reste {nf(mealKcal)} kcal à répartir dans les repas.</p>}
          {n.notes.map((x, i) => <p key={i} className="alert warn">{x}</p>)}
        </div>
      )}

      <section className="card">
        <div className="sec-head"><h2>Macros et eau</h2></div>
        <MacroBar n={n} />
        <div className="water">
          <div className="water-icon"><Ico n="drop" size={20} /></div>
          <div>
            <span className="muted small">Eau</span>
            <b>{L(n.water.total)}</b>
          </div>
          <div className="muted small water-detail">{L(n.water.base)} de base{n.water.onBike > 0 ? ` + ${L(n.water.onBike)} pendant l'effort` : ''}{n.water.after > 0 ? ` + ${L(n.water.after)} après` : ''}</div>
        </div>
        <details className="adv">
          <summary>Comment c'est calculé</summary>
          <dl className="kcal-split">
            <div><dt>Métabolisme de base</dt><dd>{nf(n.bmr)} kcal</dd></div>
            <div><dt>Vie quotidienne</dt><dd>+{nf(n.base - n.bmr)} kcal</dd></div>
            <div><dt>Entraînement {n.pending ? '(prévu)' : n.trainDone ? '(Strava)' : ''}</dt><dd>+{nf(n.train - n.gymKcal)} kcal</dd></div>
            {n.gym && <div><dt>Muscu ({GYM_TYPES[n.gym.type].label.toLowerCase()}, {n.gym.min} min)</dt><dd>+{nf(n.gymKcal)} kcal</dd></div>}
            {n.adj !== 0 && <div><dt>{n.adj < 0 ? 'Déficit (objectif)' : 'Surplus (objectif)'}</dt><dd>{n.adj > 0 ? '+' : ''}{nf(n.adj)} kcal</dd></div>}
          </dl>
          <GymPicker n={n} p={p} date={date} onChange={() => setGymRev(gymRev + 1)} />
        </details>
      </section>

      <MealLog key={date} n={n} slots={Object.keys(shares)} entries={entries} recent={recentEntries(log)} onAdd={logMeal} onRemove={(id) => setLog(removeEntry(date, id))} />

      <section className="card">
        <div className="sec-head"><h2>Autour de la séance</h2></div>
        <div className="slist tips-list">
          {n.hours > 0 ? (
            <>
              {n.pending && <TipRow c="var(--warn)" t="2–3 h avant">Repas riche en glucides (~{nf(1.5 * n.w)} g), peu de fibres et de gras.</TipRow>}
              {n.bikeCarbs > 0 && <TipRow c="var(--accent)" t="Pendant">Suis le ravito de la séance ({n.bikeCarbs} g). Ne coupe jamais les glucides à l'effort, même en sèche.</TipRow>}
              <TipRow c="var(--ok)" t="Dans l'heure après">{Math.round(0.3 * n.w)} g de protéines + {nf(1 * n.w)} g de glucides.</TipRow>
            </>
          ) : <TipRow c="var(--muted)" t="Jour sans endurance">Moins de glucides, protéines et légumes à chaque repas pour récupérer.</TipRow>}
          {n.gym && <TipRow c="var(--gym)" t="Muscu">{Math.round(0.3 * n.w)} g de protéines dans les 2 h qui suivent{n.hours > 0 ? ', et la muscu de préférence après le cardio (ou au moins 6 h d\'écart)' : ''}. Protéines du jour relevées à {nf(n.ppk, 1)} g/kg.</TipRow>}
          <TipRow c="var(--bike)" t="Protéines">{n.P} g sur la journée, soit ~{perMeal} g par repas sur 4 prises.</TipRow>
          {n.bigTomorrow && <TipRow c="var(--run)" t="Ce soir">Dîner riche en glucides, demain c'est {n.tomorrow.title.toLowerCase()}.</TipRow>}
        </div>
      </section>

      <MealCalc n={n} shares={shares} carbsForMeals={Math.max(0, n.C - (n.bikeCarbs || 0))} onLog={logMeal} />

      <details className="card fold">
        <summary><h2>Idées de repas</h2><span className="muted small">{Object.keys(shares).length} repas</span><span className="fold-chev"><Ico n="chevron" size={18} /></span></summary>
        <p className="muted small">Portions ajustées à ta cible du jour. Les quantités sont des repères, pas une pesée au gramme près.</p>
        <div className="stack">
          {Object.entries(shares).map(([slot, sh]) => {
            const m = pickMeal(slot, n, mealKcal * sh, rot[slot] || 0)
            return (
              <div key={slot} className="meal">
                <div className="meal-head">
                  <div><div className="eyebrow">{SLOTS[slot]} · ~{nf(mealKcal * sh)} kcal</div><b>{m.name}</b></div>
                  {m.count > 1 && <button className="icon-btn" title="Autre idée" aria-label="Autre idée" onClick={() => setRot({ ...rot, [slot]: (rot[slot] || 0) + 1 })}><Ico n="refresh" /></button>}
                </div>
                <ul className="small tight">{m.items.map((it) => <li key={it[0]}>{fmtItem(it)}</li>)}</ul>
                <div className="muted small">{m.how}</div>
                <div className="meal-mac">{nf(m.macros.kcal)} kcal · P {nf(m.macros.P)} g · G {nf(m.macros.C)} g · L {nf(m.macros.F)} g</div>
              </div>
            )
          })}
        </div>
      </details>

      <section className="card">
        <div className="sec-head"><h2>Suivi du poids</h2>{weights[today] && <span className="status ok">Noté aujourd'hui</span>}</div>
        <div className="checkin">
          <label>Poids ce matin (à jeun)<input inputMode="decimal" value={wIn} onChange={(e) => setWIn(e.target.value)} placeholder={weights[today] ? String(weights[today]).replace('.', ',') : 'ex. 68,4'} /></label>
          <button className="btn small" onClick={logWeight}>Noter</button>
        </div>
        <div className="grid3" style={{ marginTop: 10 }}>
          <div className="kpi"><span>Moyenne 7{'\u00a0'}j</span><b>{trend.now ? nf(trend.now, 1) : '—'}</b><small>kg</small></div>
          <div className="kpi"><span>Tendance</span><b>{trend.perWeek != null ? `${trend.perWeek >= 0 ? '+' : ''}${nf(trend.perWeek, 2)}` : '—'}</b><small>kg / sem.</small></div>
          <div className="kpi"><span>Cible au {ddmm(getPlan().end || today)}</span><b>{proj ? nf(proj.target, 1) : '—'}</b><small>kg</small></div>
        </div>
        {trend.perWeek != null && n.goal === 'perte' && trend.perWeek < -0.01 * n.w && <p className="alert warn">Perte de plus de 1 % du poids par semaine : trop rapide, tu vas perdre de la puissance. Ajoute ~200 kcal par jour.</p>}
        {trend.perWeek != null && n.goal === 'perte' && trend.perWeek > 0.1 && <p className="tip">Pas de baisse cette semaine : retire ~150 kcal sur les jours de repos seulement, pas sur les jours de séance.</p>}
        {trend.perWeek != null && n.goal === 'muscle' && trend.perWeek > 0.5 && <p className="tip">Prise trop rapide (&gt; 0,5 kg/sem) : surtout du gras. Retire ~150 kcal par jour.</p>}
        {trend.perWeek != null && ['perf', 'maintien'].includes(n.goal) && Math.abs(trend.perWeek) > 0.4 && <p className="tip">Ton poids bouge de {nf(trend.perWeek, 1)} kg/sem alors que l'objectif est de le stabiliser : ajuste de ~150 kcal par jour.</p>}
        <p className="muted small">Pèse-toi le matin, à jeun, après être passé aux toilettes. Seule la moyenne sur 7 jours compte : le poids d'un jour varie de ±1 kg (eau, glycogène).</p>
      </section>

      <p className="muted small center">Estimations indicatives (±10 %), pas un avis médical.</p>
    </div>
  )
}
