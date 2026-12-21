// Icônes d'interface : une seule famille pour toute l'app (onglets, sports, interface).
// Grille 24 px, trait 2 arrondi, formes simples ; la forme principale porte la classe « d »
// (remplissage léger de la couleur du trait, voir .ico .d dans styles.css) : c'est le style « duotone ».
export const Svg = ({ size = 18, className = '', style, children }) => (
  <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)

const P = {
  // Barre d'onglets
  home: <><path className="d" d="M4 10.2 12 3.8l8 6.4v8.6a1.7 1.7 0 0 1-1.7 1.7H5.7A1.7 1.7 0 0 1 4 18.8z" /><path d="M9.8 20.5v-5.2h4.4v5.2" /></>,
  calendar: <><rect className="d" x="3.5" y="5" width="17" height="15.5" rx="3.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14.5h.01M12 14.5h.01M16 14.5h.01" strokeWidth="2.6" /></>,
  food: <><path d="M6.5 3v5.5a2.5 2.5 0 0 0 5 0V3M9 11v10M9 3v5" /><path className="d" d="M17.5 21V3c-2.4 1.3-3.8 4-3.8 7.5V14h3.8" /></>,
  stopwatch: <><circle className="d" cx="12" cy="13.5" r="7.5" /><path d="M12 13.5V10M10 2.5h4M12 2.5V6M18.5 6.5l1.2-1.2" /></>,
  dash: <><rect className="d" x="3.5" y="3.5" width="7" height="9" rx="2.2" /><rect x="13.5" y="3.5" width="7" height="5" rx="2.2" /><rect className="d" x="13.5" y="11.5" width="7" height="9" rx="2.2" /><rect x="3.5" y="15.5" width="7" height="5" rx="2.2" /></>,
  // Interface
  sync: <><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 20v-4h-4" /></>,
  refresh: <><path d="M20 12a8 8 0 1 1-2.3-5.7L20 8.5" /><path d="M20 4v4.5h-4.5" /></>,
  star: <path className="d" d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
  eye: <><path className="d" d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M10 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.4 6.9C3.9 8.6 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.7 0 3.2-.5 4.4-1.2" /><path d="M3 3l18 18" /></>,
  drop: <path className="d" d="M12 3.5s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z" />,
  moon: <path className="d" d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  edit: <><path className="d" d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6M9 7V4h6v3" /><path className="d" d="M6 7l1 13h10l1-13" /></>,
  camera: <><path className="d" d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  download: <><path d="M12 4v11M7 10.5l5 5 5-5" /><path d="M4.5 19.5h15" /></>,
  bowl: <><path className="d" d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z" /><path d="M9 4.5c-.8 1 .8 2-.1 3.2M13 4c-.8 1 .8 2-.1 3.2M17 4.8c-.8 1 .8 2-.1 3.2" /></>,
  heart: <path className="d" d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" />,
  bolt: <path className="d" d="M13 3 5 13.5h6L10 21l8-10.5h-6z" />,
  phone: <><rect className="d" x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  key: <><circle className="d" cx="8" cy="15" r="4" /><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2" /></>,
  bottle: <><path className="d" d="M10 2.5h4v3l1.5 2v13a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-13l1.5-2z" /><path d="M8.5 12h7" /></>,
  scale: <><rect className="d" x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M8.5 9a5 5 0 0 1 7 0l-2.3 2.6" /></>,
  chevron: <path d="m9 6 6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />
}

export default function Ico({ n, size = 18, className = '' }) {
  return <Svg size={size} className={'ico ' + className}>{P[n]}</Svg>
}
