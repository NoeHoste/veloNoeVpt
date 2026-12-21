// Fiche plein écran d'une donnée de récupération (sommeil, VFC, FC au repos, VO2max, pas) :
// graphique sur 14 / 30 / 60 jours, moyenne, extrêmes, tendance et liste des nuits
import { useMemo, useRef, useState } from 'react'
import Sheet from './Sheet'
import Tile from './Tile'
import { fmtMin } from '../data/sports'
import { addDays, todayISO, ddmm, dayLabel } from '../lib/stats'

const nfr = (v) => Math.round(v).toLocaleString('fr-BE')
// up : plus haut = mieux ; down : plus bas = mieux
export const METRICS = {
  sleep: { label: 'Sommeil', fmt: (v) => fmtMin(Math.round(v)), good: 'up', step: 30,
    note: 'Vise 7 à 9 h. Une nuit courte de temps en temps ne pose pas de problème ; plusieurs d\'affilée freinent la récupération et la progression.' },
  hrv: { label: 'VFC', fmt: (v) => `${Math.round(v)}\u00a0ms`, good: 'up', step: 2,
    note: 'Variabilité de la fréquence cardiaque pendant la nuit. Ce qui compte, c\'est ta tendance, pas le chiffre : une VFC qui baisse plusieurs jours de suite signale de la fatigue, du stress ou un début de maladie.' },
  rhr: { label: 'FC au repos', fmt: (v) => `${Math.round(v)}\u00a0bpm`, good: 'down', step: 1,
    note: 'Elle baisse quand la forme monte. Si elle grimpe de 5 bpm ou plus au-dessus de ta moyenne, c\'est souvent de la fatigue, de la chaleur, de l\'alcool ou un virus.' },
  vo2max: { label: 'VO2max', fmt: (v) => nfr(v), good: 'up', step: 0.5,
    note: 'Estimation de ta condition physique par la montre. Elle bouge lentement : regarde son évolution sur plusieurs semaines.' },
  steps: { label: 'Pas', fmt: (v) => nfr(v), zero: true, good: 'up', step: 500,
    note: 'Activité de la journée en dehors de l\'entraînement : bouger un peu les jours de repos aide à récupérer.' }
}

function Chart({ values, dates, m, sel, onSel }) {
  const W = 340, H = 170, T = 14, B = 22, L = 4, R = 4
  const v = values.filter((x) => x != null)
  const max = Math.max(...v), min = Math.min(...v)
  const lo = m.zero ? 0 : Math.max(0, max > min ? min - (max - min) * 0.4 : min * 0.85)
  const hi = max + (max - lo) * 0.08 || 1
  const avg = v.reduce((s, x) => s + x, 0) / v.length
  const n = values.length, bw = (W - L - R) / n
  const y = (x) => T + (H - T - B) * (1 - (x - lo) / (hi - lo || 1))
  const ticks = [0, Math.floor((n - 1) / 2), n - 1]
  // Curseur : on glisse le doigt (ou la souris) sur le graphique, le jour le plus proche avec une valeur est choisi
  const ref = useRef(null), down = useRef(false)
  const pick = (e) => {
    const b = ref.current.getBoundingClientRect()
    const i = Math.max(0, Math.min(n - 1, Math.floor((((e.clientX - b.left) / b.width) * W - L) / bw)))
    let best = null
    values.forEach((x, k) => { if (x != null && (best == null || Math.abs(k - i) < Math.abs(best - i))) best = k })
    if (best != null && best !== sel) onSel(best)
  }
  const cur = sel ?? (values[n - 1] != null ? n - 1 : null)
  const stop = (e) => e.stopPropagation() // le glissé ne ferme pas la fiche
  return (
    <svg ref={ref} className="chart wl-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${m.label} sur ${n} jours`}
      onPointerDown={(e) => { down.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); pick(e) }}
      onPointerMove={(e) => (down.current || e.pointerType === 'mouse') && pick(e)}
      onPointerUp={() => { down.current = false }} onPointerCancel={() => { down.current = false }}
      onTouchStart={stop} onTouchMove={stop} onTouchEnd={stop}>
      {values.map((x, i) => x != null && (
        <rect key={i} x={L + i * bw + bw * 0.15} y={y(x)} width={bw * 0.7} height={H - B - y(x)} rx={Math.min(3, bw * 0.3)}
          className={i === sel ? 'on' : i === n - 1 && sel == null ? 'last' : ''} />
      ))}
      <line x1={L} x2={W - R} y1={y(avg)} y2={y(avg)} className="wl-avg" />
      <text x={L + 2} y={y(avg) - 4} className="axis wl-avg-txt">moy. {m.fmt(avg)}</text>
      {ticks.map((i) => <text key={i} x={L + i * bw + bw / 2} y={H - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="axis">{ddmm(dates[i])}</text>)}
      {cur != null && <>
        <line x1={L + cur * bw + bw / 2} x2={L + cur * bw + bw / 2} y1={T - 8} y2={H - B} className="wl-cursor" />
        <circle cx={L + cur * bw + bw / 2} cy={y(values[cur])} r="4.5" className="wl-dot" />
      </>}
    </svg>
  )
}

