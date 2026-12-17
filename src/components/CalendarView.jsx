import { useMemo, useState } from 'react'
import { SPORTS, SPORT_IDS, PHASES, WD_SHORT, fmtMin } from '../data/sports'
import { addDays, mondayOf, monthLabel, dayLabel, fmtKm, todayISO } from '../lib/stats'
import { STATUS } from './SessionSheet'
import SportIcon, { SportLabel } from './SportIcon'

const nf = (v, d = 0) => (+v || 0).toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })
const firstOfMonth = (iso) => iso.slice(0, 8) + '01'
const addMonths = (iso, n) => { const d = new Date(firstOfMonth(iso) + 'T12:00:00'); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10) }

export function SessionRow({ s, onOpen, showDay }) {
  const sp = SPORTS[s.sport]
  const st = STATUS[s.status]
  return (
    <button className={'srow st-' + s.status} style={{ '--c': sp.color }} onClick={() => onOpen(s)}>
      <span className="srow-icon"><SportIcon sport={s.sport} size={20} /></span>
      <span className="srow-main">
        {showDay && <span className="srow-day">{dayLabel(s.date)}</span>}
        <b>{s.title}</b>
        <span className="srow-meta">{fmtMin(s.min)}{s.km ? ` · ${fmtKm(s.km, s.sport === 'run' ? 1 : 0)} km` : ''}{s.m ? ` · ${nf(s.m)} m` : ''}{s.carbs ? ` · ${s.carbs} g glucides` : ''}</span>
      </span>
      <span className={'srow-st ' + st[1]}>{s.status === 'done' ? '✓' : s.status === 'missed' ? '✕' : s.status === 'partial' ? '◐' : '›'}</span>
    </button>
  )
}

