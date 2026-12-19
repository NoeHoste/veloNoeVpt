// Séance perso : l'utilisateur choisit le sport puis soit un type de séance (Z2, tempo, fractionné, sprints…)
// et une durée, et la séance est construite toute faite ; soit « Libre » : distance, durée estimée et plage de FC.
// Si une séance est déjà prévue ce jour-là, on lui demande s'il faut la remplacer.
import { useMemo, useState } from 'react'
import { SPORTS, ENDURANCE, KIND, ZONE_COLORS, fmtMin, nb, zonesOf, zoneRange } from '../data/sports'
import { ddmm, todayISO } from '../lib/stats'
import { buildCustom, buildCustomTyped, customMinutes, customTypes } from '../lib/planGen'
import { paceRange } from '../lib/goals'
import { fmtPace } from '../lib/level'
import { putCustom } from '../lib/planStore'
import { parseGpx } from '../lib/gpx'
import { SportLabel } from './SportIcon'
import Sheet from './Sheet'

const num = (v) => parseFloat(String(v).replace(',', '.'))
const digits = (v) => v.replace(/[^0-9]/g, '')
const zoneNum = (z) => { const m = String(z || '').match(/Z(\d)(?!.*Z\d)/); return m ? +m[1] : 2 }
const hm = (min) => ({ h: String(Math.floor(min / 60)), m: String(min % 60) })

// Plage de FC proposée pour chaque zone
function zoneHr(zones, i) {
  if (i === 0) return [zones[0].bpmHi - 20, zones[0].bpmHi - 1]
  if (i === 4) return [zones[4].bpmLo, zones[4].bpmLo + 10]
  return [zones[i].bpmLo, zones[i].bpmHi - 1]
}

