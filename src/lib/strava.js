// Client Strava 100 % navigateur : OAuth + API v3.
// Les identifiants de l'app Strava (client id / secret) et les jetons restent
// uniquement dans le localStorage de ton appareil, jamais dans le repo.
import { load, save, remove } from './storage'

const API = 'https://www.strava.com/api/v3'
const AUTH = 'https://www.strava.com/oauth'

export const redirectUri = () => window.location.origin + import.meta.env.BASE_URL

export const getConfig = () => load('strava.config', { clientId: '', clientSecret: '' })
export const setConfig = (c) => save('strava.config', c)
export const getTokens = () => load('strava.tokens', null)
const setTokens = (t) => save('strava.tokens', t)
export const isConnected = () => !!getTokens()?.refresh_token

export function startAuth() {
  const { clientId } = getConfig()
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    approval_prompt: 'auto',
    scope: 'read,activity:read_all,profile:read_all'
  })
  window.location.href = `${AUTH}/authorize?${params}`
}

async function tokenRequest(body) {
  const { clientId, clientSecret } = getConfig()
  const res = await fetch(`${AUTH}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, ...body })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message || `Erreur OAuth ${res.status}`)
  return data
}

// À appeler au démarrage : termine l'OAuth si on revient de Strava avec ?code=
let redirectPromise = null
export function handleRedirect() {
  // une seule fois par chargement (le code OAuth n'est utilisable qu'une fois)
  return (redirectPromise ||= doHandleRedirect())
}
async function doHandleRedirect() {
  const url = new URL(window.location.href)
  const code = url.searchParams.get('code')
  const err = url.searchParams.get('error')
  if (!code && !err) return null
  url.searchParams.delete('code'); url.searchParams.delete('scope'); url.searchParams.delete('state'); url.searchParams.delete('error')
  window.history.replaceState({}, '', url.pathname + url.hash)
  if (err) throw new Error('Autorisation Strava refusée')
  const data = await tokenRequest({ code, grant_type: 'authorization_code' })
  setTokens({ access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at })
  if (data.athlete) save('strava.athlete', data.athlete)
  return data.athlete
}

export function setManualRefreshToken(refresh_token) {
  setTokens({ access_token: '', refresh_token, expires_at: 0 })
}

export function disconnect() {
  remove('strava.tokens'); remove('strava.athlete'); remove('strava.activities'); remove('strava.lastSync')
}

async function accessToken() {
  const t = getTokens()
  if (!t) throw new Error('Strava non connecté')
  if (t.access_token && t.expires_at * 1000 > Date.now() + 60_000) return t.access_token
  const data = await tokenRequest({ refresh_token: t.refresh_token, grant_type: 'refresh_token' })
  setTokens({ access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at })
  return data.access_token
}

async function api(path) {
  const token = await accessToken()
  const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } })
  if (res.status === 401) { remove('strava.tokens'); throw new Error('Session Strava expirée, reconnecte-toi') }
  if (res.status === 429) throw new Error('Limite de requêtes Strava atteinte, réessaie dans 15 min')
  if (!res.ok) throw new Error(`Strava ${res.status}`)
  return res.json()
}

export const getAthlete = () => api('/athlete')
export const getActivity = (id) => api(`/activities/${id}?include_all_efforts=false`)
export const getStreams = (id) =>
  api(`/activities/${id}/streams?keys=time,distance,heartrate,watts,altitude,velocity_smooth,cadence&key_by_type=true`)

// Récupère les activités depuis `afterEpoch` (toutes pages)
async function listSince(afterEpoch) {
  const out = []
  for (let page = 1; page < 20; page++) {
    const batch = await api(`/athlete/activities?after=${afterEpoch}&per_page=200&page=${page}`)
    out.push(...batch)
    if (batch.length < 200) break
  }
  return out
}

const slim = (a) => ({
  id: a.id,
  name: a.name,
  sport_type: a.sport_type || a.type,
  trainer: !!a.trainer,
  commute: !!a.commute,
  start: a.start_date,
  start_local: a.start_date_local,
  distance: a.distance,
  moving_time: a.moving_time,
  elapsed_time: a.elapsed_time,
  elevation: a.total_elevation_gain,
  avg_speed: a.average_speed,
  max_speed: a.max_speed,
  avg_hr: a.average_heartrate,
  has_hr: !!a.has_heartrate,
  max_hr: a.max_heartrate,
  avg_watts: a.average_watts,
  max_watts: a.max_watts,
  np: a.weighted_average_watts,
  device_watts: a.device_watts,
  kj: a.kilojoules,
  cadence: a.average_cadence,
  suffer: a.suffer_score,
  kudos: a.kudos_count,
  prs: a.pr_count,
  polyline: a.map?.summary_polyline || ''
})

// Synchro : complète (26 dernières semaines, pour évaluer le niveau) ou incrémentale (7 jours avant la dernière activité)
export async function syncActivities({ full = false } = {}) {
  const cached = load('strava.activities', [])
  const yearStart = Math.floor(Date.now() / 1000) - 182 * 86400
  let after = yearStart
  if (!full && cached.length) {
    const latest = Math.max(...cached.map((a) => Date.parse(a.start) / 1000))
    after = Math.max(yearStart, latest - 7 * 86400)
  }
  const fresh = (await listSince(after)).map(slim)
  const byId = new Map(full ? [] : cached.filter((a) => Date.parse(a.start) / 1000 < after).map((a) => [a.id, a]))
  fresh.forEach((a) => byId.set(a.id, a))
  const all = [...byId.values()].sort((a, b) => b.start.localeCompare(a.start))
  save('strava.activities', all)
  save('strava.lastSync', Date.now())
  return all
}

// Décodage polyline Google (tracé GPS)
export function decodePolyline(str) {
  let index = 0, lat = 0, lng = 0
  const coords = []
  while (index < str.length) {
    let b, shift = 0, result = 0
    do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20)
    lat += result & 1 ? ~(result >> 1) : result >> 1
    shift = 0; result = 0
    do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20)
    lng += result & 1 ? ~(result >> 1) : result >> 1
    coords.push([lat / 1e5, lng / 1e5])
  }
  return coords
}

// Histogramme FC (secondes passées à chaque bpm) : permet de recalculer
// le temps par zone quand la FCS change, sans re-télécharger les streams.
export async function fetchHrHistogram(id) {
  const s = await api(`/activities/${id}/streams?keys=time,heartrate&key_by_type=true`)
  const t = s.time?.data, hr = s.heartrate?.data
  if (!t || !hr) return {}
  const hist = {}
  for (let i = 1; i < hr.length; i++) {
    const dt = t[i] - t[i - 1]
    if (dt <= 0 || dt > 30) continue // pauses
    const b = Math.round(hr[i])
    hist[b] = (hist[b] || 0) + dt
  }
  return hist
}
