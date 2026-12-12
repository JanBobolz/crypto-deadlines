import { DEADLINE_TYPES, dayKey, localDay, calendarRange, flattenVenues, deadlinePassed, venueCardData } from './calendar.js';

import { PREFERENCES_KEY, emptyPreferences, parsePreferences, toggleStar, toggleHiddenVenue } from './preferences.js';

// The calendar chooses its starting month; reload restoration must not override it.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const $ = selector => document.querySelector(selector);
const locale = navigator.language || 'en-GB';
const today = localDay();
const scroll = $('#calendar-scroll');
const body = $('#calendar-body');
const details = $('#event-details');
const monthSelect = $('#month-jump');
const weekStartSelect = $('#week-start');
const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short' });
const monthNameFormat = new Intl.DateTimeFormat(locale, { month: 'long' });
const fullDateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short' });
const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
const eventById = new Map();
const revealedEvents = new Set();
let events = [];
let data;
let activeButton;
let pinned = false;
let restoringFocus = false;
let closeTimer;
let currentMonth = 0;
const months = [];
let ready = false;
let initialView = true;
let savedCalendarScroll = 0;
let lastSearchResultId = null;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const venueCardObserver = new ResizeObserver(layoutVenueCards);

let preferences = emptyPreferences();
try {
  const saved = localStorage.getItem(PREFERENCES_KEY);
  if (saved) preferences = parsePreferences(saved);
} catch {
  storageNotice('Preferences cannot be loaded from this browser. Changes will still work for this session.');
}
let range = calendarRange(today, weekStart());
let rangeStart = dayKey(range.start);
const rangeEnd = dayKey(range.end);

function storageNotice(message) {
  $('#preference-status').textContent = message;
  $('#preference-status').hidden = !message;
}

function venueStarred(venueId) { return preferences.venueStars.includes(venueId); }

function editionStarred(venueId, editionId) {
  return preferences.editionStars.some(entry => entry.venueId === venueId && entry.editionId === editionId);
}

function secondaryEvent(event) { return DEADLINE_TYPES[event.type].secondary === true; }

function venueHidden(venueId) { return preferences.hiddenVenues.includes(venueId); }

function inCalendarRange(day) {
  return day >= rangeStart && day <= rangeEnd;
}

function calendarButton(eventId) {
  return [...body.querySelectorAll('.event')].find(button => button.dataset.event === eventId);
}

function savePreferences(next) {
  preferences = next;
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    storageNotice('');
  } catch {
    storageNotice('Preferences are saved for this session only because browser storage is unavailable.');
  }
}

function applyPreferences(next, preferenceKey) {
  const previousEvent = pinned && activeButton ? eventById.get(activeButton.dataset.event) : null;
  savePreferences(next);
  render();
  renderVenues();
  if (previousEvent) {
    const target = calendarButton(previousEvent.id);
    if (target) showDetails(target, previousEvent, true);
  }
  const container = previousEvent && !details.hidden ? details : $('#venue-list');
  if (previousEvent && details.hidden) { scroll.focus({ preventScroll: true }); return; }
  const replacement = [...container.querySelectorAll('[data-preference-key]')].find(item => item.dataset.preferenceKey === preferenceKey);
  replacement?.focus({ preventScroll: true });
}

// Retained for a future hiding UI; currently not rendered on conference cards.
function hideControl(venue) {
  const hidden = venueHidden(venue.id);
  const button = element('button', 'hide-control', hidden ? 'Show' : 'Hide');
  button.type = 'button';
  button.dataset.hideVenue = venue.id;
  button.dataset.preferenceKey = JSON.stringify(['hidden', venue.id]);
  button.setAttribute('aria-pressed', String(hidden));
  button.setAttribute('aria-label', `${hidden ? 'Show' : 'Hide'} ${venue.name} in the calendar`);
  button.title = hidden ? 'Show this venue in the calendar' : 'Hide this venue from the calendar';
  button.addEventListener('click', () => applyPreferences(toggleHiddenVenue(preferences, venue.id), button.dataset.preferenceKey));
  return button;
}

function starControl(venue) {
  const starred = venueStarred(venue.id);
  const button = element('button', 'star-control', starred ? '★' : '☆');
  button.type = 'button';
  button.dataset.starVenue = venue.id;
  button.dataset.preferenceKey = JSON.stringify(['star', venue.id, null]);
  button.setAttribute('aria-pressed', String(starred));
  button.setAttribute('aria-label', `${starred ? 'Unstar' : 'Star'} ${venue.name}`);
  button.title = 'Highlight this venue in the calendar';
  button.addEventListener('click', () => applyPreferences(toggleStar(preferences, venue.id), button.dataset.preferenceKey));
  return button;
}

