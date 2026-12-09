import { useState } from 'react';
import { Link } from 'react-router-dom';
import GarageSidebar from '../components/GarageSidebar.jsx';
import useAuth from '../hooks/useAuth.js';
import useUserProfile from '../hooks/useUserProfile.js';
import { getActiveVehicle, vehicleLabel } from '../lib/vehicleData.js';
import { shopSearchClient } from '../lib/shopFinder.js';
import '../styles/shop-finder.css';

const services = [
  ['performance', 'Performance / general'], ['tuning', 'ECU tuning / dyno'],
  ['exhaust', 'Exhaust'], ['suspension', 'Suspension'], ['brakes', 'Brakes'], ['general', 'General repair'],
];
const MIN_RADIUS = 1;
const MAX_RADIUS = 200;
const RECENT_KEY = 'garageiq:shop-finder:recent';
const MAX_RECENT = 4;

const iconPaths = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  map: <><path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" /></>,
  navigate: <path d="m3 11 18-8-8 18-2-8-8-2Z" />,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></>,
  check: <path d="m5 12 5 5 9-10" />,
  car: <><path d="M5 17h14M5 17v2M19 17v2M3 13l2-6a2 2 0 0 1 2-1.4h10A2 2 0 0 1 19 7l2 6v4H3v-4Z" /><circle cx="7.5" cy="13.5" r="1" /><circle cx="16.5" cy="13.5" r="1" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  wrench: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4 2.5-2.5Z" />,
};

function Icon({ name, size = 16 }) {
  return <svg className="shop-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{iconPaths[name]}</svg>;
}

function loadRecent() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter(item => typeof item === 'string' && item.trim()).slice(0, MAX_RECENT) : [];
  } catch { return []; }
}

function storeRecent(list) {
  try { window.localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* storage unavailable */ }
}

function SkeletonCard() {
  return <div className="shop-result shop-skeleton" aria-hidden="true">
    <div className="shop-result-info"><span className="skeleton-bar w-50" /><span className="skeleton-bar w-30" /><span className="skeleton-bar w-70" /></div>
    <div className="shop-links"><span className="skeleton-bar skeleton-button" /></div>
  </div>;
}

