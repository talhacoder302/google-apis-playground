import { Router } from 'express';
import { isDbConnected } from '../lib/db.js';
import { Search } from '../models/Search.js';

const router = Router();

// GET /api/history?limit=20
router.get('/', async (req, res, next) => {
  try {
    if (!isDbConnected()) return res.json({ enabled: false, items: [] });
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const items = await Search.find().sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ enabled: true, items });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/history
router.delete('/', async (req, res, next) => {
  try {
    if (!isDbConnected()) return res.json({ enabled: false, deleted: 0 });
    const { deletedCount } = await Search.deleteMany({});
    res.json({ enabled: true, deleted: deletedCount });
  } catch (err) {
    next(err);
  }
});

export default router;
