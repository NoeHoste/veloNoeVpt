// Résultat d'une séance de test (A4) : met à jour FTP, seuils, VDOT ou CSS, puis recalcule la suite du plan
import { useState } from 'react'
import { parseTime, fmtTime, vdotOf, raceTime } from '../lib/goals'
import { fmtPace } from '../lib/level'
import { addDays, todayISO } from '../lib/dates'
import { generatePlan } from '../lib/planGen'
import { mergeFuture } from '../lib/planStore'

const dec = (v) => parseFloat(String(v || '').replace(',', '.')) || 0

export default function TestResult({ session: s, setup, plan, settings, setSettings, onSetup, onPlan }) {
  const [f, setF] = useState({})
  const [done, setDone] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const lv = setup.levels?.[s.sport] || {}
  let res = null
  if (s.sport === 'bike') {
    const p = dec(f.p), hr = dec(f.hr)
    if (p >= 60 && p <= 600) res = { ftp: Math.round(p * 0.95 / 5) * 5, hr: hr >= 100 && hr <= 210 ? Math.round(hr) : null }
  } else if (s.sport === 'run') {
    const km = dec(f.km), hr = dec(f.hr)
    if (km >= 3 && km <= 12) res = { km, vd: Math.round(vdotOf(km, 1800) * 10) / 10, hr: hr >= 100 && hr <= 215 ? Math.round(hr) : null }
  } else {
    const t4 = parseTime(f.t4), t2 = parseTime(f.t2)
    if (t4 > 0 && t2 > 0 && t4 > t2 * 1.6 && t4 < t2 * 2.6) res = { css: Math.round((t4 - t2) / 2) }
  }

  const apply = () => {
    let st = { ...settings, manual: true }, levels = { ...setup.levels }
    if (s.sport === 'bike') { if (res.ftp) st.ftp = res.ftp; if (res.hr) st.fcs = res.hr }
    if (s.sport === 'run') { levels.run = { ...lv, raceKm: res.km, raceTime: 1800 }; if (res.hr) st.fcsRun = res.hr }
    if (s.sport === 'swim') levels.swim = { ...lv, css: res.css }
    setSettings(st)
    const next = { ...setup, levels, lastTest: { ...(setup.lastTest || {}), [s.sport]: s.date } }
    onSetup(next)
    // à partir du lendemain du test (ou d'aujourd'hui si le test est plus ancien)
    const from = [todayISO(), addDays(s.date, 1)].sort()[1]
    onPlan(mergeFuture(plan, generatePlan(next, todayISO(), plan), from), 'solo')
    setDone('Réglages mis à jour, la suite du plan est recalculée.')
  }

  return (
    <div className="ss-sec">
      <h4>Résultat du test</h4>
      {s.sport === 'bike' && (
        <div className="grid2">
          <label className="field">Puissance moy. 20 min (W)<input inputMode="numeric" value={f.p || ''} onChange={set('p')} /></label>
          <label className="field">FC moy. 10 dern. min<input inputMode="numeric" value={f.hr || ''} onChange={set('hr')} placeholder="facultatif" /></label>
        </div>
      )}
      {s.sport === 'run' && (
        <div className="grid2">
          <label className="field">Distance en 30 min (km)<input inputMode="decimal" value={f.km || ''} onChange={set('km')} /></label>
          <label className="field">FC moy. 20 dern. min<input inputMode="numeric" value={f.hr || ''} onChange={set('hr')} placeholder="facultatif" /></label>
        </div>
      )}
      {s.sport === 'swim' && (
        <div className="grid2">
          <label className="field">Temps du 400 m<input value={f.t4 || ''} onChange={set('t4')} placeholder="7:20" /></label>
          <label className="field">Temps du 200 m<input value={f.t2 || ''} onChange={set('t2')} placeholder="3:30" /></label>
        </div>
      )}
      {res && !done && (
        <p className="small">
          {s.sport === 'bike' && <>FTP ≈ <b>{res.ftp}{'\u00a0'}W</b>{res.hr ? <> · seuil vélo <b>{res.hr}{'\u00a0'}bpm</b></> : null}</>}
          {s.sport === 'run' && <>Forme : VDOT <b>{res.vd}</b> (≈ {fmtTime(Math.round(raceTime(res.vd, 5)))} sur 5{'\u00a0'}km){res.hr ? <> · seuil course <b>{res.hr}{'\u00a0'}bpm</b></> : null}</>}
          {s.sport === 'swim' && <>Allure seuil (CSS) : <b>{fmtPace(res.css)}{'\u00a0'}/100{'\u00a0'}m</b></>}
        </p>
      )}
      {res && !done && <button className="btn" onClick={apply}>Mettre à jour mes réglages</button>}
      {!res && <p className="foot-note">Entre ton résultat après le test : zones, allures et séances suivantes seront recalculées (les séances passées et celles que tu as modifiées restent).</p>}
      {done && <p className="alert small">{done}</p>}
    </div>
  )
}
