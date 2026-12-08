async function request(path, options = {}) {
  const res = await fetch(path, { credentials: 'same-origin', ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const post = (path) => request(path, { method: 'POST' });

export const api = {
  health: () => request('/api/health'),
  me: () => request('/api/auth/me'),
  googleProfile: () => request('/api/auth/google-profile'),
  refresh: () => post('/api/auth/refresh'),
  logout: () => post('/api/auth/logout'),
  revoke: () => post('/api/auth/revoke'),
};

// Sign-in is a full-page redirect to Google, not a fetch
export const signInUrl = (scopeSets = []) =>
  `/api/auth/google${scopeSets.length ? `?scopes=${scopeSets.join(',')}` : ''}`;
