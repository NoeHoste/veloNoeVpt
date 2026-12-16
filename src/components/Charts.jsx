import { ZONE_COLORS, PHASES } from '../data/sports'
const PHASE_COLORS = Object.fromEntries(Object.entries(PHASES).map(([k, v]) => [k, v.color]))
import { fmtH, ddmm } from '../lib/stats'

// Anneau de progression générique
export function Ring({ value, max, big, small, size = 170, color = 'var(--accent)' }) {
  const r = size / 2 - 13
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring" role="img" aria-label={big + ' ' + small}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth="13" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="13" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .8s ease' }} />
      <text x="50%" y="47%" textAnchor="middle" className="ring-big">{big}</text>
      <text x="50%" y="62%" textAnchor="middle" className="ring-small">{small}</text>
    </svg>
  )
}

// Barre empilée de répartition par zone
export function ZoneBar({ z, labels, compact }) {
  if (!z || !z.total) return <p className="muted small">Pas encore de données cardio.</p>
  return (
    <div className="zones-bar">
      <div className="zbar">{z.share.map((s, i) => s > 0 && <i key={i} style={{ width: `${s * 100}%`, background: ZONE_COLORS[i] }} title={`Z${i + 1} : ${Math.round(s * 100)} %`} />)}</div>
      {!compact && (
        <div className="zlegend">{z.share.map((s, i) => <span key={i}><i style={{ background: ZONE_COLORS[i] }} />Z{i + 1}{labels ? ` (${labels[i]})` : ''} {Math.round(s * 100)} % · {fmtH(z.secs[i] / 3600)}</span>)}</div>
      )}
    </div>
  )
}

// Heures prévues vs réalisées sur les 12 semaines
export function PlanWeeksChart({ weeks, onSelect }) {
  const W = 640, H = 200, L = 30, B = 34, T = 14
  const max = Math.max(11, ...weeks.map((w) => w.hoursDone))
  const bw = (W - L) / weeks.length
  const y = (v) => T + (1 - v / max) * (H - T - B)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Heures par semaine, prévu et réalisé">
      {[0, 2, 4, 6, 8, 10].map((v) => (
        <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 4} textAnchor="end" className="axis">{v}</text></g>
      ))}
      {weeks.map((w, i) => {
        const x = L + i * bw
        return (
          <g key={w.n} onClick={() => onSelect && onSelect(w.n)} style={{ cursor: onSelect ? 'pointer' : 'default' }}>
            <rect x={x + bw * 0.14} y={y(w.plannedMin / 60)} width={bw * 0.72} height={H - B - y(w.plannedMin / 60)} rx="4" fill={PHASE_COLORS[w.phase]} opacity="0.22" />
            {w.hoursDone > 0 && <rect x={x + bw * 0.28} y={y(w.hoursDone)} width={bw * 0.44} height={H - B - y(w.hoursDone)} rx="3" fill={PHASE_COLORS[w.phase]} />}
            {w.current && <rect x={x + 2} y={T - 6} width={bw - 4} height={H - B - T + 10} rx="6" fill="none" stroke="var(--accent)" strokeWidth="1.5" />}
            <text x={x + bw / 2} y={H - 18} textAnchor="middle" className="axis" fontWeight={w.current ? 700 : 400}>S{w.n}</text>
            <text x={x + bw / 2} y={H - 5} textAnchor="middle" className="axis">{ddmm(w.start)}</text>
            <title>{`S${w.n} ${w.phase} : ${fmtH(w.hoursDone)} / ${fmtH(w.plannedMin / 60)}`}</title>
          </g>
        )
      })}
    </svg>
  )
}

