import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from './Icons'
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
      <textarea rows={3} value={text} onChange={(e) => changeText(e.target.value)} placeholder="Écris ce que tu as mangé, ex. « 2 steaks au fromage de 120 g chacun avec quelques pommes de terre et de la salade »" />
      <div className="log-compose-bar">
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
          <div className="eyebrow" style={{ marginTop: 8 }}>{ai ? 'Estimation de l\'IA' : 'Estimation'} · modifie les quantités si besoin</div>
          <table className="calc-table">
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{r.name}{!ai && r.unitLabel && !/^\d+ (g|ml)$/.test(r.unitLabel) && edits[r.key] == null && <div className="muted small">{r.unitLabel}</div>}</td>
                  <td><input className="qty" inputMode="numeric" value={Math.round(r.g)} onChange={(e) => setEdits({ ...edits, [r.key]: +e.target.value.replace(/\D/g, '') || 0 })} /> {r.ml ? 'ml' : 'g'}</td>
                  <td className="muted small">{nf(r.kcal)} kcal</td>
                  <td><button className="x" onClick={() => setRemoved([...removed, r.key])} aria-label="Retirer"><Ico n="close" size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="meal-mac" style={{ marginTop: 6 }}>Total : {macroLine(tot)}</div>
          {ai?.note && <p className="muted small">{ai.note}</p>}
          {ai && <button className="link small" onClick={() => setAi(null)}>Revenir à l'estimation sans IA</button>}
          <button className="btn" style={{ marginTop: 8, width: '100%' }} onClick={add}>Ajouter au journal ({nf(tot.kcal)} kcal)</button>
        </>
      )}
      {!text && !photo && <p className="muted small">Écris librement : quantités (« 150 g », « 2 tranches », « 33 cl »), nombres (« 2 steaks », « 3 œufs ») et mots comme « un peu », « gros », « quelques ». Sans quantité, l'app compte une portion normale.</p>}
    </div>
  )
}

export default function MealLog({ n, slots, entries, recent, onAdd, onRemove }) {
  const [slot, setSlot] = useState(() => guessSlot(slots))
  const [big, setBig] = useState(null)
  const eaten = totals(entries)
  const left = n.kcal - eaten.kcal
  const cur = slots.includes(slot) ? slot : slots[0]
  const ravitoDone = entries.some((e) => e.foodId === 'ravito')
  const bars = [['Calories', eaten.kcal, n.kcal, ' kcal'], ['Protéines', eaten.P, n.P, ' g'], ['Glucides', eaten.C, n.C, ' g'], ['Lipides', eaten.F, n.F, ' g']]

  return (
    <section className="card">
      <div className="sec-head"><h2>Ce que j'ai mangé</h2><span className="muted small">{entries.length ? `${entries.length} repas` : ''}</span></div>
      <div className="grid3">
        <div className="kpi"><span>Objectif</span><b>{nf(n.kcal)}</b><small>kcal</small></div>
        <div className="kpi"><span>Mangé</span><b>{nf(eaten.kcal)}</b><small>kcal</small></div>
        <div className={'kpi ' + (left >= 0 ? 'pos' : 'neg')}><span>{left >= 0 ? 'Reste' : 'Dépassé de'}</span><b>{nf(Math.abs(left))}</b><small>kcal</small></div>
      </div>
      <div className="log-bars">
        {bars.map(([l, v, t, u]) => (
          <div key={l}>
            <div className="log-bar-label"><span>{l}</span><span><b>{nf(v)}</b> / {nf(t)}{u}</span></div>
            <div className="log-bar"><i className={v > t * 1.1 ? 'over' : ''} style={{ width: `${Math.min(100, t ? (v / t) * 100 : 0)}%` }} /></div>
          </div>
        ))}
      </div>

      <div className="filters" style={{ marginTop: 12 }}>
        {slots.map((k) => <button key={k} className={'chip ' + (cur === k ? 'on' : '')} onClick={() => setSlot(k)}>{SLOTS[k]}</button>)}
      </div>
      <Composer slot={cur} onAdd={onAdd} />
      {recent.length > 0 && (
        <div className="filters" style={{ marginTop: 8 }}>
          <span className="muted small">Déjà mangé :</span>
          {recent.map((e) => <button key={e.id} className="chip" title={macroLine(e)} onClick={() => onAdd({ slot: cur, name: e.name, foodId: e.foodId, detail: e.detail, kcal: e.kcal, P: e.P, C: e.C, F: e.F })}>+ {e.name.length > 28 ? e.name.slice(0, 26) + '…' : e.name}</button>)}
        </div>
      )}
      {n.bikeCarbs > 0 && !ravitoDone && (
        <button className="btn ghost small" style={{ marginTop: 8 }} onClick={() => onAdd({ slot: cur, name: 'Ravito de la sortie', foodId: 'ravito', detail: `${n.bikeCarbs} g de glucides`, kcal: n.bikeCarbs * 4, P: 0, C: n.bikeCarbs, F: 0 })}>+ Ravito de la sortie ({n.bikeCarbs} g de glucides)</button>
      )}

      {entries.length > 0 ? (
        <div className="log-list">
          {slots.concat(Object.keys(SLOTS).filter((k) => !slots.includes(k))).map((k) => {
            const es = entries.filter((e) => (slots.includes(e.slot) ? e.slot : 'din') === k)
            if (!es.length) return null
            const t = totals(es)
            return (
              <div key={k}>
                <div className="eyebrow log-slot"><span>{SLOTS[k]}</span><span>{nf(t.kcal)} kcal</span></div>
                {es.map((e) => (
                  <div key={e.id} className="log-entry">
                    {e.photo ? <PhotoThumb id={e.photo} onOpen={setBig} /> : <span />}
                    <div><b>{e.name}</b>{e.ai && <span className="muted small"> · IA</span>}{e.detail && <div className="muted small">{e.detail}</div>}<div className="muted small">P {nf(e.P)} · G {nf(e.C)} · L {nf(e.F)} g</div></div>
                    <span className="small">{nf(e.kcal)} kcal</span>
                    <button className="x" onClick={() => onRemove(e.id)} aria-label="Supprimer"><Ico n="close" size={16} /></button>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      ) : <p className="muted small">Rien d'enregistré pour ce jour.</p>}
      <p className="muted small">Estimations à partir de valeurs moyennes : un repère à ±15 %, pas une pesée exacte.</p>
      {big && <div className="photo-view" role="dialog" aria-modal="true" onClick={() => setBig(null)}><img src={big} alt="Photo du repas" /><button className="sheet-x-btn" aria-label="Fermer"><Ico n="close" size={22} /></button></div>}
    </section>
  )
}
