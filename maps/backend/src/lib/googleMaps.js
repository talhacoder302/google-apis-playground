import { config } from '../config.js';

export class GoogleApiError extends Error {
  constructor(message, status = 502, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function requireKey() {
  if (!config.googleKey) {
    throw new GoogleApiError('GOOGLE_MAPS_SERVER_KEY is not set in maps/backend/.env', 500);
  }
}

/** Maps a Geocoding API result to the shape the frontend uses. */
function toGeocodeResult(r) {
  return {
    placeId: r.place_id,
    address: r.formatted_address,
    location: { lat: r.geometry.location.lat, lng: r.geometry.location.lng },
    types: r.types,
  };
}

async function geocodeRequest(params) {
  requireKey();
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  for (const [k, v] of Object.entries({ ...params, key: config.googleKey })) url.searchParams.set(k, v);

  const res = await fetch(url);
  const data = await res.json();
  // Geocoding API returns HTTP 200 with a status field; ZERO_RESULTS is a valid empty answer.
  if (data.status === 'ZERO_RESULTS') return [];
  if (data.status !== 'OK') {
    throw new GoogleApiError(data.error_message || `Geocoding API error: ${data.status}`, 502, data.status);
  }
  return data.results.map(toGeocodeResult);
}

/** Address to coordinates. https://developers.google.com/maps/documentation/geocoding */
export const geocode = (address) => geocodeRequest({ address });

/** Coordinates to addresses. */
export const reverseGeocode = (lat, lng) => geocodeRequest({ latlng: `${lat},${lng}` });

const PLACE_FIELDS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.primaryTypeDisplayName',
  'places.googleMapsUri',
].join(',');

/**
 * Text Search with Places API (New).
 * https://developers.google.com/maps/documentation/places/web-service/text-search
 */
export async function searchPlaces(query, near) {
  requireKey();
  const body = { textQuery: query };
  if (near) {
    body.locationBias = {
      circle: { center: { latitude: near.lat, longitude: near.lng }, radius: near.radius ?? 5000 },
    };
  }

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': config.googleKey,
      // The field mask controls both the response and the billing tier.
      'X-Goog-FieldMask': PLACE_FIELDS,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new GoogleApiError(data.error?.message || `Places API error: ${res.status}`, 502, data.error?.status);
  }

  return (data.places ?? []).map((p) => ({
    placeId: p.id,
    name: p.displayName?.text,
    address: p.formattedAddress,
    location: { lat: p.location.latitude, lng: p.location.longitude },
    rating: p.rating,
    ratingCount: p.userRatingCount,
    type: p.primaryTypeDisplayName?.text,
    mapsUrl: p.googleMapsUri,
  }));
}
