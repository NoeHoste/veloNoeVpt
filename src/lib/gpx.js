// Lecture d'un fichier GPX (trace ou itinéraire) : distance, dénivelé positif et négatif, nom.
// Le dénivelé est lissé (seuil de 3 m) pour ne pas compter le bruit de l'altitude GPS.
const R = 6371000
const rad = (x) => (x * Math.PI) / 180
const dist = (a, b) => {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('Ce fichier n\'est pas un GPX lisible.')
  let nodes = [...doc.getElementsByTagName('trkpt')]
  if (nodes.length < 2) nodes = [...doc.getElementsByTagName('rtept')]
  if (nodes.length < 2) throw new Error('Aucune trace dans ce GPX.')
  const pts = nodes.map((n) => [+n.getAttribute('lat'), +n.getAttribute('lon'), n.getElementsByTagName('ele')[0] ? +n.getElementsByTagName('ele')[0].textContent : null])
  let m = 0, up = 0, down = 0, ref = pts.find((p) => p[2] != null)?.[2] ?? null
  for (let i = 1; i < pts.length; i++) {
    m += dist(pts[i - 1], pts[i])
    const e = pts[i][2]
    if (e == null || ref == null) continue
    if (e - ref >= 3) { up += e - ref; ref = e } else if (ref - e >= 3) { down += ref - e; ref = e }
  }
  const name = (doc.querySelector('trk > name, rte > name, metadata > name')?.textContent || '').trim()
  return { km: Math.round(m / 100) / 10, elev: Math.round(up), down: Math.round(down), name: name.slice(0, 60), hasEle: pts.some((p) => p[2] != null) }
}
