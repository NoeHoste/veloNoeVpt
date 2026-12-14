import { useState } from 'react'
import { Ring, ZoneBar, PlanWeeksChart } from './Charts'
import { DayDetail } from './PlanView'
import { KIND, PHASE_COLORS, fmtMin, PLAN_START } from '../data/plan'
import { fmtKm, dayLong, fmtDur, fmtH, km, localDate, addDays, diffDays, ddmm } from '../lib/stats'
import { load, save } from '../lib/storage'
import { fuelPlan, packLabel } from '../lib/fuel'
import { DayReviews } from './Review'
import { groupsForDate } from '../lib/reviewSpec'
import { getProfile, dayNeeds, GOALS } from '../lib/nutrition'
import { dayLog, totals } from '../lib/journal'

function CheckIn({ today, restHr }) {
  const [all, setAll] = useState(() => load('checkins', {}))
  const c = all[today] || {}
  const set = (k, v) => { const next = { ...all, [today]: { ...c, [k]: v } }; setAll(next); save('checkins', next) }
  const pains = ['Tibia', 'Genou', 'Achille', 'Pied']
  const painDays = (d) => (all[d]?.pain || []).length > 0
  const pain3 = painDays(today) && painDays(addDays(today, -1)) && painDays(addDays(today, -2))
  const tired = c.hr && restHr && c.hr > restHr + 7
  return (
    <section className="card">
      <h2>Check-in du matin</h2>
      <div className="checkin">
        <label>FC au réveil{restHr ? <span className="muted small"> (normale : {restHr})</span> : ''}
          <input type="number" inputMode="numeric" placeholder={restHr || '—'} value={c.hr ?? ''} onChange={(e) => set('hr', e.target.value ? +e.target.value : undefined)} />
        </label>
        <label className="row"><input type="checkbox" checked={!!c.sick} onChange={(e) => set('sick', e.target.checked)} /> Malade (fièvre ou symptômes sous le cou)</label>
        <div className="pain">
          <span>Douleur après la course :</span>
          {pains.map((p) => {
            const on = (c.pain || []).includes(p)
            return <button key={p} className={'chip ' + (on ? 'on' : '')} onClick={() => set('pain', on ? c.pain.filter((x) => x !== p) : [...(c.pain || []), p])}>{p}</button>
          })}
        </div>
      </div>
      {!restHr && <p className="muted small">Renseigne ta FC de réveil normale dans Réglages pour activer l'alerte fatigue.</p>}
      {c.sick && <p className="alert danger">Pas d'entraînement aujourd'hui. Reprendre ensuite par 2–3 jours en Z2.</p>}
      {tired && <p className="alert warn">FC au réveil &gt; normale + 7 bpm → la séance du jour devient 1 h en Z1–Z2.</p>}
      {pain3 ? <p className="alert danger">Douleur depuis 3 jours → arrêt de la course et avis médical.</p>
        : (c.pain || []).length > 0 && <p className="alert warn">Douleur → refais la séance de course de la semaine précédente au lieu de progresser.</p>}
    </section>
  )
}

export default function Dashboard({ stats, onOpenActivity, goTo, settings, activities = [], excluded = [] }) {
  const { today, curWeek, started, finished, days, planZones, beforeZones, weeks, dayIndex } = stats
  const todayPlan = days.find((d) => d.date === today)
  const next = days.find((d) => d.date > today && d.type !== 'rest')
  const lastRide = stats.rides[0]
  const zl = stats.zones
  const easy = (z) => Math.round((z.share[0] + z.share[1]) * 100)
  const wk = curWeek

  return (
    <div className="stack">
      <section className="card hero">
        {!started ? (
          <Ring value={0} max={1} big={`J-${diffDays(today, PLAN_START)}`} small={`départ le ${ddmm(PLAN_START)}`} />
        ) : finished ? (
          <Ring value={1} max={1} big="🏁" small="plan terminé" />
        ) : (
          <Ring value={dayIndex} max={84} big={`S${wk.n}`} small={`jour ${dayIndex} / 84`} color={PHASE_COLORS[wk.phase]} />
        )}
        <div className="hero-stats">
          {wk && <div className="phase" style={{ background: PHASE_COLORS[wk.phase] }}>{wk.phase} · {wk.goal}</div>}
          {wk ? (
            <>
              <div className="kpi"><span>Heures semaine</span><b>{fmtH(wk.hoursDone)}</b><small>/ {fmtH(wk.plannedMin / 60)}</small></div>
              <div className="kpi"><span>Séances faites</span><b>{wk.done} / {wk.sessions}</b></div>
            </>
          ) : (
            <>
              <div className="kpi"><span>Plan</span><b>12 sem.</b><small>104 h 30 · ~2 480 km</small></div>
              <div className="kpi"><span>Semaine 1</span><b>7 h 15</b><small>Test + vraie Z2</small></div>
            </>
          )}
          <div className={'kpi ' + (planZones.total ? (easy(planZones) >= 75 ? 'pos' : 'neg') : '')}>
            <span>Z1+Z2 {started ? 'pendant le plan' : '6 dern. sem.'}</span>
            <b>{(started ? planZones : beforeZones).total ? `${easy(started ? planZones : beforeZones)} %` : '—'}</b>
            <small>objectif ~80 %</small>
          </div>
          <div className="kpi"><span>Séances plan</span><b>{stats.sessionsDone} / {stats.sessionsPast}</b><small>faites / passées</small></div>
          {!stats.connected && <button className="btn small" onClick={() => goTo('settings')}>Connecter Strava</button>}
        </div>
      </section>

      {todayPlan && (
        <section className="card today" style={{ '--type': KIND[todayPlan.type].color }}>
          <div className="eyebrow">Aujourd'hui · {dayLong(today)}</div>
          <DayDetail day={todayPlan} open />
          {(todayPlan.act.rides.length > 0 || todayPlan.act.runs.length > 0) && (
            <div className="done-today">
              ✅ Réalisé : {[...todayPlan.act.rides, ...todayPlan.act.runs].map((a) => (
                <button key={a.id} className="link" onClick={() => onOpenActivity(a)}>{fmtKm(km(a.distance))} km en {fmtDur(a.moving_time)}{a.avg_hr ? ` à ${Math.round(a.avg_hr)} bpm` : ''}</button>
              ))}
            </div>
          )}
        </section>
      )}

      <DayReviews groups={groupsForDate(today, activities, excluded, stats.zones)} zones={stats.zones} all={activities} />

      {next && (
        <section className="card compact">
          <div className="eyebrow">{started ? 'Prochaine séance' : 'Première séance'} · {dayLong(next.date)}</div>
          <div className="next"><span>{KIND[next.type].icon} {next.title}</span><b>{fmtMin(next.min)}</b></div>
          {(() => { const f = fuelPlan(next); return f ? <div className="muted small">🍌 {f.bottles.map((b) => b.content === 'iso' ? `${b.g} g d'iso` : 'eau').join(' + ')}{packLabel(f.pack) ? ` · ${packLabel(f.pack)}` : ''}</div> : null })()}
        </section>
      )}

      {(() => {
        const n = dayNeeds(today, getProfile(), activities, excluded, stats.zones, today)
        const eaten = totals(dayLog(today)).kcal
        return (
          <section className="card compact clickable" onClick={() => goTo('food')}>
            <div className="eyebrow">🍽️ Nutrition du jour{n ? ` · ${GOALS[n.goal].label}` : ''}</div>
            {n ? (
              <div className="next"><span><b>{n.kcal.toLocaleString('fr-BE')} kcal</b>{n.gym ? ' (+ muscu)' : ''} · P {n.P} g · G {n.C} g · L {n.F} g</span><b>💧 {(n.water.total / 1000).toFixed(1).replace('.', ',')} L</b></div>
            ) : null}
            {n && (eaten > 0
              ? <div className="muted small">Mangé {Math.round(eaten).toLocaleString('fr-BE')} kcal · {n.kcal - eaten >= 0 ? `reste ${Math.round(n.kcal - eaten).toLocaleString('fr-BE')} kcal` : `dépassé de ${Math.round(eaten - n.kcal).toLocaleString('fr-BE')} kcal`}</div>
              : <div className="muted small">📒 Note tes repas pour voir ce qu'il te reste →</div>)}
            {!n && <div className="muted small">Renseigne poids, taille et âge pour tes calories, macros et eau du jour →</div>}
          </section>
        )
      })()}

      <CheckIn today={today} restHr={settings.restHr} />

      <section className="card">
        <h2>Intensité : où passe ton temps ?</h2>
        {beforeZones.total > 0 && (<><h4>6 semaines avant le plan</h4><ZoneBar z={beforeZones} labels={zl.map((z, i) => z.id)} compact /><p className="muted small">Z1+Z2 : {easy(beforeZones)} % · Z3 et + : {100 - easy(beforeZones)} %</p></>)}
        {started && planZones.total > 0 && (<><h4>Pendant le plan</h4><ZoneBar z={planZones} compact /><p className="muted small">Z1+Z2 : {easy(planZones)} % · Z3 et + : {100 - easy(planZones)} %</p></>)}
        {wk && wk.zones.total > 0 && (<><h4>Cette semaine</h4><ZoneBar z={wk.zones} compact /><p className="muted small">Z1+Z2 : {easy(wk.zones)} %</p></>)}
        {!beforeZones.total && !planZones.total && <p className="muted small">Connecte Strava pour voir ta répartition par zone FC.</p>}
        <p className="tip">Le plus gros gain disponible : <b>rouler plus lentement la plupart du temps</b>. Vise ~80 % du temps en Z2 ({zl[1].bpmLo}–{zl[2].bpmLo - 1} bpm).</p>
      </section>

      <section className="card">
        <h2>Les 12 semaines : heures prévues vs faites</h2>
        <PlanWeeksChart weeks={weeks} onSelect={() => goTo('plan')} />
        <div className="legend">{Object.entries(PHASE_COLORS).map(([p, c]) => <span key={p}><span className="lg" style={{ background: c }} /> {p}</span>)}</div>
      </section>

      {lastRide && (
        <section className="card compact clickable" onClick={() => onOpenActivity(lastRide)}>
          <div className="eyebrow">Dernière sortie</div>
          <div className="next"><span>{lastRide.name}</span><b>{fmtKm(km(lastRide.distance))} km</b></div>
          <div className="muted small">{dayLong(localDate(lastRide))} · {fmtDur(lastRide.moving_time)}{lastRide.avg_hr ? ` · FC ${Math.round(lastRide.avg_hr)}` : ''}</div>
        </section>
      )}
    </div>
  )
}
