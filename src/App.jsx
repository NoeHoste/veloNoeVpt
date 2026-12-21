import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Onboarding from './components/Onboarding'
import Today from './components/Today'
import CalendarView from './components/CalendarView'
import SessionSheet from './components/SessionSheet'
import CustomSheet from './components/CustomSession'
import Activities, { ActivityDetail } from './components/Activities'
import Nutrition from './components/Nutrition'
import Profile from './components/Profile'
import { handleRedirect, isConnected, syncActivities, fetchHrHistogram } from './lib/strava'
import { fillMeasures, getMeasures } from './lib/measures'
import { adaptWeek, undoAdapt } from './lib/adapt'
import { computeStats, localDate, addDays, sportOf } from './lib/stats'
import { load, save, remove } from './lib/storage'
import { getSetup, saveSetup } from './lib/setup'
import { getPlan, setPlan as storePlan } from './lib/planStore'
import { generatePlan } from './lib/planGen'
import { getWellness, getIcuKey, syncWellness, wellnessAt } from './lib/intervals'
import { DEFAULT_FCS, DEFAULT_FCMAX, fcsRunOf } from './data/sports'

const Icon = ({ d }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
const ICONS = {
  home: <Icon d={<><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></>} />,
  cal: <Icon d={<><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>} />,
  food: <Icon d={<><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10" /><path d="M17 21V3c-2.2 1.2-3.5 3.6-3.5 7v3H17" /></>} />,
  acts: <Icon d={<path d="M3 12h4l3-7 4 14 3-7h4" />} />,
  profile: <Icon d={<><rect x="3.5" y="3.5" width="7" height="9" rx="2" /><rect x="13.5" y="3.5" width="7" height="5" rx="2" /><rect x="13.5" y="11.5" width="7" height="9" rx="2" /><rect x="3.5" y="15.5" width="7" height="5" rx="2" /></>} />
}

export default function App() {
  const [setup, setSetupState] = useState(getSetup)
  const [plan, setPlanState] = useState(getPlan)
  const [editing, setEditing] = useState(null)
  const [tab, setTab] = useState(() => (location.hash.slice(1) || 'home'))
  const [activities, setActivities] = useState(() => load('strava.activities', []))
  const [hists, setHists] = useState(() => load('hists', {}))
  const [excluded, setExcludedState] = useState(() => load('excluded', []))
  const [settings, setSettingsState] = useState(() => load('settings', { fcs: DEFAULT_FCS, fcmax: DEFAULT_FCMAX }))
  const [connected, setConnected] = useState(isConnected())
  const [athlete, setAthlete] = useState(() => load('strava.athlete', null))
  const [syncing, setSyncing] = useState(false)
  const [lastSync, setLastSync] = useState(() => load('strava.lastSync', null))
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null)
  const [sheet, setSheet] = useState(null) // { id, ids }
  const [custom, setCustom] = useState(null) // { date } : création d'une séance perso
  const [installPrompt, setInstallPrompt] = useState(null)
  const [online, setOnline] = useState(navigator.onLine)
  const histBusy = useRef(false)
  const [measures, setMeasures] = useState(getMeasures)
  const measBusy = useRef(false)
  const [wellness, setWellness] = useState(getWellness) // sommeil, VFC, FC repos par date (Intervals.icu)
  const [icu, setIcu] = useState(() => ({ on: !!getIcuKey(), at: wellnessAt(), busy: false, error: '' }))

  const goTo = (t) => { setTab(t); history.replaceState(null, '', '#' + t); window.scrollTo(0, 0) }
  const setExcluded = (x) => { setExcludedState(x); save('excluded', x) }
  const setSettings = (s) => { setSettingsState(s); save('settings', s) }

  // Histogrammes FC des séances vélo et course du plan (et 6 semaines avant)
  const fillHists = useCallback(async (list) => {
    const p = getPlan()
    if (histBusy.current || !isConnected() || !p.start) return
    histBusy.current = true
    try {
      const cur = load('hists', {})
      const todo = list.filter((a) => ['bike', 'run'].includes(sportOf(a)) && a.has_hr && !cur[a.id] && localDate(a) >= addDays(p.start, -42) && localDate(a) <= p.end).slice(0, 15)
      for (const a of todo) {
        try { cur[a.id] = await fetchHrHistogram(a.id) } catch { break }
        save('hists', cur); setHists({ ...cur })
      }
    } finally { histBusy.current = false }
  }, [])

  const sync = useCallback(async (full = false) => {
    if (!isConnected() || !navigator.onLine) return
    setSyncing(true); setError('')
    try {
      const all = await syncActivities({ full })
      setActivities(all); setLastSync(Date.now()); setConnected(true)
      fillHists(all)
      // meilleurs efforts et courbe de puissance : seulement les nouvelles sorties marquantes
      if (!measBusy.current) { measBusy.current = true; fillMeasures(all).then(setMeasures).finally(() => { measBusy.current = false }) }
    } catch (e) {
      setError(e.message); setConnected(isConnected())
    } finally { setSyncing(false) }
  }, [fillHists])

  // Intervals.icu : au plus un appel toutes les 30 min (force : bouton Synchroniser ou nouvelle clé)
  const syncIcu = useCallback(async (force = false) => {
    if (!getIcuKey()) { setIcu({ on: false, at: null, busy: false, error: '' }); setWellness({}); return }
    setIcu((x) => ({ ...x, on: true, busy: true, error: '' }))
    try { const w = await syncWellness(force); if (w) setWellness(w); setIcu({ on: true, at: wellnessAt(), busy: false, error: '' }) }
    catch (e) { setIcu((x) => ({ ...x, busy: false, error: e.message })) }
  }, [])
  useEffect(() => { syncIcu(false) }, [syncIcu])

  useEffect(() => {
    handleRedirect()
      .then((ath) => { if (ath) { setAthlete(ath); setConnected(true); return sync(true) } return sync(false) })
      .catch((e) => setError(e.message))
  }, [sync])

  useEffect(() => {
    const onVis = () => { if (document.visibilityState !== 'visible') return; if (Date.now() - load('strava.lastSync', 0) > 60_000) sync(false); syncIcu(false) }
    const id = setInterval(() => { if (document.visibilityState === 'visible') { sync(false); syncIcu(false) } }, 5 * 60_000)
    document.addEventListener('visibilitychange', onVis)
    const on = () => { setOnline(true); sync(false) }, off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    const onHash = () => setTab(location.hash.slice(1) || 'home')
    window.addEventListener('hashchange', onHash)
    const bip = (e) => { e.preventDefault(); setInstallPrompt(e) }
    window.addEventListener('beforeinstallprompt', bip)
    return () => { clearInterval(id); window.removeEventListener('hashchange', onHash); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', on); window.removeEventListener('offline', off); window.removeEventListener('beforeinstallprompt', bip) }
  }, [sync, syncIcu])

  const stats = useMemo(() => computeStats({ activities, excluded, hists, fcs: settings.fcs || DEFAULT_FCS, fcsRun: fcsRunOf(settings), ftp: settings.ftp, power: settings.basis === 'power', plan, fcmax: settings.fcmax, restHr: settings.restHr, sex: load('nutri.profile', {})?.sex }), [activities, excluded, hists, settings.fcs, settings.fcsRun, settings.ftp, settings.basis, settings.fcmax, settings.restHr, plan])
  const install = async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null) }

  const applyPlan = (s, p) => { setSetupState(s); storePlan(p); setPlanState(p); setEditing(null); goTo('home') }
  const editPlan = (step) => { save('onb.step', step); setEditing(step) }
  const toggleNutrition = (on) => { const s = { ...setup, nutrition: on }; saveSetup(s); setSetupState(s); if (on) editPlan('body') }
  const reset = () => { remove('setup'); remove('plan'); remove('onb.step'); window.location.hash = ''; window.location.reload() }

  const [synced, setSynced] = useState(false)
  // (hooks avant le return de l'onboarding : sinon « Modifier mon plan » plante)
  useEffect(() => { if (lastSync && connected && activities.length) setSynced(true) }, [lastSync])
  useEffect(() => {
    if (!synced || !setup.done || editing || !plan.start) return
    const p = adaptWeek(plan, stats, setup, activities.filter((a) => !excluded.includes(a.id)))
    if (p) { storePlan(p); setPlanState(p) }
  }, [synced, stats])
  if (!setup.done || editing) {
    return (
      <div className="app onb-app">
        {error && <div className="alert danger banner" onClick={() => setError('')}>{error}</div>}
        <Onboarding measures={measures} activities={activities} connected={connected} syncing={syncing} onSync={sync} settings={settings} setSettings={setSettings}
          editing={!!editing} onCancel={editing ? () => setEditing(null) : null}
          onDone={(s, p) => { if (!settings.fcs) setSettings({ ...settings, fcs: DEFAULT_FCS }); applyPlan(s, p) }} />
      </div>
    )
  }

  const tabs = [['home', 'Aujourd\'hui'], ['cal', 'Calendrier'], setup.nutrition && ['food', 'Nutrition'], ['acts', 'Activités'], ['profile', 'Dashboard']].filter(Boolean)
  const cur = tabs.some(([k]) => k === tab) ? tab : 'home'
  const openSession = (s, list) => setSheet({ id: s.id, ids: (list || [s]).map((x) => x.id) })
  const sheetSession = sheet && stats.sessions.find((x) => x.id === sheet.id)
  // Séance modifiée, décalée ou supprimée depuis la fiche
  // Adaptation de la semaine (une fois par lundi), seulement après une synchro réussie dans cette session
  const changePlan = (p, after) => {
    storePlan(p); setPlanState(p)
    if (after === 'close') setSheet(null)
    else if (after === 'solo') setSheet((sh) => sh && { id: sh.id, ids: [sh.id] })
  }

  return (
    <div className="app">
      {!online && <div className="alert warn banner">Hors ligne : les données Strava ne seront pas mises à jour.</div>}
      {error && <div className="alert danger banner" onClick={() => setError('')}>{error}</div>}

      <main>
        {cur === 'home' && <Today wellness={icu.on ? wellness : null} onUndoAdapt={(m) => changePlan(undoAdapt(plan, m))} stats={stats} plan={plan} setup={setup} activities={activities} excluded={excluded} onOpen={openSession} onCreate={(date) => setCustom({ date })} onOpenActivity={setOpen} goTo={goTo} />}
        {cur === 'cal' && <CalendarView stats={stats} plan={plan} onOpen={openSession} onCreate={(date) => setCustom({ date })} onOpenActivity={setOpen} setup={setup} onSetup={(x) => { saveSetup(x); setSetupState(x) }} onPlan={changePlan} />}
        {cur === 'acts' && <Activities activities={activities} excluded={excluded} setExcluded={setExcluded} onOpen={setOpen} connected={connected && activities.length > 0} goTo={goTo}
          onSync={() => sync(false)} syncing={syncing} lastSync={lastSync} />}
        {cur === 'food' && <Nutrition stats={stats} activities={activities} excluded={excluded} onEditProfile={() => editPlan('body')} />}
        {cur === 'profile' && <Profile measures={measures} setup={setup} plan={plan} week={stats.curWeek} connected={connected} athlete={athlete} activities={activities} onSync={sync} syncing={syncing} lastSync={lastSync} installPrompt={installPrompt} onInstall={install} settings={settings} setSettings={setSettings} zones={stats.zones}
          onEditPlan={editPlan} onToggleNutrition={toggleNutrition} onReset={reset} stats={stats} wellness={wellness} icu={icu} onIcuSync={syncIcu} />}
      </main>

      {sheetSession && (
        <SessionSheet session={sheetSession} siblings={sheet.ids.map((id) => stats.sessions.find((x) => x.id === id)).filter(Boolean)}
          onSwitch={(x) => setSheet({ ...sheet, id: x.id })} zones={stats.zones} pzones={stats.pzones} setup={setup} plan={plan} onPlan={changePlan} settings={settings} setSettings={setSettings} onSetup={(x) => { saveSetup(x); setSetupState(x) }}
          onClose={() => setSheet(null)} onOpenActivity={(a) => { setSheet(null); setOpen(a) }} onEditFuel={() => { setSheet(null); editPlan('fuel') }} />
      )}
      {custom && (
        <CustomSheet date={custom.date} plan={plan} setup={setup} zones={stats.zones} onClose={() => setCustom(null)}
          onSave={(p, id) => { storePlan(p); setPlanState(p); setCustom(null); setSheet({ id, ids: p.sessions.filter((x) => x.date === p.sessions.find((y) => y.id === id).date).map((x) => x.id) }) }} />
      )}
      {open && <ActivityDetail activity={open} onClose={() => setOpen(null)} excluded={excluded} setExcluded={setExcluded} zones={stats.zones} pzones={stats.pzones} activities={activities} />}

      <nav className="tabs">
        {tabs.map(([k, l]) => (
          <button key={k} className={cur === k ? 'on' : ''} onClick={() => goTo(k)}>{ICONS[k]}<span>{l}</span></button>
        ))}
      </nav>
    </div>
  )
}
