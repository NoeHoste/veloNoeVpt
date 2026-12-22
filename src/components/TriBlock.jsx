// Triathlon à l'onboarding : objectif (format, date, ambition, point faible), volume global et temps prévus
import { useMemo } from 'react'
import { SPORTS, fmtMin } from '../data/sports'
import { TRI, triFormat, triTitle } from '../lib/tri'
import { triSplits, triVolume } from '../lib/triGen'
import { generatePlan, planRange } from '../lib/planGen'
import { addDays, diffDays, nextMonday, todayISO, ddmm } from '../lib/dates'
import { SportLabel } from './SportIcon'
import Tile from './Tile'

const num = (v) => +String(v).replace(',', '.') || ''
const km = (v) => String(Math.round(v * 10) / 10).replace('.', ',')
const startOf = (s) => s.start || nextMonday(todayISO())

export function triMissing(s) {
  const t = s.tri
  if (t.goal === 'progress') return ''
  if (!t.date) return 'Indique la date de ton triathlon.'
  if (t.date < addDays(startOf(s), 20)) return 'Le triathlon doit être au moins 3 semaines après le début du plan.'
  if (diffDays(startOf(s), t.date) >= 364) return 'Choisis une date à moins d\'un an du début du plan.'
  return ''
}
export const triSummary = (s) => triTitle(s) + (s.tri.goal !== 'progress' && s.tri.date ? ` · ${ddmm(s.tri.date)}` : '')

const Pick = ({ list, value, onChange }) => (
  <div className="lv-pick">{list.map(([k, l, d]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}><b>{l}</b><small>{d}</small></button>)}</div>
)

