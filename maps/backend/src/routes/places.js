import { Router } from 'express';
import { searchPlaces } from '../lib/googleMaps.js';
import { recordSearch } from '../lib/history.js';

const router = Router();

// GET /api/places/search?query=coffee&lat=48.85&lng=2.35
// lat/lng are optional and bias results toward that point.
router.get('/search', async (req, res, next) => {
  try {
    const query = String(req.query.query ?? '').trim();
    if (!query) return res.status(400).json({ error: 'Query parameter "query" is required' });

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const near = req.query.lat && req.query.lng && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;

    const results = await searchPlaces(query, near);
    await recordSearch('places', query, results, (r) => r.name);
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

export default router;
