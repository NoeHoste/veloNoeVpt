import { useEffect, useRef } from 'react'
import Ico from './Icons'

// Fiche plein écran commune (séance, activité, review) : fond bloqué, Échap pour fermer,
// bouton Fermer collé en haut à droite même quand on fait défiler la fiche
let locks = 0
export default function Sheet({ onClose, className = '', label, children }) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', k)
    if (!locks++) document.documentElement.classList.add('locked')
    return () => { window.removeEventListener('keydown', k); if (!--locks) document.documentElement.classList.remove('locked') }
  }, [])
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div className={'sheet ' + className} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-x"><button onClick={onClose} aria-label="Fermer"><Ico n="close" size={18} /></button></div>
        {children}
      </div>
    </div>
  )
}
