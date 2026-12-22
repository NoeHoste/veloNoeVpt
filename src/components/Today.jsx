import { useMemo } from 'react'
import { SPORTS, PHASES, KIND, fmtMin, nb, zoneRange } from '../data/sports'
import { addDays, dayLabel, dayLong, ddmm, diffDays, fmtKm } from '../lib/stats'
import { ReviewButton } from './Review'
import { groupsForDate } from '../lib/reviewSpec'
import { WeekSummary, SessionRow } from './CalendarView'
import { getProfile, dayNeeds } from '../lib/nutrition'
import { dayLog, totals } from '../lib/journal'
import SportIcon, { SportLabel } from './SportIcon'
import Ico from './Icons'
import { nextRace, paceRange } from '../lib/goals'
import { adaptNote } from '../lib/adapt'
import { FORM_STATE } from '../lib/load'
import Tile from './Tile'
import { recovery, recoveryAdvice, RECOVERY_STATE } from '../lib/intervals'

// Récupération de la nuit (Intervals.icu) : seulement si l'utilisateur l'a connecté
export function RecoveryCard({ wellness, date, sessions, goTo }) {
  const r = recovery(wellness, date)
  if (r.none) return (
    <section className="card">
      <div className="sec-head"><h2>Récupération</h2><span className="status muted">Pas de données</span></div>
      <p className="foot-note">Rien reçu pour cette nuit{r.last ? ` (dernières données le ${ddmm(r.last)})` : ''}. Synchronise ta montre avec son app, puis Intervals.icu fait le reste.</p>
    </section>
  )
  const st = RECOVERY_STATE[r.state]
  const diff = (v, b, u) => (v && b ? `${v - b > 0 ? '+' : ''}${v - b}\u00a0${u} vs moy. 7\u00a0j` : null)
  return (
    <section className="card">
      <div className="sec-head"><h2>Récupération</h2>{st && <span className="status" style={{ color: st[1] }}>{st[0]}</span>}</div>
      <div className="tiles four">
        <Tile label="Sommeil" value={r.sleep ? fmtMin(r.sleep) : '—'} sub={r.sleepScore ? `score ${Math.round(r.sleepScore)}` : r.sleepBase ? `moy. ${fmtMin(r.sleepBase)}` : 'non mesuré'} />
        <Tile label="VFC" value={r.hrv ? Math.round(r.hrv) : '—'} unit={r.hrv ? '\u00a0ms' : ''} sub={diff(r.hrv && Math.round(r.hrv), r.hrvBase, 'ms') || 'non mesurée'} />
        <Tile label="FC au repos" value={r.rhr || '—'} unit={r.rhr ? '\u00a0bpm' : ''} sub={diff(r.rhr, r.rhrBase, 'bpm') || 'non mesurée'} />
        {r.vo2max ? <Tile label="VO2max" value={Math.round(r.vo2max)} sub="condition physique" /> : <Tile label="Disponibilité" value={r.readiness ? Math.round(r.readiness) : '—'} sub={r.readiness ? 'sur 100' : 'non mesurée'} />}
      </div>
      {st && <p className="foot-note">{recoveryAdvice(r, sessions)}</p>}
      {goTo && <button className="link small" onClick={() => goTo('profile')}>Voir l'évolution ›</button>}
    </section>
  )
}

const nf = (v) => Math.round(v).toLocaleString('fr-BE')

function HeroSession({ s, onOpen, group, zones, pzones, all }) {
  const sp = SPORTS[s.sport]
  const done = s.status === 'done'
  return (
    <div className={'hero-s ' + (done ? 'done' : '')} style={{ '--c': sp.color }}>
      <button className="hero-s-main" onClick={() => onOpen(s)}>
        <div className="hero-s-top"><SportLabel sport={s.sport} label={sp.label} />{done ? <span className="status ok">✓ Fait</span> : s.sport !== 'gym' && <span className="hero-kind">{s.brick ? (s.sport === 'bike' ? 'Enchaînement 1/2' : 'Enchaînement 2/2') : KIND[s.type]?.label}</span>}</div>
        <div className="hero-s-title">{nb(s.title)}</div>
        <div className="hero-s-kpis">
          <div><b>{fmtMin(s.min)}</b><small>durée</small></div>
          {s.km ? <div><b>{fmtKm(s.km, s.sport === 'run' ? 1 : 0)} km</b><small>distance</small></div> : null}
          {s.m ? <div><b>{nf(s.m)} m</b><small>distance</small></div> : null}
          {s.pace && <div><b>{paceRange(s.pace).replace('\u00a0/km', '')}</b><small>min/km</small></div>}
          {s.sport !== 'gym' && !s.pace && <div><b>{s.target}</b><small>{(s.sport === 'bike' && pzones && zoneRange(s.target, pzones)) || 'intensité'}</small></div>}
          {s.sport === 'gym' && s.rx && <div><b>{s.rx.sets} × {s.rx.reps}</b><small>séries × reps</small></div>}
          {s.carbs > 0 && <div><b>{s.carbs} g</b><small>glucides</small></div>}
        </div>
      </button>
      <div className="hero-s-foot">
        <button className="hero-s-cta" onClick={() => onOpen(s)}>Voir le détail ›</button>
        {group && <ReviewButton group={group} zones={zones} all={all} className="on-color" />}
      </div>
    </div>
  )
}

export default function Today({ wellness, stats, plan, setup, activities, excluded, onOpen, onOpenActivity, goTo, onCreate, onUndoAdapt }) {
  const t = stats.today
  const todays = stats.sessions.filter((s) => s.date === t)
  const next = stats.sessions.find((s) => s.date > t)
  const w = stats.curWeek
  const groups = useMemo(() => groupsForDate(t, activities, excluded, stats.zones, stats.pzones, stats.sessions), [t, activities, excluded, stats.zones, stats.pzones, stats.sessions])
  const others = groups.filter((g) => !g.key.includes(':plan:'))
  const open = (s) => onOpen(s, todays.includes(s) ? todays : null)

  const nutri = useMemo(() => {
    if (!setup.nutrition) return null
    const n = dayNeeds(t, getProfile(), activities, excluded, stats.zones, t)
    if (!n) return null
    return { n, eaten: totals(dayLog(t)).kcal }
  }, [setup.nutrition, t, activities, excluded, stats.zones])

  const race = useMemo(() => nextRace(setup, t), [setup, t])
  const h = new Date().getHours()
  const hello = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'

  return (
    <div className="stack">
      <div className="today-head">
        <div>
          <div className="muted small cap">{dayLong(t)}</div>
          <h1>{hello}</h1>
        </div>
        {w && <span className="phase-tag" style={{ '--c': PHASES[w.phase]?.color }}>S{w.n} · {w.phase}</span>}
      </div>

      {race && race.days >= 0 && race.date <= plan.end && (
        <section className="card race-card" style={{ '--c': SPORTS[race.sport].color }}>
          <div className="race-days"><b>{race.days === 0 ? 'J' : race.days}</b><small>{race.days === 0 ? 'C\'est le jour !' : race.days > 1 ? 'jours' : 'jour'}</small></div>
          <div>
            <div className="eyebrow">{race.days === 0 ? 'Jour J' : 'Ton objectif'}</div>
            <SportLabel sport={race.sport} label={nb(race.title)} />
            <span className="muted small">{dayLong(race.date)}</span>
          </div>
        </section>
      )}

      {(() => {
        const a = adaptNote(plan, t)
        return a && (
          <section className="card">
            <div className="sec-head"><h2>Semaine adaptée</h2><span className="status warn">Auto</span></div>
            <div className="stack">{a.reasons.map((r) => <p key={r} className="small">{r}</p>)}</div>
            <p className="foot-note">Le plan s'ajuste à ce que tu as vraiment fait. La date de ton épreuve et l'affûtage ne bougent pas.</p>
            {onUndoAdapt && <button className="link small" onClick={() => onUndoAdapt(a.monday)}>Garder la semaine prévue</button>}
          </section>
        )
      })()}

      {!stats.started && plan.start && (
        <section className="card">
          <div className="eyebrow">Ton plan commence</div>
          <div className="big-num">{dayLong(plan.start)}</div>
          <p className="muted small">Dans {diffDays(t, plan.start)} jour{diffDays(t, plan.start) > 1 ? 's' : ''}. En attendant, regarde ta première semaine dans le calendrier.</p>
          <button className="btn small" onClick={() => goTo('cal')}>Voir le calendrier</button>
        </section>
      )}
      {stats.finished && (
        <section className="card">
          <div className="eyebrow">Plan terminé</div>
          <p>{stats.sessionsDone} séances faites sur {stats.sessions.length}. Tu peux créer un nouveau plan depuis ton tableau de bord.</p>
          <button className="btn small" onClick={() => goTo('profile')}>Nouveau plan</button>
        </section>
      )}

      {stats.started && !stats.finished && (
        todays.length ? (
          <div className="stack">
            {todays.map((s) => <HeroSession key={s.id} s={s} onOpen={open} zones={stats.zones} pzones={stats.pzones} all={activities}
              group={todays.find((x) => x.sport === s.sport) === s ? groups.find((g) => g.key === `${t}:plan:${s.sport}`) : null} />)}
          </div>
        ) : (
          <section className="card rest-card">
            <div className="rest-icon"><Ico n="moon" size={26} /></div>
            <div><b>Jour de repos</b><p className="muted small">Le repos fait partie de l'entraînement : c'est là que le corps progresse. Marche, étirements, bonne nuit.</p>
              {onCreate && <button className="link small" onClick={() => onCreate(t)}>Tu roules ou tu cours quand même ? Crée ta séance</button>}</div>
          </section>
        )
      )}

      {stats.form?.has && stats.form.ctl >= 5 && (() => {
        const f = stats.form, st = FORM_STATE[f.state]
        return (
          <section className="card">
            <div className="sec-head"><h2>Forme et fatigue</h2><span className="status" style={{ color: st[1] }}>{st[0]}</span></div>
            <div className="tiles three">
              <Tile label="Forme" value={f.ctl} sub={'6\u00a0semaines'} />
              <Tile label="Fatigue" value={f.atl} sub={'7\u00a0jours'} />
              <Tile label="Fraîcheur" value={(f.tsb > 0 ? '+' : f.tsb < 0 ? '−' : '') + Math.abs(f.tsb)} sub="forme − fatigue" />
            </div>
            <p className="foot-note">{st[2]}</p>
          </section>
        )
      })()}

      {wellness && <RecoveryCard wellness={wellness} date={t} sessions={todays} goTo={goTo} />}

      {others.length > 0 && (
        <section className="card">
          <div className="sec-head"><h2>Autres activités du jour</h2></div>
          <div className="stack">
            {others.map((g) => <ReviewButton key={g.key} group={g} zones={stats.zones} all={activities} title={g.acts[0].name} />)}
          </div>
        </section>
      )}

      {nutri && (
        <button className="card nutri-mini" onClick={() => goTo('food')}>
          <div>
            <h2>Nutrition du jour</h2>
            <span className="muted small">{nutri.eaten > 0 ? `${nf(nutri.eaten)} sur ${nf(nutri.n.kcal)}\u00a0kcal` : `Objectif ${nf(nutri.n.kcal)}\u00a0kcal`}{` · P\u00a0${nutri.n.P} · G\u00a0${nutri.n.C} · L\u00a0${nutri.n.F}\u00a0g`}</span>
          </div>
          <div className="nutri-left">
            <b>{nf(Math.abs(nutri.n.kcal - nutri.eaten))}</b><small>{nutri.n.kcal >= nutri.eaten ? 'kcal restantes' : 'kcal en trop'}</small>
          </div>
          <div className="nutri-bar"><i style={{ width: `${Math.min(100, (nutri.eaten / nutri.n.kcal) * 100)}%` }} /></div>
        </button>
      )}

      {next && (
        <section className="card">
          <div className="sec-head"><h2>Prochaine séance</h2><span className="muted small">{next.date === addDays(t, 1) ? 'Demain' : dayLabel(next.date)}</span></div>
          <SessionRow s={next} onOpen={(s) => onOpen(s, stats.sessions.filter((x) => x.date === s.date))} />
        </section>
      )}

      {!stats.started && stats.weeks[0] && (
        <section className="card">
          <div className="sec-head"><h2>Ta première semaine</h2><button className="link small" onClick={() => goTo('cal')}>Calendrier ›</button></div>
          <WeekSummary w={stats.weeks[0]} />
        </section>
      )}

      {w && (
        <section className="card">
          <div className="sec-head"><h2>Cette semaine</h2><button className="link small" onClick={() => goTo('cal')}>Calendrier ›</button></div>
          <WeekSummary w={w} />
        </section>
      )}

      {stats.extras.length > 0 && stats.extras[0].start_local.slice(0, 10) >= addDays(t, -3) && (
        <section className="card">
          <div className="sec-head"><h2>Hors plan</h2></div>
          {stats.extras.slice(0, 2).map((a) => (
            <button key={a.id} className="ss-act" onClick={() => onOpenActivity(a)}><span>{a.name}</span><span className="muted small">{ddmm(a.start_local.slice(0, 10))} ›</span></button>
          ))}
        </section>
      )}
    </div>
  )
}