// Historique des heures (12 dernières semaines)
export function HistoryBars({ history }) {
  const W = 640, H = 150, L = 26, B = 22, T = 16
  const max = Math.max(10, ...history.map((w) => w.hours))
  const bw = (W - L) / history.length
  const y = (v) => T + (1 - v / max) * (H - T - B)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Heures de vélo par semaine">
      {history.map((w, i) => (
        <g key={w.monday}>
          <rect x={L + i * bw + bw * 0.18} y={y(w.hours)} width={bw * 0.64} height={Math.max(0, H - B - y(w.hours))} rx="4" className={i === history.length - 1 ? 'bar bar-current' : 'bar'}>
            <title>{`Semaine du ${ddmm(w.monday)} : ${fmtH(w.hours)}, ${Math.round(w.km)} km`}</title>
          </rect>
          {w.hours > 0 && <text x={L + i * bw + bw / 2} y={y(w.hours) - 4} textAnchor="middle" className="bar-label">{w.hours.toFixed(1).replace('.', ',')}</text>}
          <text x={L + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="axis">{ddmm(w.monday)}</text>
        </g>
      ))}
    </svg>
  )
}

// Courbe d'un stream (FC, puissance, altitude…) en fonction de la distance
export function StreamChart({ x, y, color, label, unit, bands }) {
  if (!x || !y || !y.length) return null
  const W = 640, H = 140, L = 38, T = 8, B = 18
  const step = Math.max(1, Math.floor(y.length / 400))
  const xs = [], ys = []
  for (let i = 0; i < y.length; i += step) { xs.push(x[i]); ys.push(y[i]) }
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  const lo = bands ? Math.min(minY, bands[1].lo - 15) : minY
  const hi = Math.max(maxY, lo + 1)
  const maxX = xs[xs.length - 1] || 1
  const px = (v) => L + (v / maxX) * (W - L - 4)
  const py = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const d = xs.map((v, i) => `${i ? 'L' : 'M'}${px(v).toFixed(1)},${py(ys[i]).toFixed(1)}`).join('')
  const avg = Math.round(y.reduce((s, v) => s + v, 0) / y.length)
  return (
    <div className="stream">
      <div className="stream-head"><span style={{ color }}>{label}</span><span className="muted">moy. {avg} {unit} · max {Math.round(maxY)} {unit}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart">
        {bands && bands.map((b, i) => b.hi > lo && b.lo < hi && (
          <rect key={i} x={L} width={W - L - 4} y={py(Math.min(b.hi, hi))} height={Math.max(0, py(Math.max(b.lo, lo)) - py(Math.min(b.hi, hi)))} fill={b.color} opacity="0.09" />
        ))}
        <text x={L - 6} y={T + 8} textAnchor="end" className="axis">{Math.round(hi)}</text>
        <text x={L - 6} y={H - B} textAnchor="end" className="axis">{Math.round(lo)}</text>
        <path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
        <text x={W - 4} y={H - 4} textAnchor="end" className="axis">{(maxX / 1000).toFixed(0)} km</text>
      </svg>
    </div>
  )
}

// Tracé GPS en SVG (sans fond de carte)
export function RouteMap({ coords, height = 220 }) {
  if (!coords || coords.length < 2) return null
  const lats = coords.map((c) => c[0]), lngs = coords.map((c) => c[1])
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs)
  const k = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180)
  const w = (maxLng - minLng) * k || 0.001, h = maxLat - minLat || 0.001
  const W = 640, H = height, pad = 14
  const s = Math.min((W - 2 * pad) / w, (H - 2 * pad) / h)
  const ox = (W - w * s) / 2, oy = (H - h * s) / 2
  const d = coords.map(([la, ln], i) => `${i ? 'L' : 'M'}${(ox + (ln - minLng) * k * s).toFixed(1)},${(oy + (maxLat - la) * s).toFixed(1)}`).join('')
  const [sl, sg] = coords[0], [el, eg] = coords[coords.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart map">
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={ox + (sg - minLng) * k * s} cy={oy + (maxLat - sl) * s} r="6" fill="#3fbf7f" />
      <circle cx={ox + (eg - minLng) * k * s} cy={oy + (maxLat - el) * s} r="6" fill="#e5484d" />
    </svg>
  )
}
