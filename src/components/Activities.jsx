import { useEffect, useMemo, useState } from 'react'
import { getActivity, getStreams, decodePolyline } from '../lib/strava'
import { isBike, fmtKm, fmtDur, fmtSpeed, km, localDate, dayLong, dayLabel, ddmm, sportOf, mondayOf, addDays, todayISO } from '../lib/stats'
import { StreamChart, RouteMap } from './Charts'
import { ZONE_COLORS, zoneIndex, zonesOf, SPORTS } from '../data/sports'
import { load, save } from '../lib/storage'
import { ReviewCard } from './Review'
import { groupForActivity } from '../lib/reviewSpec'
import SportIcon, { SportLabel } from './SportIcon'
import Ico from './Icons'
import Sheet from './Sheet'

const SPORT_LABEL = {
  Ride: 'Route', VirtualRide: 'Virtuel', GravelRide: 'Gravel', MountainBikeRide: 'VTT', EMountainBikeRide: 'VTT élec.', EBikeRide: 'Vélo élec.',
  Run: 'Course', TrailRun: 'Trail', Walk: 'Marche', WeightTraining: 'Muscu', Workout: 'Séance'
}

const syncLabel = (lastSync) => {
  const when = lastSync ? new Date(lastSync) : null
  if (!when) return 'Jamais synchronisé'
  const hm = when.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })
  return when.toDateString() === new Date().toDateString() ? `Mis à jour à ${hm}` : `Mis à jour le ${when.toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit' })}`
}

// Ligne d'activité : même forme que les séances du calendrier (barre de couleur, icône, chevron)
function ActRow({ a, counted, onOpen }) {
  const sport = sportOf(a)
  const sp = SPORTS[sport]
  const meta = [
    a.distance > 0 ? fmtDur(a.moving_time) : null,
    a.avg_speed > 0 && isBike(a) ? fmtSpeed(a.avg_speed) : null,
    a.elevation > 0 ? `${Math.round(a.elevation)}\u00a0m D+` : null,
    a.avg_hr ? `${Math.round(a.avg_hr)}\u00a0bpm` : null,
    a.avg_watts ? `${Math.round(a.avg_watts)}\u00a0W` : null
  ].filter(Boolean).join(' · ')
  return (
    <button className={'srow ' + (counted ? '' : 'dim')} style={{ '--c': sp?.color || 'var(--muted)' }} onClick={() => onOpen(a)}>
      <span className="srow-icon"><SportIcon sport={sport} size={20} /></span>
      <span className="srow-main">
        <span className="srow-day">{dayLabel(localDate(a))} · {a.trainer && isBike(a) ? 'Home trainer' : SPORT_LABEL[a.sport_type] || a.sport_type}</span>
        <b>{a.name}</b>
        {meta && <span className="srow-meta">{meta}</span>}
      </span>
      <span className="srow-val">{a.distance ? `${fmtKm(km(a.distance))}\u00a0km` : fmtDur(a.moving_time)}</span>
    </button>
  )
}

