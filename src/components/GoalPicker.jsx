// Objectif d'un sport (onboarding, étape « Tes objectifs ») et allures de course (étape Niveau)
import { useState } from 'react'
import { SPORTS, fmtMin } from '../data/sports'
import { GOAL_TYPES, TRI, triGoals, triOf, isTrail, RUN_DISTS, goalOf, parseTime, fmtTime, paceRange, bikeEventMin, runContext, runPaces, runPeakKm, runLongKm, raceTime } from '../lib/goals'
import { planRange } from '../lib/planGen'
import { fmtPace } from '../lib/level'
import { addDays, todayISO, diffDays, ddmm } from '../lib/dates'
import Ico from './Icons'
import Tile from './Tile'

const num = (v) => +String(v).replace(',', '.') || ''
const SWIM_DISTS = [400, 750, 1500, 1900, 3800]

// Champ de temps libre (« 45:00 », « 1:45:00 », « 1h45 ») : gardé tel quel pendant la saisie
function TimeField({ label, sec, onChange, placeholder }) {
  const [txt, setTxt] = useState(sec ? fmtTime(sec) : '')
  return (
    <label className="field">{label}
      <input value={txt} inputMode="text" placeholder={placeholder} onChange={(e) => { setTxt(e.target.value); onChange(parseTime(e.target.value) || undefined) }} />
    </label>
  )
}

// Objectif incomplet : renvoie le message à afficher, sinon ''
export function goalMissing(setup, sport) {
  const g = goalOf(setup, sport)
  const minDate = addDays(setup.start || todayISO(), 20)
  if (sport === 'run' && g.type === 'race') {
    if (!(+g.km > 0)) return 'Choisis la distance de ta course.'
    if (!g.date) return 'Indique la date de ta course.'
    if (g.date < minDate) return 'La course doit être au moins 3 semaines après le début du plan.'
  }
  if (sport === 'bike' && g.type === 'event') {
    if (!(+g.km > 0)) return 'Indique la distance de ton épreuve.'
    if (!g.date) return 'Indique la date de ton épreuve.'
    if (g.date < minDate) return 'L\'épreuve doit être au moins 3 semaines après le début du plan.'
  }
  if (sport === 'swim' && g.type === 'distance') {
    if (!(+g.m > 0)) return 'Indique la distance à nager.'
    if (g.tri && !g.date) return 'Indique la date du triathlon.'
    if (g.date && g.date < minDate) return 'L\'épreuve doit être au moins 3 semaines après le début du plan.'
  }
  return ''
}

