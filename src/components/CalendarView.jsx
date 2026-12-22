import { useMemo, useState } from 'react'
import Ico from './Icons'
import { SPORTS, SPORT_IDS, PHASES, WD_SHORT, fmtMin, nb } from '../data/sports'
import { addDays, mondayOf, monthLabel, dayLabel, fmtKm, todayISO, sportOf } from '../lib/stats'
import { STATUS } from './SessionSheet'
import SportIcon, { SportLabel } from './SportIcon'
import { DayPicker } from './Onboarding'
import { availOf } from '../lib/setup'
import { generatePlan } from '../lib/planGen'
import { mergeRange } from '../lib/planStore'

// Dispos d'une semaine précise : régénère seulement ce qui reste de cette semaine
function WeekAvail({ week, setup, plan, onSetup, onPlan }) {
  const today = todayISO()
  const own = setup.availWeeks?.[week.start]
  const [open, setOpen] = useState(false)
  const [days, setDays] = useState(own || availOf(setup))
  if (week.end < today) return null
  const apply = (v) => {
    const aw = { ...(setup.availWeeks || {}) }
    if (v) aw[week.start] = v; else delete aw[week.start]
    const next = { ...setup, availWeeks: aw }
    onSetup(next)
    const from = week.start > today ? week.start : today
    onPlan(mergeRange(plan, generatePlan(next, today, plan), from, week.end))
    setOpen(false)
  }
  if (!open) return <button className="link small week-avail" onClick={() => { setDays(own || availOf(setup)); setOpen(true) }}><Ico n="calendar" size={14} />{own ? 'Dispos changées cette semaine · modifier' : 'Mes dispos cette semaine'}</button>
  return (
    <div className="week-avail-box">
      <b className="small">Jours où tu peux t'entraîner cette semaine</b>
      <DayPicker value={days} onChange={setDays} />
      <p className="foot-note">Les séances restantes de la semaine sont réparties sur ces jours. Le volume reste le même ; les séances que tu as modifiées ou créées ne bougent pas.</p>
      <div className="btn-row">
        <button className="btn small" disabled={!days.length} onClick={() => apply(days)}>Appliquer</button>
        {own && <button className="btn ghost small" onClick={() => apply(null)}>Revenir à d'habitude</button>}
        <button className="btn ghost small" onClick={() => setOpen(false)}>Annuler</button>
      </div>
    </div>
  )
}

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
        <b>{nb(s.title)}</b>
        <span className="srow-meta">{s.brick ? 'Enchaînement · ' : ''}{fmtMin(s.min)}{s.km ? ` · ${fmtKm(s.km, s.sport === 'run' ? 1 : 0)} km` : ''}{s.m ? ` · ${nf(s.m)} m` : ''}{s.carbs ? ` · ${s.carbs} g glucides` : ''}</span>
      </span>
      <span className={'srow-st ' + st[1]}>{s.status === 'done' ? '✓' : s.status === 'missed' ? '✕' : s.status === 'partial' ? '◐' : '›'}</span>
    </button>
  )
}

// onPick : lignes de sport cliquables (filtre des séances de la semaine), pick = sport choisi
export function WeekSummary({ w, compact, pick, onPick }) {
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
            const Tag = onPick ? 'button' : 'div'
            return (
              <Tag key={sp} className={'wsum-sport' + (pick === sp ? ' on' : pick ? ' dim' : '')} {...(onPick ? { type: 'button', 'aria-pressed': pick === sp, onClick: () => onPick(pick === sp ? null : sp) } : {})} style={{ '--c': SPORTS[sp].color }}>
                <span className="wsum-name"><SportLabel sport={sp} label={SPORTS[sp].short || SPORTS[sp].label} color={SPORTS[sp].color} /></span>
                <span className="wsum-n">{b.n} séance{b.n > 1 ? 's' : ''}</span>
                <b>{dist}</b>
                <span className="wsum-bar"><i style={{ width: `${pct * 100}%` }} /></span>
              </Tag>
            )
          })}
        </div>
      )}
    </div>
  )
}

// Activité faite hors plan, dans la liste de la semaine
function ExtraRow({ a, onOpen }) {
  const sp = sportOf(a)
  return (
    <button className="srow" style={{ '--c': SPORTS[sp]?.color || 'var(--muted)' }} onClick={() => onOpen?.(a)}>
      <span className="srow-icon"><SportIcon sport={sp} size={20} /></span>
      <span className="srow-main"><span className="srow-day">{dayLabel(a.start_local.slice(0, 10))} · hors plan</span><b>{a.name}</b><span className="srow-meta">{fmtMin(Math.round((a.moving_time || a.elapsed_time || 0) / 60))}{a.distance > 500 ? ` · ${fmtKm(a.distance / 1000)}\u00a0km` : ''}</span></span>
      <span className="srow-st ok">✓</span>
    </button>
  )
}

