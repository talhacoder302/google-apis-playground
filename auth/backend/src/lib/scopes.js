// Scopes every sign-in asks for: who the user is, nothing more.
export const BASE_SCOPES = ['openid', 'email', 'profile'];

// Extra access that later services ask for with incremental authorization
// (GET /api/auth/google?scopes=contacts,calendar). Add a set here when a new service needs one.
export const SCOPE_SETS = {
  contacts: {
    label: 'Contacts (read only)',
    service: 'People API',
    scopes: ['https://www.googleapis.com/auth/contacts.readonly'],
  },
  calendar: {
    label: 'Calendar (read only)',
    service: 'Google Calendar API',
    scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
  },
  drive: {
    label: 'Drive file list (metadata only)',
    service: 'Google Drive API',
    scopes: ['https://www.googleapis.com/auth/drive.metadata.readonly'],
  },
};

// Google reports these short names back as full URLs
const ALIASES = {
  email: 'https://www.googleapis.com/auth/userinfo.email',
  profile: 'https://www.googleapis.com/auth/userinfo.profile',
};
const normalize = (scope) => ALIASES[scope] || scope;

/** Turns "contacts,calendar" into a list of set names, rejecting unknown ones. */
export function parseSetNames(value) {
  const names = String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = names.filter((n) => !SCOPE_SETS[n]);
  if (unknown.length) {
    const err = new Error(`Unknown scope set: ${unknown.join(', ')}. Known: ${Object.keys(SCOPE_SETS).join(', ')}`);
    err.status = 400;
    throw err;
  }
  return names;
}

export const scopesForSets = (names) => [...new Set([...BASE_SCOPES, ...names.flatMap((n) => SCOPE_SETS[n].scopes)])];

export function hasScopes(granted, required) {
  const have = new Set((granted || []).map(normalize));
  return required.every((s) => have.has(normalize(s)));
}

/** Which scope sets the user has fully granted. */
export const grantedSetNames = (granted) =>
  Object.keys(SCOPE_SETS).filter((name) => hasScopes(granted, SCOPE_SETS[name].scopes));
