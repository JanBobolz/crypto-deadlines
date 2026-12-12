# Development guide

This is a static HTML/CSS/JavaScript site that retrieves `data/conferences.json` directly. Keep it buildless: no npm setup, package dependencies, application server, or generated data required to run it.

For local testing, serve the repository directory:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000. Use HTTP rather than opening `index.html` through `file://`.

- `index.html`: header and Calendar/Venues views.
- `assets/app.js`: rendering, navigation, search, shared conference cards, and interactions.
- `assets/calendar.js`: shared deadline labels/emoji/visibility metadata, ISO date parsing, calendar range, event normalization, and card history/edition selection.
- `assets/preferences.js`: preference parsing, serialization, and star/hide updates.
- `assets/styles.css`: responsive layout and light/dark styling.

Static resources live under `assets/` and `data/`; keep URLs relative so deployment at a subdomain root or under `/crypto-deadlines/` works. JavaScript imports are relative to the importing module, and the JSON fetch resolves from `import.meta.url`. Manifest icon URLs are relative to the manifest in `assets/`; keep its `start_url` and `scope` set to `../` so they resolve to the site root rather than the assets directory in either deployment.

Run `python3 update.py` to export all known submission, projected submission, and registration deadlines from local data to
`conferences.ical` in the project root. The script uses only the Python standard
library and stops if data loading or validation fails. It works from any directory.
The generated calendar is ignored by Git. Date-only deadlines become all-day events;
timed deadlines are converted to UTC. Descriptions link to the edition website when
available and list the edition's other deadlines with their original dates and offsets.
Estimated submission event names end with ` (est.)`.
The calendar footer's Subscribe as iCal button opens a modal with the absolute URL
to this file and a copy button. Generate and serve `conferences.ical` alongside
`index.html` on the deployed site so this subscription URL is available.

Keep the README limited to the general goal and conference JSON format. Put implementation notes in this file and deadline-maintenance guidance in [AGENTS.md](AGENTS.md).

## Behavior to preserve

