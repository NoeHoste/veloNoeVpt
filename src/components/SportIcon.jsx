import { Svg } from './Icons.jsx'

// Icônes de sport : même famille que les icônes d'interface (Icons.jsx) : trait 2 arrondi,
// objets simples (vélo, chaussure, nageur, haltère) et forme principale remplie en léger (« d »)
const PATHS = {
  bike: (
    <>
      <circle className="d" cx="5.8" cy="15.8" r="3.7" />
      <circle className="d" cx="18.2" cy="15.8" r="3.7" />
      <path d="M5.8 15.8h5.8L9 8.8zM9 8.8h6.6l2.6 7M11.6 15.8l4-7M7.4 6.3h3.2M15.6 8.8 14.9 6h2.3" />
    </>
  ),
  run: (
    <>
      <path className="d" d="M3 18.5h16.6a1.6 1.6 0 0 0 1.6-1.6c0-1.4-1-2.6-2.4-2.9l-4.6-1-2.8-5H9.2c-.5 1-1.6 1.7-2.9 1.7S3.9 7.9 3.6 7H3z" />
      <path d="M3 15.5h18M10.4 10.6l1.7-.9M12 13l1.7-.9" />
    </>
  ),
  swim: (
    <>
      <circle className="d" cx="17" cy="6.8" r="2.3" />
      <path d="M4.5 12.3 9.5 8l4 3.4 1.8-1.3M2.5 16.5c1.6 1.3 3.2 1.3 4.8 0s3.2-1.3 4.8 0 3.2 1.3 4.8 0 3.2-1.3 4.6 0M2.5 20.5c1.6 1.3 3.2 1.3 4.8 0s3.2-1.3 4.8 0 3.2 1.3 4.8 0 3.2-1.3 4.6 0" />
    </>
  ),
  gym: (
    <>
      <rect className="d" x="4" y="6" width="4" height="12" rx="1.6" />
      <rect className="d" x="16" y="6" width="4" height="12" rx="1.6" />
      <path d="M8 12h8M2 9.5v5M22 9.5v5" />
    </>
  ),
  tri: (
    <>
      <circle className="d" cx="12" cy="7.6" r="4.1" />
      <circle className="d" cx="7.2" cy="16" r="4.1" />
      <circle className="d" cx="16.8" cy="16" r="4.1" />
    </>
  ),
  other: <circle className="d" cx="12" cy="12" r="5" />
}

export default function SportIcon({ sport, size = 18, className = '', color }) {
  return <Svg size={size} className={'sp-ic ' + className} style={color ? { color } : null}>{PATHS[sport] || PATHS.other}</Svg>
}

// Libellé avec icône, ex. <SportLabel sport="bike" /> → [vélo] Vélo
export const SportLabel = ({ sport, label, size = 16, color }) => (
  <span className="sp-lbl"><SportIcon sport={sport} size={size} color={color} />{label}</span>
)