export function TriGoal({ setup: s, onChange }) {
  const t = s.tri, f = triFormat(s), race = t.goal !== 'progress'
  const W = race && t.date ? Math.ceil((diffDays(startOf(s), t.date) + 1) / 7) : null
  const miss = triMissing(s)
  return (
    <div className="onb-block">
      <div className="onb-block-head"><SportLabel sport="tri" label="Triathlon" color={SPORTS.tri.color} /></div>
      <Pick value={race ? 'race' : 'progress'} onChange={(goal) => onChange({ goal })} list={[['race', 'Préparer un triathlon', 'Une date, un affûtage, un jour J'], ['progress', 'Progresser', 'Sans date, pour être prêt']]} />
      <div className="lv-sub">{race ? 'Format' : 'Format qui te fait envie'}</div>
      <div className="vol-chips">{TRI.map((x) => <button key={x.id} className={'chip' + (f.id === x.id ? ' on' : '')} onClick={() => onChange({ format: x.id, vol: undefined })}>{x.label}</button>)}</div>
      <div className="tiles three" style={{ marginTop: 10 }}>
        <Tile label="Natation" value={f.swim.toLocaleString('fr-BE')} unit={'\u00a0m'} />
        <Tile label="Vélo" value={f.bike} unit={'\u00a0km'} />
        <Tile label="Course" value={km(f.run)} unit={'\u00a0km'} />
      </div>
      {race && (
        <>
          <div className="grid2" style={{ marginTop: 12, gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)' }}>
            <label className="field">Date<input type="date" value={t.date || ''} min={addDays(startOf(s), 20)} onChange={(e) => onChange({ date: e.target.value })} /></label>
            <label className="field">D+ vélo (m)<input inputMode="numeric" value={t.elev || ''} placeholder="0" onChange={(e) => onChange({ elev: num(e.target.value) })} /></label>
          </div>
          <label className="field">Nom (facultatif)<input value={t.name || ''} placeholder="ex. Triathlon de Bruxelles" onChange={(e) => onChange({ name: e.target.value })} /></label>
          {miss ? t.date && <p className="alert warn small">{miss}</p> : W < f.prep && <p className="alert warn small">{W}{'\u00a0'}semaines, c'est court pour ce format ({f.prep} conseillées). Le plan reste progressif : vise surtout à finir en forme.</p>}
        </>
      )}
      <div className="lv-sub">Ton ambition</div>
      <Pick value={t.aim || 'perf'} onChange={(aim) => onChange({ aim })} list={[['finish', 'Finir avec plaisir', 'Volume modéré, peu d\'intensité'], ['perf', 'Faire un bon temps', 'Plus de séances à allure et au seuil']]} />
      <div className="lv-sub">Ton point faible</div>
      <div className="vol-chips">{[['', 'Aucun'], ['swim', 'Natation'], ['bike', 'Vélo'], ['run', 'Course']].map(([k, l]) => <button key={k || 'none'} className={'chip' + ((t.weak || '') === k ? ' on' : '')} onClick={() => onChange({ weak: k })}>{l}</button>)}</div>
      <p className="foot-note">Il reçoit plus de temps{s.tri.freqTouched ? '' : ' et une séance de plus si ta semaine le permet'}.</p>
    </div>
  )
}

// Volume total par semaine : le plan le partage entre les 3 disciplines
const CHIPS = [240, 300, 360, 420, 480, 600, 720, 840, 960]
export function TriVolume({ setup: s, onChange }) {
  const v = useMemo(() => {
    const t = triVolume(s), plan = generatePlan(s)
    // volume réellement placé dans la plus grosse semaine (hors semaine de course)
    const by = plan.weeks.map((w) => plan.sessions.filter((x) => x.week === w.n && x.sport !== 'gym' && x.type !== 'race').reduce((a, x) => a + x.min, 0))
    return { ...t, real: Math.max(...by), first: by[0] }
  }, [s])
  const set = (m) => onChange({ vol: m === v.suggested ? undefined : m })
  return (
    <div className="onb-block">
      <div className="lv-sub" style={{ marginTop: 0 }}>Volume total au pic (3 sports)</div>
      <div className="vol-row">
        <button className="vol-btn" aria-label="Moins" onClick={() => set(Math.max(120, v.min - 30))}>−</button>
        <div className="vol-val"><b>{fmtMin(v.min)}</b><small>par semaine · {v.custom ? 'ton choix' : 'proposé pour ton format et ton niveau'}</small></div>
        <button className="vol-btn" aria-label="Plus" onClick={() => set(Math.min(1500, v.min + 30))}>+</button>
      </div>
      <div className="vol-chips">
        {v.custom && <button className="chip" onClick={() => onChange({ vol: undefined })}>↺ Proposé : {fmtMin(v.suggested)}</button>}
        {CHIPS.map((m) => <button key={m} className={'chip' + (m === v.min ? ' on' : '')} onClick={() => set(m)}>{fmtMin(m)}</button>)}
      </div>
      <div className="tiles three" style={{ marginTop: 10 }}>
        {['swim', 'bike', 'run'].map((k) => <Tile key={k} label={SPORTS[k].short || SPORTS[k].label} value={fmtMin(Math.round(v.min * v.shares[k] / 5) * 5)} sub={`${Math.round(v.shares[k] * 100)}\u00a0%`} pct={v.shares[k] * 100} c={SPORTS[k].color} />)}
      </div>
      <p className="foot-note">Le plan démarre à ~{fmtMin(v.first)} et monte de 8 à 10{'\u00a0'}% au plus par semaine, avec une semaine légère toutes les {s.blocks === 3 ? 3 : 4}{'\u00a0'}semaines{v.taper ? `, puis ${v.taper}\u00a0semaine${v.taper > 1 ? 's' : ''} d'affûtage` : ''}.</p>
      {v.reach < v.min * 0.93 && <p className="alert warn small">En partant de ton volume actuel, le plan n'atteint que ~{fmtMin(Math.round(v.reach / 15) * 15)} sans monter trop vite. Avec une prépa plus longue, tu irais plus haut.</p>}
      {v.reach >= v.min * 0.93 && v.real < v.min * 0.85 && <p className="alert warn small">Avec tes séances actuelles, la plus grosse semaine fera plutôt ~{fmtMin(v.real)}. Ajoute une séance ou un jour pour aller plus haut.</p>}
      {v.real > v.min * 1.2 && <p className="alert warn small">C'est peu pour autant de séances : la plus grosse semaine fera plutôt ~{fmtMin(v.real)}. Retire une séance ou monte le volume.</p>}
      {v.min < v.floor && <p className="alert warn small">Pour ce format, vise au moins {fmtMin(v.floor)} au pic : en dessous, la fin de l'épreuve risque d'être très dure.</p>}
      {v.cur && v.start < v.min * 0.8 && (
        <label className="check-row">
          <input type="checkbox" checked={!!s.tri.fromStart} onChange={(e) => onChange({ fromStart: e.target.checked || undefined })} />
          <span><b>Partir plus haut que mon volume Strava</b><small>Coche si tu t'entraînes aussi sans Strava : tu fais {fmtMin(v.cur)} par semaine d'après lui.</small></span>
        </label>
      )}
    </div>
  )
}

// Temps prévus par discipline, d'après la forme actuelle et la prépa
export function TriTimes({ setup: s }) {
  const x = useMemo(() => triSplits(s, planRange(s).weeks), [s])
  const r = (v) => fmtMin(Math.round(v))
  return (
    <div className="onb-block">
      <div className="onb-block-head"><span>{s.tri.goal === 'progress' ? `Ton temps estimé sur ${triFormat(s).label}` : 'Ton temps estimé le jour J'}</span><b>~{fmtMin(Math.round(x.total / 5) * 5)}</b></div>
      <div className="tiles three">
        <Tile label="Natation" value={r(x.swim)} c={SPORTS.swim.color} pct={x.swim / x.total * 100} />
        <Tile label="Vélo" value={r(x.bike)} c={SPORTS.bike.color} pct={x.bike / x.total * 100} />
        <Tile label="Course" value={r(x.run)} c={SPORTS.run.color} pct={x.run / x.total * 100} />
      </div>
      <p className="foot-note">Transitions comprises (~{Math.round(x.t1 + x.t2)}{'\u00a0'}min). Estimation : le vent, l'eau et le parcours changent tout. La course compte la fatigue du vélo.</p>
    </div>
  )
}