export default function Activities({ activities, excluded, setExcluded, onOpen, connected, goTo, onSync, syncing, lastSync }) {
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const list = useMemo(() => activities.filter((a) => {
    if (filter !== 'all' && sportOf(a) !== filter) return false
    if (q && !a.name.toLowerCase().includes(q.toLowerCase())) return false
    return true
  }), [activities, filter, q, excluded])
  // Groupes par semaine (lundi), comme le calendrier
  const weeks = useMemo(() => {
    const m = new Map()
    list.forEach((a) => { const k = mondayOf(localDate(a)); if (!m.has(k)) m.set(k, []); m.get(k).push(a) })
    return [...m.entries()]
  }, [list])
  // Carte du haut : les 7 derniers jours
  const last7 = useMemo(() => {
    const from = addDays(todayISO(), -6)
    const acts = activities.filter((a) => localDate(a) >= from && !excluded.includes(a.id))
    return { n: acts.length, sec: acts.reduce((s, a) => s + (a.moving_time || 0), 0), km: acts.reduce((s, a) => s + km(a.distance), 0), up: acts.reduce((s, a) => s + (a.elevation || 0), 0) }
  }, [activities, excluded])

  const head = (
    <div className="page-head">
      <div>
        <div className="muted small">{connected ? (syncing ? 'Synchronisation en cours…' : syncLabel(lastSync)) : 'Strava'}</div>
        <h1>Activités</h1>
      </div>
      {connected && <button className={'head-btn ' + (syncing ? 'spinning' : '')} onClick={onSync} disabled={syncing} aria-label="Synchroniser avec Strava"><Ico n="sync" size={16} />{syncing ? 'Synchro…' : 'Synchroniser'}</button>}
    </div>
  )

  if (!activities.length) {
    return (
      <div className="stack">
        {head}
        <section className="card rest-card">
          <div className="rest-icon"><Ico n="sync" size={26} /></div>
          <div>
            <b>Aucune activité</b>
            {connected ? <p className="muted small">Rien sur Strava pour l'instant. Tes prochaines sorties apparaîtront ici après la synchro.</p> : <>
              <p className="muted small">Connecte ton compte Strava pour voir tes séances avec leurs données (FC, puissance, allure, tracé…) et leur review.</p>
              <button className="btn small" onClick={() => goTo('profile')}>Connecter Strava</button></>}
          </div>
        </section>
      </div>
    )
  }

  const totalKm = list.reduce((s, a) => s + km(a.distance), 0)
  return (
    <div className="stack">
      {head}
      {!connected && <button className="alert warn as-btn" onClick={() => goTo('profile')}>Strava n'est plus connecté : tes nouvelles sorties n'arrivent plus. Reconnecter ›</button>}

      <section className="hero-s strava-hero">
        <div className="hero-s-top"><span>7 derniers jours</span><span className="hero-kind">{last7.n} activité{last7.n > 1 ? 's' : ''}</span></div>
        <div className="hero-s-kpis">
          <div><b>{fmtDur(last7.sec)}</b><small>temps</small></div>
          <div><b>{fmtKm(last7.km, 0)}{'\u00a0'}km</b><small>distance</small></div>
          {last7.up > 0 && <div><b>{Math.round(last7.up).toLocaleString('fr-BE')}{'\u00a0'}m</b><small>dénivelé</small></div>}
        </div>
      </section>

      <section className="card">
        <div className="sec-head"><h2>Historique</h2><span className="muted small">{list.length} · {fmtKm(totalKm, 0)}{'\u00a0'}km</span></div>
        <div className="chip-row">
          {[['all', 'Tout'], ...['bike', 'run', 'swim', 'gym'].filter((sp) => activities.some((a) => sportOf(a) === sp)).map((sp) => [sp, SPORTS[sp].short || SPORTS[sp].label])].map(([k, l]) => (
            <button key={k} className={'chip ' + (filter === k ? 'on' : '')} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        <input className="search" placeholder="Rechercher une activité…" value={q} onChange={(e) => setQ(e.target.value)} />
        {weeks.length ? weeks.map(([wk, acts]) => (
          <div key={wk} className="act-week">
            <div className="act-week-head"><span>Semaine du {ddmm(wk)}</span><span>{fmtDur(acts.reduce((s, a) => s + (a.moving_time || 0), 0))} · {fmtKm(acts.reduce((s, a) => s + km(a.distance), 0), 0)}{'\u00a0'}km</span></div>
            <div className="slist">
              {acts.map((a) => <ActRow key={a.id} a={a} counted={!excluded.includes(a.id)} onOpen={onOpen} />)}
            </div>
          </div>
        )) : <p className="muted small">Aucune activité ne correspond.</p>}
      </section>
    </div>
  )
}

function zoneDistribution(hr, zones) {
  const counts = zones.map(() => 0)
  hr.forEach((v) => counts[zoneIndex(v, zones)]++)
  return counts.map((c) => c / hr.length)
}

// Moyenne glissante sur 30 points (≈ 30 s) : la puissance brute saute trop pour les zones
const smooth30 = (arr) => { let s = 0; return arr.map((v, i) => { s += v || 0; if (i >= 30) s -= arr[i - 30] || 0; return s / Math.min(i + 1, 30) }) }

export function ActivityDetail({ activity, onClose, excluded, setExcluded, zones: allZones, pzones, sessions, activities = [] }) {
  const hrZones = zonesOf(allZones, sportOf(activity))
  const [sDone, setSDone] = useState(false)
  const [detail, setDetail] = useState(() => load('detail.' + activity.id, null))
  const [streams, setStreams] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    getActivity(activity.id).then((d) => { if (alive) { setDetail(d); save('detail.' + activity.id, { description: d.description, calories: d.calories, device_name: d.device_name, gear: d.gear?.name, laps: (d.laps || []).map((l) => ({ name: l.name, distance: l.distance, moving_time: l.moving_time, average_heartrate: l.average_heartrate, average_watts: l.average_watts, average_speed: l.average_speed, average_cadence: l.average_cadence })) }) } }).catch((e) => alive && setErr(e.message))
    getStreams(activity.id).then((s) => alive && setStreams(s)).catch(() => {}).finally(() => alive && setSDone(true))
    return () => { alive = false }
  }, [activity.id])

  const a = activity
  const coords = a.polyline ? decodePolyline(a.polyline) : null
  const dist = streams?.distance?.data
  const hr = streams?.heartrate?.data
  const zones = hr ? zoneDistribution(hr, hrZones) : null
  // Vélo aux watts : temps par zone de puissance
  const pz = pzones && sportOf(activity) === 'bike' && streams?.watts?.data?.length ? pzones : null
  const pzDist = pz ? zoneDistribution(smooth30(streams.watts.data), pz) : null
  const isEx = excluded.includes(a.id)
  const laps = detail?.laps || []

  const stats = [
    ['Distance', a.distance ? `${fmtKm(km(a.distance), 2)} km` : '—'],
    ['Temps en mouvement', fmtDur(a.moving_time)],
    ['Temps total', fmtDur(a.elapsed_time)],
    ['Vitesse moy.', fmtSpeed(a.avg_speed)],
    ['Vitesse max', fmtSpeed(a.max_speed)],
    ['Dénivelé', a.elevation ? `${Math.round(a.elevation)} m` : '—'],
    ['FC moy.', a.avg_hr ? `${Math.round(a.avg_hr)} bpm` : '—'],
    ['FC max', a.max_hr ? `${Math.round(a.max_hr)} bpm` : '—'],
    ['Puissance moy.', a.avg_watts ? `${Math.round(a.avg_watts)} W` : '—'],
    ['Puissance norm.', a.np ? `${Math.round(a.np)} W` : '—'],
    ['Puissance max', a.max_watts ? `${Math.round(a.max_watts)} W` : '—'],
    ['Cadence moy.', a.cadence ? `${Math.round(a.cadence)} rpm` : '—'],
    ['Énergie', a.kj ? `${Math.round(a.kj)} kJ` : '—'],
    ['Calories', detail?.calories ? `${Math.round(detail.calories)} kcal` : '—'],
    ['Effort relatif', a.suffer ?? '—'],
    ['Records', a.prs ?? 0]
  ]

  return (
    <Sheet onClose={onClose} label={a.name}>
      <div className="ss-hero" style={{ '--c': SPORTS[sportOf(a)]?.color || 'var(--muted)' }}>
        <div className="ss-kicker"><SportLabel sport={sportOf(a)} label={a.trainer && isBike(a) ? 'Home trainer' : SPORT_LABEL[a.sport_type] || a.sport_type} /></div>
        <h2>{a.name}</h2>
        <div className="ss-date">{dayLong(localDate(a))} · {a.start_local.slice(11, 16)}{isEx && <span className="status muted">Hors suivi</span>}</div>
      </div>
      <div className="ss-kpis">
        {a.distance > 0 && <div><span>Distance</span><b>{fmtKm(km(a.distance), sportOf(a) === 'run' ? 2 : 1)}{'\u00a0'}km</b></div>}
        <div><span>Durée</span><b>{fmtDur(a.moving_time)}</b></div>
        {a.avg_hr ? <div><span>FC moy.</span><b>{Math.round(a.avg_hr)}{'\u00a0'}bpm</b></div> : null}
        {a.avg_watts ? <div><span>Puissance</span><b>{Math.round(a.np || a.avg_watts)}{'\u00a0'}W</b></div> : a.elevation > 0 ? <div><span>Dénivelé</span><b>{Math.round(a.elevation)}{'\u00a0'}m</b></div> : null}
      </div>
      {detail?.description && <p className="desc">{detail.description}</p>}
      {coords && <RouteMap coords={coords} />}
      {(() => {
        const g = groupForActivity(activity, activities, excluded, allZones, pzones, sessions)
        return g && sDone ? <div className="rv-wrap"><h4>Review de la séance</h4><ReviewCard group={g} zones={hrZones} all={activities} streams={streams ? { [activity.id]: streams } : null} defaultOpen /></div> : null
      })()}
      <details className="ss-sec fold">
        <summary><h4>Toutes les données</h4><span className="fold-chev"><Ico n="chevron" size={18} /></span></summary>
        <div className="stat-grid">
          {stats.filter(([, v]) => v !== '—' && v !== 0).map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}
        </div>
      </details>
      {(detail?.device_name || detail?.gear) && <p className="muted small">{[detail.gear, detail.device_name].filter(Boolean).join(' · ')}</p>}

      {pzDist && (
        <div className="zones-bar">
          <h4>Temps par zone de puissance</h4>
          <div className="zbar">{pzDist.map((z, i) => z > 0 && <i key={i} style={{ width: `${z * 100}%`, background: ZONE_COLORS[i] }} title={`${pz[i].name} : ${Math.round(z * 100)} %`} />)}</div>
          <div className="zlegend">{pzDist.map((z, i) => <span key={i}><i style={{ background: ZONE_COLORS[i] }} />Z{i + 1} {Math.round(z * 100)} %</span>)}</div>
        </div>
      )}
      {zones && (
        <div className="zones-bar">
          <h4>Temps par zone de FC</h4>
          <div className="zbar">{zones.map((z, i) => z > 0 && <i key={i} style={{ width: `${z * 100}%`, background: ZONE_COLORS[i] }} title={`${hrZones[i].name} : ${Math.round(z * 100)} %`} />)}</div>
          <div className="zlegend">{zones.map((z, i) => <span key={i}><i style={{ background: ZONE_COLORS[i] }} />Z{i + 1} {Math.round(z * 100)} %</span>)}</div>
        </div>
      )}
      {dist && hr && <StreamChart x={dist} y={hr} color="#e5484d" label="Fréquence cardiaque" unit="bpm" bands={hrZones.map((z, i) => ({ lo: z.bpmLo, hi: z.bpmHi, color: ZONE_COLORS[i] }))} />}
      {dist && streams?.watts && <StreamChart x={dist} y={streams.watts.data} color="#e6c229" label="Puissance" unit="W" bands={pz ? pz.map((z, i) => ({ lo: z.bpmLo, hi: Math.min(z.bpmHi, z.bpmLo * 1.5 + 50), color: ZONE_COLORS[i] })) : undefined} />}
      {dist && streams?.velocity_smooth && <StreamChart x={dist} y={streams.velocity_smooth.data.map((v) => v * 3.6)} color="#5b8def" label="Vitesse" unit="km/h" />}
      {dist && streams?.altitude && <StreamChart x={dist} y={streams.altitude.data} color="#8b95a5" label="Altitude" unit="m" />}
      {dist && streams?.cadence && <StreamChart x={dist} y={streams.cadence.data} color="#3fbf7f" label="Cadence" unit="rpm" />}

      {laps.length > 1 && (
        <div className="laps">
          <h4>Tours</h4>
          <table>
            <thead><tr><th>#</th><th>km</th><th>Temps</th><th>Vit.</th><th>FC</th><th>W</th></tr></thead>
            <tbody>{laps.map((l, i) => (
              <tr key={i}><td>{i + 1}</td><td>{fmtKm(km(l.distance))}</td><td>{fmtDur(l.moving_time)}</td><td>{l.average_speed ? (l.average_speed * 3.6).toFixed(1) : '—'}</td><td>{l.average_heartrate ? Math.round(l.average_heartrate) : '—'}</td><td>{l.average_watts ? Math.round(l.average_watts) : '—'}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {err && <p className="alert warn">{err} (données de base affichées depuis le cache)</p>}

      <div className="sheet-actions">
        {sportOf(a) !== 'other' && (
          <label className="row">
            <input type="checkbox" checked={!isEx} onChange={() => setExcluded(isEx ? excluded.filter((x) => x !== a.id) : [...excluded, a.id])} />
            Compter dans le suivi du plan
          </label>
        )}
        <a className="btn ghost" href={`https://www.strava.com/activities/${a.id}`} target="_blank" rel="noreferrer">Voir sur Strava ↗</a>
      </div>
    </Sheet>
  )
}