export function GoalBlock({ setup, sport, onChange }) {
  const g = goalOf(setup, sport)
  // changer le type, la distance ou la date sort ce sport du triathlon
  const set = (patch) => onChange({ ...g, ...(g.tri && ['type', 'km', 'm', 'date'].some((k) => k in patch) ? { tri: undefined, name: '' } : {}), ...patch })
  const minDate = addDays(setup.start || todayISO(), 21)
  const known = RUN_DISTS.find((d) => Math.abs(d.km - g.km) < 0.05)
  const [other, setOther] = useState(g.km && !known)
  const miss = goalMissing(setup, sport)
  return (
    <>
      <div className="lv-pick">
        {GOAL_TYPES[sport].map((t) => <button key={t.id} className={g.type === t.id ? 'on' : ''} onClick={() => set({ type: t.id })}><b>{t.label}</b><small>{t.desc}</small></button>)}
      </div>

      {sport === 'run' && g.type === 'race' && (
        <>
          <div className="lv-sub">Distance</div>
          <div className="vol-chips">
            {RUN_DISTS.map((d) => <button key={d.km} className={'chip' + (!other && known?.km === d.km ? ' on' : '')} onClick={() => { setOther(false); set({ km: d.km }) }}>{d.label}</button>)}
            <button className={'chip' + (other ? ' on' : '')} onClick={() => setOther(true)}>Autre</button>
          </div>
          {other && <label className="field">Distance (km)<input inputMode="decimal" value={g.km ? String(g.km).replace('.', ',') : ''} onChange={(e) => set({ km: num(e.target.value) })} placeholder="15" /></label>}
          <div className="grid2">
            <label className="field">Date de la course<input type="date" value={g.date || ''} min={minDate} onChange={(e) => set({ date: e.target.value })} /></label>
            <TimeField label="Temps visé (facultatif)" sec={g.time} placeholder={g.km >= 30 ? '3:45:00' : g.km >= 15 ? '1:50:00' : '50:00'} onChange={(v) => set({ time: v })} />
          </div>
          <div className="grid2">
            <label className="field">D+ en m (si trail)<input inputMode="numeric" value={g.elev || ''} onChange={(e) => set({ elev: num(e.target.value) })} placeholder="0" /></label>
            <label className="field">Nom (facultatif)<input value={g.name || ''} onChange={(e) => set({ name: e.target.value })} placeholder="10 km de Bruxelles" /></label>
          </div>
          {isTrail(g) && <p className="foot-note">Trail : des côtes une semaine sur deux, des sorties longues avec du dénivelé et un temps prévu qui compte les montées.</p>}
          {+g.km > 0 && g.time > 0 && <p className="foot-note">Allure visée : <b>{paceRange([g.time / g.km, g.time / g.km])}</b>. On vérifie à l'étape Niveau si c'est réaliste.</p>}
          {+g.km > 0 && !g.time && <p className="foot-note">Sans temps visé, le plan vise un chrono réaliste d'après ton niveau.</p>}
        </>
      )}
      {sport === 'run' && g.type === 'start' && <p className="foot-note">Course et marche alternées, la part de course grandit chaque semaine jusqu'à 30 min d'affilée.</p>}

      {sport === 'bike' && g.type === 'event' && (
        <>
          <label className="field">Nom (facultatif)<input value={g.name || ''} onChange={(e) => set({ name: e.target.value })} placeholder="ex. Cyclosportive des Ardennes" /></label>
          <div className="grid2">
            <label className="field">Distance (km)<input inputMode="numeric" value={g.km || ''} onChange={(e) => set({ km: num(e.target.value) })} placeholder="120" /></label>
            <label className="field">D+ (m)<input inputMode="numeric" value={g.elev || ''} onChange={(e) => set({ elev: num(e.target.value) })} placeholder="1500" /></label>
          </div>
          <label className="field">Date de l'épreuve<input type="date" value={g.date || ''} min={minDate} onChange={(e) => set({ date: e.target.value })} /></label>
          {+g.km > 0 && <p className="foot-note">Durée estimée : <b>~{fmtMin(bikeEventMin(g, setup.levels?.bike))}</b>. La sortie longue montera jusqu'à ~{fmtMin(Math.min(360, bikeEventMin(g, setup.levels?.bike) * 0.8))}.</p>}
        </>
      )}
      {sport === 'bike' && g.type === 'power' && (
        <label className="field" style={{ maxWidth: 200 }}>FTP visée en W (facultatif)<input inputMode="numeric" value={g.ftp || ''} onChange={(e) => set({ ftp: num(e.target.value) })} placeholder="250" /></label>
      )}

      {sport === 'swim' && g.type === 'distance' && (
        <>
          <div className="lv-sub">Distance</div>
          <div className="vol-chips">
            {SWIM_DISTS.map((m) => <button key={m} className={'chip' + (g.m === m ? ' on' : '')} onClick={() => set({ m })}>{m.toLocaleString('fr-BE')}{'\u00a0'}m</button>)}
          </div>
          <div className="grid2">
            <label className="field">Distance (m)<input inputMode="numeric" value={g.m || ''} onChange={(e) => set({ m: num(e.target.value) })} placeholder="1500" /></label>
            <label className="field">Date (si épreuve)<input type="date" value={g.date || ''} min={minDate} onChange={(e) => set({ date: e.target.value })} /></label>
          </div>
        </>
      )}
      {miss && <p className="alert warn small">{miss}</p>}
    </>
  )
}

// Raccourci triathlon : un format et une date remplissent les objectifs natation, vélo et course
export function TriPicker({ setup, onChange }) {
  const cur = triOf(setup)
  const goals = setup.goals || {}
  const [open, setOpen] = useState(false)
  const date = cur ? goals.run.date || '' : ''
  const pick = (t) => onChange({ ...goals, ...triGoals(t, date, goals) })
  const clear = () => { onChange({ ...goals, swim: undefined, bike: undefined, run: undefined }); setOpen(false) }
  return (
    <div className={'onb-block sfold' + (open ? ' open' : '')}>
      <button className="sfold-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="srow-icon"><Ico n="star" size={19} /></span>
        <span className="srow-main"><b>{cur ? cur.long : 'Tu prépares un triathlon ?'}</b><span className="srow-meta">{cur ? (date ? `le ${ddmm(date)}` : 'Indique la date') : 'Règle les 3 sports d\'un coup'}</span></span>
        <span className="sfold-chev"><Ico n="chevron" size={18} /></span>
      </button>
      {open && (
        <div className="sfold-body">
          <div className="vol-chips">{TRI.map((t) => <button key={t.id} className={'chip' + (cur?.id === t.id ? ' on' : '')} onClick={() => pick(t)}>{t.label}</button>)}</div>
          {cur && (
            <>
              <p className="foot-note">{cur.swim.toLocaleString('fr-BE')}{'\u00a0'}m de natation, {cur.bike}{'\u00a0'}km de vélo, {String(Math.round(cur.run * 10) / 10).replace('.', ',')}{'\u00a0'}km de course.</p>
              <label className="field">Date du triathlon<input type="date" value={date} min={addDays(setup.start || todayISO(), 21)} onChange={(e) => onChange({ ...goals, ...triGoals(cur, e.target.value, goals) })} /></label>
              <button className="link small" onClick={clear}>Retirer le triathlon</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// Allures de course et réalisme de l'objectif (étape Niveau et résumé)
export function RunPaces({ setup, onChange, compact }) {
  const lv = setup.levels?.run || {}
  const g = goalOf(setup, 'run')
  const range = planRange(setup)
  const W = g.type === 'race' && g.date ? Math.max(3, Math.ceil((diffDays(range.start, g.date) + 1) / 7)) : range.weeks
  const rc = runContext(setup, W)
  const P = runPaces(rc.cur)
  const race = g.type === 'race' && +g.km > 0
  const L = (lv.n || 2) - 1
  const [rd, setRd] = useState(lv.raceKm || 10)
  return (
    <>
      {!compact && (
        <>
          <div className="lv-sub">Un chrono récent (facultatif)</div>
          <div className="vol-chips">
            {RUN_DISTS.map((d) => <button key={d.km} className={'chip' + (Math.abs(rd - d.km) < 0.05 ? ' on' : '')} onClick={() => { setRd(d.km); if (lv.raceTime) onChange({ raceKm: d.km }) }}>{d.label}</button>)}
          </div>
          <TimeField label={`Ton temps sur ${RUN_DISTS.find((d) => Math.abs(d.km - rd) < 0.05)?.long || RUN_DISTS.find((d) => Math.abs(d.km - rd) < 0.05)?.label} (moins de 3 mois)`} sec={lv.raceKm === rd ? lv.raceTime : undefined} placeholder={rd >= 30 ? '3:50:00' : rd >= 15 ? '1:55:00' : rd >= 10 ? '52:00' : '25:00'}
            onChange={(v) => onChange({ raceKm: v ? rd : undefined, raceTime: v })} />
          <p className="foot-note">{rc.src === 'chrono' ? 'Tes allures sont calculées depuis ce chrono.' : rc.src === 'effort' ? 'Sans chrono, tes allures sont calculées depuis tes meilleurs efforts Strava (5 km, 10 km…).' : rc.src === 'fc' ? 'Sans chrono, tes allures sont estimées depuis ta FC et ton allure sur tes sorties Strava.' : rc.src === 'strava' ? 'Sans chrono, tes allures sont estimées depuis ton allure moyenne Strava.' : 'Sans chrono ni Strava, tes allures sont estimées depuis ton niveau.'}</p>
        </>
      )}
      <div className="lv-sub">Tes allures d'entraînement</div>
      <div className="tiles two">
        <Tile label="Endurance" value={`${fmtPace(P.E[0])}–${fmtPace(P.E[1])}`} unit={'\u00a0/km'} sub="80 % de tes km" c="#3fbf7f" />
        <Tile label="Seuil" value={fmtPace(P.T[0])} unit={'\u00a0/km'} sub="séances de seuil" c="#f08a24" />
        <Tile label="VMA" value={fmtPace(P.I[0])} unit={'\u00a0/km'} sub="fractionné court" c="#e5484d" />
        {race ? <Tile label="Allure objectif" value={fmtPace(rc.racePace)} unit={'\u00a0/km'} sub={fmtTime(rc.plannedTime)} c={SPORTS.run.color} />
          : <Tile label="Prédiction 10 km" value={fmtTime(raceTime(rc.cur, 10))} sub="avec ta forme actuelle" c={SPORTS.run.color} />}
      </div>
      {race && (
        <>
          <Feasibility rc={rc} g={g} W={W} />
          {!compact && <p className="foot-note">Prépa de {W} semaines : volume jusqu'à ~{runPeakKm(+g.km, L)}{'\u00a0'}km/sem, sortie longue jusqu'à ~{runLongKm(+g.km, L)}{'\u00a0'}km, séances à ton allure objectif dans les dernières semaines.</p>}
        </>
      )}
    </>
  )
}

function Feasibility({ rc, g, W }) {
  return <>{feasText({ rc, g, W })}{rc.volFactor > 1 && <p className="foot-note">Temps calculés pour ~{Math.round(rc.peakKm)}{'\u00a0'}km par semaine au pic : avec plus de volume, tu irais plus vite sur {+g.km >= 30 ? 'marathon' : 'semi'}.</p>}</>
}
function feasText({ rc, g, W }) {
  const now = fmtTime(rc.curTime)
  if (rc.feas === 'none') return <p className="tip">Avec ta forme actuelle, tu ferais ~<b>{now}</b>. Le plan vise <b>{fmtTime(rc.plannedTime)}</b> en {W}{'\u00a0'}semaines.</p>
  if (rc.feas === 'easy') return <p className="tip">Ton objectif ({fmtTime(g.time)}) est déjà à ta portée : avec ta forme actuelle, tu ferais ~<b>{now}</b>. Tu peux viser plus vite, ou garder de la marge.</p>
  if (rc.feas === 'ok') return <p className="tip">Objectif réaliste : tu ferais ~<b>{now}</b> aujourd'hui, et {W}{'\u00a0'}semaines suffisent pour viser <b>{fmtTime(g.time)}</b>.</p>
  if (rc.feas === 'hard') return <p className="alert warn small">Objectif ambitieux : tu ferais ~<b>{now}</b> aujourd'hui. {W}{'\u00a0'}semaines, c'est juste pour {fmtTime(g.time)} : le plan vise <b>{fmtTime(rc.plannedTime)}</b> et tu pourras accélérer le jour J si tout va bien.</p>
  return <p className="alert warn small">Objectif peu réaliste en {W}{'\u00a0'}semaines : tu ferais ~<b>{now}</b> aujourd'hui. Le plan vise <b>{fmtTime(rc.plannedTime)}</b>, déjà un beau progrès. Pour {fmtTime(g.time)}, prévois une prépa plus longue.</p>
}
