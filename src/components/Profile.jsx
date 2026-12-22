import { useMemo, useState } from 'react'
import Ico from './Icons'
import { getConfig, setConfig, startAuth, disconnect, redirectUri, setManualRefreshToken } from '../lib/strava'
import { downloadFile, load } from '../lib/storage'
import { SPORTS, PHASES, fmtMin, zoneLabel, ZONE_COLORS } from '../data/sports'
import { km, ddmm } from '../lib/stats'
import { fuelFor, fmtClock, itemsLabel } from '../lib/fueling'
import { freqOf } from '../lib/setup'
import { getAiKey, setAiKey } from '../lib/aiKey'
import SportIcon from './SportIcon'
import PowerSettings from './PowerSettings'
import Tile from './Tile'
import { estimateFtp } from '../lib/level'
import { ftpFromCurve } from '../lib/measures'
import { addDays, todayISO } from '../lib/dates'
import { goalOf, goalTitle, raceTitle, mainRace } from '../lib/goals'
import { triOn, triTitle } from '../lib/tri'
import { getIcuKey, setIcuKey, series } from '../lib/intervals'
import { FORM_STATE } from '../lib/load'
import WellnessSheet from './WellnessSheet'

// Mini-graphique en barres des 14 derniers jours (le dernier jour plus marqué)
function Spark({ values, label, fmt, onOpen }) {
  const v = values.filter((x) => x != null)
  if (v.length < 2) return null
  const max = Math.max(...v), min = Math.min(...v), lo = Math.max(0, max > min ? min - (max - min) * 0.6 : min * 0.8)
  const avg = v.reduce((s, x) => s + x, 0) / v.length
  return (
    <button className="spark" onClick={onOpen}>
      <div className="spark-head"><span>{label}<Ico n="chevron" size={13} /></span><b>{fmt(avg)}<small> moy. 14 j</small></b></div>
      <div className="spark-bars">
        {values.map((x, i) => <i key={i} className={i === values.length - 1 ? 'last' : ''} style={{ height: x == null ? 0 : `${Math.max(8, ((x - lo) / (max - lo || 1)) * 100)}%` }} />)}
      </div>
    </button>
  )
}

// Intervals.icu : clé API pour le sommeil, la VFC et la FC au repos de la montre
function IcuSettings({ icu, onSync }) {
  const [k, setK] = useState(getIcuKey())
  const [show, setShow] = useState(false)
  const connect = () => { setIcuKey(k); onSync(true) }
  return (
    <section className="card">
      <div className="sec-head"><h2>Intervals.icu</h2>{icu.on ? <span className={'status ' + (icu.error ? 'bad' : 'ok')}>{icu.error ? 'Erreur' : 'Connecté'}</span> : <span className="status muted">Optionnel</span>}</div>
      {icu.on ? (
        <>
          <div className="srow info-row">
            <span className="srow-icon"><Ico n="heart" size={19} /></span>
            <span className="srow-main"><b>Sommeil, VFC, FC au repos</b><span className="srow-meta">{icu.at ? `Synchro ${new Date(icu.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}` : 'Pas encore synchronisé'}</span></span>
          </div>
          {icu.error && <p className="alert danger">{icu.error}</p>}
          <div className="btn-row"><button className="btn ghost small wide" onClick={() => onSync(true)} disabled={icu.busy}><Ico n="sync" size={16} />{icu.busy ? 'Synchro…' : 'Synchroniser'}</button></div>
          <div className="slist">
            <MenuRow icon="close" title="Déconnecter Intervals.icu" sub="Les données de récupération sont effacées de cet appareil" danger onClick={() => { setIcuKey(''); setK(''); onSync() }} />
          </div>
        </>
      ) : (
        <>
          <div className="slist steps-list">
            <InfoRow n="1" title="Crée un compte gratuit" sub={<>Sur <a href="https://intervals.icu" target="_blank" rel="noreferrer">intervals.icu</a>, puis connecte ta montre (COROS, Garmin, Polar…)</>} />
            <InfoRow n="2" title="Copie ta clé API" sub="Settings → Developer Settings → API Key" />
            <InfoRow n="3" title="Colle-la ici" sub="Elle reste uniquement sur cet appareil" />
          </div>
          <div className="calc-input">
            <input type={show ? 'text' : 'password'} value={k} onChange={(e) => setK(e.target.value)} placeholder="Clé API" autoComplete="off" />
            <button className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Masquer la clé' : 'Afficher la clé'}><Ico n={show ? 'eyeOff' : 'eye'} /></button>
          </div>
          <button className="btn ghost" style={{ width: '100%' }} disabled={!k.trim()} onClick={connect}>Connecter</button>
          <p className="foot-note">Tu verras ta récupération de la nuit dans Aujourd'hui. Sans connexion, rien ne s'affiche.</p>
        </>
      )}
    </section>
  )
}

