import { useCallback, useEffect, useState } from 'react';
import { APIProvider, AdvancedMarker, InfoWindow, Map, Pin, useMap } from '@vis.gl/react-google-maps';
import { api } from './api.js';

const BROWSER_KEY = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY;
const MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';
const DEFAULT_CENTER = { lat: 48.8566, lng: 2.3522 }; // Paris

const MODES = {
  places: { label: 'Places search', placeholder: 'e.g. coffee near Louvre' },
  geocode: { label: 'Geocode address', placeholder: 'e.g. 1600 Amphitheatre Parkway' },
};

/** Moves the map to fit the given results. Lives inside <Map> so it can use the map instance. */
function FitToResults({ results }) {
  const map = useMap();
  useEffect(() => {
    if (!map || results.length === 0) return;
    if (results.length === 1) {
      map.panTo(results[0].location);
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    results.forEach((r) => bounds.extend(r.location));
    map.fitBounds(bounds, 60);
  }, [map, results]);
  return null;
}

function MapView({ results, selected, onSelect, onMapClick, clicked }) {
  return (
    <Map
      mapId={MAP_ID}
      defaultCenter={DEFAULT_CENTER}
      defaultZoom={12}
      gestureHandling="greedy"
      onClick={(e) => e.detail.latLng && onMapClick(e.detail.latLng)}
    >
      <FitToResults results={results} />
      {results.map((r, i) => (
        <AdvancedMarker key={r.placeId ?? i} position={r.location} onClick={() => onSelect(r)}>
          <Pin glyph={String(i + 1)} background="#1a73e8" borderColor="#0b57d0" glyphColor="#fff" />
        </AdvancedMarker>
      ))}
      {clicked && (
        <AdvancedMarker position={clicked}>
          <Pin background="#ea4335" borderColor="#b3261e" glyphColor="#fff" />
        </AdvancedMarker>
      )}
      {selected && (
        <InfoWindow position={selected.location} onCloseClick={() => onSelect(null)} pixelOffset={[0, -40]}>
          <strong>{selected.name ?? selected.address}</strong>
          {selected.name && <div>{selected.address}</div>}
          {selected.rating && (
            <div>
              ★ {selected.rating} ({selected.ratingCount})
            </div>
          )}
          {selected.mapsUrl && (
            <a href={selected.mapsUrl} target="_blank" rel="noreferrer">
              Open in Google Maps
            </a>
          )}
        </InfoWindow>
      )}
    </Map>
  );
}

export default function App() {
  const [mode, setMode] = useState('places');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [clicked, setClicked] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [history, setHistory] = useState({ enabled: false, items: [] });

  const loadHistory = useCallback(() => {
    api.history().then(setHistory).catch(() => setHistory({ enabled: false, items: [] }));
  }, []);

  useEffect(loadHistory, [loadHistory]);

  async function run(label, fn) {
    setError('');
    setStatus(label);
    setSelected(null);
    try {
      const { results } = await fn();
      setResults(results);
      setStatus(results.length ? `${results.length} result(s)` : 'No results');
    } catch (err) {
      setResults([]);
      setStatus('');
      setError(err.message);
    } finally {
      loadHistory();
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setClicked(null);
    run('Searching…', () => (mode === 'places' ? api.searchPlaces(q) : api.geocode(q)));
  }

  function onMapClick(latLng) {
    setClicked(latLng);
    run('Looking up address…', () => api.reverseGeocode(latLng));
  }

  function replay(item) {
    if (item.kind === 'reverse' && item.topResult) {
      onMapClick({ lat: item.topResult.lat, lng: item.topResult.lng });
      return;
    }
    setMode(item.kind);
    setQuery(item.query);
    setClicked(null);
    run('Searching…', () => (item.kind === 'places' ? api.searchPlaces(item.query) : api.geocode(item.query)));
  }

  if (!BROWSER_KEY) {
    return (
      <div className="setup">
        <h1>Maps playground</h1>
        <p>
          Set <code>VITE_GOOGLE_MAPS_BROWSER_KEY</code> in <code>maps/frontend/.env</code> and restart{' '}
          <code>npm run dev</code>. See <code>maps/README.md</code> for how to create the key.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={BROWSER_KEY}>
      <div className="layout">
        <aside className="sidebar">
          <h1>Maps playground</h1>

          <div className="tabs">
            {Object.entries(MODES).map(([key, m]) => (
              <button key={key} className={mode === key ? 'active' : ''} onClick={() => setMode(key)}>
                {m.label}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="search">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={MODES[mode].placeholder} />
            <button type="submit">Search</button>
          </form>
          <p className="hint">Click anywhere on the map to reverse geocode that point.</p>

          {error && <p className="error">{error}</p>}
          {status && <p className="status">{status}</p>}

          <ol className="results">
            {results.map((r, i) => (
              <li
                key={r.placeId ?? i}
                className={selected === r ? 'selected' : ''}
                onClick={() => setSelected(r)}
              >
                <strong>{r.name ?? r.address}</strong>
                {r.name && <span>{r.address}</span>}
                <small>
                  {r.location.lat.toFixed(5)}, {r.location.lng.toFixed(5)}
                  {r.type && ` · ${r.type}`}
                  {r.rating && ` · ★ ${r.rating}`}
                </small>
              </li>
            ))}
          </ol>

          <section className="history">
            <header>
              <h2>Recent searches</h2>
              {history.enabled && history.items.length > 0 && (
                <button className="link" onClick={() => api.clearHistory().then(loadHistory)}>
                  Clear
                </button>
              )}
            </header>
            {!history.enabled && <p className="hint">History is off (MongoDB not connected).</p>}
            <ul>
              {history.items.map((item) => (
                <li key={item._id} onClick={() => replay(item)}>
                  <span className={`badge ${item.kind}`}>{item.kind}</span> {item.query}
                  <small> · {item.resultCount} result(s)</small>
                </li>
              ))}
            </ul>
          </section>
        </aside>

        <main className="map">
          <MapView
            results={results}
            selected={selected}
            onSelect={setSelected}
            onMapClick={onMapClick}
            clicked={clicked}
          />
        </main>
      </div>
    </APIProvider>
  );
}
