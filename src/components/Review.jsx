import { useEffect, useMemo, useState } from 'react'
import { getStreams, isConnected } from '../lib/strava'
import { load, save } from '../lib/storage'
import { binStreams, reviewSession, efFor } from '../lib/reviewCore'

// Cache des streams réduits (tranches de 5 s), 25 activités max
const getBins = (id) => load('bins', {})[id]?.b || null
function putBins(id, b) {
  const all = load('bins', {})
  all[id] = { at: Date.now(), b }
  Object.keys(all).sort((x, y) => all[y].at - all[x].at).slice(25).forEach((k) => delete all[k])
  save('bins', all)
}

const PART_LABEL = { duration: 'Durée', intensity: 'Intensité', reps: 'Blocs', test: 'Test', execution: 'Exécution' }
const scoreColor = (s) => (s >= 8 ? '#3fbf7f' : s >= 6 ? '#e6c229' : s >= 4 ? '#f08a24' : '#e5484d')
const fmtScore = (s) => String(s).replace('.', ',')

export function ReviewCard({ group, zones, all, streams, defaultOpen = false }) {
  const { acts, spec, date } = group
  const ids = acts.map((a) => a.id).join(',')
  const [bins, setBins] = useState(() => acts.map((a) => getBins(a.id) || (streams?.[a.id] ? binStreams(streams[a.id], a) : null)))
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(defaultOpen)
  const [rpes, setRpes] = useState(() => load('rpe', {}))
  const rpe = rpes[group.key]
  const setRpe = (v) => { const n = { ...rpes, [group.key]: v }; setRpes(n); save('rpe', n) }

  useEffect(() => {
    let alive = true
    const cur = acts.map((a) => getBins(a.id) || (streams?.[a.id] ? binStreams(streams[a.id], a) : null))
    cur.forEach((b, i) => b && !getBins(acts[i].id) && putBins(acts[i].id, b))
    setBins(cur)
    const missing = acts.filter((a, i) => !cur[i])
    if (!missing.length || !isConnected() || !navigator.onLine) return
    setLoading(true)
    Promise.all(acts.map((a, i) => cur[i] || getStreams(a.id).then((s) => { const b = binStreams(s, a); if (b) putBins(a.id, b); return b }).catch(() => null)))
      .then((r) => alive && setBins(r))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [ids, !!streams])

  const rv = useMemo(() => {
    const hist = load('rvhist', {})
    const kind = spec?.kind
    const prevE = kind && kind !== 'rest' ? Object.entries(hist).filter(([d, h]) => d < date && h.kind === kind).sort(([a], [b]) => a.localeCompare(b)).pop() : null
    const longest = [...acts].sort((a, b) => (b.moving_time || 0) - (a.moving_time || 0))[0]
    const out = {}
    const r = reviewSession(spec, {
      acts, bins, zones, rpe, sport: group.sport, restDay: group.restDay, extraOnPlanned: group.extraOnPlanned,
      otherLabel: group.otherLabel, otherWhy: group.otherWhy, next: group.next,
      ef: group.sport === 'bike' ? efFor(longest, all || []) : null,
      prev: prevE ? { date: prevE[0], ...prevE[1] } : null, out
    })
    return { r, out }
  }, [ids, bins, zones, rpe, spec, all])

  // Mémorise les métriques clés pour comparer avec la prochaine séance du même type
  useEffect(() => {
    if (!rv.r.planned || bins.some((b) => !b) || !Object.keys(rv.out).length) return
    const hist = load('rvhist', {})
    hist[date] = { kind: spec.kind, ...rv.out }
    save('rvhist', hist)
  }, [rv])

  const r = rv.r
  return (
    <div className={'review ' + (open ? 'open' : '')}>
      <button className="rv-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="rv-score" style={{ '--c': scoreColor(r.score) }}><b>{fmtScore(r.score)}</b><small>/10</small></div>
        <div className="rv-info">
          <div className="rv-tag">{r.planned ? 'Séance prévue' : 'Hors plan'} · {r.label}</div>
          <div className="rv-verdict">{r.verdict}</div>
          <div className="muted small">{acts.length > 1 ? `${acts.length} activités · ` : ''}{r.summary}</div>
        </div>
        <span className="rv-chev">{open ? '▴' : '▾'}</span>
      </button>
      {loading && <p className="muted small">Analyse détaillée en cours (streams Strava)…</p>}
      {open && (
        <div className="rv-body">
          {Object.entries(r.parts).filter(([, p]) => p).length > 0 && (
            <div className="rv-parts">
              {Object.entries(r.parts).filter(([, p]) => p).map(([k, p]) => (
                <div key={k} className="rv-part">
                  <div className="rv-part-head"><span>{PART_LABEL[k]}</span><b>{Math.round(p.v * 10)}/10</b></div>
                  <div className="rv-bar"><i style={{ width: `${p.v * 100}%`, background: scoreColor(p.v * 10) }} /></div>
                  <div className="muted small">{p.note}</div>
                </div>
              ))}
            </div>
          )}
          {r.worked.length > 0 && (
            <div className="rv-sec">
              <h4>💪 Ce que tu as travaillé</h4>
              <ul className="rv-worked">{r.worked.map(([t, v, why]) => <li key={t}><b>{t}</b> <span className="muted">· {v}</span><div className="small">{why}</div></li>)}</ul>
            </div>
          )}
          {r.good.length > 0 && <div className="rv-sec"><h4>✅ Points forts</h4><ul>{r.good.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          {r.improve.length > 0 && <div className="rv-sec"><h4>🎯 À améliorer</h4><ul>{r.improve.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          {r.progress.length > 0 && <div className="rv-sec"><h4>📈 Progression</h4><ul>{r.progress.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          {r.next.length > 0 && <div className="rv-sec"><h4>➡️ Pour la suite</h4><ul>{r.next.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          {r.data.length > 0 && (
            <dl className="rv-data">{r.data.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          )}
          <label className="rv-rpe">Ressenti (RPE) : <b>{rpe ? `${rpe}/10` : '—'}</b>
            <input type="range" min="1" max="10" value={rpe || 5} onChange={(e) => setRpe(+e.target.value)} />
            <span className="muted small">1 = très facile · 5 = soutenu · 10 = maximal. Il affine la review.</span>
          </label>
        </div>
      )}
    </div>
  )
}

export function DayReviews({ groups, zones, all, title = 'Review du jour' }) {
  if (!groups.length) return null
  return (
    <section className="card">
      <h2>📝 {title}</h2>
      <div className="stack">
        {groups.map((g, i) => <ReviewCard key={g.key} group={g} zones={zones} all={all} defaultOpen={i === 0} />)}
      </div>
    </section>
  )
}
