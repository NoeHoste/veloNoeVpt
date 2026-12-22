// Bloc repliable d'un sport (onboarding, étapes Objectifs et Niveau) : un seul ouvert à la fois,
// les autres tiennent sur une ligne avec le résumé de ce qui est choisi
import { useEffect, useRef } from 'react'
import { SPORTS } from '../data/sports'
import SportIcon from './SportIcon'
import Ico from './Icons'

export default function SportFold({ sport, open, onToggle, summary, warn, badge, solo, children }) {
  const ref = useRef(null), was = useRef(open)
  // Ouvert pendant que l'étape est affichée : l'en-tête reste visible
  useEffect(() => {
    if (open && !was.current) {
      const top = ref.current.getBoundingClientRect().top
      if (top < 70 || top > window.innerHeight * 0.6) window.scrollBy({ top: top - 80, behavior: 'smooth' })
    }
    was.current = open
  }, [open])
  const show = open || solo
  const head = (
    <>
      <span className="srow-icon"><SportIcon sport={sport} size={19} color={SPORTS[sport].color} /></span>
      <span className="srow-main"><b>{SPORTS[sport].label}</b><span className={'srow-meta' + (warn ? ' sfold-warn' : '')}>{warn || summary}</span></span>
      {badge}
      {!solo && <span className="sfold-chev"><Ico n="chevron" size={18} /></span>}
    </>
  )
  return (
    <div ref={ref} className={'onb-block sfold' + (show ? ' open' : '')} style={{ '--c': SPORTS[sport].color }}>
      {solo ? <div className="sfold-head">{head}</div> : <button className="sfold-head" aria-expanded={!!open} onClick={onToggle}>{head}</button>}
      {show && <div className="sfold-body">{children}</div>}
    </div>
  )
}
