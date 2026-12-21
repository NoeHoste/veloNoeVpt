import { useState } from 'react'
import { fuelFor, fmtClock, itemsLabel, HEAT, getHeat, setHeat, getTemp, isManualHeat, clearHeat, fetchForecast } from '../lib/fueling'

// Météo prévue : change l'eau et le sodium de la séance (gardée par date)
function HeatPick({ date, setup, onChange }) {
  const cur = getHeat(date), temp = getTemp(date), manual = isManualHeat(date)
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const days = Math.round((new Date(date + 'T12:00:00') - new Date()) / 864e5)
  const local = async () => {
    setBusy(true); setErr('')
    try { const r = await fetchForecast(setup?.time); if (!r[date]) setErr('Pas encore de prévision pour ce jour (16 jours max).'); clearHeat(date); onChange() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div className="fuel-row">
      <span className="fuel-label">Météo prévue{temp && !manual ? ` · ${temp}\u00a0°C ressentis` : ''}</span>
      <div className="chip-row">{Object.entries(HEAT).map(([k, h]) => <button key={k} className={'chip' + (cur === k ? ' on' : '')} onClick={() => { setHeat(date, k); onChange() }}>{h.label} <small>{h.hint}</small></button>)}</div>
      {days >= -1 && days <= 15 && <button className="link small" disabled={busy} onClick={local}>{busy ? 'Recherche…' : temp && !manual ? 'Mettre à jour la météo de chez moi' : 'Météo de chez moi'}</button>}
      {err && <p className="foot-note">{err}</p>}
    </div>
  )
}

// Bloc « Ravito » d'une séance, calculé avec les produits de l'utilisateur
export default function Fuel({ session, setup, onEdit }) {
  const [, bump] = useState(0)
  const refresh = () => bump((x) => x + 1)
  const f = fuelFor(session, setup)
  if (!f) return null
  if (!f.target) {
    return (
      <div className="fuel">
        <div className="fuel-head"><h4>Ravito</h4><span className="fuel-total">0 g</span></div>
        <p className="muted small">Séance courte : {f.bottles.length || f.sport === 'bike' ? "de l'eau suffit" : 'pas besoin de boire ni de manger'}. Mange normalement 2–3 h avant.</p>
        {session.min >= 45 && <HeatPick date={session.date} setup={setup} onChange={refresh} />}
      </div>
    )
  }
  const r = f.refill
  const pack = Object.entries(f.pack)
  return (
    <div className="fuel">
      <div className="fuel-head">
        <h4>Ravito</h4>
        <span className="fuel-total">{f.total} g{f.perHour ? ` · ${f.perHour} g/h` : ''}</span>
      </div>
      {f.noProducts ? (
        <p className="small">Vise <b>{f.target} g de glucides</b> pendant la séance. <button className="link" onClick={onEdit}>Indique tes produits</button> pour avoir le détail.</p>
      ) : (
        <>
          {(f.bottles.length > 0 || r) && (
            <div className="fuel-row">
              <span className="fuel-label">{f.sport === 'bike' ? 'Bidons' : 'Flasques'}</span>
              <div className="bottles">
                {f.bottles.map((b, i) => <span key={i} className={'bottle ' + b.content}>{b.ml} ml {b.content === 'iso' ? `· ${b.g} g d'iso` : "d'eau"}</span>)}
                {r && r.isoCount > 0 && <span className="bottle refill">+ {r.isoCount} × {r.ml} ml à remplir en route avec {r.g} g d'iso</span>}
                {r && r.count > r.isoCount && <span className="bottle refill">+ {r.count - r.isoCount} × {r.ml} ml d'eau à remplir en route</span>}
              </div>
            </div>
          )}
          {pack.length > 0 && (
            <div className="fuel-row">
              <span className="fuel-label">À emporter</span>
              <div className="bottles">{pack.map(([n, k]) => <span key={n} className="bottle">{k} × {n}</span>)}</div>
            </div>
          )}
          {f.intakes.length > 0 ? (
            <ol className="timeline">
              {f.intakes.map((x, i) => (
                <li key={i}>
                  <span className="tl-time">{fmtClock(x.t)}</span>
                  <span>{itemsLabel(x.items)} <span className="muted">({x.items.reduce((s, it) => s + it.g, 0)} g)</span>{x.note && <em> — {x.note}</em>}</span>
                </li>
              ))}
            </ol>
          ) : <p className="muted small">L'iso suffit : pas besoin de manger pendant la séance.</p>}
          {f.na && (
            <div className="fuel-row">
              <span className="fuel-label">Sodium</span>
              <div className="small">
                ~{f.na.target}{'\u00a0'}mg à prendre ({f.naRate}{'\u00a0'}mg/h){f.na.fromIso >= f.na.target ? <> : ton iso en apporte assez (~{f.na.fromIso}{'\u00a0'}mg).</> : f.na.fromIso > 0 ? <>, dont ~{f.na.fromIso}{'\u00a0'}mg dans l'iso.</> : '.'}
                {f.na.tabs > 0 && <> {f.na.tabs} pastille{f.na.tabs > 1 ? 's' : ''} d'électrolytes dans {f.na.tabs > 1 ? 'les bidons' : 'un bidon'} d'eau.</>}
                {f.na.caps > 0 && <> {f.na.caps} gélule{f.na.caps > 1 ? 's' : ''} de sel, une toutes les ~{f.na.capEvery}{'\u00a0'}min.</>}
                {f.na.missing && <> Ton ravito n'en apporte pas assez : <button className="link" onClick={onEdit}>ajoute des pastilles ou des gélules de sel</button>.</>}
              </div>
            </div>
          )}
          {f.short && <p className="muted small">Il manque ~{f.target - f.total} g par rapport à l'objectif ({f.target} g) : ajoute un produit ou un bidon d'iso.</p>}
        </>
      )}
      <HeatPick date={session.date} setup={setup} onChange={refresh} />
      <p className="muted small">Boire ~{f.rate} ml/h{f.sweat ? ' (d\'après ton test de sudation)' : ''}, soit <b>~{f.sip}{'\u00a0'}ml toutes les 15{'\u00a0'}min</b>. Commence à manger tôt, avant d'avoir faim.</p>
    </div>
  )
}
