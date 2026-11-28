import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAir } from '../context/AirContext.jsx';
import { useApi } from '../context/ApiContext.jsx';
import { AQI_SCALE_LABEL, formatObserved, GAUGE_SEGMENTS, GAUGE_TICKS, gaugePercent, placeLine } from '../lib/aqi.js';
import { useAsync } from '../lib/hooks.js';
import { PinIcon, RefreshIcon } from './Icons.jsx';

export function AqiGauge({ aqi, label }) {
  const percent = gaugePercent(aqi);
  return (
    <div className="gauge" role="img" aria-label={`India AQI ${aqi} on a 0 to 500 scale: ${label}`}>
      <div className="gauge__track">
        {GAUGE_SEGMENTS.map((segment) => (
          <span
            key={segment.key}
            className={`gauge__segment band-fill-${segment.key}`}
            style={{ flexGrow: segment.to - segment.from }}
          />
        ))}
      </div>
      <span className="gauge__marker" style={{ left: `${percent}%` }} />
      <div className="gauge__ticks" aria-hidden="true">
        {GAUGE_TICKS.map((tick) => (
          <span key={tick} style={{ left: `${gaugePercent(tick)}%` }}>
            {tick}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Top-of-Home readout: district, AQI, band and pollutants. */
export function AqiHero({ air, onRefresh, refreshing }) {
  const { location, aqi, category, pollutants, observedAt, source, prominent } = air;
  return (
    <section className={`aqi-hero band-${category.key}`} aria-labelledby="aqi-place">
      <p className="eyebrow">
        <PinIcon /> Air right now
      </p>
      <h1 id="aqi-place" className="aqi-hero__place">
        {location.district}
      </h1>
      {placeLine(location) && <p className="aqi-hero__region">{placeLine(location)}</p>}

      <div className="aqi-hero__reading">
        <p className="aqi-hero__number">
          {aqi}
          <span className="aqi-hero__unit">{AQI_SCALE_LABEL}</span>
        </p>
        <p className="aqi-hero__band">
          <span className={`band-dot band-fill-${category.key}`} aria-hidden="true" />
          {category.label}
        </p>
        {prominent && <p className="aqi-hero__prominent">Main pollutant: {prominent}</p>}
      </div>

      <AqiGauge aqi={aqi} label={category.label} />

      {pollutants.length > 0 && (
        <dl className="pollutants">
          {pollutants.map((p) => (
            <div key={p.key} className="pollutants__item">
              <dt>{p.label}</dt>
              <dd>
                {p.value} <span>{p.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="aqi-hero__meta">
        <span>
          Updated {formatObserved(observedAt)} · {source}
        </span>
        <button type="button" className="btn btn--ghost btn--small" onClick={onRefresh} disabled={refreshing}>
          <RefreshIcon /> {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <p className="sr-only" role="status">
        Air quality in {location.district}: India AQI {aqi}, {category.label}.
        {prominent ? ` Main pollutant ${prominent}.` : ''}
      </p>
    </section>
  );
}

/** Compact AQI strip with hazards, shown at the top of the Assistant. */
export function HazardBanner() {
  const { air, status } = useAir();
  if (!air) {
    return (
      <section className="hazard hazard--empty" aria-label="Air quality">
        <p>
          {status === 'loading' || status === 'locating'
            ? 'Getting your local air quality…'
            : 'Share your location on Home so answers match the air you are breathing.'}{' '}
          {status !== 'loading' && status !== 'locating' && <Link to="/">Go to Home</Link>}
        </p>
      </section>
    );
  }
  const { category } = air;
  return (
    <section className={`hazard band-${category.key} ${category.isHigh ? 'hazard--high' : ''}`} aria-label="Air quality">
      <p className="hazard__line">
        <span className={`band-dot band-fill-${category.key}`} aria-hidden="true" />
        <strong>AQI {air.aqi}</strong> · {category.label} in {air.location.district}
        <span className="hazard__scale">{AQI_SCALE_LABEL}</span>
      </p>
      {category.isHigh && (
        <ul className="hazard__list">
          {category.hazards.map((hazard) => (
            <li key={hazard}>{hazard}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Location permission + manual city search fallback. */
export function LocationGate() {
  const { status, error, locate, choosePlace } = useAir();
  const api = useApi();
  const search = useAsync([]);
  const [query, setQuery] = useState('');
  const inputId = useId();
  const busy = status === 'locating' || status === 'loading';

  function onSearch(event) {
    event.preventDefault();
    if (query.trim().length < 2) return;
    search.run(async (signal) => (await api.searchPlaces(query.trim(), signal)).places);
  }

  return (
    <section className="gate" aria-labelledby="gate-title">
      <p className="eyebrow">Step 1</p>
      <h1 id="gate-title" className="gate__title">
        Where are you breathing today?
      </h1>
      <p className="gate__lede">
        Smogwise reads live air quality for your district. Your position is rounded to about 1 km on this device and is
        never stored.
      </p>

      <button type="button" className="btn btn--primary" onClick={locate} disabled={busy}>
        <PinIcon /> {status === 'locating' ? 'Finding you…' : status === 'loading' ? 'Reading the air…' : 'Use my location'}
      </button>

      {busy && (
        <p className="sr-only" role="status">
          {status === 'locating' ? 'Finding your location' : 'Loading air quality'}
        </p>
      )}
      {error && (
        <p className="form-alert form-alert--error" role="alert">
          {error}
        </p>
      )}

      <form className="gate__search" onSubmit={onSearch} role="search" aria-label="Find a city">
        <label htmlFor={inputId} className="field__label">
          Or search for your city
        </label>
        <div className="inline-form">
          <input
            id={inputId}
            className="field__input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Lahore, Delhi, Kathmandu"
            minLength={2}
            maxLength={80}
            autoComplete="address-level2"
          />
          <button type="submit" className="btn btn--secondary" disabled={search.status === 'loading'}>
            Search
          </button>
        </div>
      </form>

      {search.status === 'error' && (
        <p className="form-alert form-alert--error" role="alert">
          {search.error.message}
        </p>
      )}
      {search.status === 'success' && search.data.length === 0 && <p role="status">No places matched “{query}”.</p>}
      {search.data.length > 0 && (
        <ul className="place-list" aria-label="Matching places">
          {search.data.map((place) => (
            <li key={`${place.lat},${place.lon}`}>
              <button type="button" className="place-list__item" onClick={() => choosePlace(place)}>
                <strong>{place.name}</strong>
                <span>{[place.region, place.country].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