// Ma forme : récupération (Intervals.icu) et forme / fatigue (Strava), sur 14 jours
function HealthSection({ wellness, icu, form, goConnect }) {
  const has = icu.on && Object.keys(wellness).length > 0
  const s = (k) => series(wellness, k)
  const last = (k) => { const v = s(k).filter((x) => x != null); return v[v.length - 1] }
  const st = form?.has && FORM_STATE[form.state]
  const [open, setOpen] = useState(null)
  return (
    <section className="card" id="dash-health">
      <div className="sec-head"><h2>Ma forme</h2>{has && <span className="muted small">14 derniers jours</span>}</div>
      {st && form.ctl >= 5 && (
        <div className="tiles three">
          <Tile label="Forme" value={form.ctl} sub={'6\u00a0semaines'} />
          <Tile label="Fatigue" value={form.atl} sub={'7\u00a0jours'} />
          <Tile label="Fraîcheur" value={(form.tsb > 0 ? '+' : form.tsb < 0 ? '−' : '') + Math.abs(form.tsb)} sub={st[0]} />
        </div>
      )}
      {has ? (
        <div className="spark-grid">
          <Spark label="Sommeil" values={s('sleep')} fmt={(v) => fmtMin(Math.round(v))} onOpen={() => setOpen('sleep')} />
          <Spark label="VFC" values={s('hrv')} fmt={(v) => `${Math.round(v)}\u00a0ms`} onOpen={() => setOpen('hrv')} />
          <Spark label="FC au repos" values={s('rhr')} fmt={(v) => `${Math.round(v)}\u00a0bpm`} onOpen={() => setOpen('rhr')} />
          {last('vo2max') ? <Spark label="VO2max" values={s('vo2max')} fmt={(v) => Math.round(v)} onOpen={() => setOpen('vo2max')} /> : <Spark label="Pas" values={s('steps')} fmt={(v) => Math.round(v).toLocaleString('fr-BE')} onOpen={() => setOpen('steps')} />}
        </div>
      ) : (
        <p className="empty-line">{icu.on ? 'Pas encore de données de récupération.' : <>Sommeil, VFC et FC au repos : données non disponibles. <button className="link small" onClick={goConnect}>Connecter Intervals.icu</button></>}</p>
      )}
      {open && <WellnessSheet metric={open} wellness={wellness} onClose={() => setOpen(null)} />}
    </section>
  )
}

