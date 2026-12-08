import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { connectDb, isDbConnected } from './lib/db.js';
import geocodeRoutes from './routes/geocode.js';
import placesRoutes from './routes/places.js';
import historyRoutes from './routes/history.js';

const app = express();
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'maps',
    googleKeyConfigured: Boolean(config.googleKey),
    historyEnabled: isDbConnected(),
  });
});

app.use('/api/geocode', geocodeRoutes);
app.use('/api/places', placesRoutes);
app.use('/api/history', historyRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Errors from Google or MongoDB end up here
app.use((err, req, res, next) => {
  const status = err.status || 500;
  // Known errors (Google, config) log one line; unexpected ones log the stack
  if (status >= 500) console.error(err.status ? `[maps] ${err.message}` : err);
  res.status(status).json({ error: err.message, details: err.details });
});

await connectDb(config.mongoUri);
app.listen(config.port, () => {
  console.log(`[maps] Backend listening on http://localhost:${config.port}`);
  if (!config.googleKey) console.warn('[maps] GOOGLE_MAPS_SERVER_KEY is not set: Google calls will fail.');
});
