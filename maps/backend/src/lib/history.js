import { isDbConnected } from './db.js';
import { Search } from '../models/Search.js';

/** Saves a search if MongoDB is available. Never fails the request. */
export async function recordSearch(kind, query, results, labelOf) {
  if (!isDbConnected()) return;
  const top = results[0];
  try {
    await Search.create({
      kind,
      query,
      resultCount: results.length,
      topResult: top ? { label: labelOf(top), lat: top.location.lat, lng: top.location.lng } : undefined,
    });
  } catch (err) {
    console.warn(`[history] Could not save search: ${err.message}`);
  }
}
