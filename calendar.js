export const DEADLINE_TYPES = {
  registration: { label: 'Registration', emoji: '📝' },
  submission: { label: 'Submission', emoji: '📤' },
  'submission-projected': { label: 'Submission (estimated)', emoji: '❓' },
  'early-reject': { label: 'Early reject', emoji: '🙅', secondary: true },
  rebuttal: { label: 'Rebuttal', emoji: '🛡️', secondary: true },
  notification: { label: 'Notification', emoji: '🏁', secondary: true },
  'camera-ready': { label: 'Camera ready', emoji: '📷', secondary: true }
};

export const TYPES = Object.keys(DEADLINE_TYPES);

const DEADLINE_HISTORY_LIMIT = 10;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function addDays(date, count) {
  const result = new Date(date);
  result.setDate(result.getDate() + count);
  return result;
}

export function localDay(date = new Date()) {
  const result = new Date(date);
  result.setHours(12, 0, 0, 0);
  return result;
}

export function parseDeadline(value) {
  if (typeof value !== 'string') {
    throw new Error('Deadline must be an ISO 8601 string.');
  }
  const onlyDate = DATE_ONLY.test(value);
  const match = TIMESTAMP.exec(value);
  if (!onlyDate && !match) {
    throw new Error(`Invalid ISO 8601 deadline: ${value}`);
  }

  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const check = new Date(0);
  check.setFullYear(year, month - 1, day);
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
    throw new Error(`Invalid calendar date: ${value}`);
  }
  if (match) {
    const [, , hours, minutes, seconds = '0', offset] = match;
    const invalidOffset = offset !== 'Z' && (
      Number(offset.slice(1, 3)) > 23 || Number(offset.slice(4)) > 59
    );
    if (Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59 || invalidOffset) {
      throw new Error(`Invalid time: ${value}`);
    }
  }

  const date = onlyDate ? localDay(check) : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Invalid deadline: ${value}`);
  }
  return { date, day: dayKey(date), hasTime: !onlyDate, value };
}

export function firstWeekday(locale = 'en-GB') {
  try {
    const info = new Intl.Locale(locale);
    const day = (info.getWeekInfo?.() || info.weekInfo)?.firstDay;
    if (day) return day === 7 ? 0 : 1;
    const region = info.maximize().region;
    return ['US', 'CA', 'JP', 'PH', 'TW', 'HK', 'MX', 'BR', 'IL', 'KR'].includes(region) ? 0 : 1;
  } catch {
    return 1;
  }
}

export function calendarRange(today = new Date(), weekStart = 1) {
  const current = localDay(today);
  const start = new Date(current.getFullYear() - 1, current.getMonth(), 1, 12);
  const end = new Date(current);
  end.setFullYear(current.getFullYear() + 1, current.getMonth(), 1);
  end.setDate(Math.min(current.getDate(), new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()));
  const gridStart = addDays(start, -((start.getDay() - weekStart + 7) % 7));
  const gridEnd = addDays(end, (weekStart + 6 - end.getDay() + 7) % 7);
  const weeks = [];
  for (let cursor = gridStart; cursor <= gridEnd; cursor = addDays(cursor, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(cursor, index)));
  }
  return { start, end, weeks };
}

export function flattenVenues(data) {
  if (data.schemaVersion !== 1 || !Array.isArray(data.venues)) {
    throw new Error('Expected schemaVersion 1 and a venues array.');
  }
  const events = [];
  const venueIds = new Set();
  for (const venue of data.venues) {
    if (!venue.id || venueIds.has(venue.id) || !venue.shortName || !venue.name || !Array.isArray(venue.editions)) {
      throw new Error('Venues need a unique id, shortName, name, and editions array.');
    }
    venueIds.add(venue.id);
    const editionIds = new Set();
    for (const edition of venue.editions) {
      if (!edition.id || editionIds.has(edition.id) || !edition.label || !edition.deadlines ||
          typeof edition.deadlines !== 'object' || Array.isArray(edition.deadlines)) {
        throw new Error(`Invalid edition in ${venue.shortName}.`);
      }
      editionIds.add(edition.id);
      for (const [type, value] of Object.entries(edition.deadlines)) {
        if (!TYPES.includes(type)) throw new Error(`Unknown deadline type: ${type}`);
        events.push({ id: `${venue.id}/${edition.id}/${type}`, venue, edition, type, ...parseDeadline(value) });
      }
    }
  }
  return events.sort((a, b) => a.date - b.date || a.id.localeCompare(b.id));
}

export function deadlinePassed(event, now = new Date()) {
  // With no time, keep the deadline current for its whole local calendar day.
  return event.hasTime ? event.date < now : event.day < dayKey(now);
}

function submissionTime({ events }) {
  const submission = events.find(event => event.type === 'submission') ||
    events.find(event => event.type === 'submission-projected');
  return submission?.date.getTime() ?? Infinity;
}

export function venueCardData(venue, allEvents, now = new Date(), selectedEditionId) {
  const venueEvents = allEvents.filter(event => event.venue.id === venue.id);
  const editions = venue.editions.map(edition => ({
    edition,
    events: venueEvents.filter(event => event.edition.id === edition.id)
  })).filter(item =>
    item.edition.id === selectedEditionId || !item.events.length ||
    !item.events.every(event => deadlinePassed(event, now))
  );
  editions.sort((a, b) => {
    const first = submissionTime(a);
    const second = submissionTime(b);
    return first === second ? 0 : first - second;
  });
  const history = venueEvents
    .filter(event => event.type === 'submission' && deadlinePassed(event, now))
    .sort((a, b) => b.date - a.date || a.id.localeCompare(b.id))
    .slice(0, DEADLINE_HISTORY_LIMIT);
  return { editions, history };
}