function AiSettings() {
  const [k, setK] = useState(getAiKey())
  const [show, setShow] = useState(false)
  return (
    <section className="card">
      <div className="sec-head"><h2>Analyse IA des repas</h2>{k ? <span className="status ok">Clé enregistrée</span> : <span className="status muted">Optionnel</span>}</div>
      <div className="srow info-row" style={{ '--c': 'var(--gym)' }}>
        <span className="srow-icon"><Ico n="key" size={19} /></span>
        <span className="srow-main"><b>Clé API Anthropic</b><span className="srow-meta">Estime un repas d'après sa photo et ta description</span></span>
      </div>
      <div className="calc-input">
        <input type={show ? 'text' : 'password'} value={k} onChange={(e) => { setK(e.target.value); setAiKey(e.target.value) }} placeholder="sk-ant-…" autoComplete="off" />
        <button className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Masquer la clé' : 'Afficher la clé'}><Ico n={show ? 'eyeOff' : 'eye'} /></button>
      </div>
      <p className="foot-note">Crée-la sur <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">platform.claude.com</a> (quelques centimes par analyse). Elle reste dans ce navigateur ; la photo et la description sont envoyées à Anthropic.</p>
      {k && <button className="link small danger-txt" onClick={() => { setK(''); setAiKey('') }}>Effacer la clé</button>}
    </section>
  )
}


// Ligne d'information (icône ou numéro dans une pastille)
const InfoRow = ({ icon, n, c, title, sub }) => (
  <div className="srow info-row" style={{ '--c': c }}>
    <span className="srow-icon">{n ? <b>{n}</b> : <Ico n={icon} size={19} />}</span>
    <span className="srow-main"><b>{title}</b>{sub && <span className="srow-meta">{sub}</span>}</span>
  </div>
)

// Ligne de menu : même forme que les séances du calendrier
const MenuRow = ({ icon, title, sub, onClick, disabled, danger }) => (
  <button className={'srow menu-row ' + (danger ? 'danger' : '')} onClick={onClick} disabled={disabled}>
    <span className="srow-icon"><Ico n={icon} size={19} /></span>
    <span className="srow-main"><b>{title}</b>{sub && <span className="srow-meta">{sub}</span>}</span>
    <span className="srow-st"><Ico n="chevron" size={16} /></span>
  </button>
)

function exportCSV(activities) {
  const cols = ['date', 'nom', 'type', 'km', 'temps_mouvement_min', 'denivele_m', 'vitesse_kmh', 'fc_moy', 'fc_max', 'watts_moy', 'strava_id']
  const rows = activities.map((a) => [
    a.start_local.replace('T', ' ').slice(0, 16), `"${a.name.replace(/"/g, '""')}"`, a.sport_type,
    km(a.distance).toFixed(2), Math.round((a.moving_time || 0) / 60), Math.round(a.elevation || 0), ((a.avg_speed || 0) * 3.6).toFixed(1),
    a.avg_hr ? Math.round(a.avg_hr) : '', a.max_hr ? Math.round(a.max_hr) : '', a.avg_watts ? Math.round(a.avg_watts) : '', a.id
  ].join(';'))
  downloadFile('activites-strava.csv', '﻿' + [cols.join(';'), ...rows].join('\n'), 'text/csv;charset=utf-8')
}

