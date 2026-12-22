import { useEffect, useMemo, useRef, useState } from 'react'
import { SPORTS, SPORT_IDS, ENDURANCE, WEEKDAYS, WD_SHORT, LEVELS, GYM_SPLITS, GYM_DAYS, FUEL_PRESETS, PHASES, fmtMin, tanaka } from '../data/sports'
import { getSetup, saveSetup, bottleCfg, availOf, freqOf, planDays, prefOf, fuelProducts, triSlots } from '../lib/setup'
import { sweatRate } from '../lib/fueling'
import { withMeasures } from '../lib/measures'
import { generatePlan, planRange, weeklyTarget, volumePreview, goalVolume, cssOf } from '../lib/planGen'
import { goalOf, goalTitle, raceTitle, needsDetails, hasDate, raceList, vdotOf, levelOfVdot } from '../lib/goals'
import { DEFAULT_TRI, TRI_SPORTS, triOn, triFreq, triFormat } from '../lib/tri'
import { GoalBlock, goalMissing, RunPaces } from './GoalPicker'
import { TriGoal, TriVolume, TriTimes, triMissing, triSummary } from './TriBlock'
import SportFold from './SportFold'
import { evaluateLevels, fmtPace } from '../lib/level'
import { GOALS, JOBS, getProfile, setProfile } from '../lib/nutrition'
import { getConfig, setConfig, startAuth, isConnected, redirectUri } from '../lib/strava'
import { load, save } from '../lib/storage'
import { getPlan, mergeFuture } from '../lib/planStore'
import { ddmm, nextMonday, mondayOf, todayISO, addDays } from '../lib/dates'
import SportIcon, { SportLabel } from './SportIcon'
import PowerSettings from './PowerSettings'
import Ico from './Icons'
import Tile from './Tile'

// Jour de la sortie longue à vélo, avec la course enchaînée
const triLongDay = (s) => triSlots(s).find((x) => x.sport === 'bike' && x.brick)?.day || null

// garde « 69, » le temps de taper la décimale (sinon la virgule disparaît à la frappe)
const num = (v) => (v === '' ? '' : /^\d+[.,]0*$/.test(String(v)) ? String(v) : +String(v).replace(',', '.'))
const nf = (v, d = 0) => (+v).toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })

function Choice({ on, onClick, icon, title, desc, color }) {
  return (
    <button className={'choice ' + (on ? 'on' : '')} style={color ? { '--c': color } : null} onClick={onClick}>
      {icon && <span className="choice-icon">{icon}</span>}
      <span className="choice-txt"><b>{title}</b>{desc && <small>{desc}</small>}</span>
      <span className="choice-check">{on ? '✓' : ''}</span>
    </button>
  )
}

// Volume hebdo d'un sport : − / + et raccourcis, avec l'aperçu par séance et les garde-fous
const VOL_STEP = { bike: 30, run: 15, swim: 15 }
const VOL_CHIPS = { bike: [120, 180, 240, 360, 480, 600, 720], run: [60, 90, 120, 180, 240, 300, 360], swim: [60, 90, 120, 180, 240] }
const KM_STEP = { bike: 10, run: 5, swim: 0.5 }
const KM_CHIPS = { bike: [50, 80, 100, 150, 200, 250, 300], run: [15, 20, 30, 40, 50, 60, 80], swim: [2, 3, 5, 8, 10, 15] }
const fmtKmV = (v, sport) => `${(sport === 'swim' ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('fr-BE')} km`

