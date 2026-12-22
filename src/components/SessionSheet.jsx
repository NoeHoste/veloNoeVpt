import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from './Icons'
import { SPORTS, KIND, ZONE_COLORS, PHASES, GYM_SPLITS, GYM_DAYS, fmtMin, nb, zoneLabel, zoneRange, zonesOf } from '../data/sports'
import { dayLong, dayLabel, ddmm, fmtKm, fmtDur, addDays, diffDays, mondayOf } from '../lib/stats'
import { rebuildSession, editTypes } from '../lib/planGen'
import { replaceSession, moveSession, deleteSession, restoreSession, removeCustom, brickMate } from '../lib/planStore'
import { CustomForm } from './CustomSession'
import Fuel from './Fuel'
import TestResult from './TestResult'
import SportIcon, { SportLabel } from './SportIcon'
import Sheet from './Sheet'
import Tile from './Tile'
import { paceRange } from '../lib/goals'
import { fmtPace } from '../lib/level'

const zoneNum = (z) => { const m = String(z || '').match(/Z(\d)(?!.*Z\d)/); return m ? +m[1] : 2 }
export const STATUS = {
  done: ['Fait', 'ok'], partial: ['Partiel', 'warn'], missed: ['Manqué', 'bad'], today: ["Aujourd'hui", 'accent'], upcoming: ['À venir', 'muted']
}

export function SportDot({ sport, size = 10 }) {
  return <i className="sdot" style={{ background: SPORTS[sport].color, width: size, height: size }} />
}

// Profil visuel de la séance : un bloc par étape, hauteur selon la zone
function Profile({ steps }) {
  const total = steps.reduce((t, s) => t + (s.min || s.dist || 0), 0) || 1
  return (
    <div className="wprofile">
      {steps.map((s, i) => {
        const z = zoneNum(s.zone)
        const reps = s.reps
        const w = ((s.min || s.dist || 0) / total) * 100
        if (reps && reps.n > 1) {
          return (
            <div key={i} className="wp-reps" style={{ width: `${w}%` }}>
              {Array.from({ length: reps.n * 2 - 1 }, (_, k) => (
                <i key={k} style={{ flex: k % 2 ? reps.rec : reps.dur, height: k % 2 ? '25%' : `${z * 20}%`, background: k % 2 ? ZONE_COLORS[0] : ZONE_COLORS[z - 1] }} />
              ))}
            </div>
          )
        }
        return <i key={i} style={{ width: `${w}%`, height: `${z * 20}%`, background: ZONE_COLORS[z - 1] }} />
      })}
    </div>
  )
}

// ---------- Modifier / décaler / supprimer ----------
function EditPanel({ s, plan, setup, onPlan, onDone }) {
  const isGym = s.sport === 'gym'
  const swim = s.sport === 'swim'
  const [type, setType] = useState(isGym ? s.gymDay : s.type)
  const [dist, setDist] = useState(String(swim ? s.m || '' : s.km ? Math.round(s.km * 10) / 10 : '').replace('.', ','))
  const [min, setMin] = useState(s.min)
  const d = parseFloat(dist.replace(',', '.'))
  const preview = useMemo(() => {
    if (isGym) return rebuildSession(s, { gymDay: type, min }, setup, plan)
    if (!(d > 0)) return null
    return rebuildSession(s, { type, dist: d }, setup, plan)
  }, [type, d, min])
  const gymChoices = [...new Set([...(GYM_SPLITS[setup.gym?.split]?.days || []), 'legsLight', 'core', s.gymDay])].filter((g) => GYM_DAYS[g])
  return (
    <div className="ss-edit">
      <h4>Modifier la séance</h4>
      {isGym ? (
        <>
          <div className="edit-chips">{gymChoices.map((g) => <button key={g} className={'chip ' + (type === g ? 'on' : '')} onClick={() => setType(g)}>{GYM_DAYS[g].label}</button>)}</div>
          <div className="field-row col"><span>Durée</span>
            <div className="seg">{[30, 45, 60, 75, 90].map((m) => <button key={m} className={min === m ? 'on' : ''} onClick={() => setMin(m)}>{fmtMin(m)}</button>)}</div>
          </div>
        </>
      ) : (
        <>
          <div className="muted small">Type d'intensité</div>
          <div className="edit-chips">{editTypes(s.sport, setup).map((t) => <button key={t} className={'chip ' + (type === t ? 'on' : '')} onClick={() => setType(t)}>{KIND[t].label}</button>)}</div>
          <label className="field-row"><span>Distance</span>
            <span className="edit-dist"><input inputMode="decimal" value={dist} onChange={(e) => setDist(e.target.value.replace(/[^0-9.,]/g, ''))} /> {swim ? 'm' : 'km'}</span>
          </label>
        </>
      )}
      {preview && (
        <p className="edit-preview">
          <b>{nb(preview.title)}</b><br />
          {fmtMin(preview.min)}{!isGym && <> · {preview.target}</>}{preview.carbs > 0 && <> · {preview.carbs} g de glucides</>}
          {!isGym && <span className="muted"> — durée, déroulé, zones et ravito recalculés.</span>}
        </p>
      )}
      <div className="edit-btns">
        <button className="btn ghost" onClick={onDone}>Annuler</button>
        <button className="btn" disabled={!preview} onClick={() => { onPlan(replaceSession(plan, s.id, preview)); onDone() }}>Enregistrer</button>
      </div>
    </div>
  )
}

