import { useState } from 'react'
import { KIND, SESSIONS, PHASE_COLORS, fmtMin } from '../data/plan'
import { dayLabel, ddmm, fmtKm, km, fmtDur, fmtH } from '../lib/stats'
import { ZoneBar } from './Charts'

export const STATUS = {
  done: ['✅', 'Fait'],
  partial: ['🟡', 'Partiel'],
  missed: ['⭕', 'Manqué'],
  today: ['📍', "Aujourd'hui"],
  upcoming: ['', ''],
  rest: ['', ''],
  extra: ['➕', 'Bonus']
}

export function DayDetail({ day, open: forceOpen }) {
  const [open, setOpen] = useState(false)
  const show = forceOpen || open
  const meta = KIND[day.type]
  const keys = (day.keys || []).filter((k) => SESSIONS[k])
  return (
    <div className="day-detail">
      <div className="day-title">
        <span className="tag" style={{ background: meta.color }}>{meta.icon} {meta.label}</span>
        {meta.hard && <span className="tag q">Séance dure</span>}
      </div>
      <h3>{day.title}</h3>
      {day.type !== 'rest' && (
        <div className="facts">
          <div><span>Durée</span><b>{fmtMin(day.min)}</b></div>
          <div><span>Cible FC</span><b>{day.target}</b></div>
          {day.type !== 'run' && <div className="wide"><span>Glucides</span><b>{day.carbs}</b></div>}
        </div>
      )}
      {keys.length > 0 && !forceOpen && (
        <button className="link" onClick={() => setOpen(!open)}>{open ? 'Masquer le détail' : 'Voir le détail de la séance'}</button>
      )}
      {show && keys.map((k) => (
        <div className="session" key={k}>
          <h4>{SESSIONS[k].title}</h4>
          <dl>{SESSIONS[k].items.map(([t, d]) => (<div key={t}><dt>{t}</dt><dd>{d}</dd></div>))}</dl>
        </div>
      ))}
    </div>
  )
}

export function DayRow({ d, selected, onToggle, onOpenActivity }) {
  const meta = KIND[d.type]
  const [icon, label] = STATUS[d.status]
  const list = d.type === 'run' ? d.act.runs : d.act.rides
  return (
    <div className={`day ${d.status} ${selected ? 'sel' : ''}`} style={{ '--type': meta.color }}>
      <button className="day-row" onClick={onToggle} aria-expanded={selected}>
        <span className="day-date">{dayLabel(d.date)}</span>
        <span className="day-name">{meta.icon} {d.title}</span>
        <span className="day-km">
          {d.min ? <><b>{d.actualMin ? fmtMin(d.actualMin) : '–'}</b> / {fmtMin(d.min)}</> : ''}
          {icon && <span title={label}> {icon}</span>}
        </span>
      </button>
      {d.min > 0 && <div className="day-progress"><i style={{ width: `${Math.min(100, (d.actualMin / d.min) * 100)}%` }} /></div>}
      {selected && (
        <div className="day-body">
          <DayDetail day={d} />
          {list.map((a) => (
            <button key={a.id} className="ride-chip" onClick={() => onOpenActivity(a)}>
              {d.type === 'run' ? '🏃' : '🚴'} {a.name} · {fmtKm(km(a.distance))} km · {fmtDur(a.moving_time)}{a.avg_hr ? ` · ${Math.round(a.avg_hr)} bpm` : ''}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function PlanView({ stats, onOpenActivity, zoneLabels }) {
  const [week, setWeek] = useState(stats.curWeek?.n || 1)
  const [sel, setSel] = useState(stats.today)
  const w = stats.weeks[week - 1]
  const blocks = [[1, 'Bloc 1 · base et tempo'], [2, 'Bloc 2 · seuil'], [3, 'Bloc 3 · VO2max et affûtage']]

  return (
    <div className="stack">
      <div className="week-picker">
        {blocks.map(([b, l]) => (
          <div key={b} className="block-group">
            <span className="block-label">{l}</span>
            <div className="week-chips">
              {stats.weeks.filter((x) => x.block === b).map((x) => (
                <button key={x.n} className={'wchip ' + (x.n === week ? 'on ' : '') + (x.current ? 'cur' : '')} style={{ '--ph': PHASE_COLORS[x.phase] }} onClick={() => setWeek(x.n)}>
                  S{x.n}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <section className="card" style={{ borderTop: `4px solid ${PHASE_COLORS[w.phase]}` }}>
        <div className="week-head">
          <div>
            <div className="eyebrow">S{w.n} · {ddmm(w.start)} → {ddmm(w.end)} · {w.phase}</div>
            <h2>{w.goal}</h2>
          </div>
        </div>
        <div className="facts">
          <div><span>Heures vélo</span><b>{fmtH(w.hoursDone)} / {fmtH(w.plannedMin / 60)}</b></div>
          <div><span>Distance</span><b>{fmtKm(w.kmDone, 0)} / ~{w.km} km</b></div>
          <div><span>Séances faites</span><b>{w.done} / {w.sessions}</b></div>
          <div><span>D+</span><b>{Math.round(w.elev)} m</b></div>
        </div>
        <div className="bigbar"><i style={{ width: `${Math.min(100, (w.hoursDone * 60 / w.plannedMin) * 100)}%`, background: PHASE_COLORS[w.phase] }} /></div>
        {w.zones.total > 0 && <><h4 style={{ marginTop: 12 }}>Répartition FC de la semaine</h4><ZoneBar z={w.zones} labels={zoneLabels} /></>}
      </section>

      <div className="days">
        {w.days.map((d) => (
          <DayRow key={d.date} d={d} selected={sel === d.date} onToggle={() => setSel(sel === d.date ? null : d.date)} onOpenActivity={onOpenActivity} />
        ))}
      </div>
      <p className="muted small center">Les jours sont indicatifs : échange-les dans la semaine si besoin, en gardant au moins un jour entre la séance dure et la longue.</p>
    </div>
  )
}