export function CustomForm({ initial, date: date0, plan, setup, zones: allZones, onSave, onCancel }) {
  const mine = ENDURANCE.filter((x) => setup.sports?.includes(x))
  const [sport, setSport] = useState(initial?.sport || mine[0] || 'bike')
  const zones = zonesOf(allZones, sport)
  const types = customTypes(sport, setup)
  // Type de séance : 'free' = libre (plage de FC), sinon un type du plan
  const [ctype, setCtype] = useState(initial ? initial.ctype || 'free' : 'free')
  const free = ctype === 'free'
  const defOf = (t, sp = sport) => customTypes(sp, setup).find((x) => x[0] === t)?.[2] || 60
  const [dur, setDur] = useState(initial?.ctype && sport !== 'swim' ? hm(initial.cmin || initial.min) : hm(60))
  const [title, setTitle] = useState(initial?.ctype ? initial.cname || '' : initial?.title || '')
  const [date, setDate] = useState(initial?.date || date0 || todayISO())
  const swim = sport === 'swim'
  const [dist, setDist] = useState(initial ? String((initial.ctype && swim ? initial.cmin : swim ? initial.m : initial.km) || '').replace('.', ',') : '')
  const z2 = zoneHr(zones, 1)
  const [lo, setLo] = useState(String(initial?.hr?.[0] || z2[0]))
  const [hi, setHi] = useState(String(initial?.hr?.[1] || z2[1]))
  // Durée : estimée tant que l'utilisateur ne la change pas
  const [manual, setManual] = useState(initial ? { h: String(Math.floor(initial.min / 60)), m: String(initial.min % 60) } : null)
  const [gpx, setGpx] = useState(initial?.gpx || null) // { file, km, elev, down }
  const [elev, setElev] = useState(String(initial?.elev || ''))
  const [gpxErr, setGpxErr] = useState('')
  const loadGpx = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    try {
      const g = parseGpx(await f.text())
      setGpx({ file: f.name.slice(0, 60), km: g.km, elev: g.elev, down: g.down }); setGpxErr('')
      setDist(String(g.km).replace('.', ',')); setElev(g.hasEle ? String(g.elev) : '')
      if (!title && g.name) setTitle(g.name)
    } catch (err) { setGpxErr(err.message) }
  }
  const [answer, setAnswer] = useState(null) // replace | keep
  const [picked, setPicked] = useState(null)

  const d = num(dist)
  const hr = [+lo, +hi]
  const hrOk = hr[0] >= 60 && hr[1] <= 230 && hr[0] < hr[1]
  const up = swim ? 0 : +elev || 0
  const est = hrOk ? customMinutes(sport, d, hr, setup, zones, up) : 0
  const min = manual ? (+manual.h || 0) * 60 + (+manual.m || 0) : est
  const ok = d > 0 && min > 0 && hrOk && !!date
  const tMin = (+dur.h || 0) * 60 + (+dur.m || 0)
  const okT = !!date && (swim ? d >= 300 : tMin >= 15)

  const built = useMemo(() => (free ? (ok ? buildCustom({ sport, title, dist: d, min, hr, date, elev: up, gpx }, setup, plan, zones) : null)
    : okT ? buildCustomTyped({ sport, ctype, title, min: tMin, dist: d, date }, setup, plan) : null),
  [free, ok, okT, ctype, sport, title, d, min, tMin, lo, hi, date, up, gpx])
  const pickType = (t) => {
    if (t === ctype) return
    setCtype(t)
    if (t === 'free') { if (swim) setDist(''); return }
    if (swim) setDist(String(defOf(t))); else setDur(hm(defOf(t)))
    setGpx(null); setElev('')
  }

  // Séances déjà prévues ce jour-là
  const others = plan.sessions.filter((x) => x.date === date && x.id !== initial?.id)
  const defPick = others.filter((x) => x.sport === sport).map((x) => x.id)
  const sel = picked || (defPick.length ? defPick : others.map((x) => x.id))
  const toggle = (id) => setPicked(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id])
  const needAnswer = others.length > 0 && !answer
  const replaceIds = others.length && answer === 'replace' ? sel : []

  const changeDate = (v) => { if (!v) return; setDate(v); setAnswer(null); setPicked(null) }
  const changeSport = (x) => {
    if (x === sport) return
    setSport(x); setDist(''); setElev(''); setGpx(null); setPicked(null)
    if (ctype === 'free') return
    const t = customTypes(x, setup).some((y) => y[0] === ctype) ? ctype : 'endu'
    setCtype(t)
    if (x === 'swim') setDist(String(defOf(t, x))); else setDur(hm(defOf(t, x)))
  }
  const save = () => {
    const id = initial?.id || `cu-${Date.now().toString(36)}`
    onSave(putCustom(plan, { ...built, id }, replaceIds), id)
  }

  return (
    <div className="ss-edit cu">
      <div className="muted small">Sport</div>
      <div className="edit-chips">
        {ENDURANCE.map((x) => (
          <button key={x} className={'chip ' + (sport === x ? 'on' : '')} onClick={() => changeSport(x)}><SportLabel sport={x} label={SPORTS[x].short || SPORTS[x].label} /></button>
        ))}
      </div>

      <div className="muted small">Type de séance</div>
      <div className="edit-chips">
        {types.map(([t, lbl]) => <button key={t} className={'chip ' + (ctype === t ? 'on' : '')} onClick={() => pickType(t)}>{lbl}</button>)}
        <button className={'chip ' + (free ? 'on' : '')} onClick={() => pickType('free')}>Libre (plage de FC)</button>
      </div>

      <label className="field-row"><span>Nom</span>
        <input className="cu-title" value={title} maxLength={60} placeholder={free ? 'Ex. Sortie avec le club' : 'Facultatif'} onChange={(e) => setTitle(e.target.value)} />
      </label>

      <label className="field-row"><span>Jour</span>
        <input type="date" value={date} onChange={(e) => changeDate(e.target.value)} />
      </label>

      {!free && (swim ? (
        <label className="field-row"><span>Distance</span>
          <span className="edit-dist"><input inputMode="numeric" value={dist} placeholder="2000" onChange={(e) => setDist(digits(e.target.value))} /> m</span>
        </label>
      ) : (
        <div className="field-row"><span>Durée</span>
          <span className="edit-dist cu-time">
            <input inputMode="numeric" value={dur.h} placeholder="0" aria-label="Heures" onChange={(e) => setDur({ ...dur, h: digits(e.target.value) })} /> h
            <input inputMode="numeric" value={dur.m} placeholder="00" aria-label="Minutes" onChange={(e) => setDur({ ...dur, m: digits(e.target.value).slice(0, 2) })} /> min
          </span>
        </div>
      ))}
      {!free && <p className="foot-note">{swim ? 'Le déroulé (échauffement, séries, retour au calme) est construit pour cette distance.' : 'Le déroulé (échauffement, séries, récup, retour au calme) est construit pour cette durée, à ton niveau et dans tes zones.'}</p>}

      {free && <>
      {!swim && (
        <div className="field-row"><span>Parcours GPX</span>
          <label className="btn ghost small cu-gpx">{gpx ? 'Changer' : 'Importer un GPX'}<input type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" hidden onChange={loadGpx} /></label>
        </div>
      )}
      {gpx && !swim && <p className="foot-note">{gpx.file} : {String(gpx.km).replace('.', ',')}{'\u00a0'}km · {gpx.elev}{'\u00a0'}m de D+ · {gpx.down}{'\u00a0'}m de D−. Durée, glucides et calories en tiennent compte. <button className="link small" onClick={() => { setGpx(null); setElev('') }}>Retirer</button></p>}
      {gpxErr && <p className="alert warn">{gpxErr}</p>}

      <label className="field-row"><span>Distance</span>
        <span className="edit-dist"><input inputMode="decimal" value={dist} placeholder={swim ? '1500' : '40'} onChange={(e) => setDist(e.target.value.replace(/[^0-9.,]/g, ''))} /> {swim ? 'm' : 'km'}</span>
      </label>

      {!swim && (
        <label className="field-row"><span>Dénivelé +</span>
          <span className="edit-dist"><input inputMode="numeric" value={elev} placeholder="0" onChange={(e) => setElev(digits(e.target.value))} /> m</span>
        </label>
      )}

      <div className="field-row"><span>Plage de FC</span>
        <span className="edit-dist cu-hr">
          <input inputMode="numeric" value={lo} aria-label="FC basse" onChange={(e) => setLo(digits(e.target.value))} />
          –
          <input inputMode="numeric" value={hi} aria-label="FC haute" onChange={(e) => setHi(digits(e.target.value))} /> bpm
        </span>
      </div>
      <div className="edit-chips">
        {zones.map((z, i) => {
          const [a, b] = zoneHr(zones, i)
          return <button key={z.id} className={'chip cu-z ' + (+lo === a && +hi === b ? 'on' : '')} style={{ '--z': ZONE_COLORS[i] }} onClick={() => { setLo(String(a)); setHi(String(b)) }}>{z.id}</button>
        })}
      </div>
      {!hrOk && <p className="alert warn">Donne une plage de FC valide (ex. 135–150 bpm).</p>}

      <div className="field-row"><span>Temps estimé</span>
        <span className="edit-dist cu-time">
          <input inputMode="numeric" value={manual ? manual.h : est ? String(Math.floor(est / 60)) : ''} placeholder="0" aria-label="Heures"
            onChange={(e) => setManual({ h: digits(e.target.value), m: manual ? manual.m : String(est % 60) })} /> h
          <input inputMode="numeric" value={manual ? manual.m : est ? String(est % 60) : ''} placeholder="00" aria-label="Minutes"
            onChange={(e) => setManual({ h: manual ? manual.h : String(Math.floor(est / 60)), m: digits(e.target.value).slice(0, 2) })} /> min
        </span>
      </div>
      <p className="foot-note">
        {manual ? <>Durée saisie à la main. {est > 0 && <button className="link small" onClick={() => setManual(null)}>Revenir à l'estimation ({fmtMin(est)})</button>}</>
          : `Estimée avec ta vitesse habituelle et ta plage de FC${up ? ', dénivelé compris' : ''} : change-la si tu sais combien de temps tu mettras.`}
      </p>
      </>}

      {built && (
        <p className="edit-preview">
          <b>{nb(built.title)}</b><br />
          {KIND[built.type].label} · {fmtMin(built.min)} · {built.target}{built.carbs > 0 && <> · {built.carbs} g de glucides</>}
          <span className="muted"> — ravito, hydratation et nutrition calculés comme une séance du plan.</span>
        </p>
      )}
      {built && !free && (
        <ol className="ss-steps">
          {built.steps.map((x, i) => (
            <li key={i} style={{ '--z': ZONE_COLORS[zoneNum(x.zone) - 1] }}>
              <div className="ss-step-top"><b>{x.label}</b><span>{x.min ? fmtMin(x.min) : x.dist ? `${x.dist}\u00a0m` : ''} · <em>{x.zone}</em>{x.pace ? <span className="ss-pace"> · {paceRange(x.pace)}</span> : x.swimPace ? <span className="ss-pace"> · {fmtPace(x.swimPace[0])}–{fmtPace(x.swimPace[1])}{'\u00a0'}/100{'\u00a0'}m</span> : !swim && !x.noHr && zoneRange(x.zone, zones) && <span className="muted"> · {zoneRange(x.zone, zones)}</span>}</span></div>
              {x.note && <div className="muted small">{x.note}</div>}
            </li>
          ))}
        </ol>
      )}

      {others.length > 0 && (
        <div className="cu-clash">
          <p className="alert warn">Le {ddmm(date)}, tu as déjà {others.length > 1 ? `${others.length} séances prévues` : 'une séance prévue'}. Tu veux {others.length > 1 ? 'les' : 'la'} remplacer ?</p>
          <div className="seg">
            <button className={answer === 'replace' ? 'on' : ''} onClick={() => setAnswer('replace')}>Remplacer</button>
            <button className={answer === 'keep' ? 'on' : ''} onClick={() => setAnswer('keep')}>Garder {others.length > 1 ? 'tout' : 'les deux'}</button>
          </div>
          <div className="slist">
            {others.map((x) => {
              const on = answer === 'replace' && sel.includes(x.id)
              return (
                <button key={x.id} className={'srow cu-row ' + (on ? 'gone' : '')} style={{ '--c': SPORTS[x.sport].color }} disabled={answer !== 'replace' || others.length === 1} onClick={() => toggle(x.id)}>
                  <span className="srow-main"><b>{nb(x.title)}</b><span className="srow-meta">{SPORTS[x.sport].short || SPORTS[x.sport].label} · {fmtMin(x.min)}</span></span>
                  <span className="srow-val">{answer === 'replace' ? (on ? 'Remplacée' : 'Gardée') : ''}</span>
                </button>
              )
            })}
          </div>
          {answer === 'replace' && others.length > 1 && <p className="foot-note">Touche une séance pour choisir si elle est remplacée ou gardée.</p>}
          {answer === 'replace' && <p className="foot-note">Si tu supprimes ta séance plus tard, {sel.length > 1 ? 'celles remplacées reviennent' : 'celle remplacée revient'}.</p>}
        </div>
      )}

      <div className="edit-btns">
        {onCancel && <button className="btn ghost" onClick={onCancel}>Annuler</button>}
        <button className="btn" disabled={!built || needAnswer} onClick={save}>
          {needAnswer ? 'Réponds à la question' : initial ? 'Enregistrer' : `Ajouter au ${ddmm(date)}`}
        </button>
      </div>
    </div>
  )
}

export default function CustomSheet({ date, plan, setup, zones, onSave, onClose }) {
  return (
    <Sheet onClose={onClose} label="Créer une séance">
      <div className="ss-hero" style={{ '--c': 'var(--accent)' }}>
        <div className="ss-kicker">Séance perso</div>
        <h2>Créer une séance</h2>
        <div className="ss-date">Choisis un type de séance et une durée : elle est construite pour toi. Ou « Libre » : un GPX ou une distance et ta plage de FC.</div>
      </div>
      <CustomForm date={date} plan={plan} setup={setup} zones={zones} onSave={onSave} onCancel={onClose} />
    </Sheet>
  )
}
