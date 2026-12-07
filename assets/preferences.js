// A versioned, JSON-serializable document, independent of the conference data.
export const PREFERENCES_KEY = 'crypto-deadlines.preferences';

export function emptyPreferences() {
  return { schemaVersion: 1, updatedAt: null, venueStars: [], hiddenVenues: [], editionStars: [], weekStartsOn: 'monday' };
}

function uniqueStrings(values) {
  return [...new Set(values.filter(value => typeof value === 'string'))].sort();
}

function normalizePreferences(value) {
  if (value?.schemaVersion !== 1 || !Array.isArray(value.venueStars) || !Array.isArray(value.editionStars)) {
    throw new Error('Unsupported preferences format');
  }
  const hiddenVenues = uniqueStrings(Array.isArray(value.hiddenVenues) ? value.hiddenVenues : []);
  const editionStars = new Map();
  for (const entry of value.editionStars) {
    if (!entry || typeof entry.venueId !== 'string' || typeof entry.editionId !== 'string') continue;
    const { venueId, editionId } = entry;
    editionStars.set(JSON.stringify([venueId, editionId]), { venueId, editionId });
  }
  return {
    schemaVersion: 1,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null,
    weekStartsOn: value.weekStartsOn === 'sunday' ? 'sunday' : 'monday',
    venueStars: uniqueStrings(value.venueStars).filter(id => !hiddenVenues.includes(id)),
    hiddenVenues,
    editionStars: [...editionStars.values()].sort((a, b) =>
      a.venueId.localeCompare(b.venueId) || a.editionId.localeCompare(b.editionId)
    )
  };
}

export function parsePreferences(value) {
  return normalizePreferences(JSON.parse(value));
}

export function toggleStar(preferences, venueId, editionId) {
  const next = normalizePreferences(preferences);
  if (editionId === undefined) {
    next.hiddenVenues = next.hiddenVenues.filter(id => id !== venueId);
    next.venueStars = next.venueStars.includes(venueId)
      ? next.venueStars.filter(id => id !== venueId)
      : [...next.venueStars, venueId];
  } else {
    const matchesEdition = entry => entry.venueId === venueId && entry.editionId === editionId;
    next.editionStars = next.editionStars.some(matchesEdition)
      ? next.editionStars.filter(entry => !matchesEdition(entry))
      : [...next.editionStars, { venueId, editionId }];
  }
  next.updatedAt = new Date().toISOString();
  return normalizePreferences(next);
}

export function toggleHiddenVenue(preferences, venueId) {
  const next = normalizePreferences(preferences);
  next.hiddenVenues = next.hiddenVenues.includes(venueId)
    ? next.hiddenVenues.filter(id => id !== venueId)
    : [...next.hiddenVenues, venueId];
  next.venueStars = next.venueStars.filter(id => id !== venueId);
  next.updatedAt = new Date().toISOString();
  return normalizePreferences(next);
}
