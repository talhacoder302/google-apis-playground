import { useCallback, useEffect, useState } from 'react';
import { api, signInUrl } from './api.js';

const ERROR_TEXT = {
  access_denied: 'You cancelled the Google consent screen.',
  invalid_state: 'The sign-in link expired or was opened twice. Please try again.',
};

function readErrorFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const error = params.get('error');
  if (error) window.history.replaceState(null, '', window.location.pathname);
  return error ? ERROR_TEXT[error] || error : '';
}

const formatTime = (value) => (value ? new Date(value).toLocaleString() : 'unknown');

export default function App() {
  const [health, setHealth] = useState(null);
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(readErrorFromUrl);
  const [notice, setNotice] = useState('');
  const [liveProfile, setLiveProfile] = useState(null);
  const [busy, setBusy] = useState('');

  const loadMe = useCallback(async () => {
    try {
      setMe(await api.me());
    } catch (err) {
      if (err.status !== 401) setError(err.message);
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth({ ok: false }));
    loadMe();
  }, [loadMe]);

  const run = async (name, fn) => {
    setBusy(name);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (err) {
      setError(err.message);
      if (err.status === 401) setMe(null);
    } finally {
      setBusy('');
    }
  };

  const refresh = () =>
    run('refresh', async () => {
      const { accessTokenExpiresAt } = await api.refresh();
      setNotice(`New access token, valid until ${formatTime(accessTokenExpiresAt)}.`);
      await loadMe();
    });

  const fetchLive = () => run('live', async () => setLiveProfile((await api.googleProfile()).profile));

  const logout = () =>
    run('logout', async () => {
      await api.logout();
      setMe(null);
      setLiveProfile(null);
    });

  const revoke = () =>
    run('revoke', async () => {
      if (!window.confirm('Remove this app’s access to your Google account?')) return;
      await api.revoke();
      setMe(null);
      setLiveProfile(null);
      setNotice('Access revoked. The next sign-in will show the consent screen again.');
    });

  if (health && !health.ok) {
    return (
      <main className="page">
        <h1>Google Auth</h1>
        <p className="error">
          The backend is not reachable. Start it with <code>cd auth/backend && npm run dev</code>.
        </p>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="top">
        <h1>Google Auth</h1>
        {me && (
          <div className="actions">
            <button onClick={logout} disabled={!!busy}>Sign out</button>
          </div>
        )}
      </header>

      {health && !health.googleClientConfigured && (
        <p className="error">
          The backend has no OAuth client yet. Set <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in{' '}
          <code>auth/backend/.env</code> (see <code>auth/README.md</code>).
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {loading ? (
        <p className="hint">Loading…</p>
      ) : me ? (
        <SignedIn
          me={me}
          busy={busy}
          liveProfile={liveProfile}
          onRefresh={refresh}
          onFetchLive={fetchLive}
          onRevoke={revoke}
        />
      ) : (
        <SignedOut />
      )}
    </main>
  );
}

function SignedOut() {
  return (
    <section className="card center">
      <p>Sign in with your Google account. The app asks only for your name, email address and profile picture.</p>
      <a className="google-btn" href={signInUrl()}>
        <GoogleLogo /> Sign in with Google
      </a>
      <p className="hint">
        Uses the OAuth 2.0 Authorization Code flow with PKCE. Tokens stay on the server; the browser only gets a
        session cookie.
      </p>
    </section>
  );
}

function SignedIn({ me, busy, liveProfile, onRefresh, onFetchLive, onRevoke }) {
  const { user, scopes, scopeSets, token } = me;
  return (
    <>
      <section className="card profile">
        {user.picture && <img src={user.picture} alt="" referrerPolicy="no-referrer" />}
        <div>
          <h2>{user.name}</h2>
          <p>
            {user.email} {user.emailVerified && <span className="badge ok">verified</span>}
          </p>
          <dl>
            <dt>Google ID</dt>
            <dd><code>{user.googleId}</code></dd>
            {user.hostedDomain && (
              <>
                <dt>Workspace domain</dt>
                <dd>{user.hostedDomain}</dd>
              </>
            )}
            {user.locale && (
              <>
                <dt>Locale</dt>
                <dd>{user.locale}</dd>
              </>
            )}
            <dt>First sign-in</dt>
            <dd>{formatTime(user.createdAt)}</dd>
            <dt>Last sign-in</dt>
            <dd>{formatTime(user.lastLoginAt)}</dd>
          </dl>
        </div>
      </section>

      <section className="card">
        <h3>Tokens</h3>
        <dl>
          <dt>Access token expires</dt>
          <dd>{formatTime(token.accessTokenExpiresAt)}</dd>
          <dt>Refresh token</dt>
          <dd>{token.hasRefreshToken ? 'stored (encrypted)' : 'none'}</dd>
        </dl>
        <div className="actions">
          <button onClick={onRefresh} disabled={!!busy || !token.hasRefreshToken}>
            {busy === 'refresh' ? 'Refreshing…' : 'Refresh access token'}
          </button>
          <button onClick={onFetchLive} disabled={!!busy}>
            {busy === 'live' ? 'Calling Google…' : 'Call Google userinfo'}
          </button>
        </div>
        {liveProfile && <pre>{JSON.stringify(liveProfile, null, 2)}</pre>}
      </section>

      <section className="card">
        <h3>Access for other services</h3>
        <p className="hint">
          Later services ask for more access only when they need it (incremental authorization). Google adds it to what
          you already granted.
        </p>
        <ul className="scopes">
          {scopeSets.map((set) => (
            <li key={set.name}>
              <div>
                <strong>{set.label}</strong>
                <small>{set.service}</small>
              </div>
              {set.granted ? (
                <span className="badge ok">granted</span>
              ) : (
                <a className="link" href={signInUrl([set.name])}>Grant</a>
              )}
            </li>
          ))}
        </ul>
        <details>
          <summary>All granted scopes ({scopes.length})</summary>
          <ul className="raw-scopes">
            {scopes.map((s) => (
              <li key={s}><code>{s}</code></li>
            ))}
          </ul>
        </details>
      </section>

      <section className="card danger">
        <h3>Revoke access</h3>
        <p className="hint">
          Signing out ends this session only. Revoking removes the app from your Google account and deletes the stored
          tokens.
        </p>
        <button className="danger-btn" onClick={onRevoke} disabled={!!busy}>Revoke Google access</button>
      </section>
    </>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