function MovePanel({ s, plan, onPlan, onDone }) {
  const [date, setDate] = useState(s.date)
  const mon = mondayOf(s.date)
  const week = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter((x) => x >= plan.start && x <= plan.end)
  const others = plan.sessions.filter((x) => x.date === date && x.id !== s.id && x.id !== brickMate(plan.sessions, s)?.id)
  const clash = others.find((x) => x.sport === s.sport)
  const mate = brickMate(plan.sessions, s)
  const hardNear = (s.hard || s.long) && plan.sessions.some((x) => x.id !== s.id && (x.hard || x.long) && x.sport !== 'gym' && Math.abs(diffDays(x.date, date)) === 1)
  return (
    <div className="ss-edit">
      <h4>Décaler la séance</h4>
      <div className="edit-chips">{week.map((x) => <button key={x} className={'chip ' + (date === x ? 'on' : '')} onClick={() => setDate(x)}>{dayLabel(x)}</button>)}</div>
      <label className="field-row"><span>Autre date</span><input type="date" value={date} min={plan.start} max={plan.end} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      {others.length > 0 && <p className="muted small">Ce jour-là : {others.map((x) => `${SPORTS[x.sport].short || SPORTS[x.sport].label} (${x.title})`).join(', ')}.</p>}
      {mate && <p className="muted small">Enchaînement : {SPORTS[mate.sport].label.toLowerCase()} et {SPORTS[s.sport].label.toLowerCase()} bougent ensemble.</p>}
      {clash && <p className="alert warn">Il y a déjà une séance de {SPORTS[s.sport].label.toLowerCase()} ce jour-là.</p>}
      {hardNear && <p className="alert warn">Une autre séance dure ou longue tombe la veille ou le lendemain : garde au moins un jour facile entre les deux si tu peux.</p>}
      <div className="edit-btns">
        <button className="btn ghost" onClick={onDone}>Annuler</button>
        <button className="btn" disabled={date === s.date} onClick={() => { onPlan(moveSession(plan, s.id, date), 'solo'); onDone() }}>Décaler au {ddmm(date)}</button>
      </div>
    </div>
  )
}

