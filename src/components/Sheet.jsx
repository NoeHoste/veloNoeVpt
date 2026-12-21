import { useEffect, useRef, useState } from 'react'
import Ico from './Icons'

// Fiche plein écran commune (séance, activité, review) : fond bloqué, Échap pour fermer,
// gros bouton Fermer collé en haut à droite, et on peut la tirer vers le bas pour la fermer
let locks = 0
export default function Sheet({ onClose, className = '', label, children }) {
  const close = useRef(onClose)
  close.current = onClose
  const ref = useRef(null)
  const drag = useRef(null)
  // Fiche défilée : une barre pleine apparaît sous le bouton Fermer (avec le titre), le contenu passe dessous
  const [sc, setSc] = useState(false)
  const onScroll = () => { const v = ref.current.scrollTop > 60; if (v !== sc) setSc(v) }
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', k)
    if (!locks++) document.documentElement.classList.add('locked')
    return () => { window.removeEventListener('keydown', k); if (!--locks) document.documentElement.classList.remove('locked') }
  }, [])

  // Glisser vers le bas depuis le haut de la fiche (quand elle n'est pas défilée) : ferme au-delà de 90 px
  const start = (e) => { drag.current = ref.current.scrollTop <= 0 ? { y: e.touches[0].clientY, dy: 0 } : null }
  const move = (e) => {
    const d = drag.current
    if (!d) return
    d.dy = Math.max(0, e.touches[0].clientY - d.y)
    if (ref.current.scrollTop > 0) { drag.current = null; d.dy = 0 }
    ref.current.style.transition = 'none'
    ref.current.style.transform = d.dy ? `translateY(${d.dy}px)` : ''
  }
  const end = () => {
    const d = drag.current
    drag.current = null
    const el = ref.current
    if (!el) return
    el.style.transition = 'transform .2s ease'
    if (d && d.dy > 90) { el.style.transform = 'translateY(100%)'; setTimeout(() => close.current(), 160) }
    else el.style.transform = ''
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div ref={ref} className={'sheet ' + (sc ? 'sc ' : '') + className} onScroll={onScroll} onClick={(e) => e.stopPropagation()} onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}>
        <div className="sheet-grab" aria-hidden="true" />
        <div className="sheet-x">{label && <span className="sheet-bar-title" aria-hidden="true">{label}</span>}<button onClick={onClose} aria-label="Fermer" title="Fermer"><Ico n="close" size={22} /></button></div>
        {children}
      </div>
    </div>
  )
}
