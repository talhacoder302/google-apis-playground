# Auth (Google sign-in with OAuth 2.0)

Sign in with Google through an Express backend, show the signed-in user's profile, and keep their Google tokens on the server so other services in this playground can call Google APIs on their behalf.

| Part | Path | Port |
| --- | --- | --- |
| Backend (Express) | `auth/backend` | 5003 |
| Frontend (Vite + React) | `auth/frontend` | 5175 |

## What it does

- **Sign in with Google** using the OAuth 2.0 Authorization Code flow, done server-side with [`google-auth-library`](https://www.npmjs.com/package/google-auth-library), with PKCE and a `state` check.
- **Profile**: name, email, picture, Google ID and Workspace domain from the verified ID token, plus a live call to Google's userinfo endpoint.
- **Users in MongoDB**: one document per Google account, created on first sign-in and updated on every sign-in.
- **Sessions**: an `httpOnly` cookie (`gap.auth.sid`) backed by a `sessions` collection in MongoDB. Tokens never reach the browser.
- **Token refresh**: refresh tokens are stored encrypted (AES-256-GCM). Access tokens are refreshed automatically when they expire, and there is a button to refresh one on demand.
- **Sign out and revoke**: sign out ends the session; revoke also removes the app from the Google account and deletes the stored tokens.
- **Incremental authorization**: later services ask for more access (Contacts, Calendar, Drive) only when they need it. Google adds it to what the user already granted.

## 1. Google Cloud setup

The OAuth settings now live under **Google Auth Platform** in the [Google Cloud console](https://console.cloud.google.com/auth/overview) (it replaced the older "OAuth consent screen" page). No billing account is needed for sign-in.

1. Create (or pick) a project and open **Google Auth Platform**. Click **Get started** if it has not been set up yet.
2. **Branding**: app name (for example "Google APIs Playground"), a support email and a developer contact email. Logo and links are optional while testing.
3. **Audience**: choose **External** (any Google account) unless everyone is in your Workspace organization, in which case **Internal** skips the test-user list. Leave the publishing status on **Testing** and add your own Google account under **Test users**. Only test users can sign in while the app is in testing, and their refresh tokens expire after 7 days for sensitive scopes, so expect to sign in again now and then.
4. **Data Access**: add the scopes the app asks for. Sign-in needs only `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. If you want to try the "Grant" buttons, also add the ones in `backend/src/lib/scopes.js` (`contacts.readonly`, `calendar.readonly`, `drive.metadata.readonly`) and enable the matching APIs under **APIs & Services → Library** (People API, Google Calendar API, Google Drive API). Unverified apps show a warning screen for these; that is expected while testing.
5. **Clients → Create client**, type **Web application**:
   - **Authorized JavaScript origins**: `http://localhost:5175`
   - **Authorized redirect URIs**: `http://localhost:5175/api/auth/google/callback`
6. Copy the **Client ID** and **Client secret** into `auth/backend/.env`. Google shows the secret only once at creation, so save it right away (you can add a new secret later if you lose it).

Why the redirect URI points at port 5175 (the frontend) and not 5003: the Vite dev server proxies `/api` to the backend, so the whole flow happens on one origin. The session cookie is set for the frontend's origin and the browser never handles tokens. In production you would serve the frontend and backend from the same domain and register `https://your-domain/api/auth/google/callback`.

## 2. Configure

`backend/.env.example`:

| Variable | What it is |
| --- | --- |
| `PORT` | Backend port, `5003` |
| `GOOGLE_CLIENT_ID` | From the OAuth client |
| `GOOGLE_CLIENT_SECRET` | From the OAuth client. Server only |
| `GOOGLE_REDIRECT_URI` | Must match a registered redirect URI exactly. Defaults to `CLIENT_ORIGIN/api/auth/google/callback` |
| `MONGODB_URI` | Required. Users and sessions are stored here |
| `SESSION_SECRET` | At least 32 random characters. Signs the session cookie and derives the key that encrypts tokens |
| `CLIENT_ORIGIN` | The frontend, `http://localhost:5175`. Used for CORS and the redirect after sign-in |

Generate a session secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Changing `SESSION_SECRET` signs everyone out and makes the stored tokens unreadable; users just sign in again.

The frontend needs no `.env`: it has no keys at all.

## 3. Run it

You need Node.js 20+ and MongoDB (a local `mongod` or a free Atlas cluster). Unlike `/maps`, MongoDB is required here.

```bash
# Backend
cd auth/backend
cp .env.example .env      # fill in GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET
npm install
npm run dev               # http://localhost:5003

# Frontend, in a second terminal
cd auth/frontend
npm install
npm run dev               # http://localhost:5175
```

Open http://localhost:5175 and click **Sign in with Google**. Check the backend with `curl http://localhost:5003/api/health`: it reports whether the OAuth client is set, whether MongoDB is connected, and the redirect URI it will send to Google.

## How the flow works

1. The browser goes to `/api/auth/google`. The backend makes a random `state` and a PKCE code verifier, keeps both in the session, and redirects to Google with `access_type=offline` (to get a refresh token) and `include_granted_scopes=true` (incremental auth).
2. The user picks an account and consents. Google redirects to `/api/auth/google/callback?code=...&state=...`.
3. The backend checks `state`, exchanges the code (with the verifier) for tokens, and verifies the ID token's signature and audience.
4. It creates or updates the user in MongoDB, stores the tokens encrypted, issues a new session id and redirects to the frontend.
5. The frontend calls `/api/auth/me` with the session cookie.

Google only sends a refresh token when the user sees the consent screen. On a normal sign-in the app keeps the refresh token it already has. If it has none (for example after a revoke), the callback sends the user through consent once more automatically.

## Backend API

| Method | Path | Auth | What it does |
| --- | --- | --- | --- |
| GET | `/api/health` | | Config and DB status |
| GET | `/api/auth/google` | | Starts sign-in. Optional `scopes` (comma-separated set names, e.g. `contacts,calendar`), `returnTo` (a path on the frontend), `consent=1` to force the consent screen |
| GET | `/api/auth/google/callback` | | Google redirects here. Redirects to the frontend, with `?error=` on failure |
| GET | `/api/auth/me` | session | Profile, granted scopes, which scope sets are granted, token status |
| GET | `/api/auth/google-profile` | session | Live call to Google's userinfo endpoint with the stored tokens |
| POST | `/api/auth/refresh` | session | Gets a new access token now |
| POST | `/api/auth/logout` | | Ends the session |
| POST | `/api/auth/revoke` | session | Revokes access at Google, deletes tokens, ends the session |

Without a session the protected routes answer `401 { "error": "Not signed in", "signInUrl": "/api/auth/google" }`.

## Reusing this in other services

The pieces another service (Contacts, Calendar, Drive) needs are kept apart from the routes, so they can move to a root `/shared` folder when the second service arrives:

- `lib/scopes.js`: the base sign-in scopes and named **scope sets**. A new service adds its set here, for example `gmail: { scopes: ['https://www.googleapis.com/auth/gmail.readonly'] }`.
- `lib/googleAuth.js`: `getAuthorizedClient(userId)` returns an `OAuth2Client` for that user. It refreshes the access token on its own and saves new tokens. Pass it to `googleapis` as `auth`, or use `client.request()`.
- `middleware/auth.js`: `requireAuth` loads `req.user` from the session; `requireScopes('contacts')` answers `403` with a `grantUrl` when the user has not granted that access yet.

A route in a future service looks like this:

```js
import { google } from 'googleapis';

router.get('/contacts', requireAuth, requireScopes('contacts'), async (req, res) => {
  const { client } = await getAuthorizedClient(req.user.id);
  const people = google.people({ version: 'v1', auth: client });
  const { data } = await people.people.connections.list({
    resourceName: 'people/me',
    personFields: 'names,emailAddresses',
  });
  res.json(data);
});
```

On a `403`, the frontend sends the browser to the `grantUrl`, the user approves just the new access, and comes back signed in with both.

Sessions: cookies are shared across ports on `localhost`, so a service that uses the same MongoDB, the same `SESSION_SECRET` and the same cookie name (`gap.auth.sid`) sees the same signed-in user without a second sign-in.

## Security notes

- The client secret, refresh tokens and access tokens stay on the server. Tokens are encrypted at rest and excluded from queries unless asked for.
- `state` protects the callback against CSRF; PKCE protects the code exchange; the ID token is verified before the user is trusted.
- The session id is regenerated on sign-in, and the cookie is `httpOnly`, `SameSite=Lax`, and `Secure` when `NODE_ENV=production`.
- `returnTo` only accepts paths on the frontend, so the callback cannot be used as an open redirect.

## Code map

```
backend/src/
  server.js             Express app, sessions (connect-mongo), error handler
  config.js             Reads .env
  lib/googleAuth.js     OAuth client, consent URL, code exchange, token storage, refresh, revoke
  lib/scopes.js         Base scopes and scope sets for other services
  lib/crypto.js         AES-256-GCM encryption for tokens at rest
  lib/db.js             MongoDB connection
  middleware/auth.js    requireAuth, requireScopes
  models/User.js        Mongoose model for users
  routes/auth.js        /api/auth routes
frontend/src/
  App.jsx               Sign-in screen, profile, tokens, scope grants, revoke
  api.js                Calls to the backend
```

## Ideas for next steps

Google One Tap sign-in, a shared `/shared` package once Contacts lands, and a production setup that serves the built frontend from Express.