export default function WellnessSheet({ metric, wellness, onClose }) {
  const m = METRICS[metric]
  const [days, setDays] = useState(30)
  const [sel, setSel] = useState(null)
  const t = todayISO()
  const { dates, values } = useMemo(() => {
    const dates = Array.from({ length: days }, (_, i) => addDays(t, i - days + 1))
    return { dates, values: dates.map((d) => wellness[d]?.[metric] ?? null) }
  }, [days, wellness, metric, t])
  const v = values.filter((x) => x != null)
  const avg = v.length ? v.reduce((s, x) => s + x, 0) / v.length : null
  // tendance : 7 derniers jours vs les 7 d'avant
  const mean = (a) => { const b = a.filter((x) => x != null); return b.length >= 3 ? b.reduce((s, x) => s + x, 0) / b.length : null }
  const last7 = mean(dates.slice(-7).map((d) => wellness[d]?.[metric] ?? null))
  const prev7 = mean(Array.from({ length: 7 }, (_, i) => wellness[addDays(t, -13 + i)]?.[metric] ?? null))
  const delta = last7 != null && prev7 != null ? last7 - prev7 : null
  const flat = delta == null || Math.abs(delta) < m.step
  const better = !flat && (delta > 0) === (m.good === 'up')
  const nights = dates.map((d, i) => [d, values[i]]).filter(([, x]) => x != null).reverse()
  const label = metric === 'sleep' ? 'nuit' : 'jour'

  return (
    <Sheet onClose={onClose} label={m.label}>
      <div className="ss-hero">
        <div className="ss-kicker">Ma forme</div>
        <h2>{m.label}</h2>
        <div className="ss-date">{v.length} {label}{v.length > 1 ? 's' : ''} mesuré{label === 'nuit' ? 'e' : ''}{v.length > 1 ? 's' : ''} sur {days} jours</div>
      </div>
      <div className="seg-tabs">
        {[14, 30, 60].map((n) => <button key={n} className={days === n ? 'on' : ''} onClick={() => { setDays(n); setSel(null) }}>{n} jours</button>)}
      </div>
      {v.length >= 2 ? (
        <section className="ss-sec">
          <div className="wl-pick">
            {sel != null ? <><span className="muted small">{dayLabel(dates[sel])}</span><b>{m.fmt(values[sel])}</b></> : <><span className="muted small">Dernière valeur · glisse le doigt sur le graphique</span><b>{m.fmt(v[v.length - 1])}</b></>}
          </div>
          <Chart values={values} dates={dates} m={m} sel={sel} onSel={setSel} />
        </section>
      ) : <p className="empty-line">Pas assez de données sur cette période.</p>}
      {avg != null && (
        <div className="tiles two">
          <Tile label="Moyenne" value={m.fmt(avg)} sub={`sur ${days} jours`} />
          <Tile label="Tendance" value={delta == null ? '—' : flat ? 'Stable' : `${delta > 0 ? '+' : '−'}${m.fmt(Math.abs(delta))}`} sub={delta == null ? 'pas assez de données' : flat ? '7 derniers jours' : better ? 'mieux que la semaine d\'avant' : 'moins bien que la semaine d\'avant'} />
          <Tile label="Minimum" value={m.fmt(Math.min(...v))} sub={ddmm(dates[values.indexOf(Math.min(...v))])} />
          <Tile label="Maximum" value={m.fmt(Math.max(...v))} sub={ddmm(dates[values.indexOf(Math.max(...v))])} />
        </div>
      )}
      <section className="ss-sec">
        <h4>À quoi ça sert</h4>
        <p className="small">{m.note}</p>
      </section>
      {nights.length > 0 && (
        <section className="ss-sec">
          <h4>{metric === 'sleep' ? 'Tes nuits' : 'Jour par jour'}</h4>
          <div className="wl-list">
            {nights.map(([d, x]) => {
              const w = wellness[d]
              const extra = metric === 'sleep' ? [w.sleepScore && `score ${Math.round(w.sleepScore)}`, w.sleepHr && `FC ${Math.round(w.sleepHr)}\u00a0bpm`].filter(Boolean).join(' · ') : ''
              return (
                <div key={d} className="wl-row">
                  <span className="cap">{dayLabel(d)}</span>
                  {extra && <small>{extra}</small>}
                  <b>{m.fmt(x)}</b>
                  {avg != null && <i style={{ width: `${Math.min(100, (x / Math.max(...v)) * 100)}%` }} />}
                </div>
              )
            })}
          </div>
        </section>
      )}
    </Sheet>
  )
}
