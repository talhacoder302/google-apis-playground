import express from 'express';
import cors from 'cors';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import mongoose from 'mongoose';
import { config } from './config.js';
import { connectDb, isDbConnected } from './lib/db.js';
import { initTokenCrypto } from './lib/crypto.js';
import { isGoogleConfigured } from './lib/googleAuth.js';
import authRoutes from './routes/auth.js';

if (!config.sessionSecret || config.sessionSecret.length < 32) {
  console.error('[auth] SESSION_SECRET must be at least 32 characters. See auth/backend/.env.example.');
  process.exit(1);
}
initTokenCrypto(config.sessionSecret);

try {
  await connectDb(config.mongoUri);
} catch (err) {
  console.error(`[auth] ${err.message}`);
  process.exit(1);
}

const SESSION_COOKIE = 'gap.auth.sid';
const app = express();
app.set('sessionCookieName', SESSION_COOKIE);
if (config.isProduction) app.set('trust proxy', 1); // behind a TLS-terminating proxy

app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json());
app.use(
  session({
    name: SESSION_COOKIE,
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      client: mongoose.connection.getClient(),
      collectionName: 'sessions',
      ttl: 7 * 24 * 60 * 60,
    }),
    cookie: {
      httpOnly: true, // not readable from JavaScript
      sameSite: 'lax', // sent on the redirect back from Google, not on cross-site POSTs
      secure: config.isProduction,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }),
);

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'auth',
    googleClientConfigured: isGoogleConfigured(),
    dbConnected: isDbConnected(),
    redirectUri: config.google.redirectUri,
  });
});

app.use('/api/auth', authRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err.status ? `[auth] ${err.message}` : err);
  // The OAuth callback is a browser navigation, so send the user back to the app instead of showing JSON
  if (req.path === '/api/auth/google/callback' || req.path === '/api/auth/google') {
    const url = new URL('/', config.clientOrigin);
    url.searchParams.set('error', err.message);
    return res.redirect(url.toString());
  }
  res.status(status).json({ error: err.message, ...(err.details && { details: err.details }) });
});

app.listen(config.port, () => {
  console.log(`[auth] Backend listening on http://localhost:${config.port}`);
  if (!isGoogleConfigured()) console.warn('[auth] GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set: sign-in will fail.');
  console.log(`[auth] OAuth redirect URI: ${config.google.redirectUri}`);
});