export function WeekSummary({ w, compact }) {
  const sports = SPORT_IDS.filter((sp) => w.by[sp].n)
  const total = w.sessions.length
  return (
    <div className="wsum">
      <div className="wsum-top">
        <div><span className="muted small">Volume</span><b>{fmtMin(w.totalMin)}</b></div>
        <div><span className="muted small">Distance</span><b>{nf(w.totalKm + (w.by.swim.m || 0) / 1000)} km</b></div>
        <div><span className="muted small">Séances</span><b>{w.doneCount}/{total}</b></div>
      </div>
      {!compact && (
        <div className="wsum-sports">
          {sports.map((sp) => {
            const b = w.by[sp], d = w.done[sp]
            const dist = sp === 'swim' ? `${nf(b.m)} m` : sp === 'gym' ? fmtMin(b.min) : `${nf(b.km)} km`
            const pct = sp === 'gym' || sp === 'swim' ? (b.n ? d.n / b.n : 0) : b.km ? Math.min(1, d.km / b.km) : 0
            return (
              <div key={sp} className="wsum-sport" style={{ '--c': SPORTS[sp].color }}>
                <span className="wsum-name"><SportLabel sport={sp} label={SPORTS[sp].short || SPORTS[sp].label} color={SPORTS[sp].color} /></span>
                <span className="wsum-n">{b.n} séance{b.n > 1 ? 's' : ''}</span>
                <b>{dist}</b>
                <div className="wsum-bar"><i style={{ width: `${pct * 100}%` }} /></div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function CalendarView({ stats, plan, onOpen }) {
  const today = todayISO()
  const initial = today < plan.start ? plan.start : today > plan.end ? plan.end : today
  const [month, setMonth] = useState(firstOfMonth(initial))
  const [sel, setSel] = useState(initial)

  const byDate = useMemo(() => {
    const m = {}
    stats.sessions.forEach((s) => (m[s.date] ||= []).push(s))
    return m
  }, [stats.sessions])
  const extraDates = useMemo(() => new Set(stats.extras.map((a) => a.start_local.slice(0, 10))), [stats.extras])

  const gridStart = mondayOf(month)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  const rows = cells[35].slice(0, 7) === month.slice(0, 7) ? 6 : 5
  const selWeek = mondayOf(sel)
  const week = stats.weeks.find((w) => w.start === selWeek)

  const tap = (d) => {
    setSel(d)
    const list = byDate[d] || []
    if (list.length) onOpen(list[0], list)
  }
  const moveWeek = (n) => {
    const d = addDays(sel, n * 7)
    setSel(d)
    if (d.slice(0, 7) !== month.slice(0, 7)) setMonth(firstOfMonth(d))
  }

  return (
    <div className="stack">
      <section className="card cal">
        <div className="cal-head">
          <button className="icon-btn" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mois précédent">‹</button>
          <b>{monthLabel(month)}</b>
          <button className="icon-btn" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mois suivant">›</button>
        </div>
        <div className="cal-grid">
          {WD_SHORT.map((l, i) => <span key={i} className="cal-wd">{l}</span>)}
          {cells.slice(0, rows * 7).map((d) => {
            const list = byDate[d] || []
            const inMonth = d.slice(0, 7) === month.slice(0, 7)
            const inPlan = d >= plan.start && d <= plan.end
            const cls = ['cal-day', inMonth ? '' : 'out', inPlan ? '' : 'noplan', d === today ? 'today' : '', d === sel ? 'sel' : '', mondayOf(d) === selWeek ? 'wk' : ''].join(' ')
            return (
              <button key={d} className={cls} onClick={() => tap(d)}>
                <span className="cal-n">{+d.slice(8)}</span>
                <span className="cal-ics">
                  {list.map((s) => <i key={s.id} className={'ci st-' + s.status} style={{ '--c': SPORTS[s.sport].color }} title={`${SPORTS[s.sport].label} · ${s.title}`}><SportIcon sport={s.sport} size={list.length > 2 ? 11 : 13} /></i>)}
                  {!list.length && extraDates.has(d) && <i className="cd extra" />}
                </span>
              </button>
            )
          })}
        </div>
        <div className="cal-legend">
          <div className="cal-legend-sp">
            {SPORT_IDS.filter((sp) => plan.sessions.some((s) => s.sport === sp)).map((sp) => <span key={sp}><i className="ci st-done" style={{ '--c': SPORTS[sp].color }}><SportIcon sport={sp} size={11} /></i>{SPORTS[sp].short || SPORTS[sp].label}</span>)}
          </div>
          <div className="cal-legend-st">
            <span><i className="ci st-done" style={{ '--c': 'var(--muted)' }} />Fait</span>
            <span><i className="ci st-upcoming" style={{ '--c': 'var(--muted)' }} />À venir</span>
            <span><i className="ci st-missed" style={{ '--c': 'var(--muted)' }} />Manqué</span>
          </div>
        </div>
      </section>

      {week ? (
        <section className="card">
          <div className="week-head">
            <button className="icon-btn" onClick={() => moveWeek(-1)} aria-label="Semaine précédente">‹</button>
            <div className="center">
              <div className="eyebrow">Semaine {week.n} / {plan.weeks.length}</div>
              <b className="phase-tag" style={{ '--c': PHASES[week.phase]?.color }}>{week.phase}</b>
            </div>
            <button className="icon-btn" onClick={() => moveWeek(1)} aria-label="Semaine suivante">›</button>
          </div>
          <WeekSummary w={week} />
          <div className="slist">
            {week.sessions.map((s) => <SessionRow key={s.id} s={s} showDay onOpen={(x) => onOpen(x, byDate[x.date])} />)}
          </div>
        </section>
      ) : (
        <section className="card empty"><p className="muted">Pas de séance prévue cette semaine-là.</p>
          <div className="btn-row" style={{ justifyContent: 'center' }}><button className="btn ghost small" onClick={() => moveWeek(-1)}>‹ Semaine d'avant</button><button className="btn ghost small" onClick={() => moveWeek(1)}>Semaine d'après ›</button></div>
        </section>
      )}
    </div>
  )
}