function editionCalendarControl(venue, edition) {
  const enabled = editionStarred(venue.id, edition.id);
  const label = element('label', 'edition-calendar-control');
  const checkbox = element('input');
  checkbox.type = 'checkbox';
  checkbox.checked = enabled;
  checkbox.dataset.calendarEdition = edition.id;
  checkbox.dataset.preferenceKey = JSON.stringify(['star', venue.id, edition.id]);
  checkbox.setAttribute('aria-label', `Show all dates in calendar for ${venue.name} ${edition.label}`);
  label.title = 'Include early-reject, rebuttal, notification, and camera-ready dates in the calendar';
  checkbox.addEventListener('change', () => {
    if (!checkbox.checked) {
      for (const event of events) {
        if (event.venue.id === venue.id && event.edition.id === edition.id && secondaryEvent(event)) {
          revealedEvents.delete(event.id);
        }
      }
    }
    applyPreferences(toggleStar(preferences, venue.id, edition.id), checkbox.dataset.preferenceKey);
  });
  label.append(checkbox, element('span', '', 'Show all dates in calendar'));
  return label;
}

function setView() {
  const venues = location.hash === '#venues' || location.hash.startsWith('#venues/');
  closeDetails();
  const calendar = $('.calendar-shell');
  const wasHidden = calendar.hidden;
  if (venues && !wasHidden) savedCalendarScroll = scroll.scrollTop;
  calendar.hidden = venues;
  if (!venues && wasHidden) scroll.scrollTop = savedCalendarScroll;
  $('#venues-view').hidden = !venues;
  if (venues) layoutVenueCards();
  document.querySelectorAll('[data-view]').forEach(link => {
    if (link.dataset.view === (venues ? 'venues' : 'calendar')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (!venues) { initializeCalendarScroll(); placeMonthLabels(); updateVisibleMonth(); }
  else if (ready && location.hash.startsWith('#venues/')) {
    let venueId;
    try { venueId = decodeURIComponent(location.hash.slice('#venues/'.length)); } catch { return; }
    if ($('#venue-search').value) { $('#venue-search').value = ''; renderVenues(); }
    const card = document.getElementById(`venue-${venueId}`);
    card?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' });
    card?.focus({ preventScroll: true });
  }
}

function deadlineControl(item, selected = false) {
  const passed = deadlinePassed(item);
  const row = element('button', `deadline-item ${item.type}${selected ? ' selected' : ''}${passed ? ' passed' : ''}`);
  row.type = 'button';
  const inRange = inCalendarRange(item.day);
  row.disabled = !inRange;
  const destination = inRange ? 'show in calendar' : 'outside the displayed calendar range';
  row.setAttribute('aria-label', `${typeLabel(item.type)}, ${dateFormat.format(item.date)}, ${destination}`);
  if (!inRange) row.title = 'Outside the displayed calendar range';
  row.addEventListener('click', () => revealDeadline(item));
  if (selected) { row.setAttribute('aria-current', 'true'); row.append(element('span', 'deadline-badge', 'Selected deadline')); }
  row.append(deadlineLabel(item.type), element('span', 'deadline-date', dateFormat.format(item.date)));
  if (item.hasTime) row.append(element('span', 'deadline-time', eventTime(item)));
  return row;
}

function appendWebsiteLink(heading, value, label) {
  const url = validURL(value);
  if (!url) return;
  const link = element('a', 'website-link');
  link.append(element('span', '', '🌐'));
  link.firstChild.setAttribute('aria-hidden', 'true');
  Object.assign(link, { href: url, target: '_blank', rel: 'noopener noreferrer', title: `${label} website (opens in a new tab)` });
  link.setAttribute('aria-label', link.title);
  heading.append(link);
}
// Both the Venues view and expanded event use this same card renderer.
function conferenceCard(venue, { selectedEvent, onClose } = {}) {
  const cardData = venueCardData(venue, events, new Date(), selectedEvent?.edition.id);
  const card = element('article', `conference-card${venueStarred(venue.id) ? ' starred' : ''}${venueHidden(venue.id) ? ' is-hidden' : ''}`);
  const header = element('section', 'details-venue');
  const heading = element('div', 'conference-heading');
  const name = element('div', 'conference-name');
  function nameContent(text) {
    if (!selectedEvent) return document.createTextNode(text);
    const link = element('a', 'venue-link', text);
    link.href = `#venues/${encodeURIComponent(venue.id)}`;
    link.addEventListener('click', () => { if (location.hash === link.hash) setView(); });
    return link;
  }
  const title = element('h2');
  title.append(starControl(venue), nameContent(venue.name));
  if (venue.alternativeName) title.append(element('small', 'venue-alternative-name', venue.alternativeName));
  appendWebsiteLink(title, venue.url, venue.name);
  if (selectedEvent) title.id = 'details-title';
  name.append(title);
  if (venue.description) name.append(element('p', 'details-name', venue.description));
  const controls = element('div', 'conference-controls');
  if (onClose) {
    const close = element('button', 'details-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close conference details');
    close.addEventListener('click', onClose);
    controls.append(close);
  }
  heading.append(name);
  if (controls.childElementCount) heading.append(controls);
  header.append(heading);
  if (venueHidden(venue.id)) header.append(element('p', 'hidden-venue-note', 'Hidden from calendar'));
  card.append(header);
  for (const { edition, events: editionEvents } of cardData.editions) {
    const section = element('section', 'details-edition');
    const heading = element('div', 'edition-heading');
    const editionTitle = element('h3');
    editionTitle.append(document.createTextNode(edition.label));
    appendWebsiteLink(editionTitle, edition.url, `${venue.name} ${edition.label}`);
    heading.append(editionTitle);
    section.append(heading);
    if (edition.location) section.append(element('p', 'details-meta', edition.location));
    if (edition.notes) section.append(element('p', 'details-meta', edition.notes));
    editionEvents.forEach(item => section.append(deadlineControl(item, item.id === selectedEvent?.id)));
    if (editionEvents.some(secondaryEvent)) section.append(editionCalendarControl(venue, edition));
    card.append(section);
  }
  if (cardData.history.length) {
    const history = element('section', 'deadline-history');
    history.append(element('h3', '', 'Deadline history'));
    const dates = element('ul', 'history-dates');
    for (const item of cardData.history) {
      const entry = element('li');
      const link = element('button', 'history-date');
      link.type = 'button';
      link.append(element('span', 'deadline-emoji', DEADLINE_TYPES.submission.emoji), document.createTextNode(` ${dateFormat.format(item.date)}`));
      link.firstChild.setAttribute('aria-hidden', 'true');
      link.setAttribute('aria-label', `${venue.name} ${item.edition.label}, submission, ${dateFormat.format(item.date)}, show in calendar`);
      link.title = item.edition.label;
      link.disabled = !inCalendarRange(item.day);
      link.addEventListener('click', () => revealDeadline(item));
      entry.append(link);
      dates.append(entry);
    }
    history.append(dates);
    card.append(history);
  }
  return card;
}

function layoutVenueCards() {
  const list = $('#venue-list');
  if (!list.getClientRects().length) return;
  const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
  const measurements = [...list.querySelectorAll('.venue-card')].map(card => ({
    card, rows: Math.ceil(card.getBoundingClientRect().height + gap)
  }));
  for (const { card, rows } of measurements) card.style.gridRowEnd = `span ${rows}`;
}

function venueMatchesQuery(venue, query) {
  return [venue.name, venue.shortName, venue.alternativeName || '']
    .some(value => value.toLocaleLowerCase(locale).includes(query));
}

function renderVenues() {
  if (!data) return;
  const query = $('#venue-search').value.trim().toLocaleLowerCase(locale);
  const list = $('#venue-list');
  venueCardObserver.disconnect();
  list.replaceChildren();
  for (const venue of data.venues) {
    if (!venueMatchesQuery(venue, query)) continue;
    const card = conferenceCard(venue);
    card.classList.add('venue-card');
    card.id = `venue-${venue.id}`;
    card.tabIndex = -1;
    list.append(card);
    venueCardObserver.observe(card);
  }
  layoutVenueCards();
  if (!list.children.length) list.append(element('p', 'load-state', 'No matching venues.'));
}
// Data is rendered as text, never inserted into HTML.
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function validURL(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function typeLabel(type) { return DEADLINE_TYPES[type].label; }

function deadlineLabel(type, className = '') {
  const label = element('span', className);
  const icon = element('span', 'deadline-emoji', DEADLINE_TYPES[type].emoji);
  icon.setAttribute('aria-hidden', 'true');
  label.append(icon, document.createTextNode(` ${typeLabel(type)}`));
  return label;
}

function eventTime(event) { return event.hasTime ? timeFormat.format(event.date) : ''; }

function needsTooltip(button) {
  return getComputedStyle(button.querySelector('.event-type')).display === 'none';
}

function positionDetails() {
  if (!activeButton || details.hidden) return;
  if (!pinned && !needsTooltip(activeButton)) {
    closeDetails(details.contains(document.activeElement));
    return;
  }
  const rect = activeButton.getBoundingClientRect();
  const viewport = scroll.getBoundingClientRect();
  if (rect.bottom < viewport.top + 34 || rect.top > viewport.bottom) { closeDetails(); return; }
  const width = details.offsetWidth;
  const height = details.offsetHeight;
  let left = rect.right + 10;
  if (left + width > innerWidth - 12) left = rect.left - width - 10;
  left = Math.max(12, Math.min(left, innerWidth - width - 12));
  let top = Math.max(12, Math.min(rect.top - 10, innerHeight - height - 12));
  if (innerWidth <= 600 && pinned) { left = (innerWidth - width) / 2; top = innerHeight - height - 12; }
  details.style.left = `${left}px`;
  details.style.top = `${top}px`;
}

function closeDetails(restoreFocus = false) {
  clearTimeout(closeTimer);
  const previous = activeButton;
  activeButton?.setAttribute('aria-expanded', 'false');
  activeButton?.removeAttribute('aria-controls');
  activeButton?.removeAttribute('aria-describedby');
  activeButton = undefined;
  pinned = false;
  details.hidden = true;
  if (restoreFocus) {
    restoringFocus = true;
    previous?.focus();
    restoringFocus = false;
  }
}

function showDetails(button, event, pin = false) {
  if (!pin && !needsTooltip(button)) return;
  clearTimeout(closeTimer);
  if (activeButton === button && !details.hidden && pinned === pin) return;
  closeDetails();
  pinned = pin;
  activeButton = button;
  details.replaceChildren();
  details.classList.toggle('compact-tooltip', !pin);
  details.tabIndex = pin ? -1 : 0;
  details.setAttribute('role', pin ? 'dialog' : 'tooltip');
  details.removeAttribute('aria-labelledby');
  if (!pin) {
    button.setAttribute('aria-describedby', 'event-details');
    details.append(element('strong', 'tooltip-name', event.venue.name), deadlineLabel(event.type, 'tooltip-type'));
    details.hidden = false;
    positionDetails();
    return;
  }
  button.setAttribute('aria-expanded', 'true');
  button.setAttribute('aria-controls', 'event-details');
  details.setAttribute('aria-labelledby', 'details-title');
  details.append(conferenceCard(event.venue, {
    selectedEvent: event,
    onClose: () => closeDetails(true)
  }));
  details.hidden = false;
  details.scrollTop = 0;
  positionDetails();
  revealSelectedDeadline();
}

function revealSelectedDeadline() {
  const selected = details.querySelector('.deadline-item.selected');
  if (!selected || details.hidden) return;
  const panel = details.getBoundingClientRect();
  const edition = selected.closest('.details-edition').getBoundingClientRect();
  const deadline = selected.getBoundingClientRect();
  if (edition.top >= panel.top + 12 && deadline.bottom <= panel.bottom - 12) return;
  // Keep the edition heading visible with the selected deadline when they fit.
  const offset = deadline.bottom - edition.top <= details.clientHeight - 24
    ? edition.top - panel.top - 12
    : deadline.top - panel.top - (details.clientHeight - deadline.height) / 2;
  details.scrollTop = Math.max(0, details.scrollTop + offset);
}

function revealDeadline(event) {
  closeDetails();
  if (location.hash !== '#calendar') history.replaceState(null, '', '#calendar');
  setView();
  $('#search').value = '';
  if (venueHidden(event.venue.id)) {
    savePreferences(toggleHiddenVenue(preferences, event.venue.id));
    renderVenues();
  }
  for (const item of events) {
    if (item.venue.id === event.venue.id && item.edition.id === event.edition.id) revealedEvents.add(item.id);
  }
  render();
  const target = calendarButton(event.id);
  if (!target) return;
  highlightDeadline(target);
}

function highlightDeadline(target, focus = true) {
  closeDetails();
  const rect = target.getBoundingClientRect();
  const viewport = scroll.getBoundingClientRect();
  const top = scroll.scrollTop + rect.top - viewport.top - 34 - Math.max(0, (scroll.clientHeight - 34 - rect.height) / 2);
  if (focus) {
    restoringFocus = true;
    target.focus({ preventScroll: true });
    restoringFocus = false;
  }
  scroll.scrollTo({ top, behavior: reducedMotion ? 'instant' : 'smooth' });
  body.querySelectorAll('.deadline-reveal').forEach(button => button.classList.remove('deadline-reveal'));
  void target.offsetWidth;
  target.classList.add('deadline-reveal');
  target.addEventListener('animationend', () => target.classList.remove('deadline-reveal'), { once: true });
}

function matchingCalendarEntries() {
  const query = $('#search').value.trim().toLocaleLowerCase(locale);
  return [...body.querySelectorAll('.event')].filter(button => {
    const event = eventById.get(button.dataset.event);
    return venueMatchesQuery(event.venue, query);
  });
}

function updateSearchStatus() {
  if ($('#search').value.trim()) {
    const count = matchingCalendarEntries().length;
    $('#event-count').textContent = count ? `${count} matching deadline${count === 1 ? '' : 's'}. Press Enter to jump.` : 'No matching deadlines';
  } else {
    const count = body.querySelectorAll('.event').length;
    $('#event-count').textContent = `${count} deadline${count === 1 ? '' : 's'} on the horizon`;
  }
}

function nextSearchResult() {
  if (!ready || !$('#search').value.trim()) return;
  updateVisibleMonth();
  const candidates = matchingCalendarEntries();
  if (!candidates.length) return;
  const previous = candidates.findIndex(button => button.dataset.event === lastSearchResultId);
  const month = months[currentMonth].key;
  const target = previous >= 0 ? candidates[(previous + 1) % candidates.length]
    : candidates.find(button => button.closest('.day').dataset.date.slice(0, 7) >= month) || candidates[0];
  lastSearchResultId = target.dataset.event;
  // Preserve the search term and input focus so successive Enter presses cycle results.
  highlightDeadline(target, false);
}

function scheduleClose() { if (!pinned) closeTimer = setTimeout(() => closeDetails(), 180); }

function placeMonthLabels() {
  const rail = body.querySelector('.month-rail');
  if (!rail) return;
  rail.replaceChildren();
  for (const month of months) {
    const rows = [...body.querySelectorAll('.calendar-week')].filter(row =>
      [...row.querySelectorAll('.day:not(.outside)')].some(day => day.dataset.date.startsWith(month.key))
    );
    if (!rows.length) continue;
    const first = rows[0], last = rows.at(-1);
    const label = element('span', 'rail-label', monthNameFormat.format(month.date));
    label.append(element('small', '', String(month.date.getFullYear())));
    label.style.top = `${(first.offsetTop + last.offsetTop + last.offsetHeight) / 2}px`;
    rail.append(label);
  }
}

function updateVisibleMonth() {
  if ($('.calendar-shell').hidden) return;
  const viewport = scroll.getBoundingClientRect();
  // Count only visible date-cell area, excluding the sticky weekday header.
  const top = Math.max(viewport.top + scroll.clientTop, $('#weekdays').getBoundingClientRect().bottom);
  const bottom = viewport.top + scroll.clientTop + scroll.clientHeight;
  if (bottom <= top) return;
  const left = viewport.left + scroll.clientLeft;
  const right = left + scroll.clientWidth;
  const centerY = (top + bottom) / 2;
  const centerX = (Math.max(left, body.getBoundingClientRect().left) + right) / 2;
  const areas = new Map();
  let centerMonth;
  for (const row of body.querySelectorAll('.calendar-week')) {
    const bounds = row.getBoundingClientRect();
    if (bounds.bottom <= top) continue;
    if (bounds.top >= bottom) break;
    for (const day of row.querySelectorAll('.day:not(.outside)')) {
      const rect = day.getBoundingClientRect();
      const height = Math.max(0, Math.min(rect.bottom, bottom) - Math.max(rect.top, top));
      const width = Math.max(0, Math.min(rect.right, right) - Math.max(rect.left, left));
      const month = day.dataset.date.slice(0, 7);
      areas.set(month, (areas.get(month) || 0) + height * width);
      if (rect.top <= centerY && rect.bottom > centerY && rect.left <= centerX && rect.right > centerX) centerMonth = month;
    }
  }
  let winner;
  let largestArea = 0;
  for (const [month, area] of areas) {
    // Break effectively equal areas in favor of the viewport's center month.
    if (area > largestArea + 1 || (Math.abs(area - largestArea) <= 1 && month === centerMonth)) {
      winner = month;
      largestArea = area;
    }
  }
  const index = months.findIndex(month => month.key === winner);
  if (index >= 0) { currentMonth = index; monthSelect.value = String(index); }
  $('#previous-month').disabled = currentMonth <= 0;
  $('#next-month').disabled = currentMonth >= months.length - 1;
}

function goToMonth(index) {
  lastSearchResultId = null;
  const month = months[index];
  if (!month) return;
  closeDetails();
  const day = body.querySelector(`[data-date^="${month.key}"]:not(.outside)`);
  if (!day) return;
  scroll.scrollTo({ top: day.parentElement.offsetTop, behavior: reducedMotion ? 'instant' : 'smooth' });
}

function calendarEventButton(event) {
  const starred = venueStarred(event.venue.id);
  const button = element('button', `event ${event.type}${starred ? ' starred' : ''}`);
  button.classList.toggle('passed', deadlinePassed(event));
  button.type = 'button';
  button.dataset.event = event.id;
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  const time = event.hasTime ? `, ${eventTime(event)}` : '';
  button.setAttribute('aria-label',
    `${event.venue.name} ${typeLabel(event.type)}, ${event.edition.label}, ${dateFormat.format(event.date)}${time}`
  );
  if (starred) {
    const stars = element('span', 'event-stars');
    stars.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < 3; index++) stars.append(element('span', '', '★'));
    button.append(stars);
  }
  const summary = element('span', 'event-summary');
  const icon = element('span', 'event-icon', DEADLINE_TYPES[event.type].emoji);
  icon.setAttribute('aria-hidden', 'true');
  summary.append(icon);
  const venueLabel = element('strong');
  venueLabel.append(element('span', 'calendar-venue-name', event.venue.name), element('span', 'calendar-venue-short', event.venue.shortName));
  summary.append(venueLabel);
  const label = event.type === 'submission-projected' ? 'submission (est.)' : typeLabel(event.type).toLowerCase();
  button.append(summary, element('span', 'event-type', ` ${label}`));
  if (event.venue.editions.length > 1) button.append(element('small', '', event.edition.label));
  return button;
}

function weekStart() {
  return preferences.weekStartsOn === 'sunday' ? 0 : 1;
}

function renderWeekdays() {
  const headers = range.weeks[0].map(date => {
    const className = `weekday${[0, 6].includes(date.getDay()) ? ' weekend' : ''}`;
    return element('div', className, weekdayFormat.format(date).toLocaleUpperCase(locale));
  });
  $('#weekdays').replaceChildren(...headers);
}

function initializeCalendarScroll() {
  if (!initialView || !ready || !scroll.clientHeight) return;
  const current = body.querySelector(`[data-date^="${dayKey(today).slice(0, 7)}"]:not(.outside)`);
  if (!current?.getClientRects().length) return;
  // Hidden views have no row offsets. Keep initialization pending until layout exists.
  scroll.scrollTop = current.parentElement.offsetTop;
  initialView = false;
}

function render() {
  closeDetails();
  const previousScroll = $('.calendar-shell').hidden ? savedCalendarScroll : scroll.scrollTop;
  let visibleDate;
  let rowOffset;
  const firstDay = weekStart();
  if (range.weeks[0][0].getDay() !== firstDay) {
    const row = [...body.querySelectorAll('.calendar-week')].find(row => row.offsetTop + row.offsetHeight > previousScroll);
    visibleDate = row?.querySelector('.day:not(.outside)')?.dataset.date;
    rowOffset = previousScroll - (row?.offsetTop ?? previousScroll);
    range = calendarRange(today, firstDay);
    rangeStart = dayKey(range.start);
    renderMonthPicker();
    renderWeekdays();
    lastSearchResultId = null;
  }
  const visibleEvents = events.filter(event => inCalendarRange(event.day) && !venueHidden(event.venue.id) &&
    (!secondaryEvent(event) || editionStarred(event.venue.id, event.edition.id) || revealedEvents.has(event.id))
  );
  const byDay = new Map();
  for (const event of visibleEvents) {
    if (!byDay.has(event.day)) byDay.set(event.day, []);
    byDay.get(event.day).push(event);
  }
  const fragment = document.createDocumentFragment();
  fragment.append(element('div', 'month-rail'));
  for (const week of range.weeks) {
    const row = element('div', 'calendar-week');
    for (const date of week) {
      const key = dayKey(date);
      const outside = !inCalendarRange(key);
      const isToday = key === dayKey(today);
      const cell = element('section', 'day');
      cell.classList.toggle('weekend', [0, 6].includes(date.getDay()));
      cell.classList.toggle('outside', outside);
      cell.classList.toggle('is-today', isToday);
      cell.classList.toggle('month-start', date.getDate() === 1);
      cell.dataset.date = key;
      cell.setAttribute('aria-label', fullDateFormat.format(date));
      const number = element('time', 'day-number', String(date.getDate()));
      number.dateTime = key;
      if (isToday) number.setAttribute('aria-current', 'date');
      if (date.getDate() === 1) number.append(element('span', 'date-month', shortMonth.format(date)));
      const dayEvents = byDay.get(key) || [];
      if (key > dayKey(today) && dayEvents.length) {
        // Compare calendar dates in UTC so daylight-saving changes cannot shift the count.
        const daysUntil = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
          Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000;
        const weeks = Math.floor(daysUntil / 7);
        number.append(element('span', 'day-relative', `(${weeks ? `${weeks}w ` : ''}${daysUntil % 7}d)`));
      }
      cell.append(number);
      if (isToday) cell.append(element('span', 'today-caption', 'TODAY'));
      const items = element('div', 'events');
      for (const event of dayEvents) {
        items.append(calendarEventButton(event));
      }
      cell.append(items);
      row.append(cell);
    }
    fragment.append(row);
  }
  body.replaceChildren(fragment);
  updateSearchStatus();
  const anchor = visibleDate && body.querySelector(`[data-date="${visibleDate}"]`);
  scroll.scrollTop = anchor ? anchor.parentElement.offsetTop + rowOffset : previousScroll;
  initializeCalendarScroll();
  placeMonthLabels();
  updateVisibleMonth();
}

async function load() {
  $('#load-state').hidden = false;
  $('#load-state').textContent = 'Gathering the dates…';
  try {
    const response = await fetch(new URL('../data/conferences.json', import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
    events = flattenVenues(data);
    eventById.clear();
    events.forEach(event => eventById.set(event.id, event));
    ready = true;
    $('#load-state').hidden = true;
    render();
    renderVenues();
    setView();
  } catch (error) {
    console.error('Could not load conference data:', error);
    body.replaceChildren();
    $('#venue-list').textContent = 'Could not load venues. Return to Calendar to retry.';
    $('#event-count').textContent = 'Calendar unavailable';
    $('#load-state').textContent = 'We couldn’t load the conference data. Check the JSON file and try again.';
    const retry = element('button', '', 'Try again');
    retry.type = 'button';
    retry.addEventListener('click', load);
    $('#load-state').append(retry);
  }
}

function renderMonthPicker() {
  months.length = 0;
  const options = [];
  for (let cursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1, 12);
      cursor <= range.end; cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1, 12)) {
    const option = element('option', '', monthFormat.format(cursor));
    option.value = String(months.length);
    months.push({ key: dayKey(cursor).slice(0, 7), date: cursor });
    options.push(option);
  }
  monthSelect.replaceChildren(...options);
}
renderMonthPicker();
$('#timezone-label').textContent = `Times in ${Intl.DateTimeFormat().resolvedOptions().timeZone || 'your local timezone'}`;
const compactFooter = matchMedia('(max-width: 600px)');
function updateFooterLabels() {
  for (const option of weekStartSelect.options) {
    const day = option.value === 'sunday' ? 'Sunday' : 'Monday';
    option.textContent = compactFooter.matches ? `First: ${day}` : `Week starts on ${day}`;
  }
}
updateFooterLabels();
compactFooter.addEventListener('change', updateFooterLabels);
const icalDialog = $('#ical-dialog');
const icalUrl = new URL('../conferences.ical', import.meta.url).href;
$('#ical-link').href = icalUrl;
$('#ical-link').textContent = icalUrl;
$('#subscribe-ical').addEventListener('click', () => {
  closeDetails();
  $('#ical-copy-status').textContent = '';
  icalDialog.showModal();
});
$('#copy-ical').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(icalUrl);
    $('#ical-copy-status').textContent = 'Link copied.';
  } catch {
    $('#ical-copy-status').textContent = 'Could not copy the link. Select and copy the URL above.';
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents($('#ical-link'));
    selection.removeAllRanges();
    selection.addRange(range);
  }
});
renderWeekdays();
weekStartSelect.value = preferences.weekStartsOn;
weekStartSelect.addEventListener('change', () => {
  savePreferences({ ...preferences, weekStartsOn: weekStartSelect.value, updatedAt: new Date().toISOString() });
  if (ready) { render(); renderVenues(); }
});
$('#search').addEventListener('input', () => {
  lastSearchResultId = null;
  body.querySelectorAll('.deadline-reveal').forEach(button => button.classList.remove('deadline-reveal'));
  if (ready) updateSearchStatus();
});
$('#search').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); nextSearchResult(); }
});
for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
  scroll.addEventListener(name, () => { lastSearchResultId = null; }, { passive: true });
}
$('#today').addEventListener('click', () => {
  lastSearchResultId = null;
  closeDetails();
  const day = body.querySelector(`[data-date="${dayKey(today)}"]`);
  scroll.scrollTo({ top: day?.parentElement.offsetTop || 0, behavior: reducedMotion ? 'instant' : 'smooth' });
});
monthSelect.addEventListener('change', () => goToMonth(Number(monthSelect.value)));
$('#previous-month').addEventListener('click', () => goToMonth(currentMonth - 1));
$('#next-month').addEventListener('click', () => goToMonth(currentMonth + 1));
body.addEventListener('pointerover', event => {
  const button = event.target.closest('.event');
  if (button && event.pointerType !== 'touch' && !pinned) showDetails(button, eventById.get(button.dataset.event));
});
body.addEventListener('pointerout', event => {
  const button = event.target.closest('.event');
  if (button && !button.contains(event.relatedTarget) && !details.contains(event.relatedTarget)) scheduleClose();
});
body.addEventListener('focusin', event => {
  const button = event.target.closest('.event');
  if (button && !pinned && !restoringFocus) showDetails(button, eventById.get(button.dataset.event));
});
body.addEventListener('click', event => {
  const button = event.target.closest('.event');
  if (!button) return;
  const wasPinned = activeButton === button && pinned;
  if (wasPinned) { closeDetails(); return; }
  showDetails(button, eventById.get(button.dataset.event), true);
});
body.addEventListener('keydown', event => {
  if (event.key === 'ArrowDown' && event.target.matches('.event')) {
    event.preventDefault();
    showDetails(event.target, eventById.get(event.target.dataset.event), true);
    details.querySelector('.deadline-item.selected').focus({ preventScroll: true });
  }
});
details.addEventListener('pointerenter', () => clearTimeout(closeTimer));
details.addEventListener('pointerleave', scheduleClose);
details.addEventListener('focusin', () => { clearTimeout(closeTimer); if (!details.classList.contains('compact-tooltip')) pinned = true; });
function expandPreview() {
  if (details.classList.contains('compact-tooltip') && activeButton && !details.hidden) {
    showDetails(activeButton, eventById.get(activeButton.dataset.event), true);
    details.querySelector('.deadline-item.selected').focus({ preventScroll: true });
  }
}
details.addEventListener('click', expandPreview);
details.addEventListener('keydown', event => {
  if (event.target === details && details.classList.contains('compact-tooltip') && ['Enter', ' '].includes(event.key)) {
    event.preventDefault();
    expandPreview();
  }
});
document.addEventListener('focusin', event => { if (activeButton && !details.contains(event.target) && event.target !== activeButton) closeDetails(); });
document.addEventListener('pointerdown', event => { if (!details.contains(event.target) && !event.target.closest('.event')) closeDetails(); });
document.addEventListener('keydown', event => {
  if (icalDialog.open) return;
  if (event.key === 'Escape') {
    if (!details.hidden) {
      closeDetails(true);
    } else if (document.activeElement === $('#search')) {
      $('#search').value = '';
      lastSearchResultId = null;
      if (ready) updateSearchStatus();
    }
  }
  if (event.key === '/' && !event.ctrlKey && !event.metaKey &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    $('#search').focus();
  }
});
let scrollFrame;
scroll.addEventListener('scroll', () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    updateVisibleMonth();
    positionDetails();
    scrollFrame = undefined;
  });
}, { passive: true });
const calendarResizeObserver = new ResizeObserver(() => {
  initializeCalendarScroll();
  placeMonthLabels();
  updateVisibleMonth();
  positionDetails();
});
calendarResizeObserver.observe(body);
calendarResizeObserver.observe(scroll);
window.addEventListener('resize', positionDetails);
$('#venue-search').addEventListener('input', renderVenues);
window.addEventListener('hashchange', setView);
window.addEventListener('storage', event => {
  if (event.key !== PREFERENCES_KEY && event.key !== null) return;
  try { preferences = event.newValue ? parsePreferences(event.newValue) : emptyPreferences(); } catch { return; }
  weekStartSelect.value = preferences.weekStartsOn;
  if (ready) { render(); renderVenues(); }
});
load();