- The calendar starts three complete weeks before the current week, following the selected week start, and ends on the same date next year. Clamp February 29 to February 28 when necessary. Start the view at the first displayed date in the current month after data loads and the calendar has a visible layout, including on reload. Keep the initial scroll pending while the calendar is hidden or has no height; later view switches and resizes preserve the user's position. Browser scroll restoration is disabled so it cannot overwrite the initial month.
- Date-only deadlines preserve their calendar date without inventing a time. Timed deadlines use the visitor's time zone. Unknown dates and times produce no placeholder messages.
- Weeks start on Monday by default. The calendar footer allows switching the first day to Sunday. All seven columns fit the viewport. The month rail appears only at widths of at least 1200px.
- At every screen width, future dates with visible deadlines show the calendar-day distance from today beside the day number as `(2w 3d)`, omitting zero weeks (for example, `(3d)`). On the first of a month, use day, month, then relative date (for example, `1 Jan (3w 1d)`). Allow the relative label to wrap below the date when needed, but keep the label itself on one line. Omit labels for today, past dates, and dates without visible deadlines.
- At widths up to 600px, keep the footer on one line: hide the update notice, shorten the week picker to First: Monday/Sunday and the subscription button to iCal, and retain the Times in timezone prefix. Truncate unusually long timezone names when needed.
- The month picker follows the month occupying the largest visible date-cell area, excluding the sticky header and padding; ties favor the center month. Recalculate on scroll and resize.
- When the compact layout hides the deadline type on a calendar card, hovering or focusing the card shows a tooltip with the venue name and deadline type. Clicking a card or compact tooltip opens the shared conference card with editions ordered by ascending submission deadline (actual or projected), unknown submission dates last. Hide an edition when all its known deadlines have passed, except that a calendar click must always include the selected edition and scroll its highlighted deadline into view (with the edition heading when they fit); retain editions with no known deadlines. Date-only deadlines pass only after their local calendar day ends. Keep venue controls above edition controls, and highlight the selected deadline.
- Arrange venue cards in independent stacks without gaps caused by taller neighboring cards. Grid row spans are measured by `layoutVenueCards` and refreshed by a card ResizeObserver; preserve source/tab order and remeasure on view changes.
- Cards display `name` as the heading, optional `alternativeName` in smaller text beside it, and optional `description` beneath it, without displaying `shortName`. Calendar cells use `name` by default, including tablet and narrow desktop layouts; switch to `shortName` only at phone viewport widths of at most 480px. Compact event metadata has its own wider breakpoint and must not trigger abbreviated venue names.
- Use the same card renderer and styling in Venues and calendar details. Conference names in details link to the corresponding Venues card. Venue/edition websites are independent globe links beside their names.
- Deadline links scroll to and briefly outline the destination. Respect reduced motion. Each venue card has one compact Deadline history list containing at most the ten most recent passed actual submissions, newest first, including submissions from editions hidden as completed. Exclude future submissions and projected dates; omit empty history. History dates outside the calendar range remain non-clickable but use the standard text color and full opacity, rather than a greyed-out disabled style.
- Registration (🙋) is visible without enabling edition calendar details and uses neutral styling.
- Search venue names, short names, and the optional `alternativeName` string, not descriptions or edition labels. In calendar search, typing never filters or removes calendar entries. Enter jumps to the first matching displayed entry in the displayed month or later, wraps when needed, and cycles through subsequent results on further Enter presses without clearing the search term or moving input focus. The Venues search still filters its card list. Manual calendar navigation resets the search cursor.
- Submission cards use pastel orange; estimates are transparent with dashed outlines and ❓. Passed calendar deadlines use reduced opacity and remain clickable; timed deadlines pass at their announced time, while date-only deadlines stay current through the end of their local day. Early rejections (🙅), rebuttals (🛡️), notifications (🏁), and camera-ready deadlines (📷) share neutral styling. Keep these emoji visible in compact calendar layouts. On phones up to 480px wide, center each deadline emoji above its venue name, including the submission emoji.
- Venue star controls are icon-only hollow/filled stars directly before venue names, with accessible labels and `aria-pressed`. Editions with known early-reject, rebuttal, notification, or camera-ready dates have a native checkbox labeled Show all dates in calendar below their deadline list, with an edition-specific accessible label. Keep the caption stable when toggled. Use the same control in Venues and calendar details; omit it when none of these dates are known.
- Starred venues use bold text and stronger borders. Their calendar cards have a wider left border containing three tiny vertically stacked stars, marked decorative with `aria-hidden`; preserve deadline emoji and readable contrast in light/dark mode and compact layouts. Hidden venues stay accessible in Venues. The Hide/Show control is currently omitted from cards; retain its implementation, styling, and saved hidden-venue preferences for a future UI. Starring and hiding a venue are mutually exclusive; edition calendar-detail preferences remain independent and retain the existing `editionStars` storage format for compatibility.
- Early-reject, rebuttal, notification, and camera-ready events normally appear only for editions with calendar details enabled. Explicit deadline navigation temporarily reveals all known deadlines for that edition without changing its preference; navigating to a hidden venue's deadline restores that venue's visibility. Turning calendar details off also clears temporary reveals of that edition's secondary dates.
- Dark mode uses CSS `prefers-color-scheme` and updates live. Keep the header and calendar free of introductory banners and deadline-type filter rows. The GitHub link belongs beside the time zone note below the calendar.

## Preferences

Store preferences in localStorage under `crypto-deadlines.preferences`:

```json
{
  "schemaVersion": 1,
  "updatedAt": "2026-12-06T12:00:00.000Z",
  "weekStartsOn": "monday",
  "venueStars": ["crypto"],
  "hiddenVenues": [],
  "editionStars": [{ "venueId": "ccs", "editionId": "2026-round-1" }]
}
```

Arrays are deduplicated and sorted. Missing `hiddenVenues` in older version 1 data means none are hidden; hidden status wins over a conflicting venue star. `updatedAt` is UTC or null for empty preferences. Keep the document JSON-serializable for possible future server storage, while retaining local operation. Synchronize changes across tabs and degrade to session memory with a notice if storage fails.

`weekStartsOn` accepts `monday` or `sunday`. Missing or unrecognized values default to `monday`.

## Verification

For data changes, follow the validation steps in [AGENTS.md](AGENTS.md). The validator uses only Python's standard library and checks JSON syntax (including duplicate keys), required/allowed fields, ID uniqueness, ISO dates/times, URLs, and confirmed/projected submission conflicts. Keep its deadline types and accepted timestamp syntax aligned with `assets/calendar.js` when extending the format.

`.github/workflows/validate-conferences.yml` runs the validator and its regression checks on all pull requests and pushes, plus manual dispatches. Keep the `Validate conference JSON` job name stable so it can be required by a GitHub branch ruleset. Run validator tests locally with `python3 -m unittest discover -s scripts -p 'test_*.py'`.

Run `git diff --check`. For behavioral changes, check the relevant interactions in a browser. Pay particular attention to partial weeks/month boundaries, leap years, time zones, preference persistence, narrow layouts, keyboard focus, and live color-preference changes when affected. Documentation-only changes do not need browser checks.
