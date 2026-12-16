// Icônes de sport dessinées au trait (lisibles à petite taille, couleur héritée du texte)
const PATHS = {
  bike: (
    <>
      <circle cx="5.5" cy="16.5" r="3.5" />
      <circle cx="18.5" cy="16.5" r="3.5" />
      <path d="M5.5 16.5 9 9.5h6.5l3 7M9 9.5l3 7 3.5-7M7.5 7h3M15.5 9.5 14.5 6h2.5" />
    </>
  ),
  run: (
    <>
      <circle cx="14.5" cy="4.5" r="2" />
      <path d="M13 8.5 10.5 14l3.5 3-1.5 4.5M10.5 14 8 17.5H4.5M7.5 10.5l3-2h3l2.5 3H19" />
    </>
  ),
  swim: (
    <>
      <circle cx="17" cy="7" r="2" />
      <path d="M4 12.5 9.5 8l3.5 3 2-1.5M2 17c2.5-2 4.5-2 6.5 0s4.5 2 7 0 4.5-2 6.5 0M2 21c2.5-2 4.5-2 6.5 0s4.5 2 7 0 4.5-2 6.5 0" />
    </>
  ),
  gym: (
    <>
      <rect x="4.5" y="6.5" width="3" height="11" rx="1" />
      <rect x="16.5" y="6.5" width="3" height="11" rx="1" />
      <path d="M7.5 12h9M2.5 9.5v5M21.5 9.5v5" />
    </>
  ),
  other: <circle cx="12" cy="12" r="4" />
}

export default function SportIcon({ sport, size = 18, className = '', color }) {
  return (
    <svg className={'sp-ic ' + className} style={color ? { color } : null} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[sport] || PATHS.other}
    </svg>
  )
}

// Libellé avec icône, ex. <SportLabel sport="bike" /> → [vélo] Vélo
export const SportLabel = ({ sport, label, size = 16, color }) => (
  <span className="sp-lbl"><SportIcon sport={sport} size={size} color={color} />{label}</span>
)
