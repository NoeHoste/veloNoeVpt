import { fuelPlan, fmtClock, itemsLabel, packLabel } from '../lib/fuel'

// Bloc « Ravito » affiché dans chaque séance vélo
export default function Fuel({ day }) {
  const f = fuelPlan(day)
  if (!f) return null
  const pack = packLabel(f.pack)
  const r = f.refill
  return (
    <div className="fuel">
      <div className="fuel-head">
        <h4>🍌 Ravito</h4>
        <span className="fuel-total">{f.total} g{f.perHour ? ` · ${f.perHour} g/h` : ''}</span>
      </div>

      <div className="fuel-row">
        <span className="fuel-label">Bidons</span>
        <div className="bottles">
          {f.bottles.map((b, i) => (
            <span key={i} className={'bottle ' + b.content}>{b.ml} ml {b.content === 'iso' ? `· ${b.g} g d'iso` : "d'eau"}</span>
          ))}
          {r && r.isoCount > 0 && (
            <span className="bottle refill">+ {r.isoCount} bidon{r.isoCount > 1 ? 's' : ''} à remplir à la pause avec un sachet de {r.g} g d'iso</span>
          )}
          {r && r.count > r.isoCount && (
            <span className="bottle refill">+ {r.count - r.isoCount} bidon{r.count - r.isoCount > 1 ? 's' : ''} d'eau à remplir à la pause</span>
          )}
        </div>
      </div>

      {pack && (
        <div className="fuel-row">
          <span className="fuel-label">Dans les poches</span>
          <b>{pack}</b>
        </div>
      )}

      {f.intakes.length > 0 ? (
        <ol className="timeline">
          {f.intakes.map((x) => (
            <li key={x.t}>
              <span className="tl-time">{fmtClock(x.t)}</span>
              <span>{itemsLabel(x.items)} <span className="muted">({x.items.reduce((s, i) => s + i.g, 0)} g)</span>{x.note && <em> — {x.note}</em>}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted small">{f.total ? "L'iso suffit : pas besoin de manger pendant la séance." : "Séance courte et facile : de l'eau suffit."}</p>
      )}

      <p className="muted small">
        💧 {f.indoor ? 'En salle on transpire beaucoup' : 'Au froid on a moins soif'} : vise ~{f.rate} ml/h, soit <b>~{f.sip} ml toutes les 12 min</b> (3–4 bonnes gorgées, pas une seule).
        {f.dose >= 70 && " Iso très concentré : bois-le régulièrement, et l'eau en complément."}
        {f.intakes.length > 0 && ' Garde les gels dans une poche intérieure (ils durcissent au froid).'}
      </p>
    </div>
  )
}
