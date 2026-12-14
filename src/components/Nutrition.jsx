import { useMemo, useState } from 'react'
import { GOALS, JOBS, GYM_TYPES, setGymDay, getGymDays, getProfile, setProfile, getWeights, setWeights, dayNeeds, slotPlan, pickMeal, fmtItem, weightTrend, projection } from '../lib/nutrition'
import { SLOTS } from '../data/meals'
import { parseMeal, solvePortions, qtyLabel, rawHint, portionAdvice } from '../lib/portion'
import { load, save } from '../lib/storage'
import { KIND, fmtMin, PLAN_END } from '../data/plan'
import { addDays, dayLong, ddmm } from '../lib/stats'
import { getLog, dayLog, addEntry, removeEntry, totals, recentEntries } from '../lib/journal'
import MealLog from './MealLog'

const nf = (v, d = 0) => v.toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })
const L = (ml) => `${nf(ml / 1000, 1)} L`
const num = (v) => (v === '' ? '' : +String(v).replace(',', '.'))

function ProfileForm({ p, upd }) {
  return (
    <div className="stack">
      <div className="test-grid">
        <label>Poids (kg)<input inputMode="decimal" value={p.weight} onChange={(e) => upd('weight', num(e.target.value))} placeholder="ex. 68" /></label>
        <label>Taille (cm)<input inputMode="numeric" value={p.height} onChange={(e) => upd('height', num(e.target.value))} placeholder="ex. 178" /></label>
        <label>Âge<input inputMode="numeric" value={p.age} onChange={(e) => upd('age', num(e.target.value))} placeholder="ex. 22" /></label>
      </div>
      <div className="filters">
        <span className="muted small">Sexe :</span>
        {[['h', 'Homme'], ['f', 'Femme']].map(([k, l]) => <button key={k} className={'chip ' + (p.sex === k ? 'on' : '')} onClick={() => upd('sex', k)}>{l}</button>)}
      </div>
      <div className="filters">
        <span className="muted small">Hors sport :</span>
        {Object.entries(JOBS).map(([k, [l]]) => <button key={k} className={'chip ' + (p.job === k ? 'on' : '')} onClick={() => upd('job', k)}>{l}</button>)}
      </div>
      <div>
        <div className="muted small" style={{ marginBottom: 6 }}>Objectif :</div>
        <div className="goal-grid">
          {Object.entries(GOALS).map(([k, g]) => (
            <button key={k} className={'goal ' + (p.goal === k ? 'on' : '')} onClick={() => upd('goal', k)}>
              <span>{g.icon}</span><b>{g.label}</b>
            </button>
          ))}
        </div>
        <p className="muted small">{GOALS[p.goal]?.desc}</p>
      </div>
      {(p.goal === 'perte' || p.goal === 'muscle') && (
        <div className="filters">
          <span className="muted small">Rythme :</span>
          {(p.goal === 'perte' ? [[0.25, '−0,25 kg/sem (conseillé)'], [0.5, '−0,5 kg/sem']] : [[0.25, '+1 kg/mois (conseillé)'], [0.5, '+1,5 kg/mois']]).map(([k, l]) => (
            <button key={k} className={'chip ' + (p.pace === k ? 'on' : '')} onClick={() => upd('pace', k)}>{l}</button>
          ))}
        </div>
      )}
      <div>
        <div className="muted small" style={{ marginBottom: 6 }}>Mes jours de muscu habituels :</div>
        <div className="filters">
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, i) => {
            const d = i + 1, on = (p.gymDays || []).includes(d)
            return <button key={d} className={'chip ' + (on ? 'on' : '')} onClick={() => upd('gymDays', on ? p.gymDays.filter((x) => x !== d) : [...(p.gymDays || []), d])}>{l}</button>
          })}
        </div>
        <div className="filters" style={{ marginTop: 6 }}>
          {Object.entries(GYM_TYPES).map(([k, t]) => <button key={k} className={'chip ' + (p.gymType === k ? 'on' : '')} onClick={() => upd('gymType', k)}>{t.label}</button>)}
        </div>
        <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>Durée habituelle (min)<input style={{ width: 90 }} inputMode="numeric" value={p.gymMin} onChange={(e) => upd('gymMin', num(e.target.value))} /></label>
        <p className="muted small">Ces jours-là, la muscu est ajoutée automatiquement à l'objectif. Tu peux aussi l'ajouter ou l'enlever jour par jour.</p>
      </div>
      <label className="row small"><input type="checkbox" checked={p.bed ?? true} onChange={(e) => upd('bed', e.target.checked)} /> Collation protéinée avant de dormir</label>
    </div>
  )
}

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
      <div className="muted small">💪 Muscu ce jour-là{g?.source === 'strava' ? ' · détectée sur Strava' : g?.source === 'habitude' ? ' · jour habituel' : ''}</div>
      <div className="filters">
        {g?.source !== 'strava' && <button className={'chip ' + (cur === 'off' ? 'on' : '')} onClick={() => set({ off: true })}>Aucune</button>}
        {Object.entries(GYM_TYPES).map(([k, t]) => <button key={k} className={'chip ' + (cur === k ? 'on' : '')} onClick={() => set({ ...(o || {}), off: false, type: k, min: o?.min || g?.min || p.gymMin || 60 })}>{t.label}</button>)}
      </div>
      {g && g.source !== 'strava' && (
        <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>Durée (min)
          <input style={{ width: 90 }} inputMode="numeric" value={g.min} onChange={(e) => set({ ...(o || {}), off: false, type: g.type, min: +e.target.value || 0 })} />
        </label>
      )}
      {o && <button className="link small" onClick={() => set(undefined)}>Revenir au réglage habituel</button>}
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
      <h2>🧮 Combien en mettre dans mon assiette ?</h2>
      <p className="muted small">Écris ce que tu manges : l'app calcule les quantités pour coller à ton objectif du repas.</p>
      <div className="filters">
        {slots.map((k) => <button key={k} className={'chip ' + (slot === k ? 'on' : '')} onClick={() => pickSlot(k)}>{SLOTS[k]}</button>)}
      </div>
      <div className="calc-target">Objectif {SLOTS[slot].toLowerCase()} : <b>{nf(target.kcal)} kcal</b> · P {nf(target.P)} g · G {nf(target.C)} g · L {nf(target.F)} g</div>
      <div className="calc-input">
        <input value={text} onChange={(e) => changeText(e.target.value)} placeholder="ex. riz poulet brocolis" />
        {text && <button className="icon-btn" title="Garder dans mes repas" onClick={fav}>⭐</button>}
      </div>
      {favs.length > 0 && (
        <div className="filters">
          {favs.map((f) => <span key={f} className="chip fav"><button onClick={() => changeText(f)}>{f}</button><button className="x" onClick={() => delFav(f)} aria-label="Retirer">×</button></span>)}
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
          <button className="btn ghost small" style={{ marginTop: 10 }} disabled={logged} onClick={logIt}>{logged ? '✅ Ajouté au journal' : `✅ J'ai mangé ça (${nf(res.tot.kcal)} kcal)`}</button>
        </>
      )}
      {!text && <p className="muted small">Astuce : tu peux imposer une quantité, par ex. « 2 oeufs pain avocat » ou « 150 g poulet riz ». Les féculents et viandes sont en poids cuit, avec l'équivalent cru.</p>}
    </section>
  )
}

