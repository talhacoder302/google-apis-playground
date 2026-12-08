import { OAuth2Client } from 'google-auth-library';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { encrypt, decrypt } from './crypto.js';

/**
 * Everything another service needs to act for a signed-in user lives here:
 * build the consent URL, exchange the code, keep tokens fresh, revoke them.
 * It only depends on config, the User model and lib/crypto.js, so it can move to /shared later.
 */

export const createOAuthClient = () =>
  new OAuth2Client({
    clientId: config.google.clientId,
    clientSecret: config.google.clientSecret,
    redirectUri: config.google.redirectUri,
  });

export const isGoogleConfigured = () => Boolean(config.google.clientId && config.google.clientSecret);

function assertConfigured() {
  if (!isGoogleConfigured()) {
    const err = new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set. See auth/README.md.');
    err.status = 500;
    throw err;
  }
}

/** Starts the Authorization Code flow with PKCE. Keep codeVerifier and state in the session. */
export async function startAuthorization({ scopes, state, loginHint, forceConsent }) {
  assertConfigured();
  const client = createOAuthClient();
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
  const url = client.generateAuthUrl({
    access_type: 'offline', // ask for a refresh token
    include_granted_scopes: true, // incremental auth: keep what was granted before
    scope: scopes,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    ...(loginHint && { login_hint: loginHint }), // preselect the signed-in account
    // Google only returns a refresh token on consent, so force it when we have none stored
    prompt: forceConsent ? 'consent' : 'select_account',
  });
  return { url, codeVerifier };
}

/** Exchanges the code for tokens and verifies the ID token. */
export async function finishAuthorization({ code, codeVerifier }) {
  assertConfigured();
  const client = createOAuthClient();
  const { tokens } = await client.getToken({ code, codeVerifier });
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.google.clientId });
  return { tokens, claims: ticket.getPayload() };
}

const profileFromClaims = (c) => ({
  email: c.email,
  emailVerified: c.email_verified,
  name: c.name,
  givenName: c.given_name,
  familyName: c.family_name,
  picture: c.picture,
  locale: c.locale,
  hostedDomain: c.hd,
});

/** Creates or updates the user from the ID token and stores the new tokens. */
export async function upsertUser(claims, tokens) {
  let user = await User.findOne({ googleId: claims.sub }).select('+tokens');
  if (!user) user = new User({ googleId: claims.sub });
  user.set(profileFromClaims(claims));
  user.lastLoginAt = new Date();
  applyTokens(user, tokens);
  await user.save();
  return user;
}

/** Merges tokens from Google into the user. A refresh token is only sent on consent, so keep the old one otherwise. */
export function applyTokens(user, tokens) {
  const current = user.tokens || {};
  user.tokens = {
    refreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : current.refreshToken,
    accessToken: tokens.access_token ? encrypt(tokens.access_token) : current.accessToken,
    expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : current.expiryDate,
  };
  if (tokens.scope) user.scopes = tokens.scope.split(' ');
}

export const hasRefreshToken = (user) => Boolean(decrypt(user.tokens?.refreshToken));

/**
 * Returns an OAuth2Client that calls Google APIs as this user.
 * google-auth-library refreshes the access token when it expires; new tokens are saved back to MongoDB.
 * Use it with fetch-style calls (client.request) or pass it as `auth` to the googleapis package.
 */
export async function getAuthorizedClient(userId) {
  assertConfigured();
  const user = await User.findById(userId).select('+tokens');
  const refreshToken = decrypt(user?.tokens?.refreshToken);
  const accessToken = decrypt(user?.tokens?.accessToken);
  if (!user || (!refreshToken && !accessToken)) {
    const err = new Error('No Google tokens for this user. Sign in again.');
    err.status = 401;
    throw err;
  }
  const client = createOAuthClient();
  client.setCredentials({
    refresh_token: refreshToken,
    access_token: accessToken,
    expiry_date: user.tokens.expiryDate?.getTime(),
  });
  client.on('tokens', async (tokens) => {
    try {
      applyTokens(user, tokens);
      await user.save();
    } catch (err) {
      console.error('[auth] Could not save refreshed tokens:', err.message);
    }
  });
  return { client, user };
}

/** Forces a new access token now (normally this happens on its own when one expires). */
export async function refreshNow(userId) {
  const { client, user } = await getAuthorizedClient(userId);
  if (!hasRefreshToken(user)) {
    const err = new Error('No refresh token stored. Sign in again to grant offline access.');
    err.status = 409;
    throw err;
  }
  client.setCredentials({ refresh_token: decrypt(user.tokens.refreshToken) });
  try {
    await client.getAccessToken(); // fires 'tokens', which saves them
  } catch (err) {
    throw googleError(err, 'Refreshing the token failed');
  }
  return client.credentials.expiry_date;
}

/** Revokes the app's access at Google and forgets the tokens. */
export async function revokeAccess(userId) {
  const user = await User.findById(userId).select('+tokens');
  if (!user) return;
  const token = decrypt(user.tokens?.refreshToken) || decrypt(user.tokens?.accessToken);
  if (token) {
    try {
      await createOAuthClient().revokeToken(token);
    } catch (err) {
      // Already revoked or expired: still forget it locally
      console.warn('[auth] Revoke at Google failed:', err.message);
    }
  }
  user.tokens = {};
  user.scopes = [];
  await user.save();
}

/** Turns a gaxios error from Google into one the error handler can show. */
export function googleError(err, message) {
  const status = err.response?.status;
  const data = err.response?.data;
  const wrapped = new Error(`${message}: ${data?.error_description || data?.error?.message || data?.error || err.message}`);
  // invalid_grant means the refresh token was revoked or expired: the user has to sign in again
  wrapped.status = data?.error === 'invalid_grant' ? 401 : status && status < 500 ? status : 502;
  return wrapped;
}
