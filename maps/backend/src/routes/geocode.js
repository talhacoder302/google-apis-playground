import { Router } from 'express';
import { geocode, reverseGeocode } from '../lib/googleMaps.js';
import { recordSearch } from '../lib/history.js';

const router = Router();

// GET /api/geocode?address=Eiffel+Tower
router.get('/', async (req, res, next) => {
  try {
    const address = String(req.query.address ?? '').trim();
    if (!address) return res.status(400).json({ error: 'Query parameter "address" is required' });

    const results = await geocode(address);
    await recordSearch('geocode', address, results, (r) => r.address);
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

// GET /api/geocode/reverse?lat=48.8584&lng=2.2945
router.get('/reverse', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return res.status(400).json({ error: 'Query parameters "lat" and "lng" must be valid coordinates' });
    }

    const results = await reverseGeocode(lat, lng);
    await recordSearch('reverse', `${lat.toFixed(5)}, ${lng.toFixed(5)}`, results, (r) => r.address);
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

export default router;
