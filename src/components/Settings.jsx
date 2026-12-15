import { useState } from 'react'
import { getConfig, setConfig, startAuth, disconnect, redirectUri, setManualRefreshToken } from '../lib/strava'
import { downloadFile, load } from '../lib/storage'
import { DAYS, KIND, fmtMin, DEFAULT_FCS } from '../data/plan'
import { km, localDate } from '../lib/stats'
import { getFuelPrefs, setFuelPrefs, fuelPlan, fmtClock, itemsLabel } from '../lib/fuel'
import { getAiKey, setAiKey } from '../lib/aiKey'

function AiSettings() {
  const [k, setK] = useState(getAiKey())
  const [show, setShow] = useState(false)
  return (
    <section className="card">
      <h2>✨ Analyse IA des repas (optionnel)</h2>
      <p className="muted small">Avec une clé API Anthropic, le journal peut estimer un repas à partir de la photo du plat et de ta description (bouton « Analyser avec l'IA »). Sans clé, l'app estime quand même à partir du texte.</p>
      <label className="small">Clé API Anthropic
        <div className="calc-input">
          <input type={show ? 'text' : 'password'} value={k} onChange={(e) => { setK(e.target.value); setAiKey(e.target.value) }} placeholder="sk-ant-…" autoComplete="off" />
          <button className="icon-btn" onClick={() => setShow(!show)} aria-label="Afficher la clé">{show ? '🙈' : '👁️'}</button>
        </div>
      </label>
      <ul className="small tight muted">
        <li>Crée la clé sur <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">platform.claude.com</a> (compte et crédit séparés de claude.ai). Chaque analyse est facturée sur ce compte : de l'ordre de quelques centimes.</li>
        <li>La clé reste dans ce navigateur, jamais dans le repo. Fixe une limite de dépense sur le compte, et efface la clé ici si tu prêtes ton téléphone.</li>
        <li>La photo et la description sont envoyées à Anthropic pour l'analyse.</li>
      </ul>
      {k && <button className="btn ghost small" onClick={() => { setK(''); setAiKey('') }}>Effacer la clé</button>}
    </section>
  )
}

function exportCSV(activities) {
  const cols = ['date', 'nom', 'type', 'home_trainer', 'km', 'temps_mouvement_min', 'denivele_m', 'vitesse_kmh', 'fc_moy', 'fc_max', 'watts_moy', 'watts_norm', 'cadence', 'kj', 'strava_id']
  const rows = activities.map((a) => [
    a.start_local.replace('T', ' ').slice(0, 16), `"${a.name.replace(/"/g, '""')}"`, a.sport_type, a.trainer ? 1 : 0,
    km(a.distance).toFixed(2), Math.round((a.moving_time || 0) / 60), Math.round(a.elevation || 0), ((a.avg_speed || 0) * 3.6).toFixed(1),
    a.avg_hr ? Math.round(a.avg_hr) : '', a.max_hr ? Math.round(a.max_hr) : '', a.avg_watts ? Math.round(a.avg_watts) : '', a.np || '', a.cadence ? Math.round(a.cadence) : '', a.kj ? Math.round(a.kj) : '', a.id
  ].join(';'))
  downloadFile('activites-strava.csv', '﻿' + [cols.join(';'), ...rows].join('\n'), 'text/csv;charset=utf-8')
}

function exportICS() {
  const esc = (s) => s.replace(/[,;\\]/g, (m) => '\\' + m)
  const ev = DAYS.filter((d) => d.type !== 'rest').map((d) => {
    const ds = d.date.replace(/-/g, '')
    const next = new Date(d.date + 'T12:00:00'); next.setDate(next.getDate() + 1)
    const de = next.toISOString().slice(0, 10).replace(/-/g, '')
    return ['BEGIN:VEVENT', `UID:velonoevpt-${ds}@velonoevpt`, `DTSTAMP:20261210T000000Z`, `DTSTART;VALUE=DATE:${ds}`, `DTEND;VALUE=DATE:${de}`,
      `SUMMARY:${esc(`${KIND[d.type].icon} S${d.week} · ${d.title} (${fmtMin(d.min)})`)}`,
      `DESCRIPTION:${esc(`Durée : ${fmtMin(d.min)}\\nCible FC : ${d.target}${(() => { const f = fuelPlan(d); return f ? `\\nRavito (${f.total} g) : ${f.bottles.map((b) => b.content === 'iso' ? `${b.ml} ml iso ${b.g} g` : `${b.ml} ml eau`).join(' + ')}${f.intakes.map((x) => `\\n${fmtClock(x.t)} ${itemsLabel(x.items)}`).join('')}` : '' })()}`)}`, 'END:VEVENT'].join('\r\n')
  })
  downloadFile('plan-velo-12-semaines.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VeloNoeVpt//FR', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n'), 'text/calendar')
}

function FuelSettings() {
  const [p, setP] = useState(getFuelPrefs())
  const upd = (k, v) => { const n = { ...p, [k]: v }; setP(n); setFuelPrefs(n) }
  return (
    <section className="card">
      <h2>Mon ravito</h2>
      <p className="muted small">Produits : iso, gels de 30 g et 45 g, barres de 20 g. Bidons de 550 ml uniquement.</p>
      <div className="test-grid">
        <label>Iso max par bidon de 550 ml (g)<input inputMode="numeric" value={p.isoMax} onChange={(e) => upd('isoMax', Math.min(120, +e.target.value || 0))} /></label>
        <label>Bidons sur le vélo<input inputMode="numeric" value={p.nBottles} onChange={(e) => upd('nBottles', Math.min(3, Math.max(1, +e.target.value || 2)))} /></label>
        <label>Je mange toutes les (min)<input inputMode="numeric" value={p.every} onChange={(e) => upd('every', Math.max(15, +e.target.value || 45))} /></label>
      </div>
      <p className="muted small">Les glucides visés sont ceux du plan pour chaque séance. La dose d'iso est calculée séance par séance, sans dépasser le maximum ; au-delà des bidons, on remplit à une pause.</p>
    </section>
  )
}

export default function Settings({ connected, athlete, activities, onSync, syncing, lastSync, installPrompt, onInstall, settings, setSettings }) {
  const [cfg, setCfg] = useState(getConfig())
  const [manual, setManual] = useState('')
  const [showSecret, setShowSecret] = useState(false)
  const ready = cfg.clientId && cfg.clientSecret
  const update = (k, v) => { const c = { ...cfg, [k]: v.trim() }; setCfg(c); setConfig(c) }
  const host = window.location.hostname

  return (
    <div className="stack">
      <section className="card">
        <h2>Strava</h2>
        {connected ? (
          <>
            <div className="athlete">
              {athlete?.profile_medium && <img src={athlete.profile_medium} alt="" />}
              <div>
                <b>{athlete ? `${athlete.firstname} ${athlete.lastname}` : 'Compte connecté'}</b>
                <div className="muted small">{activities.length} activités en cache · synchro {lastSync ? new Date(lastSync).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : '—'}</div>
              </div>
            </div>
            <p className="muted small">Synchro automatique à l'ouverture, au retour sur l'app et toutes les 5 minutes.</p>
            <div className="btn-row">
              <button className="btn" onClick={() => onSync(false)} disabled={syncing}>{syncing ? 'Synchro…' : 'Synchroniser'}</button>
              <button className="btn ghost" onClick={() => onSync(true)} disabled={syncing}>Resynchro complète</button>
              <button className="btn ghost danger" onClick={() => { disconnect(); window.location.reload() }}>Déconnecter</button>
            </div>
          </>
        ) : (
          <>
            <ol className="steps">
              <li>Va sur <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">strava.com/settings/api</a> et crée une application (nom libre, catégorie « Training », site web : cette page).</li>
              <li>Dans <b>Authorization Callback Domain</b>, mets : <code>{host}</code></li>
              <li>Copie le <b>Client ID</b> et le <b>Client Secret</b> ci-dessous.</li>
            </ol>
            <label className="field">Client ID
              <input value={cfg.clientId} onChange={(e) => update('clientId', e.target.value)} inputMode="numeric" placeholder="123456" />
            </label>
            <label className="field">Client Secret
              <div className="pw">
                <input type={showSecret ? 'text' : 'password'} value={cfg.clientSecret} onChange={(e) => update('clientSecret', e.target.value)} placeholder="••••••••" autoComplete="off" />
                <button className="link" onClick={() => setShowSecret(!showSecret)}>{showSecret ? 'Masquer' : 'Afficher'}</button>
              </div>
            </label>
            <p className="muted small">Stockés uniquement sur cet appareil (jamais envoyés ailleurs qu'à Strava). Adresse de retour : <code>{redirectUri()}</code></p>
            <button className="btn" disabled={!ready} onClick={startAuth}>Connecter avec Strava</button>
            <details className="adv">
              <summary>Avancé : coller un refresh token</summary>
              <div className="pw">
                <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="refresh_token" />
                <button className="btn small" disabled={!ready || !manual} onClick={() => { setManualRefreshToken(manual.trim()); onSync(true) }}>OK</button>
              </div>
            </details>
          </>
        )}
      </section>

      <section className="card">
        <h2>Cardio</h2>
        <div className="test-grid">
          <label>FC au seuil (FCS)<input inputMode="numeric" value={settings.fcs} onChange={(e) => setSettings({ ...settings, fcs: +e.target.value || DEFAULT_FCS })} /></label>
          <label>FC max<input inputMode="numeric" value={settings.fcmax} onChange={(e) => setSettings({ ...settings, fcmax: +e.target.value || 202 })} /></label>
          <label>FC au réveil normale<input inputMode="numeric" value={settings.restHr ?? ''} placeholder="ex. 52" onChange={(e) => setSettings({ ...settings, restHr: e.target.value ? +e.target.value : undefined })} /></label>
        </div>
        <p className="muted small">FCS provisoire 182 bpm (90 % de 202). Après le test A de S1, mets la FC moyenne des 20 dernières minutes : toutes les zones se recalculent, y compris sur les sorties passées.</p>
      </section>

      <FuelSettings />
      <AiSettings />

      <section className="card">
        <h2>Installer l'app</h2>
        {installPrompt ? (
          <button className="btn" onClick={onInstall}>📲 Installer Plan Vélo</button>
        ) : (
          <ul className="small install">
            <li><b>Android / Chrome :</b> menu ⋮ → « Installer l'application ».</li>
            <li><b>iPhone / Safari :</b> bouton Partager → « Sur l'écran d'accueil ».</li>
            <li><b>PC (Chrome / Edge) :</b> icône d'installation dans la barre d'adresse.</li>
          </ul>
        )}
        <p className="muted small">Une fois installée, l'app fonctionne hors ligne avec les dernières données synchronisées.</p>
      </section>

      <section className="card">
        <h2>Télécharger mes données</h2>
        <div className="btn-col">
          <button className="btn ghost" onClick={exportICS}>📅 Plan au format calendrier (.ics)</button>
          <button className="btn ghost" disabled={!activities.length} onClick={() => exportCSV(activities)}>📊 Activités Strava (.csv, Excel)</button>
          <button className="btn ghost" onClick={() => downloadFile('velo-sauvegarde.json', JSON.stringify({ settings, tests: load('tests', {}), checkins: load('checkins', {}), excluded: load('excluded', []), nutrition: { profile: load('nutri.profile', {}), weights: load('nutri.weights', {}), gym: load('nutri.gym', {}), journal: load('nutri.log', {}) }, activities, plan: DAYS }, null, 2))}>💾 Sauvegarde complète (.json)</button>
        </div>
      </section>
    </div>
  )
}