export default function Nutrition({ stats, activities, excluded }) {
  const [p, setP] = useState(getProfile)
  const [edit, setEdit] = useState(() => !getProfile().weight)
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

  if (!n || edit) {
    return (
      <div className="stack">
        <section className="card">
          <h2>🍽️ Mon profil nutrition</h2>
          <p className="muted small">Sert à calculer tes besoins de chaque jour (métabolisme de base Mifflin-St Jeor + activité + séance du plan ou sortie Strava). Reste sur ton téléphone.</p>
          <ProfileForm p={p} upd={upd} />
          <button className="btn" style={{ marginTop: 12 }} disabled={!p.weight || !p.height || !p.age} onClick={() => setEdit(false)}>Voir mes besoins</button>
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
      <div className="filters">
        {[0, 1, 2].map((o) => <button key={o} className={'chip ' + (offset === o ? 'on' : '')} onClick={() => { setOffset(o); setRot({}) }}>{o === 0 ? "Aujourd'hui" : o === 1 ? 'Demain' : ddmm(addDays(today, 2))}</button>)}
        <button className="chip" onClick={() => setEdit(true)}>✏️ Profil</button>
      </div>

      <section className="card">
        <div className="eyebrow">{dayLong(date)} · {g.icon} {g.label}</div>
        <div className="kcal-big"><b>{nf(n.kcal)}</b> kcal</div>
        {entries.length > 0 && <div className={'kcal-left ' + (left >= 0 ? 'ok' : 'bad')}>Mangé {nf(eaten)} kcal · {left >= 0 ? <>reste <b>{nf(left)} kcal</b></> : <>dépassé de <b>{nf(-left)} kcal</b></>}</div>}
        <div className="muted small">
          {n.day && n.day.type !== 'rest' ? `${KIND[n.day.type].icon} ${n.day.title} (${fmtMin(n.day.min)})` : n.hours > 0 ? `🚴 Sortie hors plan (${fmtMin(Math.round(n.trainMin))}, Strava)` : '😴 Jour de repos'}
          {n.bigTomorrow ? ` · demain : ${n.tomorrow.title}` : ''}
        </div>
        <GymPicker n={n} p={p} date={date} onChange={() => setGymRev(gymRev + 1)} />
        <dl className="kcal-split">
          <div><dt>Métabolisme de base</dt><dd>{nf(n.bmr)} kcal</dd></div>
          <div><dt>Vie quotidienne</dt><dd>+{nf(n.base - n.bmr)} kcal</dd></div>
          <div><dt>Entraînement {n.pending ? '(prévu)' : n.trainDone ? '(Strava)' : ''}</dt><dd>+{nf(n.train - n.gymKcal)} kcal</dd></div>
          {n.gym && <div><dt>Muscu ({GYM_TYPES[n.gym.type].label.toLowerCase()}, {n.gym.min} min)</dt><dd>+{nf(n.gymKcal)} kcal</dd></div>}
          {n.adj !== 0 && <div><dt>{n.adj < 0 ? 'Déficit (objectif)' : 'Surplus (objectif)'}</dt><dd>{n.adj > 0 ? '+' : ''}{nf(n.adj)} kcal</dd></div>}
        </dl>
        <MacroBar n={n} />
        {n.bikeCarbs > 0 && <p className="tip">🍌 Dont <b>{n.bikeCarbs} g de glucides pendant la sortie</b> (ravito du plan, ~{nf(bikeKcal)} kcal). Reste {nf(mealKcal)} kcal à répartir dans les repas.</p>}
        {n.notes.map((x, i) => <p key={i} className="alert warn">{x}</p>)}
      </section>

      <MealLog key={date} n={n} slots={Object.keys(shares)} entries={entries} recent={recentEntries(log)} onAdd={logMeal} onRemove={(id) => setLog(removeEntry(date, id))} />

      <section className="card">
        <h2>💧 Eau</h2>
        <div className="kcal-big"><b>{L(n.water.total)}</b> sur la journée</div>
        <dl className="kcal-split">
          <div><dt>Base (30 ml/kg)</dt><dd>{L(n.water.base)}</dd></div>
          {n.water.onBike > 0 && <div><dt>Sur le vélo</dt><dd>{L(n.water.onBike)}</dd></div>}
          {n.water.after > 0 && <div><dt>Après la séance (compenser la sueur)</dt><dd>{L(n.water.after)}</dd></div>}
        </dl>
        <ul className="small tight">
          <li>Un grand verre (~500 ml) au réveil, puis régulièrement : vise une urine jaune clair.</li>
          {n.hours > 0 && <li>~500 ml dans les 2 h avant la sortie, puis le ravito pendant.</li>}
          {n.hours >= 1.5 && <li>Après : une pincée de sel ou une boisson iso aide à garder l'eau (sodium).</li>}
        </ul>
      </section>

      <section className="card">
        <h2>⏱️ Autour de la séance</h2>
        <ul className="small tight">
          {n.hours > 0 ? (
            <>
              {n.pending && <li><b>2–3 h avant</b> : repas riche en glucides (~{nf(1.5 * n.w)} g), peu de fibres et de gras.</li>}
              {n.bikeCarbs > 0 && <li><b>Pendant</b> : suis le ravito de la séance ({n.bikeCarbs} g). Ne coupe jamais les glucides à l'effort, même en sèche.</li>}
              <li><b>Dans l'heure après</b> : {Math.round(0.3 * n.w)} g de protéines + {nf(1 * n.w)} g de glucides.</li>
            </>
          ) : <li>Jour sans vélo : moins de glucides, protéines et légumes à chaque repas pour récupérer.</li>}
          {n.gym && <li><b>Muscu</b> : {Math.round(0.3 * n.w)} g de protéines dans les 2 h qui suivent{n.hours > 0 ? ', et la muscu de préférence après le vélo (ou au moins 6 h d\'écart)' : ''}. Protéines du jour relevées à {nf(n.ppk, 1)} g/kg.</li>}
          <li><b>Protéines</b> : {n.P} g sur la journée, soit ~{perMeal} g par repas sur 4 prises.</li>
          {n.bigTomorrow && <li><b>Ce soir</b> : dîner riche en glucides, demain c'est {n.tomorrow.title.toLowerCase()}.</li>}
        </ul>
      </section>

      <MealCalc n={n} shares={shares} carbsForMeals={Math.max(0, n.C - (n.bikeCarbs || 0))} onLog={logMeal} />

      <section className="card">
        <h2>🍳 Idées de repas</h2>
        <p className="muted small">Portions ajustées à ta cible du jour. Les quantités sont des repères, pas une pesée au gramme près.</p>
        <div className="stack">
          {Object.entries(shares).map(([slot, sh]) => {
            const m = pickMeal(slot, n, mealKcal * sh, rot[slot] || 0)
            return (
              <div key={slot} className="meal">
                <div className="meal-head">
                  <div><div className="eyebrow">{SLOTS[slot]} · ~{nf(mealKcal * sh)} kcal</div><b>{m.name}</b></div>
                  {m.count > 1 && <button className="icon-btn" title="Autre idée" onClick={() => setRot({ ...rot, [slot]: (rot[slot] || 0) + 1 })}>🔄</button>}
                </div>
                <ul className="small tight">{m.items.map((it) => <li key={it[0]}>{fmtItem(it)}</li>)}</ul>
                <div className="muted small">{m.how}</div>
                <div className="meal-mac">{nf(m.macros.kcal)} kcal · P {nf(m.macros.P)} g · G {nf(m.macros.C)} g · L {nf(m.macros.F)} g</div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="card">
        <h2>⚖️ Suivi du poids</h2>
        <div className="checkin">
          <label>Poids ce matin (à jeun)<input inputMode="decimal" value={wIn} onChange={(e) => setWIn(e.target.value)} placeholder={weights[today] ? String(weights[today]).replace('.', ',') : 'ex. 68,4'} /></label>
          <button className="btn small" onClick={logWeight}>Noter</button>
        </div>
        <div className="grid3" style={{ marginTop: 10 }}>
          <div className="kpi"><span>Moyenne 7 j</span><b>{trend.now ? nf(trend.now, 1) : '—'}</b><small>kg</small></div>
          <div className="kpi"><span>Tendance</span><b>{trend.perWeek != null ? `${trend.perWeek >= 0 ? '+' : ''}${nf(trend.perWeek, 2)}` : '—'}</b><small>kg / sem.</small></div>
          <div className="kpi"><span>Cible au {ddmm(PLAN_END)}</span><b>{proj ? nf(proj.target, 1) : '—'}</b><small>kg</small></div>
        </div>
        {trend.perWeek != null && n.goal === 'perte' && trend.perWeek < -0.01 * n.w && <p className="alert warn">Perte de plus de 1 % du poids par semaine : trop rapide, tu vas perdre de la puissance. Ajoute ~200 kcal par jour.</p>}
        {trend.perWeek != null && n.goal === 'perte' && trend.perWeek > 0.1 && <p className="tip">Pas de baisse cette semaine : retire ~150 kcal sur les jours de repos seulement, pas sur les jours de séance.</p>}
        {trend.perWeek != null && n.goal === 'muscle' && trend.perWeek > 0.5 && <p className="tip">Prise trop rapide (&gt; 0,5 kg/sem) : surtout du gras. Retire ~150 kcal par jour.</p>}
        {trend.perWeek != null && ['perf', 'maintien'].includes(n.goal) && Math.abs(trend.perWeek) > 0.4 && <p className="tip">Ton poids bouge de {nf(trend.perWeek, 1)} kg/sem alors que l'objectif est de le stabiliser : ajuste de ~150 kcal par jour.</p>}
        <p className="muted small">Pèse-toi le matin, à jeun, après être passé aux toilettes. Seule la moyenne sur 7 jours compte : le poids d'un jour varie de ±1 kg (eau, glycogène).</p>
      </section>

      <section className="card">
        <h2>🎯 Rester performant sur le vélo</h2>
        <ul className="small tight">
          {n.goal === 'perte' && <>
            <li>Rythme maximum : 0,5 kg/sem (~0,7 % du poids). Au-delà, tu perds du muscle et de la puissance.</li>
            <li>Le déficit se fait les jours de repos et de séance facile ; la veille et le jour des séances clés, on mange à sa faim.</li>
            <li>Protéines hautes ({nf(g.protein, 1)} g/kg) pour garder le muscle pendant la sèche.</li>
          </>}
          {n.goal === 'muscle' && <>
            <li>2–3 séances de muscu par semaine (jambes loin des séances clés), sinon le surplus devient du gras.</li>
            <li>Surplus limité (+250 à +400 kcal) : chaque kilo en plus se paie dans les côtes.</li>
            <li>~{perMeal} g de protéines à chaque repas + une collation protéinée le soir.</li>
          </>}
          {(n.goal === 'perf' || n.goal === 'maintien') && <>
            <li>Glucides périodisés : ~3 g/kg les jours de repos, 6–9 g/kg les jours de longue ou d'intensité.</li>
            <li>Les séances clés (tests, seuil, VO2max, longues) passent avant la balance : arrive-y bien nourri.</li>
          </>}
          <li>Toujours le ravito pendant les sorties de plus d'1 h, quel que soit l'objectif.</li>
          <li>Fatigue inhabituelle, FC au réveil qui monte, sommeil mauvais : remonte les calories, surtout les glucides.</li>
        </ul>
        {proj && proj.delta !== 0 && <p className="tip">Objectif réaliste : <b>{nf(+p.weight, 1)} → {nf(proj.target, 1)} kg</b> d'ici la fin du plan ({proj.weeks} semaines). À puissance égale, chaque kilo en moins fait ~1,5 % de W/kg en plus.</p>}
        <p className="muted small">Estimations indicatives (±10 %), pas un avis médical. Si tu as des antécédents de troubles alimentaires, fais-toi accompagner par un diététicien.</p>
      </section>
    </div>
  )
}
