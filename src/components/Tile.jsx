// Tuile chiffre + barre de progression (même forme que le récap de la semaine)
export default function Tile({ label, value, unit, sub, pct, c }) {
  return (
    <div className="tile" style={{ '--c': c }}>
      <span>{label}</span>
      <b>{value}{unit && <small>{unit}</small>}</b>
      {sub && <small>{sub}</small>}
      {pct != null && <div className="tile-bar"><i style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} /></div>}
    </div>
  )
}