export default function CalendarView({ stats, plan, onOpen, onCreate, onOpenActivity, setup, onSetup, onPlan }) {
  const today = todayISO()
  const initial = today < plan.start ? plan.start : today > plan.end ? plan.end : today
  const [month, setMonth] = useState(firstOfMonth(initial))
  const [sel, setSel] = useState(initial)
  const [sport, setSport] = useState(null) // sport affiché seul dans la liste de la semaine

  const byDate = useMemo(() => {
    const m = {}
    stats.sessions.forEach((s) => (m[s.date] ||= []).push(s))
    return m
  }, [stats.sessions])
  // activités faites hors plan (muscu en plus, sortie libre…) : affichées dans le mois et la semaine
  const extraBy = useMemo(() => {
    const m = {}
    ;(stats.offPlan || stats.extras).forEach((a) => (m[a.start_local.slice(0, 10)] ||= []).push(a))
    return m
  }, [stats.offPlan, stats.extras])

  const gridStart = mondayOf(month)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  const rows = cells[35].slice(0, 7) === month.slice(0, 7) ? 6 : 5
  const selWeek = mondayOf(sel)
  const week = stats.weeks.find((w) => w.start === selWeek)

  // gardé d'une semaine à l'autre, sans effet si la semaine n'a pas ce sport
  const only = week?.by[sport]?.n ? sport : null

  const tap = (d) => {
    setSel(d)
    const list = byDate[d] || []
    if (list.length) onOpen(list[0], list)
    else if (extraBy[d]?.length && onOpenActivity) onOpenActivity(extraBy[d][0])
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
            // une seule ligne d'icônes par jour : 2 au plus, sinon la 1re et « +2 » (toutes les cases gardent la même hauteur)
            const marks = [...list.map((s) => ({ id: s.id, sp: s.sport, st: s.status, t: `${SPORTS[s.sport].label} · ${s.title}` })), ...(extraBy[d] || []).map((a) => ({ id: a.id, sp: sportOf(a), st: 'extra', t: `Hors plan · ${a.name}` }))]
            const shown = marks.length > 2 ? marks.slice(0, 1) : marks
            const inMonth = d.slice(0, 7) === month.slice(0, 7)
            const inPlan = d >= plan.start && d <= plan.end
            const cls = ['cal-day', inMonth ? '' : 'out', inPlan ? '' : 'noplan', d === today ? 'today' : '', d === sel ? 'sel' : '', mondayOf(d) === selWeek ? 'wk' : ''].join(' ')
            return (
              <button key={d} className={cls} onClick={() => tap(d)} title={marks.map((m) => m.t).join('\n') || undefined}>
                <span className="cal-n">{+d.slice(8)}</span>
                <span className={'cal-ics' + (marks.length > 1 ? ' multi' : '')}>
                  {shown.map((m) => <i key={m.id} className={'ci st-' + m.st} style={{ '--c': SPORTS[m.sp]?.color || 'var(--muted)' }}><SportIcon sport={m.sp} size={marks.length > 1 ? 13 : 15} /></i>)}
                  {marks.length > shown.length && <span className="cal-more">+{marks.length - shown.length}</span>}
                </span>
              </button>
            )
          })}
        </div>
        <div className="cal-legend">
          <span><i className="ci st-done" style={{ '--c': 'var(--text)' }} />Fait</span>
          <span><i className="ci st-upcoming" style={{ '--c': 'var(--text)' }} />À venir</span>
          <span><i className="ci st-missed" style={{ '--c': 'var(--text)' }} />Manqué</span>
          <span>{SPORT_IDS.filter((sp) => setup?.sports?.includes(sp)).map((sp) => <SportIcon key={sp} sport={sp} size={14} color={SPORTS[sp].color} />)}</span>
        </div>
        {onCreate && <button className="btn ghost cal-add" onClick={() => onCreate(sel)}><Ico n="plus" size={16} />Créer une séance</button>}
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
          <WeekSummary w={week} pick={only} onPick={setSport} />
          {setup && onPlan && <WeekAvail key={week.start} week={week} setup={setup} plan={plan} onSetup={onSetup} onPlan={onPlan} />}
          <div className="slist">
            {week.sessions.filter((s) => !only || s.sport === only).map((s) => <SessionRow key={s.id} s={s} showDay onOpen={(x) => onOpen(x, byDate[x.date])} />)}
            {Object.entries(extraBy).filter(([d]) => d >= week.start && d <= week.end).sort().flatMap(([, l]) => l).filter((a) => !only || sportOf(a) === only).map((a) => <ExtraRow key={a.id} a={a} onOpen={onOpenActivity} />)}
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
