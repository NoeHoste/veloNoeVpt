import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Dashboard from './components/Dashboard'
import PlanView from './components/PlanView'
import Activities, { ActivityDetail } from './components/Activities'
import Progress from './components/Progress'
import Guide from './components/Guide'
import Nutrition from './components/Nutrition'
import Settings from './components/Settings'
import { handleRedirect, isConnected, syncActivities, fetchHrHistogram } from './lib/strava'
import { computeStats, localDate, addDays, isBike } from './lib/stats'
import { load, save } from './lib/storage'
import { DEFAULT_FCS, DEFAULT_FCMAX, PLAN_START, PLAN_END } from './data/plan'

const TABS = [
  ['home', 'Accueil', '🏠'],
  ['plan', 'Plan', '🗓️'],
  ['acts', 'Activités', '🚴'],
  ['progress', 'Progrès', '📈'],
  ['food', 'Nutrition', '🍽️'],
  ['guide', 'Guide', '📘']
]

export default function App() {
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
  const [installPrompt, setInstallPrompt] = useState(null)
  const [online, setOnline] = useState(navigator.onLine)
  const histBusy = useRef(false)

  const goTo = (t) => { setTab(t); history.replaceState(null, '', '#' + t); window.scrollTo(0, 0) }
  const setExcluded = (x) => { setExcludedState(x); save('excluded', x) }
  const setSettings = (s) => { setSettingsState(s); save('settings', s) }

  // Télécharge en tâche de fond l'histogramme FC des sorties récentes (6 semaines avant le plan → fin du plan)
  const fillHists = useCallback(async (list) => {
    if (histBusy.current || !isConnected()) return
    histBusy.current = true
    try {
      const cur = load('hists', {})
      const todo = list.filter((a) => isBike(a) && a.has_hr && !cur[a.id] && localDate(a) >= addDays(PLAN_START, -42) && localDate(a) <= PLAN_END).slice(0, 15)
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
    } catch (e) {
      setError(e.message); setConnected(isConnected())
    } finally { setSyncing(false) }
  }, [fillHists])

  useEffect(() => {
    handleRedirect()
      .then((ath) => { if (ath) { setAthlete(ath); setConnected(true); goTo('home'); return sync(true) } return sync(false) })
      .catch((e) => setError(e.message))
  }, [sync])

  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && Date.now() - load('strava.lastSync', 0) > 60_000) sync(false) }
    const id = setInterval(() => document.visibilityState === 'visible' && sync(false), 5 * 60_000)
    document.addEventListener('visibilitychange', onVis)
    const on = () => { setOnline(true); sync(false) }, off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    const onHash = () => setTab(location.hash.slice(1) || 'home')
    window.addEventListener('hashchange', onHash)
    const bip = (e) => { e.preventDefault(); setInstallPrompt(e) }
    window.addEventListener('beforeinstallprompt', bip)
    return () => { clearInterval(id); window.removeEventListener('hashchange', onHash); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', on); window.removeEventListener('offline', off); window.removeEventListener('beforeinstallprompt', bip) }
  }, [sync])

  const stats = useMemo(() => computeStats({ activities, excluded, hists, fcs: settings.fcs }), [activities, excluded, hists, settings.fcs])
  const zoneLabels = stats.zones.map((z) => z.id)

  const install = async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null) }

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" /> Vélo <span>12 semaines</span></div>
        <div className="sync">
          {!online && <span className="pill off">Hors ligne</span>}
          {connected && (
            <button className={'pill ' + (syncing ? 'spin' : '')} onClick={() => sync(false)} title="Synchroniser avec Strava">
              {syncing ? '⟳ Synchro' : `⟳ ${lastSync ? new Date(lastSync).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : 'Strava'}`}
            </button>
          )}
          <button className={'pill ' + (tab === 'settings' ? 'on' : '')} onClick={() => goTo('settings')} aria-label="Réglages">⚙️</button>
        </div>
      </header>
      {error && <div className="alert danger banner" onClick={() => setError('')}>{error}</div>}

      <main>
        {tab === 'home' && <Dashboard stats={stats} onOpenActivity={setOpen} goTo={goTo} settings={settings} activities={activities} excluded={excluded} />}
        {tab === 'plan' && <PlanView stats={stats} onOpenActivity={setOpen} zoneLabels={zoneLabels} />}
        {tab === 'acts' && <Activities activities={activities} excluded={excluded} setExcluded={setExcluded} onOpen={setOpen} connected={connected && activities.length > 0} goTo={goTo} />}
        {tab === 'progress' && <Progress stats={stats} settings={settings} setSettings={setSettings} onOpenActivity={setOpen} />}
        {tab === 'food' && <Nutrition stats={stats} activities={activities} excluded={excluded} />}
        {tab === 'guide' && <Guide zones={stats.zones} fcs={settings.fcs} />}
        {tab === 'settings' && <Settings connected={connected} athlete={athlete} activities={activities} onSync={sync} syncing={syncing} lastSync={lastSync} installPrompt={installPrompt} onInstall={install} settings={settings} setSettings={setSettings} />}
      </main>

      {open && <ActivityDetail activity={open} onClose={() => setOpen(null)} excluded={excluded} setExcluded={setExcluded} zones={stats.zones} activities={activities} />}

      <nav className="tabs">
        {TABS.map(([k, l, i]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => goTo(k)}><span>{i}</span>{l}</button>
        ))}
      </nav>
    </div>
  )
}
