import { useState } from 'react'
import { GUIDE, SESSIONS, CARB_TABLE, ZONE_COLORS } from '../data/plan'

export default function Guide({ zones, fcs }) {
  const [open, setOpen] = useState('principes')
  const sections = [
    ...GUIDE.slice(0, 2),
    { id: 'seances', title: 'Structure des séances', icon: '🧱', sessions: ['z2', 'tempo', 'seuil', 'vo2', 'sprints', 'velo', 'force'] },
    ...GUIDE.slice(2)
  ]
  return (
    <div className="stack">
      <section className="card">
        <h2>Zones FC</h2>
        <p className="muted small">Basées sur la FC au seuil (FCS) : {fcs} bpm. Modifiable dans Réglages ou après un test.</p>
        <table className="ztable">
          <tbody>{zones.map((z, i) => (
            <tr key={z.id}>
              <td><i className="zdot" style={{ background: ZONE_COLORS[i] }} />{z.name}</td>
              <td><b>{i === 0 ? `< ${z.bpmHi}` : i === 4 ? `≥ ${z.bpmLo}` : `${z.bpmLo}–${z.bpmHi - 1}`}</b></td>
              <td className="muted small">RPE {z.rpe}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="tip"><b>Décalage de la FC</b> : elle met 2–3 min à se stabiliser. Les premières minutes de chaque répétition se pilotent à la sensation (RPE). Sur 3–4 min (VO2max), on pilote uniquement à la sensation, la FC sert de contrôle après coup.</p>
      </section>

      <section className="card">
        <h2>Glucides par sortie</h2>
        <div className="table-wrap">
          <table className="ztable">
            <thead><tr><th>Durée</th><th>g/h</th><th>Total</th><th>Exemple</th></tr></thead>
            <tbody>{CARB_TABLE.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={i === 3 ? 'muted small' : ''}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p className="muted small">Repères du plan (iso 500 ml ≈ 30 g · gel ≈ 25 g · barre ≈ 30 g). Le ravito de chaque séance est recalculé avec tes produits : iso jusqu'à 90 g par bidon de 550 ml, gels 30/45 g, barres 20 g, une prise toutes les 45 min.</p>
      </section>

      {sections.map((g) => (
        <section key={g.id} className="card acc">
          <button className="acc-head" onClick={() => setOpen(open === g.id ? null : g.id)} aria-expanded={open === g.id}>
            <span>{g.icon} {g.title}</span><span>{open === g.id ? '−' : '+'}</span>
          </button>
          {open === g.id && g.items && <dl className="dl">{g.items.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>}
          {open === g.id && g.sessions && (
            <div className="dl">{g.sessions.map((k) => (
              <div key={k} className="session"><h4>{SESSIONS[k].title}</h4><dl>{SESSIONS[k].items.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></div>
            ))}</div>
          )}
        </section>
      ))}
    </div>
  )
}
