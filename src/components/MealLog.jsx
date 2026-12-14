import { useMemo, useState } from 'react'
import { SLOTS } from '../data/meals'
import { searchFoods, defaultGrams, macrosFor, qtyLabel } from '../lib/portion'
import { totals } from '../lib/journal'

const nf = (v, d = 0) => v.toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })

export function guessSlot(slots) {
  const h = new Date().getHours()
  const g = h < 10 ? 'pdj' : h < 15 ? 'dej' : h < 18 ? 'col' : h < 22 ? 'din' : 'soir'
  return slots.includes(g) ? g : slots.includes('din') && g === 'soir' ? 'din' : 'dej'
}

const shortName = (f) => f.name.replace(/ \(.*\)/, '')
const macroLine = (m) => `${nf(m.kcal)} kcal · P ${nf(m.P)} g · G ${nf(m.C)} g · L ${nf(m.F)} g`

// Choix rapides de quantité : à la pièce ou en portions
function quickQty(food) {
  if (food.unit) return (food.whole ? [1, 2, 3, 4] : [0.5, 1, 1.5, 2]).map((k) => [k * food.unit[1], `${String(k).replace('.', ',')} ${food.unit[0]}${k > 1 && !/[sx]$/.test(food.unit[0]) ? 's' : ''}`])
  const d = defaultGrams(food)
  if (food.cat === 'd') return [0.5, 1, 1.5, 2].map((k) => [Math.round(d * k), `${String(k).replace('.', ',')} portion${k > 1 ? 's' : ''}`])
  return [...new Set([Math.round(d / 2 / 5) * 5, d, Math.round(d * 1.5 / 5) * 5])].filter((g) => g > 0).map((g) => [g, `${g} ${food.ml || food.id === 'lait' ? 'ml' : 'g'}`])
}

function Picker({ food, onAdd, onCancel }) {
  const [g, setG] = useState(defaultGrams(food))
  const m = macrosFor(food, +g || 0)
  const u = food.ml || food.id === 'lait' ? 'ml' : 'g'
  return (
    <div className="log-pick">
      <div className="log-pick-head"><b>{food.name}</b><button className="link small" onClick={onCancel}>Annuler</button></div>
      <div className="muted small">Pour 100 {u} : {macroLine(macrosFor(food, 100))}</div>
      <div className="filters">
        {quickQty(food).map(([v, l]) => <button key={l} className={'chip ' + (+g === v ? 'on' : '')} onClick={() => setG(v)}>{l}</button>)}
      </div>
      <label className="row small">Quantité ({u})<input style={{ width: 100 }} inputMode="numeric" value={g} onChange={(e) => setG(e.target.value.replace(/[^\d]/g, ''))} /></label>
      <div className="meal-mac">{macroLine(m)}</div>
      <button className="btn" disabled={!(+g > 0)} onClick={() => onAdd({ name: shortName(food), foodId: food.id, g: +g, u, detail: qtyLabel({ food, g: +g }), ...m })}>Ajouter au journal</button>
    </div>
  )
}

