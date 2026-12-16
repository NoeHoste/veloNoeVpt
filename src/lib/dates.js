// Helpers de dates (chaînes ISO locales YYYY-MM-DD, calculs à midi pour éviter l'heure d'été)
export function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
export const diffDays = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)
export const mondayOf = (iso) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10) }
export const weekday = (iso) => ((new Date(iso + 'T12:00:00').getDay() + 6) % 7) + 1 // 1 = lundi … 7 = dimanche
export const nextMonday = (iso) => { const m = mondayOf(iso); return m === iso ? iso : addDays(m, 7) }

const fmtDay = new Intl.DateTimeFormat('fr-BE', { weekday: 'short', day: '2-digit', month: '2-digit' })
const fmtLong = new Intl.DateTimeFormat('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })
const fmtMonth = new Intl.DateTimeFormat('fr-BE', { month: 'long', year: 'numeric' })
export const dayLabel = (iso) => fmtDay.format(new Date(iso + 'T12:00:00'))
export const dayLong = (iso) => fmtLong.format(new Date(iso + 'T12:00:00'))
export const monthLabel = (iso) => fmtMonth.format(new Date(iso + 'T12:00:00'))
export const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