// Volume par semaine, en heures ou en kilomètres (le plan travaille en minutes)
function VolumePicker({ setup, sport, onChange }) {
  const t = weeklyTarget(setup, sport)
  const p = volumePreview(setup, sport, t.min)
  const gv = t.peak ? goalVolume(setup, sport) : null
  const lv = setup.levels?.[sport] || {}
  const byKm = lv.volUnit === 'km'
  const n = (setup.days[sport] || []).length
  const setMin = (v) => onChange({ volUnit: 'h', vol: v === t.suggested ? undefined : v, volKm: undefined })
  const setKm = (v) => onChange({ volUnit: 'km', volKm: Math.max(KM_STEP[sport], Math.round(v / KM_STEP[sport]) * KM_STEP[sport]), vol: undefined })
  const reset = () => onChange({ vol: undefined, volKm: undefined })
  // Changer d'unité garde le même volume, arrondi au pas de la nouvelle unité
  const unit = (u) => {
    if (u === (byKm ? 'km' : 'h')) return
    if (u === 'h') onChange({ volUnit: 'h', volKm: undefined, vol: t.custom ? Math.max(VOL_STEP[sport], Math.round(t.min / VOL_STEP[sport]) * VOL_STEP[sport]) : undefined })
    else onChange({ volUnit: 'km', vol: undefined, volKm: t.custom ? Math.max(KM_STEP[sport], Math.round(t.km / KM_STEP[sport]) * KM_STEP[sport]) : undefined })
  }
  const step = byKm ? KM_STEP[sport] : VOL_STEP[sport]
  const cur = byKm ? (t.custom ? t.km : Math.round(t.km / KM_STEP[sport]) * KM_STEP[sport]) : t.min
  const set = byKm ? setKm : setMin
  const fmt = (v) => (byKm ? fmtKmV(v, sport) : fmtMin(v))
  const chips = byKm ? KM_CHIPS[sport] : VOL_CHIPS[sport]
  const near = (v) => (byKm ? Math.abs(v - cur) < step / 2 : v === cur)
  return (
    <>
      <div className="vol-head">
        <div className="lv-sub">{t.peak ? 'Volume au pic de la prépa' : 'Volume par semaine'}</div>
        <div className="seg small-seg">
          <button className={byKm ? '' : 'on'} onClick={() => unit('h')}>Heures</button>
          <button className={byKm ? 'on' : ''} onClick={() => unit('km')}>Kilomètres</button>
        </div>
      </div>
      <div className="vol-row">
        <button className="vol-btn" aria-label="Moins" onClick={() => set(Math.max(step, cur - step))}>−</button>
        <div className="vol-val">
          <b>{fmt(cur)}</b>
          <small>{byKm ? `≈ ${fmtMin(t.min)}` : `≈ ${fmtKmV(t.km, sport)}`} · {t.custom ? 'ton choix' : t.peak ? 'proposé pour ton objectif' : t.fromStrava ? 'proposé d\'après Strava' : 'proposé pour ton niveau'}</small>
        </div>
        <button className="vol-btn" aria-label="Plus" onClick={() => set(Math.min(byKm ? chips[chips.length - 1] * 2 : 1200, cur + step))}>+</button>
      </div>
      <div className="vol-chips">
        {t.custom && <button className="chip" onClick={reset}>↺ Proposé : {byKm ? fmtKmV(Math.round((t.suggested / 60) * t.kmh / KM_STEP[sport]) * KM_STEP[sport], sport) : fmtMin(t.suggested)}</button>}
        {chips.map((v) => <button key={v} className={'chip' + (near(v) ? ' on' : '')} onClick={() => set(v)}>{fmt(v)}</button>)}
      </div>
      {byKm && <p className="muted small">Converti en temps avec ta vitesse d'endurance ({sport === 'bike' ? `${Math.round(t.kmh)} km/h` : sport === 'run' ? `${fmtPace(3600 / t.kmh)} /km` : `${fmtPace(2880 / t.kmh)} /100 m`}) : c'est le temps qui sert à construire les séances.</p>}
      {gv && (
        <div className="tiles three" style={{ marginTop: 10 }}>
          <Tile label="Départ" value={byKm ? fmtKmV((gv.start / 60) * t.kmh, sport) : fmtMin(gv.start)} sub="semaine 1" c="var(--muted)" />
          <Tile label="Pic" value={byKm ? fmtKmV((gv.reach / 60) * t.kmh, sport) : fmtMin(gv.reach)} sub={`semaine ${gv.peakWeek}`} c={SPORTS[sport].color} />
          <Tile label="Affûtage" value={`${gv.taper}\u00a0sem.`} sub="avant le jour J" c="#b07cff" />
        </div>
      )}
      {gv && <p className="foot-note">Le volume monte de 8 % au plus par semaine, avec une semaine plus légère toutes les {setup.blocks === 3 ? 3 : 4} semaines, puis baisse avant la course pour arriver frais.</p>}
      {gv && gv.reach < t.min * 0.95 && <p className="alert warn small">En partant de {fmtMin(gv.start)}, le plan n'atteint que <b>~{byKm ? fmtKmV((gv.reach / 60) * t.kmh, sport) : fmtMin(gv.reach)}</b> sans monter trop vite. Une prépa plus longue permettrait d'aller plus haut.</p>}
      {t.peak && (t.km < t.minPeakKm) && <p className="alert warn small">Moins de {t.minPeakKm}{'\u00a0'}km/sem au pic, c'est peu pour cette distance : ça passe, mais la fin de course risque d'être dure.</p>}
      {p && !t.peak && <p className="muted small">≈ <b>{fmtMin(p.avg)}</b> par séance sur {n} jour{n > 1 ? 's' : ''}{n > 1 ? ` · la plus longue ${fmtMin(p.longest)}` : ''}{t.cur ? ` · tu fais ${fmtMin(t.cur)} en ce moment` : ''}.</p>}
      {p?.capped && <p className="alert warn small">Sur {n} jour{n > 1 ? 's' : ''}, les séances sont plafonnées : ton plan fera plutôt <b>~{fmtMin(p.total)}</b> par semaine. Ajoute un jour de {SPORTS[sport].label.toLowerCase()} pour atteindre {fmtMin(t.min)}.</p>}
      {p?.floored && <p className="alert warn small">C'est peu pour {n} séances : ton plan fera plutôt <b>~{fmtMin(p.total)}</b> par semaine. Retire un jour de {SPORTS[sport].label.toLowerCase()} ou monte le volume.</p>}
      {!t.ramp && !t.peak && <p className="muted small">Volume de départ : il monte ensuite par blocs, avec une semaine plus légère toutes les {setup.blocks === 3 ? 3 : 4} semaines.</p>}
      {t.peak && t.cur && (
        <label className="check-row">
          <input type="checkbox" checked={t.fromStart} onChange={(e) => onChange({ fromStart: e.target.checked || undefined })} />
          <span><b>Partir plus haut que mon volume Strava</b><small>Coche si tu cours aussi sans Strava : le plan part de 90 % du pic au lieu de ce que tu fais ({fmtMin(t.cur)} par semaine).</small></span>
        </label>
      )}
      {t.rampNeeded > 0 && (
        <label className="check-row">
          <input type="checkbox" checked={t.fromStart} onChange={(e) => onChange({ fromStart: e.target.checked || undefined })} />
          <span><b>Commencer directement à {fmt(cur)} par semaine</b><small>Sinon, le plan part de ce que tu fais en ce moment d'après Strava ({byKm ? fmtKmV((t.cur / 60) * t.kmh, sport) : fmtMin(t.cur)}) et monte petit à petit.</small></span>
        </label>
      )}
      {t.tooHigh && !t.fromStart && <p className="alert warn small">C'est <b>+{Math.round((t.min / t.cur - 1) * 100)} %</b> par rapport à ce que tu fais. {sport === 'run' ? 'En course, monter trop vite expose aux blessures. ' : ''}Le plan partira de ton volume actuel et montera progressivement{t.ramp ? ` (~${t.ramp} semaines de charge pour y arriver)` : ''}.</p>}
      {t.tooHigh && t.fromStart && <p className="alert warn small">C'est <b>+{Math.round((t.min / t.cur - 1) * 100)} %</b> par rapport à ce que tu fais d'après Strava, dès la 1re semaine. {sport === 'run' ? 'En course, c\'est un vrai risque de blessure. ' : ''}Si tu fais aussi du sport hors Strava, pas de souci ; sinon, écoute la fatigue.</p>}
      {!t.tooHigh && t.ramp > 0 && <p className="muted small">Le plan montera progressivement depuis ton volume actuel (~{t.ramp} semaine{t.ramp > 1 ? 's' : ''}).</p>}
    </>
  )
}

export function DayPicker({ value, onChange, color, only }) {
  return (
    <div className="daypick" style={{ '--c': color }}>
      {WD_SHORT.map((l, i) => {
        const d = i + 1, on = value.includes(d)
        return <button key={d} title={WEEKDAYS[i]} className={on ? 'on' : ''} disabled={only && !only.includes(d)} onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d].sort())}>{l}</button>
      })}
    </div>
  )
}

