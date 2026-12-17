import { useEffect, useMemo, useState } from 'react'
import { getActivity, getStreams, decodePolyline } from '../lib/strava'
import { isBike, fmtKm, fmtDur, fmtSpeed, km, localDate, dayLong, sportOf } from '../lib/stats'
import { StreamChart, RouteMap } from './Charts'
import { ZONE_COLORS, zoneIndex, SPORTS } from '../data/sports'
import { load, save } from '../lib/storage'
import { ReviewCard } from './Review'
import { groupForActivity } from '../lib/reviewSpec'
import SportIcon from './SportIcon'
import Ico from './Icons'

const SPORT_LABEL = {
  Ride: 'Route', VirtualRide: 'Virtuel', GravelRide: 'Gravel', MountainBikeRide: 'VTT', EMountainBikeRide: 'VTT élec.', EBikeRide: 'Vélo élec.',
  Run: 'Course', TrailRun: 'Trail', Walk: 'Marche', WeightTraining: 'Muscu', Workout: 'Séance'
}

// Bouton de synchro Strava, avec l'heure de la dernière mise à jour
function SyncBar({ onSync, syncing, lastSync }) {
  const when = lastSync ? new Date(lastSync) : null
  const label = !when ? 'Jamais synchronisé' : (when.toDateString() === new Date().toDateString() ? "Mis à jour aujourd'hui à " : `Mis à jour le ${when.toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit' })} à `) + when.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="syncbar">
      <div><b>Strava</b><span className="muted small">{syncing ? 'Synchronisation en cours…' : label}</span></div>
      <button className={'btn ghost small ' + (syncing ? 'spinning' : '')} onClick={onSync} disabled={syncing}><Ico n="sync" size={16} />{syncing ? 'Synchro…' : 'Synchroniser'}</button>
    </div>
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

  if (!connected) {
    return (
      <section className="card empty">
        <h2>Aucune activité</h2>
        <p className="muted">Connecte ton compte Strava pour voir tes séances avec leurs données (FC, puissance, allure, tracé…) et leur review.</p>
        <button className="btn" onClick={() => goTo('profile')}>Connecter Strava</button>
      </section>
    )
  }

  const totalKm = list.reduce((s, a) => s + km(a.distance), 0)
  return (
    <div className="stack">
      <SyncBar onSync={onSync} syncing={syncing} lastSync={lastSync} />
      <div className="filters">
        {[['all', 'Tout'], ...['bike', 'run', 'swim', 'gym'].filter((sp) => activities.some((a) => sportOf(a) === sp)).map((sp) => [sp, SPORTS[sp].short || SPORTS[sp].label])].map(([k, l]) => (
          <button key={k} className={'chip ' + (filter === k ? 'on' : '')} onClick={() => setFilter(k)}>{l}</button>
        ))}
        <input className="search" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <p className="muted small">{list.length} activités · {fmtKm(totalKm, 0)} km</p>
      <div className="act-list">
        {list.map((a) => {
          const counted = !excluded.includes(a.id)
          const sp = SPORTS[sportOf(a)]
          return (
            <button key={a.id} className={'act ' + (counted ? '' : 'dim')} style={{ '--c': sp?.color || 'var(--muted)' }} onClick={() => onOpen(a)}>
              <div className="act-top">
                <span className="act-name"><SportIcon sport={sportOf(a)} size={16} /> {a.name}</span>
                <span className="act-km">{a.distance ? `${fmtKm(km(a.distance))} km` : fmtDur(a.moving_time)}</span>
              </div>
              <div className="act-meta">
                <span>{dayLong(localDate(a))}</span>
                <span className="tag mini">{a.trainer && isBike(a) ? 'Home trainer' : SPORT_LABEL[a.sport_type] || a.sport_type}</span>
                {a.distance > 0 && <span>{fmtDur(a.moving_time)}</span>}
                {a.avg_speed > 0 && isBike(a) && <span>{fmtSpeed(a.avg_speed)}</span>}
                {a.elevation > 0 && <span>{Math.round(a.elevation)} m D+</span>}
                {a.avg_hr && <span>{Math.round(a.avg_hr)} bpm</span>}
                {a.avg_watts && <span>{Math.round(a.avg_watts)} W</span>}
              </div>
            </button>
          )
        })}
      </div>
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

export function ActivityDetail({ activity, onClose, excluded, setExcluded, zones: hrZones, pzones, activities = [] }) {
  const [sDone, setSDone] = useState(false)
  const [detail, setDetail] = useState(() => load('detail.' + activity.id, null))
  const [streams, setStreams] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    getActivity(activity.id).then((d) => { if (alive) { setDetail(d); save('detail.' + activity.id, { description: d.description, calories: d.calories, device_name: d.device_name, gear: d.gear?.name, laps: (d.laps || []).map((l) => ({ name: l.name, distance: l.distance, moving_time: l.moving_time, average_heartrate: l.average_heartrate, average_watts: l.average_watts, average_speed: l.average_speed, average_cadence: l.average_cadence })) }) } }).catch((e) => alive && setErr(e.message))
    getStreams(activity.id).then((s) => alive && setStreams(s)).catch(() => {}).finally(() => alive && setSDone(true))
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => { alive = false; window.removeEventListener('keydown', onKey) }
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
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <div className="eyebrow">{dayLong(localDate(a))} · {a.start_local.slice(11, 16)}</div>
            <h2>{a.name}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">✕</button>
        </div>
        {detail?.description && <p className="desc">{detail.description}</p>}
        {coords && <RouteMap coords={coords} />}
        <div className="stat-grid">
          {stats.map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}
        </div>
        {(() => {
          const g = groupForActivity(activity, activities, excluded, hrZones, pzones)
          return g && sDone ? <div className="rv-wrap"><h4>Review de la séance</h4><ReviewCard group={g} zones={hrZones} all={activities} streams={streams ? { [activity.id]: streams } : null} defaultOpen /></div> : null
        })()}
        {(detail?.device_name || detail?.gear) && <p className="muted small">{[detail.gear, detail.device_name].filter(Boolean).join(' · ')}</p>}

        {pzDist && (
          <div className="zones-bar">
            <h4>Temps par zone de puissance (FTP)</h4>
            <div className="zbar">{pzDist.map((z, i) => z > 0 && <i key={i} style={{ width: `${z * 100}%`, background: ZONE_COLORS[i] }} title={`${pz[i].name} : ${Math.round(z * 100)} %`} />)}</div>
            <div className="zlegend">{pzDist.map((z, i) => <span key={i}><i style={{ background: ZONE_COLORS[i] }} />Z{i + 1} {Math.round(z * 100)} %</span>)}</div>
          </div>
        )}
        {zones && (
          <div className="zones-bar">
            <h4>Temps par zone FC (FCS)</h4>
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
      </div>
    </div>
  )
}