function exportICS(plan, setup) {
  const esc = (s) => s.replace(/[,;\\]/g, (m) => '\\' + m)
  const ev = plan.sessions.map((s) => {
    const ds = s.date.replace(/-/g, '')
    const next = new Date(s.date + 'T12:00:00'); next.setDate(next.getDate() + 1)
    const de = next.toISOString().slice(0, 10).replace(/-/g, '')
    const f = fuelFor(s, setup)
    const fuel = f && f.total ? `\\nRavito (${f.total} g) : ${f.intakes.map((x) => `${fmtClock(x.t)} ${itemsLabel(x.items)}`).join(' · ')}` : ''
    const steps = s.steps.map((x) => `${x.label}${x.min ? ` (${fmtMin(x.min)})` : ''}${x.sets ? ` ${x.sets}` : ''}${x.zone ? ` ${x.zone}` : ''}`).join('\\n')
    return ['BEGIN:VEVENT', `UID:${s.id}@plan-sport`, `DTSTAMP:${plan.created.replace(/-/g, '')}T000000Z`, `DTSTART;VALUE=DATE:${ds}`, `DTEND;VALUE=DATE:${de}`,
      `SUMMARY:${esc(`${SPORTS[s.sport].short || SPORTS[s.sport].label} : ${s.title} (${fmtMin(s.min)})`)}`,
      `DESCRIPTION:${esc(steps + fuel)}`, 'END:VEVENT'].join('\r\n')
  })
  downloadFile('mon-plan.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlanSport//FR', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n'), 'text/calendar')
}

export default function Profile({ stats, wellness = {}, icu = {}, onIcuSync, measures, setup, plan, week, connected, athlete, activities, onSync, syncing, lastSync, installPrompt, onInstall, settings, setSettings, zones, onEditPlan, onToggleNutrition, onReset }) {
  const [cfg, setCfg] = useState(getConfig())
  const [manual, setManual] = useState('')
  const ready = cfg.clientId && cfg.clientSecret
  const update = (k, v) => { const c = { ...cfg, [k]: v.trim() }; setCfg(c); setConfig(c) }
  const ftpEstimate = useMemo(() => {
    const from = addDays(todayISO(), -84), e = estimateFtp(activities.filter((a) => a.start_local.slice(0, 10) >= from)), c = ftpFromCurve(measures)
    return c ? { ...e, ftp: c, src: 'curve' } : { ...e, src: e.ftp ? 'np' : null }
  }, [activities, measures])
  const race = mainRace(setup, addDays(plan.start, -1))
  const perWeek = setup.sports.reduce((n, sp) => n + freqOf(setup, sp), 0)
  const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <div className="muted small">{connected && athlete ? `${athlete.firstname || ''} ${athlete.lastname || ''}`.trim() : 'Mon espace'}</div>
          <h1>Tableau de bord</h1>
        </div>
        {week && <span className="phase-tag" style={{ '--c': PHASES[week.phase]?.color }}>S{week.n} · {week.phase}</span>}
      </div>

      <nav className="chip-row dash-nav">
        {[['dash-health', 'Ma forme'], ['dash-plan', 'Mon plan'], ['dash-hr', 'Cardio'], ['dash-food', 'Nutrition'], ['dash-links', 'Connexions'], ['dash-app', "L'app"]].map(([id, l]) => (
          <button key={id} className="chip" onClick={() => go(id)}>{l}</button>
        ))}
      </nav>

      <HealthSection wellness={wellness} icu={icu} form={stats?.form} goConnect={() => go('dash-icu')} />

      <section id="dash-plan" className="hero-s" style={{ '--c': PHASES[week?.phase]?.color || SPORTS[setup.sports[0]]?.color }}>
        <button className="hero-s-main" onClick={() => onEditPlan('overview')}>
          <div className="hero-s-top"><span>Mon plan</span><span className="hero-kind">{race ? 'Objectif principal' : 'Objectifs'}</span></div>
          <div className="hero-s-title">{race ? raceTitle(race.sport, race.goal) : triOn(setup) ? triTitle(setup) : `${plan.weeks.length}\u00a0semaines d'entraînement`}</div>
          <div className="hero-s-kpis">
            <div><b>{plan.weeks.length}</b><small>semaines</small></div>
            <div><b>{perWeek}</b><small>séances / sem.</small></div>
            <div><b>{ddmm(plan.start)} → {ddmm(plan.end)}</b><small>dates</small></div>
          </div>
          <div className="hero-sports">
            {setup.sports.map((sp) => (
              <span key={sp}><SportIcon sport={sp} size={15} />{SPORTS[sp].short || SPORTS[sp].label} · {freqOf(setup, sp)}×{triOn(setup) && sp !== 'gym' ? '' : ` · ${goalTitle(sp, goalOf(setup, sp))}`}</span>
            ))}
          </div>
        </button>
        <div className="hero-s-foot"><button className="hero-s-cta" onClick={() => onEditPlan('overview')}>Modifier mon plan ›</button></div>
      </section>


      <section className="card" id="dash-hr">
        <div className="sec-head"><h2>Cardio et zones</h2></div>
        <div className="tiles two">
          <label className="tile input-tile" style={{ '--c': 'var(--bad)' }}><span>FC max</span><input inputMode="numeric" value={settings.fcmax || ''} onChange={(e) => setSettings({ ...settings, fcmax: +e.target.value || '', manual: true })} /><small>bpm</small></label>
          <label className="tile input-tile" style={{ '--c': 'var(--bad)' }}><span>Au repos</span><input inputMode="numeric" value={settings.restHr ?? ''} placeholder="—" onChange={(e) => setSettings({ ...settings, restHr: e.target.value ? +e.target.value : undefined })} /><small>{settings.restHr ? 'bpm' : 'facultatif, au réveil'}</small></label>
          {(setup.sports.includes('bike') || !setup.sports.includes('run')) && <label className="tile input-tile" style={{ '--c': 'var(--bike)' }}><span>Seuil vélo</span><input inputMode="numeric" value={settings.fcs || ''} onChange={(e) => setSettings({ ...settings, fcs: +e.target.value || '', manual: true })} /><small>bpm</small></label>}
          {setup.sports.includes('run') && <label className="tile input-tile" style={{ '--c': 'var(--run)' }}><span>Seuil course</span><input inputMode="numeric" value={settings.fcsRun || ''} placeholder={String(zones.run?.[4]?.bpmLo || '')} onChange={(e) => setSettings({ ...settings, fcsRun: +e.target.value || '', manual: true })} /><small>{settings.fcsRun ? 'bpm' : 'bpm · estimé'}</small></label>}
        </div>
        <details className="adv">
        <summary>Voir mes zones</summary>
        {[['bike', 'Vélo', zones], ['run', 'Course', zones.run]].filter(([sp]) => setup.sports.includes(sp) || (sp === 'bike' && !setup.sports.includes('run'))).map(([sp, label, zs], _, all) => (
          <div key={sp}>
            {all.length > 1 && <div className="group-head">{label}</div>}
            <div className="zone-list">
              {zs.map((z, i) => <div key={z.id} className="zone-row" style={{ '--z': ZONE_COLORS[i] }}><b>{z.id}</b><span>{z.feel}</span><span className="muted">{zoneLabel(z, i)}</span></div>)}
            </div>
          </div>
        ))}
        </details>
        {setup.sports.includes('bike') && (
          <details className="adv">
            <summary>Puissance à vélo{settings.basis === 'power' && settings.ftp ? ` · FTP ${settings.ftp}\u00a0W` : ''}</summary>
            <PowerSettings settings={settings} setSettings={setSettings} estimate={ftpEstimate} showZones />
          </details>
        )}
      </section>

      <section className="card" id="dash-food">
        <div className="sec-head"><h2>Nutrition</h2></div>
        <label className="srow info-row toggle-row" style={{ '--c': 'var(--ok)' }}>
          <span className="srow-icon"><Ico n="bowl" size={19} /></span>
          <span className="srow-main"><b>Onglet Nutrition</b><span className="srow-meta">{setup.nutrition ? 'Calories et macros calées sur tes séances, journal et portions' : 'Active-le pour tes objectifs caloriques jour par jour'}</span></span>
          <span className="switch"><input type="checkbox" checked={!!setup.nutrition} onChange={(e) => onToggleNutrition(e.target.checked)} /><i /></span>
        </label>
      </section>
      {setup.nutrition && <AiSettings />}

      <h2 className="dash-title" id="dash-links">Connexions</h2>
      <section className="card" id="dash-strava">
        <div className="sec-head"><h2>Strava</h2>{connected ? <span className="status ok">Connecté</span> : <span className="status muted">Non connecté</span>}</div>
        {connected ? (
          <>
            <div className="srow info-row" style={{ '--c': '#fc4c02' }}>
              {athlete?.profile_medium ? <img className="srow-avatar" src={athlete.profile_medium} alt="" /> : <span className="srow-icon"><Ico n="sync" size={19} /></span>}
              <span className="srow-main"><b>{athlete ? `${athlete.firstname} ${athlete.lastname}` : 'Compte connecté'}</b><span className="srow-meta">{activities.length} activités · synchro {lastSync ? new Date(lastSync).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : '—'}</span></span>
            </div>
            <div className="btn-row">
              <button className="btn ghost small wide" onClick={() => onSync(false)} disabled={syncing}><Ico n="sync" size={16} />{syncing ? 'Synchro…' : 'Synchroniser'}</button>
              <button className="btn ghost small wide" onClick={() => onSync(true)} disabled={syncing}>Tout resynchroniser</button>
            </div>
            <div className="slist">
              <MenuRow icon="close" title="Déconnecter Strava" sub="Tes activités restent sur cet appareil" danger onClick={() => { disconnect(); window.location.reload() }} />
            </div>
          </>
        ) : (
          <>
            <div className="slist steps-list">
              <InfoRow n="1" c="#fc4c02" title="Crée une application Strava" sub={<>Sur <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">strava.com/settings/api</a>, catégorie « Training »</>} />
              <InfoRow n="2" c="#fc4c02" title="Domaine de retour" sub={<code>{window.location.hostname}</code>} />
              <InfoRow n="3" c="#fc4c02" title="Colle le Client ID et le Secret" sub="Ils restent uniquement sur cet appareil" />
            </div>
            <label className="field">Client ID<input value={cfg.clientId} onChange={(e) => update('clientId', e.target.value)} inputMode="numeric" /></label>
            <label className="field">Client Secret<input type="password" autoComplete="off" value={cfg.clientSecret} onChange={(e) => update('clientSecret', e.target.value)} /></label>
            <button className="btn strava" disabled={!ready} onClick={startAuth}>Connecter avec Strava</button>
            <p className="foot-note">Adresse de retour : <code>{redirectUri()}</code></p>
            <details className="adv">
              <summary>Avancé : coller un refresh token</summary>
              <div className="calc-input">
                <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="refresh_token" />
                <button className="btn small" disabled={!ready || !manual} onClick={() => { setManualRefreshToken(manual.trim()); onSync(true) }}>OK</button>
              </div>
            </details>
          </>
        )}
      </section>


      <div id="dash-icu"><IcuSettings icu={icu} onSync={onIcuSync} /></div>

      <section className="card" id="dash-app">
        <div className="sec-head"><h2>L'app et mes données</h2></div>
        {installPrompt && <button className="btn" style={{ width: '100%' }} onClick={onInstall}>Installer l'app</button>}
        <div className="slist menu-list">
          {!installPrompt && <InfoRow icon="phone" c="var(--text)" title="Installer l'app" sub="iPhone : Partager → « Sur l'écran d'accueil » · Android : menu ⋮ → « Installer »" />}
          <MenuRow icon="calendar" title="Exporter le plan" sub="Fichier .ics pour ton agenda" onClick={() => exportICS(plan, setup)} />
          <MenuRow icon="download" title="Activités Strava" sub="Tableau .csv" disabled={!activities.length} onClick={() => exportCSV(activities)} />
          <MenuRow icon="download" title="Sauvegarde complète" sub="Plan, réglages et nutrition (.json)" onClick={() => downloadFile('plan-sauvegarde.json', JSON.stringify({ setup, settings, plan, excluded: load('excluded', []), nutrition: { profile: load('nutri.profile', {}), weights: load('nutri.weights', {}), gym: load('nutri.gym', {}), journal: load('nutri.log', {}) } }, null, 2))} />
          <MenuRow icon="trash" title="Recommencer de zéro" sub="Tes activités et ton journal sont gardés" danger onClick={() => { if (confirm('Supprimer ton plan et recommencer l\'onboarding ? Tes activités Strava et ton journal des repas sont gardés.')) onReset() }} />
        </div>
      </section>
    </div>
  )
}
