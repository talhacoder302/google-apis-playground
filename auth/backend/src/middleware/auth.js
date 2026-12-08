import { User } from '../models/User.js';
import { SCOPE_SETS, hasScopes } from '../lib/scopes.js';

/** Loads the signed-in user into req.user, or answers 401. */
export async function requireAuth(req, res, next) {
  const userId = req.session?.userId;
  const user = userId && (await User.findById(userId));
  if (!user) return res.status(401).json({ error: 'Not signed in', signInUrl: '/api/auth/google' });
  req.user = user;
  next();
}

/**
 * Checks that the user granted the given scope sets (see lib/scopes.js).
 * If not, answers 403 with a URL that asks Google for just the missing access.
 * Use after requireAuth: router.get('/contacts', requireAuth, requireScopes('contacts'), handler)
 */
export const requireScopes = (...setNames) => (req, res, next) => {
  const missing = setNames.filter((name) => !hasScopes(req.user.scopes, SCOPE_SETS[name].scopes));
  if (!missing.length) return next();
  res.status(403).json({
    error: `Extra Google access needed: ${missing.map((n) => SCOPE_SETS[n].label).join(', ')}`,
    missingScopeSets: missing,
    grantUrl: `/api/auth/google?scopes=${missing.join(',')}`,
  });
};
