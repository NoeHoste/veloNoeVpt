import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from './Icons'
import Tile from './Tile'
import { SLOTS } from '../data/meals'
import { parseMeal, estimateMeal, qtyLabel, sumRows } from '../lib/portion'
import { totals } from '../lib/journal'
import { compressImage, savePhoto, getPhoto } from '../lib/photos'
import { getAiKey } from '../lib/aiKey'

const nf = (v, d = 0) => v.toLocaleString('fr-BE', { minimumFractionDigits: d, maximumFractionDigits: d })
const macroLine = (m) => `${nf(m.kcal)} kcal · P ${nf(m.P)} g · G ${nf(m.C)} g · L ${nf(m.F)} g`

export function guessSlot(slots) {
  const h = new Date().getHours()
  const g = h < 10 ? 'pdj' : h < 15 ? 'dej' : h < 18 ? 'col' : h < 22 ? 'din' : 'soir'
  return slots.includes(g) ? g : slots.includes('din') && g === 'soir' ? 'din' : 'dej'
}

// Ligne d'estimation, recalculable si on change la quantité
const fromFood = (r) => ({ key: r.food.id, name: r.food.name.replace(/ \(.*\)/, ''), g: r.g, unitLabel: qtyLabel(r), ml: !!r.food.ml || r.food.id === 'lait', per: { kcal: r.food.m[0] / 100, P: r.food.m[1] / 100, C: r.food.m[2] / 100, F: r.food.m[3] / 100 } })
const fromAi = (x, i) => { const k = 1 / Math.max(1, x.g); return { key: 'ai' + i, name: x.name, g: x.g, ai: true, per: { kcal: x.kcal * k, P: x.P * k, C: x.C * k, F: x.F * k } } }
const withMacros = (r, g = r.g) => ({ ...r, g, kcal: r.per.kcal * g, P: r.per.P * g, C: r.per.C * g, F: r.per.F * g })

export function PhotoThumb({ id, onOpen }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let u = null, alive = true
    getPhoto(id).then((b) => { if (b && alive) { u = URL.createObjectURL(b); setUrl(u) } }).catch(() => {})
    return () => { alive = false; if (u) URL.revokeObjectURL(u) }
  }, [id])
  if (!url) return null
  return <button className="log-thumb" onClick={() => onOpen(url)} aria-label="Voir la photo"><img src={url} alt="" /></button>
}