export default function ShopFinder() {
  const { user } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile();
  const vehicle = getActiveVehicle(profile);
  const [recent, setRecent] = useState(loadRecent);
  const [location, setLocation] = useState(() => recent[0] || '');
  const [radiusMiles, setRadiusMiles] = useState(50);
  const [service, setService] = useState('performance');
  const [useVehicle, setUseVehicle] = useState(true);
  const [shops, setShops] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastSearch, setLastSearch] = useState(null);
  const [copiedId, setCopiedId] = useState('');

  const serviceTitle = value => services.find(([key]) => key === value)?.[1] || value;

  async function runSearch(params) {
    setError(''); setShops([]); setBusy(true); setLastSearch(null);
    try {
      const results = await shopSearchClient.search(user, {
        location: params.location, service: params.service, radiusMiles: params.radiusMiles,
        make: useVehicle && vehicle ? vehicle.Make : '',
      });
      setShops(results);
      setLastSearch(params);
      const place = params.location.trim();
      const nextRecent = [place, ...recent.filter(item => item.toLowerCase() !== place.toLowerCase())].slice(0, MAX_RECENT);
      setRecent(nextRecent);
      storeRecent(nextRecent);
    } catch (searchError) { setError(searchError.message); }
    finally { setBusy(false); }
  }

  function handleSearch(event) {
    event.preventDefault();
    runSearch({ location, service, radiusMiles });
  }

  function searchRecent(place) {
    setLocation(place);
    runSearch({ location: place, service, radiusMiles });
  }

  function widenSearch() {
    const wider = Math.min(MAX_RADIUS, lastSearch.radiusMiles * 2);
    setRadiusMiles(wider);
    runSearch({ ...lastSearch, radiusMiles: wider });
  }

  function clearRecent() {
    setRecent([]);
    storeRecent([]);
  }

  async function copyAddress(shop) {
    try {
      await globalThis.navigator?.clipboard?.writeText(shop.address);
      setCopiedId(shop.id);
      setTimeout(() => setCopiedId(current => (current === shop.id ? '' : current)), 1800);
    } catch { /* clipboard blocked; address stays selectable */ }
  }

  const radiusFill = `${((radiusMiles - MIN_RADIUS) / (MAX_RADIUS - MIN_RADIUS)) * 100}%`;

  let results;
  if (busy) {
    results = <div className="shop-results" aria-busy="true"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>;
  } else if (shops.length) {
    results = <div className="shop-results">{shops.map(shop => <article className="shop-result" key={shop.id}>
      <div className="shop-result-info">
        <div className="shop-result-title"><h3>{shop.name}</h3>
          {typeof shop.rating === 'number' && <span className="shop-rating" aria-label={`${shop.rating.toFixed(1)} out of 5 on Google`}><span aria-hidden="true">★</span> {shop.rating.toFixed(1)} <small>Google</small></span>}
        </div>
        <div className="shop-meta">
          {typeof shop.distance_miles === 'number' && <span className="shop-distance"><Icon name="navigate" size={12} />{shop.distance_miles.toFixed(1)} mi away</span>}
        </div>
        {shop.address && <p className="shop-address"><Icon name="pin" size={15} /><span>{shop.address}</span>
          <button type="button" className="shop-copy" onClick={() => copyAddress(shop)} aria-label={`Copy address for ${shop.name}`}>
            <Icon name={copiedId === shop.id ? 'check' : 'copy'} size={13} />{copiedId === shop.id ? 'Copied' : 'Copy'}
          </button>
        </p>}
        {shop.phone && <p className="shop-phone"><Icon name="phone" size={14} /><a href={`tel:${shop.phone.replace(/[^+\d]/g, '')}`}>{shop.phone}</a></p>}
      </div>
      <div className="shop-links">
        <a className="primary-button" href={shop.directions_url} target="_blank" rel="noopener noreferrer"><Icon name="navigate" size={14} />Directions</a>
        {shop.website && <a className="shop-icon-button" href={shop.website} target="_blank" rel="noopener noreferrer" aria-label={`${shop.name} website`} title="Website"><Icon name="globe" size={17} /></a>}
        {shop.maps_url && <a className="shop-icon-button" href={shop.maps_url} target="_blank" rel="noopener noreferrer" aria-label={`View ${shop.name} on Google Maps`} title="View on Google Maps"><Icon name="map" size={17} /></a>}
      </div>
    </article>)}</div>;
  } else if (lastSearch) {
    results = <div className="shop-empty">
      <span className="shop-empty-icon"><Icon name="search" size={26} /></span>
      <h3>No shops found</h3>
      <p>Nothing matched {serviceTitle(lastSearch.service).toLowerCase()} within {lastSearch.radiusMiles} miles of {lastSearch.location}.</p>
      {lastSearch.radiusMiles < MAX_RADIUS
        ? <button type="button" className="primary-button" onClick={widenSearch}>Search within {Math.min(MAX_RADIUS, lastSearch.radiusMiles * 2)} miles</button>
        : <p className="field-hint">Try a different service type or location.</p>}
    </div>;
  } else {
    results = <div className="shop-empty">
      <span className="shop-empty-icon"><Icon name="wrench" size={26} /></span>
      <h3>Find tuners, fabricators and specialists near you</h3>
      <p>Enter a ZIP code or city and state above to see real listings.</p>
      {recent.length > 0 && <div className="shop-recent">
        <span className="shop-recent-label"><Icon name="clock" size={13} />Recent</span>
        {recent.map(place => <button type="button" className="shop-chip" key={place} onClick={() => searchRecent(place)}>{place}</button>)}
        <button type="button" className="shop-recent-clear" onClick={clearRecent}>Clear</button>
      </div>}
    </div>;
  }

  return <div className="app-shell"><GarageSidebar selected="Find shops" />
    <main className="garage-page shop-finder-page">
      <header className="garage-page-header"><div>
        <p className="eyebrow orange">GarageIQ • Shop discovery</p>
        <h1>Find performance shops</h1>
        <p>Search real shop listings by US ZIP code or city and state, service type and vehicle make.</p>
        {vehicle && <span className="shop-vehicle-chip"><Icon name="car" size={15} />{vehicleLabel(vehicle)}</span>}
      </div><Link className="secondary-button" to="/dashboard">← Back to overview</Link></header>
      <section className="garage-panel">
        <div className="garage-panel-heading"><div><p className="eyebrow">Location & expertise</p><h2>Search nearby shops</h2></div></div>
        <form className="shop-finder-form" onSubmit={handleSearch}>
          <div className="shop-form-row">
            <label>ZIP code or city and state
              <span className="shop-input-wrap"><Icon name="search" />
                <input aria-label="ZIP code or city and state" placeholder="48212 or Detroit, MI" value={location} maxLength={100} minLength={2} onChange={event => setLocation(event.target.value)} required />
              </span>
            </label>
            <label>Search radius <span className="shop-radius-value">{radiusMiles} miles</span>
              <input type="range" min={MIN_RADIUS} max={MAX_RADIUS} value={radiusMiles} aria-label="Search radius" style={{ '--fill': radiusFill }}
                aria-valuetext={`${radiusMiles} miles`} onChange={event => setRadiusMiles(Number(event.target.value))} />
              <span className="shop-range-scale" aria-hidden="true"><span>{MIN_RADIUS} mi</span><span>{MAX_RADIUS} mi</span></span>
            </label>
          </div>
          <fieldset className="shop-services">
            <legend>Service type</legend>
            <div className="shop-chip-row">
              {services.map(([value, title]) => <label key={value} className={`shop-chip${service === value ? ' selected' : ''}`}>
                <input type="radio" name="service" value={value} checked={service === value} onChange={() => setService(value)} />{title}
              </label>)}
            </div>
          </fieldset>
          <div className="shop-form-actions">
            <label className="shop-check">
              <input type="checkbox" checked={useVehicle} disabled={profileLoading || !vehicle?.Make} onChange={event => setUseVehicle(event.target.checked)} />
              <span>Specialize in my vehicle {vehicle?.Make ? `(${vehicle.Make})` : '(add a vehicle first)'}
                {vehicle?.Make && <small>A search preference, not verified shop certification.</small>}</span>
            </label>
            <button className="primary-button" type="submit" disabled={busy || !location.trim()}>{busy ? 'Searching…' : <><Icon name="search" size={15} />Find shops</>}</button>
          </div>
        </form>
        {error && <p className="form-message error-message" role="alert">{error}</p>}
      </section>
      <section className="garage-panel"><div className="garage-panel-heading"><div><p className="eyebrow">Live listings</p>
        <h2>Search results {lastSearch ? `(${shops.length})` : ''}</h2>
        {lastSearch && shops.length > 0 && <p className="shop-results-summary">{shops.length} {shops.length === 1 ? 'shop' : 'shops'} within {lastSearch.radiusMiles} mi of {lastSearch.location} · {serviceTitle(lastSearch.service)}</p>}
      </div></div>
        {results}
        <p className="field-hint">Listings provided by Google Maps. Call the shop to confirm services and vehicle specialization.</p>
      </section>
    </main></div>;
}
