import { useMemo, useState } from 'react'
import Ico from './Icons'
import { getConfig, setConfig, startAuth, disconnect, redirectUri, setManualRefreshToken } from '../lib/strava'
import { downloadFile, load } from '../lib/storage'
import { SPORTS, LEVELS, PHASES, fmtMin, zoneLabel, ZONE_COLORS } from '../data/sports'
import { km, ddmm } from '../lib/stats'
import { fuelFor, fmtClock, itemsLabel } from '../lib/fueling'
import { fuelProducts, bottleCfg, bottlesLabel } from '../lib/setup'
import { getAiKey, setAiKey } from '../lib/aiKey'
import SportIcon from './SportIcon'
import PowerSettings from './PowerSettings'
import { estimateFtp } from '../lib/level'
import { addDays, todayISO } from '../lib/dates'

function AiSettings() {
  const [k, setK] = useState(getAiKey())
  const [show, setShow] = useState(false)
  return (
    <section className="card">
      <div className="sec-head"><h2>Analyse IA des repas</h2>{k ? <span className="status ok">Clé enregistrée</span> : <span className="status muted">Optionnel</span>}</div>
      <p className="muted small">Avec une clé API Anthropic, le journal estime un repas à partir de sa photo et de ta description. Sans clé, l'estimation se fait à partir du texte.</p>
      <div className="calc-input">
        <input type={show ? 'text' : 'password'} value={k} onChange={(e) => { setK(e.target.value); setAiKey(e.target.value) }} placeholder="sk-ant-…" autoComplete="off" />
        <button className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Masquer la clé' : 'Afficher la clé'}><Ico n={show ? 'eyeOff' : 'eye'} /></button>
      </div>
      <p className="muted small">Crée la clé sur <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">platform.claude.com</a> (facturée à l'usage, quelques centimes par analyse). Elle reste dans ce navigateur. La photo et la description sont envoyées à Anthropic.</p>
      {k && <button className="btn ghost small" onClick={() => { setK(''); setAiKey('') }}>Effacer la clé</button>}
    </section>
  )
}

const GOAL_LABEL = { health: 'Forme', progress: 'Progresser', event: 'Objectif course' }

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