export default function MealLog({ n, slots, entries, recent, onAdd, onRemove }) {
  const [slot, setSlot] = useState(() => guessSlot(slots))
  const [q, setQ] = useState('')
  const [pick, setPick] = useState(null)
  const results = useMemo(() => searchFoods(q, 8), [q])
  const eaten = totals(entries)
  const left = n.kcal - eaten.kcal
  const cur = slots.includes(slot) ? slot : slots[0]

  const add = (e) => { onAdd({ ...e, slot: cur }); setPick(null); setQ('') }
  const ravitoDone = entries.some((e) => e.foodId === 'ravito')
  const bars = [['Calories', eaten.kcal, n.kcal, ' kcal'], ['Protéines', eaten.P, n.P, ' g'], ['Glucides', eaten.C, n.C, ' g'], ['Lipides', eaten.F, n.F, ' g']]

  return (
    <section className="card">
      <h2>📒 Ce que j'ai mangé</h2>
      <div className="grid3">
        <div className="kpi"><span>Objectif</span><b>{nf(n.kcal)}</b><small>kcal</small></div>
        <div className="kpi"><span>Mangé</span><b>{nf(eaten.kcal)}</b><small>kcal</small></div>
        <div className={'kpi ' + (left >= 0 ? 'pos' : 'neg')}><span>{left >= 0 ? 'Reste' : 'Dépassé de'}</span><b>{nf(Math.abs(left))}</b><small>kcal</small></div>
      </div>
      <div className="log-bars">
        {bars.map(([l, v, t, u]) => (
          <div key={l}>
            <div className="log-bar-label"><span>{l}</span><span><b>{nf(v)}</b> / {nf(t)}{u}</span></div>
            <div className="log-bar"><i className={v > t * 1.1 ? 'over' : ''} style={{ width: `${Math.min(100, t ? (v / t) * 100 : 0)}%` }} /></div>
          </div>
        ))}
      </div>

      <div className="filters" style={{ marginTop: 12 }}>
        {slots.map((k) => <button key={k} className={'chip ' + (cur === k ? 'on' : '')} onClick={() => setSlot(k)}>{SLOTS[k]}</button>)}
      </div>
      {pick ? <Picker food={pick} onAdd={add} onCancel={() => setPick(null)} /> : (
        <>
          <input style={{ marginTop: 8 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cherche un plat ou un aliment (ex. lasagne)" />
          {q.trim().length >= 2 && (
            results.length ? (
              <ul className="log-results">
                {results.map(({ food }) => {
                  const d = defaultGrams(food)
                  return (
                    <li key={food.id}>
                      <button onClick={() => setPick(food)}>
                        <b>{food.name}</b>
                        <span className="muted small">{food.cat === 'd' || food.unit ? qtyLabel({ food, g: d }) : `${d} ${food.ml || food.id === 'lait' ? 'ml' : 'g'}`} · {macroLine(macrosFor(food, d))}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : <p className="muted small">Rien trouvé pour « {q} ». Essaie un autre mot (ex. « pâtes », « poulet », « pizza »).</p>
          )}
          {!q && recent.length > 0 && (
            <div className="filters" style={{ marginTop: 8 }}>
              <span className="muted small">Récents :</span>
              {recent.map((e) => <button key={e.id} className="chip" title={macroLine(e)} onClick={() => add({ name: e.name, foodId: e.foodId, g: e.g, u: e.u, detail: e.detail, kcal: e.kcal, P: e.P, C: e.C, F: e.F })}>+ {e.name}{e.g ? ` (${e.g} ${e.u || 'g'})` : ''}</button>)}
            </div>
          )}
          {n.bikeCarbs > 0 && !ravitoDone && (
            <button className="btn ghost small" style={{ marginTop: 8 }} onClick={() => add({ name: 'Ravito de la sortie', foodId: 'ravito', detail: `${n.bikeCarbs} g de glucides`, kcal: n.bikeCarbs * 4, P: 0, C: n.bikeCarbs, F: 0 })}>🍌 + Ravito de la sortie ({n.bikeCarbs} g de glucides)</button>
          )}
        </>
      )}

      {entries.length > 0 ? (
        <div className="log-list">
          {slots.concat(Object.keys(SLOTS).filter((k) => !slots.includes(k))).map((k) => {
            const es = entries.filter((e) => (slots.includes(e.slot) ? e.slot : 'din') === k)
            if (!es.length) return null
            const t = totals(es)
            return (
              <div key={k}>
                <div className="eyebrow log-slot"><span>{SLOTS[k]}</span><span>{nf(t.kcal)} kcal</span></div>
                {es.map((e) => (
                  <div key={e.id} className="log-entry">
                    <div><b>{e.name}</b>{e.detail && <div className="muted small">{e.detail}</div>}<div className="muted small">P {nf(e.P)} · G {nf(e.C)} · L {nf(e.F)} g</div></div>
                    <span className="small">{nf(e.kcal)} kcal</span>
                    <button className="x" onClick={() => onRemove(e.id)} aria-label="Supprimer">×</button>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      ) : <p className="muted small">Rien d'enregistré pour ce jour. Cherche un plat ci-dessus, ou utilise le calculateur puis « J'ai mangé ça ».</p>}
      <p className="muted small">Valeurs moyennes (recettes courantes) : un repère à ±15 %, pas une pesée exacte.</p>
    </section>
  )
}
