import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAir } from '../context/AirContext.jsx';
import { useApi } from '../context/ApiContext.jsx';
import { placeLine } from '../lib/aqi.js';
import { useAsync } from '../lib/hooks.js';
import { FormAlert } from './Fields.jsx';
import { PinIcon } from './Icons.jsx';

/**
 * Lets the user change the place Smogwise reads the air for, from the You tab.
 * It updates the shared AirContext, so Home (and the AI ideas on this page)
 * switch to the new place straight away. Like Home, nothing is stored.
 */
export function LocationEditor() {
  const api = useApi();
  const { status, air, error, locate, choosePlace } = useAir();
  const search = useAsync([]);
  const [query, setQuery] = useState('');
  const [changed, setChanged] = useState(false);
  const inputId = useId();
  const busy = status === 'locating' || status === 'loading';
  const location = air?.location;

  function onSearch(event) {
    event.preventDefault();
    if (query.trim().length < 2) return;
    search.run(async (signal) => (await api.searchPlaces(query.trim(), signal)).places);
  }

  function pick(place) {
    setChanged(true);
    setQuery('');
    search.setData([]);
    choosePlace(place);
  }

  function shareDeviceLocation() {
    setChanged(true);
    locate();
  }

  return (
    <div className="stack">
      <p>
        {location ? (
          <>
            Showing air quality for <strong>{location.district}</strong>
            {placeLine(location) && `, ${placeLine(location)}`}.
          </>
        ) : (
          'No location chosen yet. Pick one below or allow location access on Home.'
        )}
      </p>

      {busy && (
        <p className="sr-only" role="status">
          {status === 'locating' ? 'Finding your location' : 'Loading air quality'}
        </p>
      )}
      <FormAlert>{!busy && error ? error : null}</FormAlert>
      <FormAlert tone="success">
        {changed && status === 'ready' && location ? (
          <>
            Location updated. <Link to="/">Home</Link> now shows the air in {location.district}.
          </>
        ) : null}
      </FormAlert>

      <form className="gate__search" onSubmit={onSearch} role="search" aria-label="Change location">
        <label htmlFor={inputId} className="field__label">
          Search for a city
        </label>
        <div className="inline-form">
          <input
            id={inputId}
            className="field__input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Lucknow, Patna, Kolkata"
            minLength={2}
            maxLength={80}
            autoComplete="address-level2"
          />
          <button type="submit" className="btn btn--secondary" disabled={search.status === 'loading' || busy}>
            Search
          </button>
        </div>
      </form>

      {search.status === 'error' && <FormAlert>{search.error.message}</FormAlert>}
      {search.status === 'success' && search.data.length === 0 && query && <p role="status">No places matched “{query}”.</p>}
      {search.data.length > 0 && (
        <ul className="place-list" aria-label="Matching places">
          {search.data.map((place) => (
            <li key={`${place.lat},${place.lon}`}>
              <button type="button" className="place-list__item" onClick={() => pick(place)} disabled={busy}>
                <strong>{place.name}</strong>
                <span>{placeLine(place)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div>
        <button type="button" className="btn btn--ghost" onClick={shareDeviceLocation} disabled={busy}>
          <PinIcon /> {status === 'locating' ? 'Finding you…' : 'Use my current location'}
        </button>
      </div>
    </div>
  );
}