function Composer({ slot, onAdd }) {
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState(null) // { blob, base64, url }
  const [edits, setEdits] = useState({}) // quantités modifiées à la main
  const [removed, setRemoved] = useState([])
  const [ai, setAi] = useState(null) // { rows, note }
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const fileRef = useRef(null)
  const hasKey = !!getAiKey()

  const parsed = useMemo(() => parseMeal(text), [text])
  const baseRows = useMemo(() => (ai ? ai.rows : estimateMeal(parsed.items).rows.map(fromFood)), [ai, parsed])
  const rows = baseRows.filter((r) => !removed.includes(r.key)).map((r) => withMacros(r, edits[r.key] ?? r.g))
  const tot = sumRows(rows)

  const reset = () => { setEdits({}); setRemoved([]); setAi(null); setErr('') }
  const changeText = (v) => { setText(v); reset() }
  const pickPhoto = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    try {
      const c = await compressImage(f)
      if (photo) URL.revokeObjectURL(photo.url)
      setPhoto({ ...c, url: URL.createObjectURL(c.blob) }); setAi(null)
    } catch { setErr('Impossible de lire cette photo.') }
  }
  const dropPhoto = () => { if (photo) URL.revokeObjectURL(photo.url); setPhoto(null); setAi(null) }
  const runAi = async () => {
    setBusy(true); setErr('')
    try {
      const { analyzeMeal } = await import('../lib/ai') // SDK chargé seulement quand on s'en sert
      const r = await analyzeMeal({ text, imageBase64: photo?.base64 })
      if (!r.items.length) throw new Error('L\'IA n\'a rien reconnu. Ajoute une description.')
      setEdits({}); setRemoved([]); setAi({ rows: r.items.map(fromAi), note: r.note })
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const add = async () => {
    let photoId = null
    if (photo) { try { photoId = await savePhoto(photo.blob) } catch { /* stockage indisponible : on garde le repas sans photo */ } }
    const t = text.trim()
    onAdd({
      slot, name: t ? (t.length > 70 ? t.slice(0, 67) + '…' : t) : rows.map((r) => r.name).join(', ') || 'Repas',
      detail: rows.map((r) => `${r.name} ${nf(r.g)} ${r.ml ? 'ml' : 'g'}`).join(', '), photo: photoId, ai: !!ai, ...tot
    })
    setText(''); dropPhoto(); reset()
  }

  return (
    <div className="log-compose">
      <textarea rows={3} value={text} onChange={(e) => changeText(e.target.value)} placeholder="Ex. « 2 steaks de 120 g, quelques pommes de terre et de la salade ». Sans quantité, l'app compte une portion normale." />
      <div className="btn-row">
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={pickPhoto} />
        <button className="btn ghost small" onClick={() => fileRef.current?.click()}><Ico n="camera" size={16} />{photo ? 'Changer la photo' : 'Photo du plat'}</button>
        {hasKey && (text.trim() || photo) && <button className="btn ghost small" disabled={busy} onClick={runAi}>{busy ? 'Analyse…' : ai ? 'Relancer l\'IA' : 'Analyser avec l\'IA'}</button>}
      </div>
      {photo && (
        <div className="log-photo"><img src={photo.url} alt="Photo du repas" /><button className="x" onClick={dropPhoto} aria-label="Retirer la photo"><Ico n="close" size={16} /></button></div>
      )}
      {photo && !hasKey && !rows.length && <p className="muted small">La photo est gardée avec ton repas. Pour que l'app estime les calories à partir de la photo, ajoute une clé IA dans ton profil ; sinon décris le plat en quelques mots.</p>}
      {err && <p className="alert warn">{err}</p>}
      {!ai && parsed.unknown.length > 0 && <p className="muted small">Pas reconnu : {parsed.unknown.join(', ')}{hasKey ? ' — « Analyser avec l\'IA » peut les estimer.' : ''}</p>}

      {rows.length > 0 && (
        <>
          <div className="group-head"><span>{ai ? 'Estimation de l\'IA' : 'Estimation'}</span><span>quantités modifiables</span></div>
          <div className="slist">
            {rows.map((r) => (
              <div key={r.key} className="srow est-row">
                <span className="srow-main"><b>{r.name}</b><span className="srow-meta">{nf(r.kcal)} kcal{!ai && r.unitLabel && !/^\d+ (g|ml)$/.test(r.unitLabel) && edits[r.key] == null ? ` · ${r.unitLabel}` : ''}</span></span>
                <label className="qty-box"><input className="qty" inputMode="numeric" value={Math.round(r.g)} onChange={(e) => setEdits({ ...edits, [r.key]: +e.target.value.replace(/\D/g, '') || 0 })} aria-label={`Quantité de ${r.name}`} />{r.ml ? 'ml' : 'g'}</label>
                <button className="x" onClick={() => setRemoved([...removed, r.key])} aria-label="Retirer"><Ico n="close" size={16} /></button>
              </div>
            ))}
          </div>
          <div className="meal-mac">Total : {macroLine(tot)}</div>
          {ai?.note && <p className="muted small">{ai.note}</p>}
          {ai && <button className="link small" onClick={() => setAi(null)}>Revenir à l'estimation sans IA</button>}
          <button className="btn" style={{ width: '100%' }} onClick={add}>Ajouter au journal ({nf(tot.kcal)} kcal)</button>
        </>
      )}
    </div>
  )
}

// Couleur de chaque créneau (barre des lignes du journal et des idées de repas)
export const SLOT_COLOR = { pdj: '#f2c14e', dej: '#3fcf8e', col: '#22c3d6', din: '#4f8cff', soir: '#b07cff' }
export const MACROS = [['kcal', 'Calories', 'var(--accent)', ' kcal'], ['P', 'Protéines', '#5b8def', ' g'], ['C', 'Glucides', '#f08a24', ' g'], ['F', 'Lipides', '#e6c229', ' g']]

export default function MealLog({ n, slots, entries, recent, onAdd, onRemove }) {
  const [slot, setSlot] = useState(() => guessSlot(slots))
  const [big, setBig] = useState(null)
  const eaten = totals(entries)
  const cur = slots.includes(slot) ? slot : slots[0]
  const ravitoDone = entries.some((e) => e.foodId === 'ravito')

  return (
    <section className="card">
      <div className="sec-head"><h2>Ce que j'ai mangé</h2><span className="muted small">{nf(eaten.kcal)} / {nf(n.kcal)}{'\u00a0'}kcal</span></div>
      <div className="tiles four">
        {MACROS.map(([k, l, c, u]) => {
          const v = eaten[k], t = n[k]
          return <Tile key={k} label={l} value={nf(v)} unit={u} sub={`sur ${nf(t)}`} pct={t ? (v / t) * 100 : 0} c={v > t * 1.1 ? 'var(--bad)' : c} />
        })}
      </div>

      {entries.length > 0 ? slots.concat(Object.keys(SLOTS).filter((k) => !slots.includes(k))).map((k) => {
        const es = entries.filter((e) => (slots.includes(e.slot) ? e.slot : 'din') === k)
        if (!es.length) return null
        return (
          <div key={k} className="group">
            <div className="group-head"><span>{SLOTS[k]}</span><span>{nf(totals(es).kcal)}{'\u00a0'}kcal</span></div>
            <div className="slist">
              {es.map((e) => (
                <div key={e.id} className="srow" style={{ '--c': SLOT_COLOR[k] || 'var(--muted)' }} title={e.detail || ''}>
                  {e.photo ? <PhotoThumb id={e.photo} onOpen={setBig} /> : <span className="srow-icon"><Ico n="bowl" size={19} /></span>}
                  <span className="srow-main"><b>{e.name}</b><span className="srow-meta">P {nf(e.P)} · G {nf(e.C)} · L {nf(e.F)}{'\u00a0'}g{e.ai ? ' · IA' : ''}</span></span>
                  <span className="srow-val">{nf(e.kcal)}<small>{'\u00a0'}kcal</small></span>
                  <button className="x" onClick={() => onRemove(e.id)} aria-label="Supprimer"><Ico n="close" size={16} /></button>
                </div>
              ))}
            </div>
          </div>
        )
      }) : <p className="empty-line">Rien d'enregistré pour ce jour.</p>}

      <div className="sub-block">
        <div className="group-head"><span>Ajouter un repas</span></div>
        <div className="chip-row">
          {slots.map((k) => <button key={k} className={'chip ' + (cur === k ? 'on' : '')} onClick={() => setSlot(k)}>{SLOTS[k]}</button>)}
        </div>
        <Composer slot={cur} onAdd={onAdd} />
        {(recent.length > 0 || (n.bikeCarbs > 0 && !ravitoDone)) && (
          <div className="chip-row">
            {n.bikeCarbs > 0 && !ravitoDone && <button className="chip accent" onClick={() => onAdd({ slot: cur, name: 'Ravito de la sortie', foodId: 'ravito', detail: `${n.bikeCarbs} g de glucides`, kcal: n.bikeCarbs * 4, P: 0, C: n.bikeCarbs, F: 0 })}>+ Ravito ({n.bikeCarbs}{'\u00a0'}g)</button>}
            {recent.map((e) => <button key={e.id} className="chip" title={macroLine(e)} onClick={() => onAdd({ slot: cur, name: e.name, foodId: e.foodId, detail: e.detail, kcal: e.kcal, P: e.P, C: e.C, F: e.F })}>+ {e.name.length > 28 ? e.name.slice(0, 26) + '…' : e.name}</button>)}
          </div>
        )}
      </div>
      <p className="foot-note">Estimations à partir de valeurs moyennes (±15 %).</p>
      {big && <div className="photo-view" role="dialog" aria-modal="true" onClick={() => setBig(null)}><img src={big} alt="Photo du repas" /><button className="sheet-x-btn" aria-label="Fermer"><Ico n="close" size={22} /></button></div>}
    </section>
  )
}