// Inventaire libre des bidons (contenance + nombre) et nombre max emporté par sortie
export function BottleEditor({ title, hint, cfg: raw, maxChoices, unit = 'bidon', onChange }) {
  const cfg = bottleCfg(raw)
  const [rows, setRows] = useState(() => (cfg.owned.length ? cfg.owned : [{ ml: '', n: 1 }]).map((o) => ({ ml: String(o.ml), n: String(o.n) })))
  const commit = (r, max = cfg.max) => {
    setRows(r)
    const owned = r.map((o) => ({ ml: +o.ml || 0, n: +o.n || 0 })).filter((o) => o.ml > 0 && o.n > 0)
    const tot = owned.reduce((t, o) => t + o.n, 0)
    onChange({ max: tot ? Math.max(1, max || 1) : max, owned }) // borné au nombre de bidons seulement à l'affichage et au calcul
  }
  const setRow = (i, k, v) => commit(rows.map((o, j) => (j === i ? { ...o, [k]: v.replace(/[^0-9]/g, '') } : o)))
  const total = cfg.owned.reduce((t, o) => t + o.n, 0)
  return (
    <div className="onb-block">
      <div className="onb-block-head"><span>{title}</span></div>
      <p className="muted small" style={{ marginTop: -4 }}>{hint}</p>
      <div className="bt-rows">
        {rows.map((o, i) => (
          <div key={i} className="bt-row">
            <input inputMode="numeric" value={o.n} onChange={(e) => setRow(i, 'n', e.target.value)} aria-label="Nombre" />
            <span className="muted">×</span>
            <input inputMode="numeric" value={o.ml} placeholder="750" onChange={(e) => setRow(i, 'ml', e.target.value)} aria-label="Contenance en ml" />
            <span className="muted">ml</span>
            <button className="x" onClick={() => commit(rows.filter((_, j) => j !== i))} aria-label="Retirer"><Ico n="close" size={16} /></button>
          </div>
        ))}
      </div>
      <button className="link small" onClick={() => setRows([...rows, { ml: '', n: '1' }])}>+ Ajouter une taille de {unit}</button>
      {total > 0 && (
        <div className="field-row"><span>Max emportés par sortie</span>
          <Seg value={Math.min(cfg.max, total)} onChange={(v) => commit(rows, v)} options={Array.from({ length: Math.min(maxChoices, total) }, (_, i) => [i + 1, String(i + 1)])} />
        </div>
      )}
      {total > 0 && <p className="muted small">Pour chaque séance, l'app choisit parmi tes {total} {unit}s ceux à emporter (au plus {Math.min(cfg.max, total)}), et te dit quoi remplir en route si ça ne suffit pas.</p>}
    </div>
  )
}

// Test de sudation (facultatif) : pesée avant / après une sortie d'environ 1 h, sans uriner entre les deux
function SweatTest({ sports, sweat, onChange }) {
  const [sp, setSp] = useState(sports[0] || 'bike')
  const [t, setT] = useState({ before: '', after: '', drunk: '', min: '60' })
  const rate = sweatRate(t)
  const ok = rate && rate >= 200 && rate <= 2500
  if (!sports.length) return null
  return (
    <details className="fold onb-block">
      <summary>Test de sudation{Object.keys(sweat).length ? ` · ${Object.entries(sweat).map(([k, v]) => `${SPORTS[k].label.toLowerCase()} ${v}\u00a0ml/h`).join(', ')}` : ' (facultatif)'}</summary>
      <p className="foot-note">Pèse-toi nu avant et après une sortie d'environ 1 h à allure normale, note ce que tu as bu. L'app calera ensuite l'eau de chaque séance sur toi.</p>
      {sports.length > 1 && <Seg value={sp} onChange={setSp} options={sports.map((k) => [k, SPORTS[k].label])} />}
      <div className="grid3">
        <label className="field">Avant (kg)<input inputMode="decimal" value={t.before} onChange={(e) => setT({ ...t, before: e.target.value })} /></label>
        <label className="field">Après (kg)<input inputMode="decimal" value={t.after} onChange={(e) => setT({ ...t, after: e.target.value })} /></label>
        <label className="field">Bu (ml)<input inputMode="numeric" value={t.drunk} onChange={(e) => setT({ ...t, drunk: e.target.value })} /></label>
        <label className="field">Durée (min)<input inputMode="numeric" value={t.min} onChange={(e) => setT({ ...t, min: e.target.value })} /></label>
      </div>
      {ok ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <span className="small">Tu perds ~<b>{rate}{'\u00a0'}ml/h</b> : tu boiras ~{Math.round(rate * 0.8 / 10) * 10}{'\u00a0'}ml/h.</span>
          <button className="btn small" onClick={() => onChange({ ...sweat, [sp]: rate })}>Enregistrer</button>
        </div>
      ) : rate ? <p className="foot-note">Résultat peu plausible ({rate}{'\u00a0'}ml/h) : vérifie les poids.</p> : null}
      {sweat[sp] && <button className="link small" onClick={() => { const n = { ...sweat }; delete n[sp]; onChange(n) }}>Revenir à l'estimation selon le poids</button>}
    </details>
  )
}

// Allure seuil en natation (CSS) : « 1:45 » → 105 s/100 m. Vide = estimée.
function CssField({ lv, onChange }) {
  const [txt, setTxt] = useState(lv.css ? fmtPace(lv.css) : '')
  const est = cssOf(lv, (lv.n || 2) - 1)
  const parse = (v) => { const m = /^(\d{1,2})[:'.,h ]?(\d{2})$/.exec(v.trim()); return m ? +m[1] * 60 + +m[2] : null }
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="lv-sub">Allure seuil aux 100 m (CSS)</div>
      <div className="grid3"><label className="field">min:s / 100 m<input inputMode="text" value={txt} placeholder={fmtPace(est)} onChange={(e) => { setTxt(e.target.value); const v = parse(e.target.value); onChange(v && v >= 50 && v <= 240 ? v : undefined) }} /></label></div>
      <p className="foot-note">Test : 400 m puis 200 m à fond, CSS = (temps 400 − temps 200) ÷ 2. Sans test, on estime {fmtPace(est)}{'\u00a0'}/100{'\u00a0'}m.</p>
    </div>
  )
}

function Seg({ options, value, onChange }) {
  return (
    <div className="seg">
      {options.map(([k, l]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  )
}

export default function Onboarding({ measures, activities, connected, syncing, onSync, settings, setSettings, onDone, editing, onCancel }) {
  const [s, setS] = useState(getSetup)
  const [p, setP] = useState(getProfile)
  const [step, setStep] = useState(() => load('onb.step', 'welcome'))
  const [cfg, setCfg] = useState(getConfig())
  const [prefOpen, setPrefOpen] = useState({}) // jours préférés dépliés par sport (étape days)
  const upd = (patch) => setS((cur) => { const n = { ...cur, ...patch }; saveSetup(n); return n })
  const updP = (k, v) => setP((cur) => { const n = { ...cur, [k]: v }; setProfile(n); return n })
  useEffect(() => { save('onb.step', step) }, [step])
  // « Modifier mon plan » : réglages d'origine, remis si on annule
  const orig = useRef(editing ? { s: getSetup(), p: getProfile() } : null)
  const cancelEdit = () => { if (orig.current) { saveSetup(orig.current.s); setProfile(orig.current.p) } onCancel?.() }

  const has = (x) => s.sports.includes(x)
  const endu = ENDURANCE.filter(has)
  // Triathlon : natation, vélo et course forment un seul sport avec un seul objectif
  const tri = triOn(s)
  const solo = tri ? s.sports.filter((x) => x === 'gym') : s.sports // sports avec leur propre objectif
  const setTri = (on) => {
    const gym = has('gym') ? ['gym'] : []
    // les objectifs séparés d'un ancien triathlon ne reviennent pas quand on le quitte
    const goals = Object.fromEntries(Object.entries(s.goals || {}).filter(([, g]) => !g?.tri))
    if (!on) return upd({ tri: { ...s.tri, on: false }, sports: gym, goals })
    const t = { ...DEFAULT_TRI, ...s.tri, on: true, freqTouched: false }
    upd({ tri: t, goals, sports: [...TRI_SPORTS, ...gym], freq: { ...triFreq(availOf(s).length || 5, t.format, t.weak), gym: s.freq?.gym || 2 } })
  }
  // le nombre de séances proposé suit le format et le point faible tant que l'utilisateur ne l'a pas réglé
  const updTri = (patch) => {
    const t = { ...s.tri, ...patch }, n = { ...s, tri: t }, av = availOf(s)
    if (!t.freqTouched && av.length) n.freq = { ...s.freq, ...triFreq(av.length, t.format, t.weak) }
    upd({ tri: t, freq: n.freq, days: planDays(n, av, n.freq || {}, s.pref) })
  }
  const steps = useMemo(() => [
    editing ? null : 'welcome', 'sports', ...(tri ? ['goal', 'days', has('gym') && 'gym'] : ['days', has('gym') && 'gym', 'goal']),
    (has('bike') || has('run')) && 'fuel', 'nutri', s.nutrition && 'body', 'strava', 'levels', 'summary'
  ].filter(Boolean), [s.sports, s.nutrition, editing, tri])
  const idx = Math.max(0, steps.indexOf(step))
  // Sport déplié aux étapes Objectifs et Niveau : un seul à la fois (undefined = choix automatique, null = aucun)
  const [openSp, setOpenSp] = useState(undefined)
  const toStep = (n) => { setOpenSp(undefined); setStep(n); window.scrollTo(0, 0) }
  // en modification, chaque section revient à la vue d'ensemble
  const go = (d) => { if (editing) return toStep('overview'); const n = steps[idx + d]; if (n) toStep(n) }

  // Évaluation Strava
  const evalRes = useMemo(() => (activities.length ? withMeasures(evaluateLevels(activities), activities, measures, settings) : null), [activities, measures])
  useEffect(() => {
    if (step !== 'levels') return
    const levels = { ...s.levels }
    s.sports.forEach((sp) => {
      const ev = evalRes?.levels?.[sp]
      if (ev && (!levels[sp] || levels[sp].source === 'strava')) levels[sp] = { ...levels[sp], ...ev, n: levels[sp]?.source === 'strava' && levels[sp].manual ? levels[sp].n : ev.n }
      else if (!levels[sp]) levels[sp] = { n: 2, source: 'self' }
    })
    upd({ levels })
    if (evalRes?.fcmax && !settings.fromStrava && !settings.manual) setSettings({ ...settings, fcmax: evalRes.fcmax, fcs: evalRes.fcs, fcsRun: evalRes.fcsRun, fromStrava: true })
  }, [step, evalRes])
  // Sans Strava : FC max selon l'âge (Tanaka) tant que l'utilisateur n'a rien saisi
  const tan = tanaka(p.age)
  const hrFromMax = (m) => ({ fcmax: m, fcs: Math.round(0.91 * (m - 5)), fcsRun: Math.round(0.92 * m) })
  useEffect(() => {
    if (step !== 'levels' || !tan || settings.manual || settings.fromStrava || evalRes?.fcmax) return
    if (settings.fcmax !== tan) setSettings({ ...settings, ...hrFromMax(tan), fromAge: true })
  }, [step, tan])
  // Après 50 ans : semaine de récup toutes les 3 semaines par défaut
  useEffect(() => { if (step === 'levels' && s.blocks == null && +p.age >= 50) upd({ blocks: 3 }) }, [step, p.age])
  // jours dispo : un nombre de séances par défaut pour un sport qui vient d'être ajouté, et répartition à jour
  useEffect(() => {
    if (step !== 'days') return
    const avail = availOf(s), DEF = { bike: 2, run: 3, swim: 2, gym: 2, ...(tri ? triFreq(avail.length || 5, s.tri.format, s.tri.weak) : {}) }
    const fr = Object.fromEntries(s.sports.map((sp) => [sp, freqOf(s, sp) || DEF[sp]]))
    const days = planDays(s, avail, fr, s.pref)
    if (JSON.stringify(fr) !== JSON.stringify(s.freq) || s.sports.some((sp) => (s.days[sp] || []).length !== (days[sp] || []).length)) upd({ avail, freq: fr, days })
  }, [step, s.sports.join(), tri])

  const valid = {
    sports: s.sports.length > 0,
    days: availOf(s).length > 0 && s.sports.every((sp) => (s.days[sp] || []).length > 0),
    body: p.weight && p.height && p.age,
    goal: !(tri && triMissing(s)) && solo.every((sp) => !goalMissing(s, sp))
  }
  const canNext = valid[step] ?? true
  const missSp = solo.find((sp) => goalMissing(s, sp))
  // Pourquoi on ne peut pas continuer (affiché au-dessus du bouton, plutôt qu'un bouton grisé muet)
  const why = { sports: 'Choisis au moins un sport.', days: 'Coche au moins un jour disponible.', body: 'Indique ton poids, ta taille et ton âge.', goal: tri && triMissing(s) ? triMissing(s) : missSp ? `${SPORTS[missSp].label} : ${goalMissing(s, missSp)}` : '' }[step]

  const finish = () => {
    const setup = { ...s, done: true, start: s.start || nextMonday(todayISO()) }
    saveSetup(setup)
    // en modification : le passé, les séances modifiées à la main et les séances perso sont gardés
    const old = editing ? getPlan() : null
    const plan = old?.sessions?.length ? mergeFuture(old, generatePlan(setup, todayISO(), old), todayISO()) : generatePlan(setup)
    save('onb.step', 'welcome')
    onDone(setup, plan)
  }

  const range = planRange(s)
  const overlap = WEEKDAYS.map((_, i) => s.sports.filter((sp) => (s.days[sp] || []).includes(i + 1)))

  let body
  if (step === 'overview') {
    const fuelOn = fuelProducts(s).length
    const rows = [
      ['sports', 'heart', 'Sports', (tri ? ['tri', ...solo] : s.sports).map((sp) => SPORTS[sp].short || SPORTS[sp].label).join(', ')],
      ['days', 'calendar', 'Disponibilités', `${availOf(s).map((d) => WEEKDAYS[d - 1].slice(0, 3).toLowerCase()).join(', ')} · ${s.sports.map((sp) => `${freqOf(s, sp)} ${(SPORTS[sp].short || SPORTS[sp].label).toLowerCase()}`).join(', ')}`],
      has('gym') && ['gym', 'bolt', 'Muscu', `${GYM_SPLITS[s.gym.split]?.label || ''} · ${fmtMin(s.gym.min || 60)}`],
      ['goal', 'star', tri ? 'Objectif' : 'Objectifs', [tri && triSummary(s), ...solo.map((sp) => goalTitle(sp, goalOf(s, sp)))].filter(Boolean).join(' · ')],
      ['levels', 'bolt', 'Niveau, volume et FC', s.sports.map((sp) => `${SPORTS[sp].short || SPORTS[sp].label} ${LEVELS[(s.levels[sp]?.n || 2) - 1].label.toLowerCase()}`).join(' · ')],
      (has('bike') || has('run')) && ['fuel', 'bottle', 'Ravito', fuelOn ? `${fuelOn} produit${fuelOn > 1 ? 's' : ''}` : 'aucun produit'],
      ['nutri', 'bowl', 'Nutrition', s.nutrition ? 'activée' : 'désactivée'],
      s.nutrition && ['body', 'scale', 'Profil nutrition', p.weight ? `${p.weight}\u00a0kg · ${GOALS[p.goal]?.label || ''}` : 'à compléter'],
      ['strava', 'sync', 'Strava', connected ? 'connecté' : 'non connecté']
    ].filter(Boolean)
    const changed = JSON.stringify(orig.current?.s) !== JSON.stringify(s) || JSON.stringify(orig.current?.p) !== JSON.stringify(p)
    body = (
      <>
        <h2>Modifier mon plan</h2>
        <p className="muted">Touche ce que tu veux changer, puis valide : le plan est recalculé à partir d'aujourd'hui. Le passé, tes séances modifiées et tes séances perso sont gardés.</p>
        <div className="slist menu-list">
          {rows.map(([k, icon, title, sub]) => (
            <button key={k} className="srow menu-row" onClick={() => toStep(k)}>
              <span className="srow-icon"><Ico n={icon} size={19} /></span>
              <span className="srow-main"><b>{title}</b><span className="srow-meta">{sub}</span></span>
              <span className="srow-st"><Ico n="chevron" size={16} /></span>
            </button>
          ))}
        </div>
        {changed ? <p className="tip">Des réglages ont changé : valide pour mettre le plan à jour.</p> : <p className="foot-note">Rien n'a changé pour l'instant.</p>}
      </>
    )
  }
  if (step === 'welcome') body = (
    <div className="onb-hero">
      <img className="onb-logo" src={import.meta.env.BASE_URL + 'icon.svg'} alt="" />
      <h1>Ton plan d'entraînement, sur mesure</h1>
      <p className="muted">Vélo, course, natation, triathlon, muscu : réponds à quelques questions et l'app construit un plan semaine par semaine, avec le ravito de chaque séance et, si tu veux, tes objectifs nutrition.</p>
      <ul className="onb-list">
        <li>Un calendrier clair de toutes tes séances</li>
        <li>Les glucides à prendre, avec <b>tes</b> produits</li>
        <li>Un niveau évalué avec ton historique Strava</li>
        <li>Tout reste sur ton téléphone</li>
      </ul>
    </div>
  )

  if (step === 'sports') body = (
    <>
      <h2>Quels sports veux-tu faire ?</h2>
      <p className="muted">{tri ? 'Un seul plan pour la natation, le vélo et la course, enchaînements compris. Tu peux y ajouter de la muscu.' : 'Choisis-en un ou plusieurs.'}</p>
      <div className="choices">
        <Choice on={tri} icon={<SportIcon sport="tri" size={24} />} title="Triathlon" desc="Natation, vélo et course dans un même plan" color={SPORTS.tri.color} onClick={() => setTri(!tri)} />
        {(tri ? ['gym'] : SPORT_IDS).map((sp) => (
          <Choice key={sp} on={has(sp)} icon={<SportIcon sport={sp} size={24} />} title={SPORTS[sp].label} color={SPORTS[sp].color}
            onClick={() => upd({ sports: has(sp) ? s.sports.filter((x) => x !== sp) : tri ? [...TRI_SPORTS, 'gym'] : SPORT_IDS.filter((x) => x === sp || has(x)) })} />
        ))}
      </div>
      {!tri && TRI_SPORTS.every(has) && <p className="tip">Tu fais les trois pour un triathlon ? <button className="link" onClick={() => setTri(true)}>Passe en mode Triathlon</button> : enchaînements, volume partagé et séances à l'allure de l'épreuve.</p>}
    </>
  )

  if (step === 'days') {
    const avail = availOf(s)
    const setDays = (av, fr, pf = s.pref || {}) => {
      // jours préférés : seulement parmi les jours dispo, et pas plus que le nombre de séances
      const pref = Object.fromEntries(Object.entries(pf).map(([sp, l]) => [sp, l.filter((d) => av.includes(d))]).filter(([, l]) => l.length))
      upd({ avail: av, freq: fr, pref, days: planDays(s, av, fr, pref) })
    }
    // triathlon : le nombre de séances proposé suit les jours cochés, jusqu'à ce que l'utilisateur le règle
    const setAvail = (v) => setDays(v, tri && !s.tri.freqTouched && v.length ? { ...fr, ...triFreq(v.length, s.tri.format, s.tri.weak) } : fr)
    const setFreq = (sp, n) => { if (tri && sp !== 'gym') upd({ tri: { ...s.tri, freqTouched: true } }); setDays(avail, { ...fr, [sp]: n }) }
    const minOf = (sp) => (tri && (sp === 'bike' || sp === 'run') ? 2 : 1)
    const brickDay = tri && (s.days.bike || []).length > 1 && (s.days.run || []).length > 1 ? triLongDay(s) : null

    // nombre voulu (gardé tel quel) et nombre possible avec les jours cochés
    const fr = Object.fromEntries(s.sports.map((sp) => [sp, s.freq?.[sp] || freqOf(s, sp)]))
    const nOf = (sp) => Math.min(fr[sp] || 0, avail.length || 7)
    body = (
      <>
        <h2>Quand es-tu disponible ?</h2>
        <p className="muted">Coche tes jours libres, puis le nombre de séances par sport : le plan les répartit pour toi.</p>
        <div className="stack">
          <div className="onb-block">
            <div className="onb-block-head"><span>Jours disponibles</span><span className="muted small">{avail.length} j / sem.</span></div>
            <DayPicker value={avail} onChange={setAvail} />
          </div>
          {brickDay && <p className="tip">Enchaînement vélo + course {s.vary !== false ? 'en général ' : ''}le <b>{WEEKDAYS[brickDay - 1].toLowerCase()}</b> : la course du jour se fait juste après la sortie longue à vélo.</p>}
          {s.sports.map((sp) => (
            <div key={sp} className="onb-block">
              <div className="onb-block-head"><SportLabel sport={sp} label={SPORTS[sp].label} />
                <span className="stepper"><button className="icon-btn" disabled={nOf(sp) <= minOf(sp)} onClick={() => setFreq(sp, nOf(sp) - 1)} aria-label="Une séance de moins">−</button><b>{nOf(sp)}</b><button className="icon-btn" disabled={nOf(sp) >= (avail.length || 7)} onClick={() => setFreq(sp, nOf(sp) + 1)} aria-label="Une séance de plus">+</button></span>
              </div>
              <p className="foot-note">{(s.days[sp] || []).length ? `${prefOf(s, sp, avail).length >= s.days[sp].length ? 'Toujours le' : s.vary !== false && avail.length > s.days[sp].length ? 'Par exemple le' : 'Le'} ${s.days[sp].map((d) => WD_SHORT[d - 1]).join(', ')}` : `séance${nOf(sp) > 1 ? 's' : ''} par semaine`}</p>
              {prefOpen[sp] || prefOf(s, sp, avail).length ? (
                <div className="pref-days">
                  <div className="field-row"><span className="small">Jours préférés</span>{prefOf(s, sp, avail).length > 0 && <button className="link small" onClick={() => { setDays(avail, fr, { ...s.pref, [sp]: [] }); setPrefOpen({ ...prefOpen, [sp]: false }) }}>Laisser le plan choisir</button>}</div>
                  <DayPicker value={prefOf(s, sp, avail)} only={avail} onChange={(v) => setDays(avail, { ...fr, [sp]: Math.max(nOf(sp), v.length) }, { ...s.pref, [sp]: v })} />
                </div>
              ) : (
                <button className="link small pref-add" onClick={() => setPrefOpen({ ...prefOpen, [sp]: true })}>Choisir mes jours (facultatif)</button>
              )}
              {sp !== 'gym' && s.nutrition !== false && (
                <div className="field-row" style={{ marginTop: 10 }}><span className="small">D'habitude</span><Seg value={s.time?.[sp] || ''} onChange={(v) => upd({ time: { ...(s.time || {}), [sp]: v } })} options={[['matin', 'Matin'], ['midi', 'Midi'], ['soir', 'Soir']]} /></div>
              )}
            </div>
          ))}
          {avail.length > 1 && (
            <div className="onb-block">
              <button className={'fuel-item fuel-gf ' + (s.vary !== false ? 'on' : '')} style={{ width: '100%' }} aria-pressed={s.vary !== false} onClick={() => upd({ vary: s.vary === false })}><span className="fuel-tog"><span className="box">{s.vary !== false ? '✓' : ''}</span>Varier les jours d'une semaine à l'autre</span></button>
              <p className="foot-note">{s.vary !== false ? 'Tes sports changent de jour quand la récupération le permet. Tes jours préférés ne bougent pas.' : 'Chaque sport garde les mêmes jours toutes les semaines.'}</p>
            </div>
          )}
          {overlap.some((l, i) => l.length - (brickDay === i + 1 ? 1 : 0) >= 3) && <p className="tip">Certains jours cumulent 3 sports : ajoute un jour dispo ou enlève une séance si c'est trop.</p>}
          {avail.length >= 7 && <p className="tip">Aucun jour de repos dans la semaine : le plan mettra des séances faciles, mais un jour off aide à progresser.</p>}
        </div>
      </>
    )
  }

  if (step === 'gym') {
    const sp = GYM_SPLITS[s.gym.split]
    const n = (s.days.gym || []).length
    body = (
      <>
        <h2>Ta musculation</h2>
        <p className="muted">Quel split fais-tu ? Les séances sont réparties sur tes {n} jour{n > 1 ? 's' : ''} de muscu.</p>
        <div className="choices">
          {Object.entries(GYM_SPLITS).map(([k, x]) => <Choice key={k} on={s.gym.split === k} title={x.label} desc={x.desc} color={SPORTS.gym.color} onClick={() => upd({ gym: { ...s.gym, split: k } })} />)}
        </div>
        <h3>Faut-il caser une séance jambes ?</h3>
        <p className="muted small">Les jambes en muscu fatiguent pour le vélo et la course. Le plan ne les met jamais la veille d'une séance clé.</p>
        <Seg value={s.gym.legs} onChange={(v) => upd({ gym: { ...s.gym, legs: v } })} options={[['yes', 'Oui'], ['light', 'Légère'], ['no', 'Non']]} />
        <div className="field-row" style={{ marginTop: 14 }}><span>Durée d'une séance</span><Seg value={s.gym.min} onChange={(v) => upd({ gym: { ...s.gym, min: v } })} options={[[45, '45 min'], [60, '1 h'], [75, '1 h 15'], [90, '1 h 30']]} /></div>
        <p className="muted small">Rotation : {sp.days.map((d) => GYM_DAYS[d].label).join(' → ')}</p>
      </>
    )
  }

  if (step === 'goal') body = (
    <>
      <h2>{tri ? 'Ton triathlon' : 'Tes objectifs'}</h2>
      <p className="muted">{tri ? 'Le format et la date décident de tout : volume, enchaînements, allures et affûtage.' : s.sports.length > 1 ? 'Un objectif par sport. Touche un sport pour le changer.' : 'Il décide des séances, du volume et de l\'affûtage.'}</p>
      <div className="stack">
        {tri && <TriGoal setup={s} onChange={updTri} />}
        {solo.map((sp, i) => {
          const g = goalOf(s, sp), open = openSp === undefined ? sp === (missSp || (tri ? null : s.sports[0])) : openSp === sp
          return (
            <SportFold key={sp} sport={sp} solo={s.sports.length === 1} open={open} onToggle={() => setOpenSp(open ? null : sp)}
              warn={!open && goalMissing(s, sp)} summary={goalTitle(sp, g) + (hasDate(sp, g) && g.date ? ` · ${ddmm(g.date)}` : '')}>
              <GoalBlock setup={s} sport={sp} onChange={(n) => {
                upd({ goals: { ...s.goals, [sp]: n } })
                // rien à préciser : on passe au sport suivant ; sinon ce sport reste ouvert pendant la saisie
                setOpenSp(n.type !== g.type && !needsDetails(sp, n.type) ? solo[i + 1] || null : sp)
              }} />
            </SportFold>
          )
        })}
      </div>
      <h3>Durée du plan</h3>
      {range.race ? (
        <p className="muted small">Le plan se termine le jour de {new Set(raceList(s, range.start).map((r) => r.date)).size > 1 ? 'ta dernière épreuve' : 'ton épreuve'} : {raceTitle(range.race.sport, range.race.goal)}, le {ddmm(range.race.date)}.</p>
      ) : (
        <div className="field-row"><span>Durée</span><Seg value={s.goal.weeks} onChange={(v) => upd({ goal: { ...s.goal, weeks: v } })} options={(tri ? [12, 16, 24] : [8, 12, 16]).map((n) => [n, `${n} sem.`])} /></div>
      )}
      <div className="field-row"><span>Début</span>
        <Seg value={s.start || nextMonday(todayISO())} onChange={(v) => upd({ start: v })} options={[[mondayOf(todayISO()), 'Cette semaine'], [nextMonday(todayISO()) === todayISO() ? addDays(todayISO(), 7) : nextMonday(todayISO()), 'Lundi prochain']]} />
      </div>
      <p className="muted small">Du {ddmm(range.start)} au {ddmm(range.end)} · {range.weeks} semaines.</p>
    </>
  )

  if (step === 'fuel') {
    const items = s.fuel.items
    const setItem = (id, patch) => upd({ fuel: { ...s.fuel, items: { ...items, [id]: { ...items[id], ...patch } } } })
    body = (
      <>
        <h2>Ton ravito : glucides et bidons</h2>
        <p className="muted">Coche ce que tu utilises : le ravito de chaque séance sera calculé avec ces produits. Pour les gels et les barres, prends la taille la plus proche de l'emballage (g de glucides).</p>
        <div className="fuel-list">
          {FUEL_PRESETS.map((f) => (
            <div key={f.id} className={'fuel-item ' + (items[f.id]?.on ? 'on' : '')}>
              <button className="fuel-tog" onClick={() => setItem(f.id, { on: !items[f.id]?.on })}><span className="box">{items[f.id]?.on ? '✓' : ''}</span>{f.name}</button>
              {items[f.id]?.on && f.kind === 'drink' && (
                <label className="fuel-g"><input inputMode="numeric" value={items[f.id].g ?? f.g} onChange={(e) => setItem(f.id, { g: num(e.target.value) })} /><span>g max / bidon</span></label>
              )}
              {items[f.id]?.on && f.caf && (
                <label className="fuel-g"><input inputMode="numeric" value={items[f.id].mg ?? f.mg} onChange={(e) => setItem(f.id, { mg: num(e.target.value) })} /><span>mg caféine</span></label>
              )}
              {items[f.id]?.on && f.kind === 'salt' && (
                <label className="fuel-g"><input inputMode="numeric" value={items[f.id].na ?? f.na} onChange={(e) => setItem(f.id, { na: num(e.target.value) })} /><span>mg sodium</span></label>
              )}
            </div>
          ))}
        </div>
        <div className={'fuel-item fuel-gf ' + (s.fuel.gf ? 'on' : '')}><button className="fuel-tog" onClick={() => upd({ fuel: { ...s.fuel, gf: !s.fuel.gf } })}><span className="box">{s.fuel.gf ? '✓' : ''}</span>Mes produits mélangent glucose et fructose</button></div>
        <p className="foot-note">Écrit sur l'emballage (« 2:1 », « 1:0,8 », « glucose + fructose »). Ça permet de viser jusqu'à 80–90{'\u00a0'}g/h sur les longues sorties, au lieu de 60.</p>
        <SweatTest sports={endu.filter((x) => x !== 'swim')} sweat={s.fuel.sweat || {}} onChange={(sweat) => upd({ fuel: { ...s.fuel, sweat } })} />
        {has('bike') && <BottleEditor title={<SportLabel sport="bike" label="Tes bidons" />} hint="Tous les bidons que tu as chez toi : nombre × contenance (ex. 1 × 500 ml et 3 × 750 ml)." cfg={s.fuel.bottles} maxChoices={4} onChange={(v) => upd({ fuel: { ...s.fuel, bottles: v } })} />}
        {has('run') && <BottleEditor title={<SportLabel sport="run" label="Flasques pour la course" />} hint="Tes flasques ou gourdes de course (laisse vide si tu n'en as pas)." cfg={s.fuel.flasks} maxChoices={3} unit="flasque" onChange={(v) => upd({ fuel: { ...s.fuel, flasks: v } })} />}
      </>
    )
  }

  if (step === 'nutri') body = (
    <>
      <h2>Un plan nutrition ?</h2>
      <p className="muted">Calories et macros calées sur chaque jour : plus les jours de grosse séance, moins les jours de repos. Avec un journal des repas et un calculateur de portions.</p>
      <div className="choices">
        <Choice on={s.nutrition} title="Oui, je veux la nutrition" desc="Objectif, poids, taille… (2 min)" onClick={() => upd({ nutrition: true })} />
        <Choice on={!s.nutrition} title="Non merci" desc="Seulement le plan sportif et le ravito" onClick={() => upd({ nutrition: false })} />
      </div>
    </>
  )

  if (step === 'body') body = (
    <>
      <h2>Ton profil nutrition</h2>
      <p className="muted small">Ces données restent sur ton téléphone.</p>
      <div className="grid3">
        <label className="field">Poids (kg)<input inputMode="decimal" value={p.weight} onChange={(e) => updP('weight', num(e.target.value))} placeholder="70" /></label>
        <label className="field">Taille (cm)<input inputMode="numeric" value={p.height} onChange={(e) => updP('height', num(e.target.value))} placeholder="175" /></label>
        <label className="field">Âge<input inputMode="numeric" value={p.age} onChange={(e) => updP('age', num(e.target.value))} placeholder="30" /></label>
      </div>
      <div className="field-row"><span>Sexe</span><Seg value={p.sex} onChange={(v) => updP('sex', v)} options={[['h', 'Homme'], ['f', 'Femme']]} /></div>
      <div className="field-row col"><span>En dehors du sport</span><Seg value={p.job} onChange={(v) => updP('job', v)} options={Object.entries(JOBS).map(([k, [l]]) => [k, l.replace(/ \(.*\)/, '')])} /></div>
      <h3>Objectif</h3>
      <div className="choices two">
        {Object.entries(GOALS).map(([k, g]) => <Choice key={k} on={p.goal === k} title={g.label} onClick={() => updP('goal', k)} />)}
      </div>
      <p className="muted small">{GOALS[p.goal]?.desc}</p>
      {(p.goal === 'perte' || p.goal === 'muscle') && (
        <div className="field-row col"><span>Rythme</span>
          <Seg value={p.pace} onChange={(v) => updP('pace', v)} options={p.goal === 'perte' ? [[0.25, '−0,25 kg/sem'], [0.5, '−0,5 kg/sem']] : [[0.25, '+1 kg/mois'], [0.5, '+1,5 kg/mois']]} />
        </div>
      )}
      <label className="row small" style={{ marginTop: 10 }}><input type="checkbox" checked={p.bed ?? true} onChange={(e) => updP('bed', e.target.checked)} /> Collation avant de dormir</label>
    </>
  )

  if (step === 'strava') {
    const ready = cfg.clientId && cfg.clientSecret
    const updC = (k, v) => { const c = { ...cfg, [k]: v.trim() }; setCfg(c); setConfig(c) }
    body = (
      <>
        <h2>Connecter Strava</h2>
        <p className="muted">L'app analyse tes 12 dernières semaines (volume, vitesse, allure, FC) pour évaluer ton niveau dans chaque sport et caler le plan dessus. Facultatif.</p>
        {connected ? (
          <div className="onb-ok">
            <b>✓ Strava connecté</b>
            <span className="muted small">{syncing ? 'Récupération de tes activités…' : `${activities.length} activités récupérées`}</span>
          </div>
        ) : (
          <div className="onb-block">
            <ol className="steps small">
              <li>Sur <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">strava.com/settings/api</a>, crée une application (catégorie « Training »).</li>
              <li><b>Authorization Callback Domain</b> : <code>{window.location.hostname}</code></li>
              <li>Colle le <b>Client ID</b> et le <b>Client Secret</b> :</li>
            </ol>
            <label className="field">Client ID<input value={cfg.clientId} onChange={(e) => updC('clientId', e.target.value)} inputMode="numeric" /></label>
            <label className="field">Client Secret<input type="password" autoComplete="off" value={cfg.clientSecret} onChange={(e) => updC('clientSecret', e.target.value)} /></label>
            <button className="btn strava" disabled={!ready} onClick={() => { save('onb.step', 'strava'); startAuth() }}>Connecter avec Strava</button>
            <p className="muted small">Stockés uniquement sur cet appareil. Retour : <code>{redirectUri()}</code></p>
          </div>
        )}
      </>
    )
  }

  if (step === 'levels') body = (
    <>
      <h2>Ton niveau</h2>
      <p className="muted">{evalRes ? `Évalué sur tes ${evalRes.count} activités des 12 dernières semaines. Tu peux ajuster.` : 'Sans Strava, indique ton niveau dans chaque sport.'}</p>
      <div className="stack">
        {tri && <TriVolume setup={s} onChange={updTri} />}
        {s.sports.map((sp) => {
          const lv = s.levels[sp] || { n: 2 }
          const open = openSp === undefined ? sp === s.sports[0] : openSp === sp
          const t = sp !== 'gym' && !tri && weeklyTarget(s, sp)
          const ev = evalRes?.levels?.[sp]
          return (
            <SportFold key={sp} sport={sp} solo={s.sports.length === 1} open={open} onToggle={() => setOpenSp(open ? null : sp)} badge={ev && <span className="badge">Strava</span>}
              summary={LEVELS[(lv.n || 2) - 1].label + (t ? ` · ${lv.volUnit === 'km' ? fmtKmV(t.km, sp) : fmtMin(t.min)} / sem.` : '')}>
              {ev && (
                <div className="lv-stats">
                  <div><b>{nf(ev.perWeek, ev.perWeek % 1 ? 1 : 0)}</b><small>séances / sem.</small></div>
                  <div><b>{fmtMin(ev.weeklyMin)}</b><small>par semaine</small></div>
                  {sp === 'bike' && <div><b>{ev.speed ? nf(ev.speed, 1) : '—'}</b><small>km/h moyen</small></div>}
                  {sp === 'run' && <div><b>{fmtPace(ev.pace)}</b><small>min/km</small></div>}
                  {sp === 'swim' && <div><b>{fmtPace(ev.swimPace)}</b><small>/100 m</small></div>}
                  {sp !== 'gym' && <div><b>{fmtMin(ev.longest)}</b><small>plus longue</small></div>}
                </div>
              )}
              {sp !== 'gym' && <div className="lv-sub">Type de séances</div>}
              <div className="lv-pick">
                {LEVELS.map((l) => <button key={l.n} className={lv.n === l.n ? 'on' : ''} onClick={() => upd({ levels: { ...s.levels, [sp]: { ...lv, n: l.n, manual: true } } })}><b>{l.label}</b><small>{l.desc}</small></button>)}
              </div>
              {sp === 'run' && <RunPaces setup={s} onChange={(patch) => {
                // un chrono règle aussi le niveau (type de séances), sauf si tu l'as choisi toi-même après
                const n = patch.raceTime && patch.raceKm ? levelOfVdot(vdotOf(patch.raceKm, patch.raceTime)) : null
                upd({ levels: { ...s.levels, run: { ...lv, ...patch, ...(n ? { n, manual: false, fromChrono: true } : {}) } } })
              }} />}
              {sp === 'run' && lv.fromChrono && !lv.manual && <p className="foot-note">Niveau réglé sur « {LEVELS[lv.n - 1].label} » d'après ton chrono. Tu peux le changer au-dessus.</p>}
              {sp === 'swim' && <CssField lv={lv} onChange={(css) => upd({ levels: { ...s.levels, swim: { ...lv, css } } })} />}
              {sp !== 'gym' && !tri && <VolumePicker setup={s} sport={sp} onChange={(patch) => upd({ levels: { ...s.levels, [sp]: { ...lv, ...patch } } })} />}
            </SportFold>
          )
        })}
        {endu.length > 0 && (
          // Repliée par défaut : des valeurs sont déjà proposées, on ne l'ouvre que pour les ajuster
          <details className="fold onb-block" open={(evalRes?.fcmax && tan && evalRes.fcmax < tan - 12 && settings.fcmax < tan - 12) || undefined}>
            <summary><span className="fold-title">Fréquence cardiaque et zones</span><span className="muted small">{settings.fcmax ? `FC max ${settings.fcmax}` : 'à régler'}{evalRes?.fcmax ? ' · Strava' : ''}</span><span className="fold-chev"><Ico n="chevron" size={18} /></span></summary>
            {!s.nutrition && (
              <>
                <div className="grid3"><label className="field">Âge<input inputMode="numeric" value={p.age} onChange={(e) => updP('age', num(e.target.value))} placeholder="30" /></label></div>
                <div className="field-row"><span>Sexe</span><Seg value={p.sex} onChange={(v) => updP('sex', v)} options={[['h', 'Homme'], ['f', 'Femme']]} /></div>
              </>
            )}
            <div className="grid3">
              <label className="field">FC max<input inputMode="numeric" value={settings.fcmax || ''} onChange={(e) => { const v = +e.target.value || ''; setSettings({ ...settings, ...(v ? hrFromMax(v) : { fcmax: '' }), manual: true }) }} /></label>
              {has('bike') && <label className="field">Seuil vélo<input inputMode="numeric" value={settings.fcs || ''} onChange={(e) => setSettings({ ...settings, fcs: +e.target.value || '', manual: true })} /></label>}
              {has('run') && <label className="field">Seuil course<input inputMode="numeric" value={settings.fcsRun || ''} placeholder={settings.fcs ? String(settings.fcs + 6) : ''} onChange={(e) => setSettings({ ...settings, fcsRun: +e.target.value || '', manual: true })} /></label>}
            </div>
            {evalRes?.fcmax && tan && evalRes.fcmax < tan - 12 && settings.fcmax < tan - 12 && (
              <p className="alert warn small">Ta FC max vue sur Strava ({evalRes.fcmax}{'\u00a0'}bpm) est bien sous la valeur habituelle à ton âge (~{tan}{'\u00a0'}bpm). Si tu n'as pas fait d'effort à fond ces derniers mois, tes zones seront trop basses. <button className="link" onClick={() => setSettings({ ...settings, ...hrFromMax(tan), manual: true })}>Utiliser {tan}{'\u00a0'}bpm</button></p>
            )}
            <p className="muted small">{settings.fromAge && !settings.manual ? `FC max estimée d'après ton âge (208 − 0,7 × âge). ` : ''}La FC au seuil sert à calculer tes zones ; elle est en général 5 à 10{'\u00a0'}bpm plus haute en course qu'à vélo. Modifiable plus tard dans le Dashboard.</p>
            {+p.age >= 45 && (
              <button className={'fuel-item fuel-gf ' + (s.blocks === 3 ? 'on' : '')} style={{ width: '100%' }} onClick={() => upd({ blocks: s.blocks === 3 ? 4 : 3 })}><span className="fuel-tog"><span className="box">{s.blocks === 3 ? '✓' : ''}</span>Semaine de récup toutes les 3 semaines (conseillé après 50 ans)</span></button>
            )}
            {s.sports.includes('bike') && <PowerSettings settings={settings} setSettings={setSettings} estimate={evalRes ? { ftp: evalRes.ftp, rides: evalRes.powerRides, src: evalRes.ftpSrc } : null} />}
          </details>
        )}
      </div>
    </>
  )

  if (step === 'summary') {
    const plan = generatePlan({ ...s, start: s.start || nextMonday(todayISO()) })
    const w1 = plan.weeks[0]
    const first = plan.sessions.filter((x) => x.week === 1)
    const per = s.sports.map((sp) => [sp, first.filter((x) => x.sport === sp)])
    body = (
      <>
        <h2>Ton plan est prêt</h2>
        <p className="muted">{plan.weeks.length} semaines, du {ddmm(plan.start)} au {ddmm(plan.end)}.</p>
        <div className="onb-block">
          <div className="onb-block-head"><span>{tri ? 'Ton objectif' : 'Tes objectifs'}</span></div>
          {tri && (
            <div className="sum-row">
              <SportLabel sport="tri" label="Triathlon" />
              <span className="goal-line"><b>{triSummary(s)}</b><small>{triFormat(s).swim.toLocaleString('fr-BE')}{'\u00a0'}m · {triFormat(s).bike}{'\u00a0'}km · {String(Math.round(triFormat(s).run * 10) / 10).replace('.', ',')}{'\u00a0'}km</small></span>
            </div>
          )}
          {solo.map((sp) => {
            const g = goalOf(s, sp)
            return (
              <div key={sp} className="sum-row">
                <SportLabel sport={sp} label={SPORTS[sp].short || SPORTS[sp].label} />
                <span className="goal-line"><b>{goalTitle(sp, g)}</b><small>{g.date ? `le ${ddmm(g.date)} · ` : ''}niveau {LEVELS[(s.levels[sp]?.n || 2) - 1].label.toLowerCase()}</small></span>
              </div>
            )
          })}
          <button className="link small" onClick={() => toStep('levels')}>Changer un niveau</button>
        </div>
        {tri && <TriTimes setup={s} />}
        {!tri && has('run') && goalOf(s, 'run').type === 'race' && <div className="onb-block" style={{ '--c': SPORTS.run.color }}><RunPaces setup={s} compact onChange={() => {}} /></div>}
        <div className="phase-strip">
          {plan.weeks.map((w) => <i key={w.n} className={'ph-' + w.phase.normalize('NFD').replace(/[̀-ͯ]/g, '')} title={`S${w.n} · ${w.phase}`} style={{ height: `${30 + w.load * 30}px` }} />)}
        </div>
        <div className="phase-legend">{[...new Set(plan.weeks.map((w) => w.phase))].map((ph) => <span key={ph}><i style={{ background: PHASES[ph]?.color }} />{ph}</span>)}</div>
        <div className="onb-block">
          <div className="onb-block-head"><span>Semaine 1 · {w1.phase}</span></div>
          {per.map(([sp, list]) => (
            <div key={sp} className="sum-row">
              <SportLabel sport={sp} label={SPORTS[sp].label} />
              <b>{list.length} séance{list.length > 1 ? 's' : ''}{sp !== 'gym' && list.length ? ` · ${sp === 'swim' ? nf(list.reduce((t, x) => t + (x.m || 0), 0) / 1000, 1) : nf(list.reduce((t, x) => t + (x.km || 0), 0))} km` : ''} · {fmtMin(list.reduce((t, x) => t + x.min, 0))}</b>
            </div>
          ))}
        </div>
        {editing ? (getPlan().sessions.some((x) => x.edited) && <p className="alert warn small">Les séances que tu as modifiées ou décalées à la main seront remplacées par le nouveau plan.</p>)
          : <p className="muted small">Tu pourras tout modifier plus tard : Dashboard → Modifier mon plan.</p>}
      </>
    )
  }

  const last = step === 'summary'
  return (
    <div className="onb">
      {(step !== 'welcome' || onCancel) && (
        <div className="onb-top">
          {step !== 'welcome' && !editing && <div className="onb-progress"><i style={{ width: `${(idx / (steps.length - 1)) * 100}%` }} /></div>}
          {editing && step !== 'overview' && <button className="link small" onClick={() => toStep('overview')}>‹ Vue d'ensemble</button>}
          {onCancel && <button className="onb-quit" onClick={cancelEdit} aria-label="Quitter sans modifier le plan"><Ico n="close" size={16} />Quitter</button>}
        </div>
      )}
      <div className="onb-body">{body}</div>
      {editing ? (
        <div className="onb-foot">
          {step === 'overview' ? <>
            <button className="btn ghost" onClick={cancelEdit}>Annuler</button>
            <button className="btn wide" disabled={!s.sports.length || !valid.goal || !valid.days} onClick={finish}>Valider</button>
          </> : <>{!canNext && why && <p className="onb-why">{why}</p>}<button className="btn wide" disabled={!canNext} onClick={() => toStep('overview')}>OK</button></>}
        </div>
      ) : (
      <div className="onb-foot">
        {!canNext && why && <p className="onb-why">{why}</p>}
        {idx > 0 && <button className="btn ghost" onClick={() => toStep(steps[idx - 1])}>Retour</button>}
        {step === 'welcome' && <button className="btn wide" onClick={() => go(1)}>Commencer</button>}
        {step === 'strava' && !connected && <button className="btn ghost" onClick={() => go(1)}>Plus tard</button>}
        {step !== 'welcome' && !last && !(step === 'strava' && !connected) && <button className="btn wide" disabled={!canNext} onClick={() => go(1)}>Continuer</button>}
        {last && <button className="btn wide" onClick={finish}>Créer mon plan</button>}
      </div>
      )}
    </div>
  )
}
