// Choix de la référence d'intensité à vélo : FC (bpm) ou puissance (watts, avec la FTP)
import { ZONE_COLORS, powerZonesFor, zoneLabel } from '../data/sports'
import { load } from '../lib/storage'

export default function PowerSettings({ settings, setSettings, estimate, showZones }) {
  const power = settings.basis === 'power'
  const stravaFtp = load('strava.athlete', null)?.ftp || null
  const proposed = stravaFtp || estimate?.ftp || null
  const pick = (basis) => setSettings({ ...settings, basis, ftp: basis === 'power' && !settings.ftp && proposed ? proposed : settings.ftp })
  const pz = power ? powerZonesFor(settings.ftp) : null
  return (
    <div className="pw-set">
      <div className="pw-head">
        <span>À vélo, je règle mon intensité</span>
        <div className="seg small-seg">
          <button className={power ? '' : 'on'} onClick={() => pick('hr')}>Au cardio</button>
          <button className={power ? 'on' : ''} onClick={() => pick('power')}>Aux watts</button>
        </div>
      </div>
      {!power && estimate?.rides >= 3 && <p className="muted small">Capteur de puissance détecté sur {estimate.rides} sorties récentes : tu peux régler tes séances aux watts.</p>}
      {power && (
        <>
          <label className="field">FTP (W)
            <input inputMode="numeric" value={settings.ftp || ''} placeholder={proposed ? String(proposed) : 'ex. 230'} onChange={(e) => setSettings({ ...settings, ftp: +e.target.value || '' })} />
          </label>
          <p className="muted small">
            {stravaFtp ? `FTP de ton profil Strava : ${stravaFtp} W. ` : estimate?.ftp ? `Estimée à ~${estimate.ftp} W d'après tes sorties avec capteur. ` : ''}
            La FTP est la puissance que tu tiens environ 1 h à fond. Les zones, les séances et la review vélo seront en watts ; la course reste au cardio.
          </p>
          {!settings.ftp && <p className="alert warn small">Indique ta FTP pour calculer tes zones de puissance.</p>}
          {showZones && pz && (
            <div className="zone-list">
              {pz.map((z, i) => <div key={z.id} className="zone-row" style={{ '--z': ZONE_COLORS[i] }}><b>{z.id}</b><span>{z.feel}</span><span className="muted">{zoneLabel(z, i)}</span></div>)}
            </div>
          )}
        </>
      )}
    </div>
  )
}