export default function SessionSheet({ session: s, siblings = [], onSwitch, zones: hrZones, pzones, setup, plan, onPlan, settings, setSettings, onSetup, onClose, onOpenActivity, onEditFuel }) {
  const [mode, setMode] = useState(null) // edit | move | del
  const actRef = useRef(null)
  useEffect(() => setMode(null), [s.id])
  // Le panneau Modifier / Décaler / Supprimer s'ouvre en bas de la fiche : on le fait apparaître
  useEffect(() => { if (mode) actRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [mode])
  const sp = SPORTS[s.sport]
  const z = zoneNum(s.target)
  const st = STATUS[s.status]
  const isGym = s.sport === 'gym'
  const mate = brickMate(plan?.sessions || [], s)
  // Vélo aux watts : zones de puissance ; sinon zones FC (pas de zones chiffrées en natation)
  const zones = s.sport === 'bike' && pzones ? pzones : zonesOf(hrZones, s.sport)
  // allure d'épreuve à vélo : cible précise en watts quand on s'entraîne à la puissance
  const watts = (x) => (x.pw && zones === pzones && +settings?.ftp ? `${Math.round(settings.ftp * x.pw[0] / 5) * 5}–${Math.round(settings.ftp * x.pw[1] / 5) * 5}\u00a0W` : null)
  const range = (t) => (s.sport === 'swim' ? null : zoneRange(t, zones))

  return (
    <Sheet onClose={onClose} label={s.title}>
      {siblings.length > 1 && (
        <div className="ss-tabs">
          {siblings.map((x) => <button key={x.id} className={x.id === s.id ? 'on' : ''} style={{ '--c': SPORTS[x.sport].color }} onClick={() => onSwitch(x)}><SportLabel sport={x.sport} label={SPORTS[x.sport].short || SPORTS[x.sport].label} /></button>)}
        </div>
      )}
      <div className="ss-hero" style={{ '--c': sp.color }}>
        <div className="ss-kicker"><SportLabel sport={s.sport} label={sp.label + (isGym ? '' : ` · ${KIND[s.type]?.label}`)} /></div>
        <h2>{nb(s.title)}</h2>
        <div className="ss-date">{dayLong(s.date)}{s.week ? ` · S${s.week} ${s.phase}` : ''}{s.custom && ' · Séance perso'}{s.doneOn && ` · faite le ${ddmm(s.doneOn)}`}{s.adapt && ' · adaptée'}{st && <span className={'status ' + st[1]}>{st[0]}</span>}</div>
      </div>

      <div className="ss-kpis">
        <div><span>Durée</span><b>{fmtMin(s.min)}</b></div>
        {s.km ? <div><span>Distance</span><b>~{fmtKm(s.km, s.sport === 'run' ? 1 : 0)} km</b></div> : null}
        {s.elev > 0 ? <div><span>Dénivelé</span><b>{s.elev.toLocaleString('fr-BE')}{'\u00a0'}m</b></div> : null}
        {s.m ? <div><span>Distance</span><b>{(s.m / 1000).toLocaleString('fr-BE')} km</b></div> : null}
        {s.pace && <div><span>Allure</span><b>{paceRange(s.pace).replace('\u00a0/km', '')}</b><small className="muted">min/km</small></div>}
        {isGym && s.rx && <div><span>Séries × reps</span><b>{s.rx.sets} × {s.rx.reps}</b></div>}
        {!isGym && <div><span>Intensité</span><b style={{ color: ZONE_COLORS[z - 1] }}>{s.target}</b>{s.hr ? <small className="muted">{s.hr[0]}–{s.hr[1]} bpm</small> : range(s.target) && <small className="muted">{range(s.target)}</small>}</div>}
        {s.carbs > 0 && <div><span>Glucides</span><b>{s.carbs} g</b></div>}
      </div>

      {s.acts?.length > 0 && (
        <div className="ss-sec">
          <h4>Réalisé</h4>
          {s.acts.map((a) => (
            <button key={a.id} className="ss-act" onClick={() => onOpenActivity(a)}>
              <span>{a.name}</span>
              <span className="muted small">{a.distance ? `${fmtKm(a.distance / 1000)} km · ` : ''}{fmtDur(a.moving_time)} ›</span>
            </button>
          ))}
        </div>
      )}

      {s.warn && <p className="alert warn">{s.warn}</p>}
      {mate && (
        <button className="srow" onClick={() => onSwitch(mate)}>
          <span className="srow-icon"><SportIcon sport={mate.sport} size={20} color={SPORTS[mate.sport].color} /></span>
          <span className="srow-main"><span className="srow-day" style={{ textTransform: 'none' }}>{s.sport === 'bike' ? 'Enchaînement : puis tout de suite' : 'Enchaînement : juste après'}</span><b>{nb(mate.title)}</b><span className="srow-meta">{fmtMin(mate.min)}</span></span>
          <span className="srow-st">›</span>
        </button>
      )}

      {!isGym ? (
        <div className="ss-sec">
          <h4>Déroulé</h4>
          <Profile steps={s.steps} />
          <ol className="ss-steps">
            {s.steps.map((x, i) => {
              const n = zoneNum(x.zone)
              return (
                <li key={i} style={{ '--z': ZONE_COLORS[n - 1] }}>
                  <div className="ss-step-top"><b>{x.label}</b><span>{x.min ? `${fmtMin(x.min)} · ` : x.dist ? `${x.dist} m · ` : ''}<em>{x.min === 0 ? 'transition' : x.zone}</em>{x.pace ? <span className="ss-pace"> · {paceRange(x.pace)}</span> : x.swimPace ? <span className="ss-pace"> · {fmtPace(x.swimPace[0])}–{fmtPace(x.swimPace[1])}{'\u00a0'}/100{'\u00a0'}m</span> : !(s.custom && s.hr) && !x.noHr && x.min !== 0 && (watts(x) || range(x.zone)) && <span className="muted"> · {watts(x) || range(x.zone)}</span>}</span></div>
                  {x.note && <div className="muted small">{x.note}</div>}
                </li>
              )
            })}
          </ol>
        </div>
      ) : s.rx ? (
        <div className="ss-sec">
          <h4>Consignes</h4>
          <div className="tiles two">
            <Tile label="Séries" value={s.rx.sets} sub="par exercice" c={sp.color} />
            <Tile label="Répétitions" value={s.rx.reps} sub="par série" c={sp.color} />
            <Tile label="Repos" value={s.rx.rest} sub="entre les séries" c={sp.color} />
            <Tile label="Intensité" value={s.rx.rir.split(',')[0]} sub={s.rx.rir.includes(',') ? s.rx.rir.split(',').slice(1).join(',').trim() : 'à la fin de chaque série'} c={sp.color} />
          </div>
          <p className="foot-note">Tu choisis tes exercices : ces consignes suivent ton objectif et la phase du plan.</p>
        </div>
      ) : null}

      {!isGym && s.sport !== 'swim' && zones && (
        <details className="ss-sec fold">
          <summary><h4>Tes zones {zones === pzones ? 'de puissance' : 'de FC'}</h4><span className="muted small">{s.target}{range(s.target) ? ` · ${range(s.target)}` : ''}</span><span className="fold-chev"><Ico n="chevron" size={18} /></span></summary>
          <div className="zone-list">
            {zones.map((zz, i) => (
              <div key={zz.id} className={'zone-row ' + (i === z - 1 ? 'on' : '')} style={{ '--z': ZONE_COLORS[i] }}>
                <b>{zz.id}</b><span>{zz.feel}</span><span className="muted">{zoneLabel(zz, i)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      {s.sport === 'swim' && <p className="tip">En natation, la FC est peu fiable : suis les allures aux 100{'\u00a0'}m (calculées depuis ton allure seuil, la CSS) et tes sensations. Z2 = tu pourrais nager longtemps, Z4 = soutenu et régulier, Z5 = rapide.</p>}

      {s.doneOn && <p className="alert small">Faite le {ddmm(s.doneOn)} (« {s.acts?.[0]?.name} »). <button className="link" onClick={() => onPlan(moveSession(plan, s.id, s.doneOn), 'solo')}>Déplacer la séance au {ddmm(s.doneOn)}</button></p>}
      {s.type === 'test' && setSettings && <TestResult session={s} setup={setup} plan={plan} settings={settings} setSettings={setSettings} onSetup={onSetup} onPlan={onPlan} />}
      <Fuel session={s} setup={setup} onEdit={onEditFuel} />

      {(s.why || PHASES[s.phase]) && (
        <div className="ss-sec"><h4>Pourquoi cette séance</h4>
          {s.why && <p className="small">{s.why}</p>}
          {PHASES[s.phase] && <p className="foot-note"><b>Phase {s.phase}.</b> {PHASES[s.phase].desc}</p>}
        </div>
      )}

      {onPlan && (
        <div className="ss-sec ss-actions-wrap" ref={actRef}>
          {s.edited && <p className="muted small">Séance modifiée à la main. <button className="link small" onClick={() => onPlan(restoreSession(plan, s.id), 'solo')}>Rétablir l'originale</button></p>}
          {mode === 'edit' && (s.custom
            ? <div className="ss-edit"><h4>Modifier ta séance</h4><CustomForm initial={s} plan={plan} setup={setup} zones={hrZones} onSave={(p) => { onPlan(p, 'solo'); setMode(null) }} onCancel={() => setMode(null)} /></div>
            : <EditPanel s={s} plan={plan} setup={setup} onPlan={onPlan} onDone={() => setMode(null)} />)}
          {mode === 'move' && <MovePanel s={s} plan={plan} onPlan={onPlan} onDone={() => setMode(null)} />}
          {mode === 'del' && (
            <div className="ss-edit">
              <h4>Supprimer cette séance ?</h4>
              <p className="muted small">{s.replaced?.length ? `Elle disparaît du plan et ${s.replaced.length > 1 ? 'les séances qu\'elle remplaçait reviennent' : 'la séance qu\'elle remplaçait revient'}.` : mate ? 'Elle disparaît du plan ; l\'autre moitié de l\'enchaînement reste, en séance simple.' : 'Elle disparaît du plan (les autres séances ne bougent pas).'}</p>
              <div className="edit-btns">
                <button className="btn ghost" onClick={() => setMode(null)}>Annuler</button>
                <button className="btn danger" onClick={() => onPlan(s.custom ? removeCustom(plan, s.id) : deleteSession(plan, s.id), 'close')}>Supprimer</button>
              </div>
            </div>
          )}
          {!mode && (
            <div className="ss-actions">
              <button className="btn ghost" onClick={() => setMode('edit')}><Ico n="edit" size={16} />{s.custom ? 'Modifier ou décaler' : 'Modifier'}</button>
              {!s.custom && <button className="btn ghost" onClick={() => setMode('move')}><Ico n="calendar" size={16} />Décaler</button>}
              <button className="btn ghost danger-txt" onClick={() => setMode('del')}><Ico n="trash" size={16} />Supprimer</button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}
