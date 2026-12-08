async function request(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const qs = (params) => new URLSearchParams(params).toString();

export const api = {
  health: () => request('/api/health'),
  geocode: (address) => request(`/api/geocode?${qs({ address })}`),
  reverseGeocode: ({ lat, lng }) => request(`/api/geocode/reverse?${qs({ lat, lng })}`),
  searchPlaces: (query, near) => request(`/api/places/search?${qs(near ? { query, ...near } : { query })}`),
  history: () => request('/api/history'),
  clearHistory: () => request('/api/history', { method: 'DELETE' }),
};
