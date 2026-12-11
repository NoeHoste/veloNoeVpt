import { useState } from 'react'
import { TEST_WEEKS, TEST_B_HR, SESSIONS, ZONE_COLORS } from '../data/plan'
import { ddmm, localDate, fmtKm, km, fmtSpeed, fmtDur } from '../lib/stats'
import { HistoryBars } from './Charts'
import { load, save } from '../lib/storage'

const num = (v) => (v === '' || v == null ? undefined : +String(v).replace(',', '.'))

export default function Progress({ stats, settings, setSettings, onOpenActivity }) {
  const [tests, setTests] = useState(() => load('tests', {}))
  const set = (k, field, v) => { const n = { ...tests, [k]: { ...tests[k], [field]: num(v) } }; setTests(n); save('tests', n) }
  const ridesOn = (d) => stats.rides.filter((a) => localDate(a) === d)
  const s1 = tests.S1 || {}

  const delta = (k, f, unit, dec = 1) => {
    const v = tests[k]?.[f], b = s1[f]
    if (k === 'S1' || v == null || b == null) return null
    const d = v - b
    return <span className={d >= 0 ? 'pos' : 'neg'}>{d >= 0 ? '+' : ''}{d.toFixed(dec).replace('.', ',')} {unit}</span>
  }

  return (
    <div className="stack">
      <section className="card">
        <h2>Tests de progression</h2>
        <p className="muted small">Même parcours plat en aller-retour, même vélo, même pression, même heure, même repas, 48 h sans séance dure. Attendu entre S1 et S12 : plus de distance au test A et +1 à 2 km/h au test B.</p>
        <div className="tests">
          {TEST_WEEKS.map((t) => {
            const v = tests[t.key] || {}
            const ra = ridesOn(t.a), rb = ridesOn(t.b)
            return (
              <div key={t.key} className="test-card">
                <div className="test-head"><b>{t.key}</b><span className="muted small">A le {ddmm(t.a)} · B le {ddmm(t.b)}</span></div>
                <div className="test-grid">
                  <label>FCS (bpm)<input inputMode="numeric" value={v.fcs ?? ''} onChange={(e) => set(t.key, 'fcs', e.target.value)} placeholder="FC moy. 20 dern. min" /></label>
                  <label>Distance 30 min (km)<input inputMode="decimal" value={v.dist ?? ''} onChange={(e) => set(t.key, 'dist', e.target.value)} placeholder="ex. 15,2" /></label>
                  <label>Vitesse test A (km/h)<input inputMode="decimal" value={v.speedA ?? ''} onChange={(e) => set(t.key, 'speedA', e.target.value)} /></label>
                  <label>Vitesse test B à {TEST_B_HR} bpm (km/h)<input inputMode="decimal" value={v.speedB ?? ''} onChange={(e) => set(t.key, 'speedB', e.target.value)} /></label>
                  <label>Température / vent<input value={v.meteo ?? ''} onChange={(e) => { const n = { ...tests, [t.key]: { ...v, meteo: e.target.value } }; setTests(n); save('tests', n) }} placeholder="ex. 6 °C, vent faible" /></label>
                </div>
                {t.key !== 'S1' && (v.dist || v.speedB) && (
                  <div className="test-delta">vs S1 : {delta(t.key, 'dist', 'km au test A', 2)} {delta(t.key, 'speedB', 'km/h au test B')}</div>
                )}
                {v.fcs && Math.abs(v.fcs - settings.fcs) > 0 && (
                  <button className="btn small" onClick={() => setSettings({ ...settings, fcs: v.fcs })}>
                    Recalculer mes zones avec FCS {v.fcs} {Math.abs(v.fcs - settings.fcs) > 3 ? '(écart > 3 bpm)' : ''}
                  </button>
                )}
                {[...ra, ...(t.b !== t.a ? rb : [])].map((a) => (
                  <button key={a.id} className="ride-chip" onClick={() => onOpenActivity(a)}>
                    Strava {ddmm(localDate(a))} : {a.name} · {fmtKm(km(a.distance))} km · {fmtSpeed(a.avg_speed)}{a.avg_hr ? ` · ${Math.round(a.avg_hr)} bpm` : ''}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
        <p className="tip">Une FCS qui monte n'est ni un progrès ni un recul : elle recale simplement les zones.</p>
      </section>

      <section className="card">
        <h2>Tes zones actuelles (FCS {settings.fcs})</h2>
        <div className="zones">
          {stats.zones.map((z, i) => (
            <div key={z.id} className="zone" style={{ '--z': ZONE_COLORS[i] }}>
              <span className="zname">{z.name}</span>
              <b>{i === 0 ? `< ${z.bpmHi}` : i === 4 ? `≥ ${z.bpmLo}` : `${z.bpmLo}–${z.bpmHi - 1}`}</b>
              <span className="muted">RPE {z.rpe} · {z.use}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Répartition FC semaine par semaine</h2>
        <div className="week-zones">
          {stats.weeks.filter((w) => w.zones.total > 0).map((w) => (
            <div key={w.n} className="wz">
              <span>S{w.n}</span>
              <div className="zbar">{w.zones.share.map((s, i) => s > 0 && <i key={i} style={{ width: `${s * 100}%`, background: ZONE_COLORS[i] }} />)}</div>
              <b>{Math.round((w.zones.share[0] + w.zones.share[1]) * 100)} %</b>
            </div>
          ))}
          {!stats.weeks.some((w) => w.zones.total > 0) && <p className="muted small">Apparaîtra dès la première sortie avec cardio du plan.</p>}
        </div>
        <p className="muted small">% = part du temps en Z1+Z2 (objectif ~80 %). {stats.planZones.approx > 0 && `${stats.planZones.approx} sortie(s) estimée(s) via la FC moyenne en attendant le détail.`}</p>
      </section>

      <section className="card">
        <h2>Heures de vélo (12 dernières semaines)</h2>
        <HistoryBars history={stats.history} />
      </section>

      {['testA', 'testB'].map((k) => (
        <section key={k} className="card">
          <h2>{SESSIONS[k].title}</h2>
          <dl className="dl">{SESSIONS[k].items.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
        </section>
      ))}
    </div>
  )
}
