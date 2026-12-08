import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { SCOPE_SETS, parseSetNames, scopesForSets, grantedSetNames } from '../lib/scopes.js';
import {
  startAuthorization,
  finishAuthorization,
  upsertUser,
  hasRefreshToken,
  getAuthorizedClient,
  refreshNow,
  revokeAccess,
  googleError,
} from '../lib/googleAuth.js';

const router = Router();

// Only same-site paths, so the callback can't be used as an open redirect
const safeReturnTo = (value) => (typeof value === 'string' && /^\/(?!\/)/.test(value) ? value : '/');
const toClient = (path, params) => {
  const url = new URL(path, config.clientOrigin);
  if (params) Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.toString();
};

const regenerate = (req) => new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
const destroy = (req) => new Promise((resolve, reject) => req.session.destroy((e) => (e ? reject(e) : resolve())));

/**
 * GET /api/auth/google?scopes=contacts,calendar&returnTo=/
 * Sends the browser to Google's consent screen. Without scopes it is a plain sign-in.
 */
router.get('/google', async (req, res) => {
  const setNames = parseSetNames(req.query.scopes);
  const signedIn = req.session.userId && (await User.findById(req.session.userId).select('+tokens'));
  const state = randomBytes(24).toString('base64url');
  const { url, codeVerifier } = await startAuthorization({
    scopes: scopesForSets(setNames),
    state,
    loginHint: signedIn?.email,
    forceConsent: req.query.consent === '1' || (signedIn && !hasRefreshToken(signedIn)),
  });
  req.session.oauth = {
    state,
    codeVerifier,
    returnTo: safeReturnTo(req.query.returnTo),
    setNames,
    retriedForConsent: req.query.consent === '1',
  };
  res.redirect(url);
});

/** GET /api/auth/google/callback: Google sends the user back here with ?code&state (or ?error). */
router.get('/google/callback', async (req, res) => {
  const pending = req.session.oauth;
  delete req.session.oauth;

  if (req.query.error) {
    // access_denied when the user clicks Cancel on the consent screen
    return res.redirect(toClient(pending?.returnTo || '/', { error: req.query.error }));
  }
  if (!pending || !req.query.state || req.query.state !== pending.state) {
    return res.redirect(toClient('/', { error: 'invalid_state' }));
  }

  let result;
  try {
    result = await finishAuthorization({ code: String(req.query.code), codeVerifier: pending.codeVerifier });
  } catch (err) {
    throw googleError(err, 'Google sign-in failed');
  }
  const user = await upsertUser(result.claims, result.tokens);

  // New session id on sign-in (prevents session fixation)
  await regenerate(req);
  req.session.userId = user.id;

  // A returning user who once revoked access comes back without a refresh token: ask for consent once more
  if (!hasRefreshToken(user) && !pending.retriedForConsent) {
    const scopes = pending.setNames.length ? `&scopes=${pending.setNames.join(',')}` : '';
    return res.redirect(`/api/auth/google?consent=1${scopes}&returnTo=${encodeURIComponent(pending.returnTo)}`);
  }
  res.redirect(toClient(pending.returnTo));
});

/** GET /api/auth/me: the signed-in user, what they granted and the token status. */
router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id).select('+tokens');
  const granted = grantedSetNames(user.scopes);
  res.json({
    user: user.toProfile(),
    scopes: user.scopes,
    scopeSets: Object.entries(SCOPE_SETS).map(([name, set]) => ({
      name,
      label: set.label,
      service: set.service,
      scopes: set.scopes,
      granted: granted.includes(name),
    })),
    token: {
      hasRefreshToken: hasRefreshToken(user),
      accessTokenExpiresAt: user.tokens?.expiryDate || null,
    },
  });
});

/** GET /api/auth/google-profile: a live call to Google's userinfo endpoint with the stored tokens. */
router.get('/google-profile', requireAuth, async (req, res) => {
  const { client } = await getAuthorizedClient(req.user.id);
  try {
    const { data } = await client.request({ url: 'https://openidconnect.googleapis.com/v1/userinfo' });
    res.json({ profile: data, accessTokenExpiresAt: client.credentials.expiry_date || null });
  } catch (err) {
    throw googleError(err, 'Google userinfo call failed');
  }
});

/** POST /api/auth/refresh: get a new access token now (it also happens on its own when needed). */
router.post('/refresh', requireAuth, async (req, res) => {
  const expiry = await refreshNow(req.user.id);
  res.json({ ok: true, accessTokenExpiresAt: expiry ? new Date(expiry) : null });
});

/** POST /api/auth/logout: end the session. Google access stays granted for the next sign-in. */
router.post('/logout', async (req, res) => {
  await destroy(req);
  res.clearCookie(req.app.get('sessionCookieName'));
  res.json({ ok: true });
});

/** POST /api/auth/revoke: remove this app's access at Google, forget the tokens and sign out. */
router.post('/revoke', requireAuth, async (req, res) => {
  await revokeAccess(req.user.id);
  await destroy(req);
  res.clearCookie(req.app.get('sessionCookieName'));
  res.json({ ok: true });
});

export default router;