export default function Profile({ setup, plan, week, connected, athlete, activities, onSync, syncing, lastSync, installPrompt, onInstall, settings, setSettings, zones, onEditPlan, onToggleNutrition, onReset }) {
  const [cfg, setCfg] = useState(getConfig())
  const [manual, setManual] = useState('')
  const ready = cfg.clientId && cfg.clientSecret
  const update = (k, v) => { const c = { ...cfg, [k]: v.trim() }; setCfg(c); setConfig(c) }
  const ftpEstimate = useMemo(() => { const from = addDays(todayISO(), -84); return estimateFtp(activities.filter((a) => a.start_local.slice(0, 10) >= from)) }, [activities])
  const products = fuelProducts(setup)
  const perWeek = setup.sports.reduce((n, sp) => n + (setup.days[sp] || []).length, 0)

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <div className="muted small">{connected && athlete ? `${athlete.firstname || ''} ${athlete.lastname || ''}`.trim() : 'Réglages'}</div>
          <h1>Profil</h1>
        </div>
        {week && <span className="phase-tag" style={{ '--c': PHASES[week.phase]?.color }}>S{week.n} · {week.phase}</span>}
      </div>

      <section className="hero-s" style={{ '--c': PHASES[week?.phase]?.color || SPORTS[setup.sports[0]]?.color }}>
        <button className="hero-s-main" onClick={() => onEditPlan('sports')}>
          <div className="hero-s-top"><span>Mon plan</span><span className="hero-kind">{GOAL_LABEL[setup.goal.type] || 'Plan'}</span></div>
          <div className="hero-s-title">{setup.goal.type === 'event' && setup.goal.eventName ? setup.goal.eventName : `${plan.weeks.length}\u00a0semaines d'entraînement`}</div>
          <div className="hero-s-kpis">
            <div><b>{plan.weeks.length}</b><small>semaines</small></div>
            <div><b>{perWeek}</b><small>séances / sem.</small></div>
            <div><b>{ddmm(plan.start)} → {ddmm(plan.end)}</b><small>dates</small></div>
          </div>
          <div className="hero-sports">
            {setup.sports.map((sp) => (
              <span key={sp}><SportIcon sport={sp} size={15} />{SPORTS[sp].short || SPORTS[sp].label} · {(setup.days[sp] || []).length}{'\u00a0'}j · {LEVELS[(setup.levels[sp]?.n || 2) - 1].label}</span>
            ))}
          </div>
        </button>
        <div className="hero-s-foot"><button className="hero-s-cta" onClick={() => onEditPlan('sports')}>Modifier mon plan ›</button></div>
      </section>

      <section className="card">
        <div className="sec-head"><h2>Mon ravito</h2><button className="btn ghost small" onClick={() => onEditPlan('fuel')}>Modifier</button></div>
        <div className="bottles">
          {products.length ? products.map((p) => <span key={p.id} className="bottle">{p.name} · {p.g} g</span>) : <span className="muted small">Aucun produit renseigné</span>}
        </div>
        {setup.sports.includes('bike') && <p className="muted small">Bidons : {bottlesLabel(setup.fuel.bottles) || 'aucun'}{bottleCfg(setup.fuel.bottles).max ? ` · ${bottleCfg(setup.fuel.bottles).max} max par sortie` : ''}</p>}
        {setup.sports.includes('run') && bottlesLabel(setup.fuel.flasks) && <p className="muted small">Flasques : {bottlesLabel(setup.fuel.flasks)} · {bottleCfg(setup.fuel.flasks).max} max par sortie</p>}
      </section>

      <section className="card">
        <div className="sec-head"><h2>Fréquence cardiaque</h2></div>
        <div className="grid3">
          <label className="field">FC au seuil<input inputMode="numeric" value={settings.fcs || ''} onChange={(e) => setSettings({ ...settings, fcs: +e.target.value || '', manual: true })} /></label>
          <label className="field">FC max<input inputMode="numeric" value={settings.fcmax || ''} onChange={(e) => setSettings({ ...settings, fcmax: +e.target.value || '', manual: true })} /></label>
          <label className="field">FC au repos<input inputMode="numeric" value={settings.restHr ?? ''} placeholder="52" onChange={(e) => setSettings({ ...settings, restHr: e.target.value ? +e.target.value : undefined })} /></label>
        </div>
        <div className="zone-list">
          {zones.map((z, i) => <div key={z.id} className="zone-row" style={{ '--z': ZONE_COLORS[i] }}><b>{z.id}</b><span>{z.feel}</span><span className="muted">{zoneLabel(z, i)}</span></div>)}
        </div>
      </section>

      {setup.sports.includes('bike') && (
        <section className="card">
          <div className="sec-head"><h2>Puissance à vélo</h2></div>
          <PowerSettings settings={settings} setSettings={setSettings} estimate={ftpEstimate} showZones />
        </section>
      )}

      <section className="card">
        <div className="sec-head"><h2>Nutrition</h2>
          <label className="switch"><input type="checkbox" checked={!!setup.nutrition} onChange={(e) => onToggleNutrition(e.target.checked)} /><i /></label>
        </div>
        <p className="muted small">{setup.nutrition ? 'Objectifs caloriques calés sur tes séances, journal des repas et calculateur de portions.' : 'Active-la pour avoir tes objectifs caloriques jour par jour.'}</p>
      </section>

      <section className="card">
        <div className="sec-head"><h2>Strava</h2>{connected ? <span className="status ok">Connecté</span> : <span className="status muted">Non connecté</span>}</div>
        {connected ? (
          <>
            <div className="athlete">
              {athlete?.profile_medium && <img src={athlete.profile_medium} alt="" />}
              <div>
                <b>{athlete ? `${athlete.firstname} ${athlete.lastname}` : 'Compte connecté'}</b>
                <div className="muted small">{activities.length} activités · synchro {lastSync ? new Date(lastSync).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : '—'}</div>
              </div>
            </div>
            <div className="btn-row">
              <button className="btn small" onClick={() => onSync(false)} disabled={syncing}>{syncing ? 'Synchro…' : 'Synchroniser'}</button>
              <button className="btn ghost small" onClick={() => onSync(true)} disabled={syncing}>Tout resynchroniser</button>
              <button className="btn ghost small danger" onClick={() => { disconnect(); window.location.reload() }}>Déconnecter</button>
            </div>
            <button className="link small" onClick={() => onEditPlan('levels')}>Réévaluer mon niveau avec Strava ›</button>
          </>
        ) : (
          <>
            <ol className="steps small">
              <li>Sur <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">strava.com/settings/api</a>, crée une application (catégorie « Training »).</li>
              <li><b>Authorization Callback Domain</b> : <code>{window.location.hostname}</code></li>
              <li>Colle le <b>Client ID</b> et le <b>Client Secret</b> :</li>
            </ol>
            <label className="field">Client ID<input value={cfg.clientId} onChange={(e) => update('clientId', e.target.value)} inputMode="numeric" /></label>
            <label className="field">Client Secret<input type="password" autoComplete="off" value={cfg.clientSecret} onChange={(e) => update('clientSecret', e.target.value)} /></label>
            <button className="btn strava" disabled={!ready} onClick={startAuth}>Connecter avec Strava</button>
            <p className="muted small">Stockés uniquement sur cet appareil. Retour : <code>{redirectUri()}</code></p>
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

      {setup.nutrition && <AiSettings />}

      <section className="card">
        <div className="sec-head"><h2>Installer l'app</h2></div>
        {installPrompt ? <button className="btn" onClick={onInstall}>Installer</button> : (
          <ul className="small tight">
            <li><b>iPhone</b> : Partager → « Sur l'écran d'accueil ».</li>
            <li><b>Android</b> : menu ⋮ → « Installer l'application ».</li>
          </ul>
        )}
      </section>

      <section className="card">
        <div className="sec-head"><h2>Mes données</h2></div>
        <div className="slist menu-list">
          <MenuRow icon="calendar" title="Exporter le plan" sub="Fichier .ics pour ton agenda" onClick={() => exportICS(plan, setup)} />
          <MenuRow icon="download" title="Activités Strava" sub="Tableau .csv" disabled={!activities.length} onClick={() => exportCSV(activities)} />
          <MenuRow icon="download" title="Sauvegarde complète" sub="Plan, réglages et nutrition (.json)" onClick={() => downloadFile('plan-sauvegarde.json', JSON.stringify({ setup, settings, plan, excluded: load('excluded', []), nutrition: { profile: load('nutri.profile', {}), weights: load('nutri.weights', {}), gym: load('nutri.gym', {}), journal: load('nutri.log', {}) } }, null, 2))} />
          <MenuRow icon="trash" title="Recommencer de zéro" sub="Tes activités et ton journal sont gardés" danger onClick={() => { if (confirm('Supprimer ton plan et recommencer l\'onboarding ? Tes activités Strava et ton journal des repas sont gardés.')) onReset() }} />
        </div>
      </section>
    </div>
  )
}
