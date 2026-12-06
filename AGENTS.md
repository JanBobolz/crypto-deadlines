# Project notes for agents

## Development

This is a static HTML/CSS/JavaScript site that retrieves `data/conferences.json` directly. Keep it buildless: no npm setup, package dependencies, application server, or generated data required to run it.

For local testing, serve the repository directory:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000. Use HTTP rather than opening `index.html` through `file://`.

- `index.html`: header and Calendar/Venues views.
- `assets/app.js`: rendering, navigation, search, shared conference cards, and interactions.
- `assets/calendar.js`: shared deadline labels/emoji/visibility metadata, ISO date parsing, locale week starts, calendar range, event normalization, and card history/edition selection.
- `assets/preferences.js`: preference parsing, serialization, and star/hide updates.
- `assets/styles.css`: responsive layout and light/dark styling.

Static resources live under `assets/` and `data/`; keep URLs relative so deployment under `/crypto-deadlines/` works. JavaScript imports are relative to the importing module, and the JSON fetch resolves from `import.meta.url`. Manifest icon URLs are relative to the manifest in `assets/`.

Keep the README limited to the general goal and conference JSON format. Put implementation and maintenance notes here.

## Data maintenance

Use official conference sources when adding or changing dates. Retain source URLs and verification dates in the edition metadata. Never infer a precise time from a date-only announcement, copy deadlines into another year as confirmed, or substitute an aggregator's prediction for a confirmed submission. Unknown values stay omitted; an edition can have empty deadlines.

Keep at least two years of actual submission history for every venue, including each round or journal issue. Future guesstimates belong only in `submission-projected`, with historical source URLs. Keep estimation explanations in this file, not in the JSON or edition `notes`. The current history-based estimates shift the latest corresponding round forward 52 weeks, preserving its weekday and recent seasonal schedule; this is a planning estimate, not a trend extrapolation. Omit estimated times. Preserve the separately sourced CCS 2027 projections requested from sec-deadlines. Replace projections when official dates appear; never use projections as input history for later estimates.

The current projection bases are Crypto 2024–2026 for Crypto 2027; ACNS 2025–2027, matched by round, for ACNS 2028; EuroS&P 2025–2027 for EuroS&P 2028; CiC 2025–2026, matched by issue, for CiC 2027; and S&P 2025–2027, matched by round, for S&P 2028. The earlier years establish the recurring seasonal pattern; shift the latest confirmed submission in each series by 52 weeks rather than extrapolating year-to-year drift. Conference edition years can differ from their submission years.

The added projection bases are Eurocrypt 2025–2027 for Eurocrypt 2028; Asiacrypt 2025–2026 for Asiacrypt 2027; PKC 2025–2027 for PKC 2028; Financial Crypto 2025–2027 for Financial Crypto 2028; and TCC 2025–2026 for TCC 2027. As of December 6, 2026, no future submission deadline was announced for these venues. Their projections shift the latest confirmed submission forward 52 weeks: September 17, 2026 → September 16, 2027 for Eurocrypt; May 21, 2026 → May 20, 2027 for Asiacrypt; August 16, 2026 → August 15, 2027 for PKC; September 24, 2026 → September 23, 2027 for Financial Crypto; and May 19, 2026 → May 18, 2027 for TCC. Eurocrypt and PKC moved earlier in their latest editions, so these estimates follow the latest schedule rather than their older autumn dates. Financial Crypto history uses the final extended deadlines, including October 11, 2024 for FC 2025 after its announced Satoshi grace period, September 20, 2025 for FC 2026, and September 24, 2026 for FC 2027. Eurocrypt 2025 specifies AoE without a clock time; PKC 2026 and TCC 2026 also have date-only submission announcements, so those entries retain dates without inferred times.

Multiple submission rounds are separate editions. The notification field represents the final decision; early-rejection or first-round rejection notifications use `early-reject`. Additional review-stage dates can be recorded in notes. Venue `description` is an optional descriptive string. Search venue names, short names, and the optional `alternativeName` string, not descriptions or edition labels. AoE dates explicitly designated as end-of-day are encoded with the UTC−12 offset in the timestamp. Use commonly used venue names, not expanded official titles; shortName may be a shorter abbreviation (e.g. AC for Asiacrypt). Preserve stable venue/edition IDs because preferences reference them. Do not restore mock data or sample disclaimers.

## Behavior to preserve

- The calendar spans the start of the same month last year through the same date next year. Clamp February 29 to February 28 when necessary. Start the view at the current month.
- Date-only deadlines preserve their calendar date without inventing a time. Timed deadlines use the visitor's time zone. Unknown dates and times produce no placeholder messages.
- Week rows follow the browser locale's Monday/Sunday convention. All seven columns fit the viewport. The month rail appears only at widths of at least 1200px.
- The month picker follows the month occupying the largest visible date-cell area, excluding the sticky header and padding; ties favor the center month. Recalculate on scroll and resize.
- Hover/focus shows only the venue name and deadline type. Clicking a card or compact tooltip opens the shared conference card with editions ordered by ascending submission deadline (actual or projected), unknown submission dates last. Hide an edition when all its known deadlines have passed, except that a calendar click must always include the selected edition and scroll its highlighted deadline into view (with the edition heading when they fit); retain editions with no known deadlines. Date-only deadlines pass only after their local calendar day ends. Keep venue controls above edition controls, and highlight the selected deadline.
- Arrange venue cards in independent stacks without gaps caused by taller neighboring cards. Grid row spans are measured by `layoutVenueCards` and refreshed by a card ResizeObserver; preserve source/tab order and remeasure on view changes.
- Cards display `name` as the heading, optional `alternativeName` in smaller text beside it, and optional `description` beneath it, without displaying `shortName`. Calendar cells use `name` by default, including tablet and narrow desktop layouts; switch to `shortName` only at phone viewport widths of at most 480px. Compact event metadata has its own wider breakpoint and must not trigger abbreviated venue names.
- Use the same card renderer and styling in Venues and calendar details. Conference names in details link to the corresponding Venues card. Venue/edition websites are independent globe links beside their names.
- Deadline links scroll to and briefly outline the destination. Respect reduced motion. Each venue card has one compact Deadline history list containing at most the ten most recent passed actual submissions, newest first, including submissions from editions hidden as completed. Exclude future submissions and projected dates; omit empty history.
- Registration (📝) is visible without enabling edition calendar details and uses neutral styling.
- In calendar search, typing never filters or removes calendar entries. Enter jumps to the first matching displayed entry in the displayed month or later, wraps when needed, and cycles through subsequent results on further Enter presses without clearing the search term or moving input focus. The Venues search still filters its card list. Manual calendar navigation resets the search cursor.
- Submission cards use pastel orange; estimates are transparent with dashed outlines and ❓. Early rejections (🙅), rebuttals (🛡️), notifications (🏁), and camera-ready deadlines (📷) share neutral styling. Keep these emoji visible in compact calendar layouts.
- Venue star controls are icon-only hollow/filled stars directly before venue names, with accessible labels and `aria-pressed`. Editions with known early-reject, rebuttal, notification, or camera-ready dates have a native checkbox labeled Show all dates in calendar below their deadline list, with an edition-specific accessible label. Keep the caption stable when toggled. Use the same control in Venues and calendar details; omit it when none of these dates are known.
- Starred venues use bold text and stronger borders, without a calendar star glyph. Hidden venues stay accessible in Venues with a Show control. Starring and hiding a venue are mutually exclusive; edition calendar-detail preferences remain independent and retain the existing `editionStars` storage format for compatibility.
- Early-reject, rebuttal, notification, and camera-ready events normally appear only for editions with calendar details enabled. Explicit deadline navigation temporarily reveals all known deadlines for that edition without changing its preference; navigating to a hidden venue's deadline restores that venue's visibility. Turning calendar details off also clears temporary reveals of that edition's secondary dates.
- Dark mode uses CSS `prefers-color-scheme` and updates live. Keep the header and calendar free of introductory banners and deadline-type filter rows. The GitHub link belongs beside the time zone note below the calendar.

## Preferences

Store preferences in localStorage under `crypto-deadlines.preferences`:

```json
{
  "schemaVersion": 1,
  "updatedAt": "2026-12-06T12:00:00.000Z",
  "venueStars": ["crypto"],
  "hiddenVenues": [],
  "editionStars": [{ "venueId": "ccs", "editionId": "2026-round-1" }]
}
```

Arrays are deduplicated and sorted. Missing `hiddenVenues` in older version 1 data means none are hidden; hidden status wins over a conflicting venue star. `updatedAt` is UTC or null for empty preferences. Keep the document JSON-serializable for possible future server storage, while retaining local operation. Synchronize changes across tabs and degrade to session memory with a notice if storage fails.

## Verification

Run `python3 scripts/validate_conferences.py` before submitting data changes. It uses only Python's standard library and checks JSON syntax (including duplicate keys), required/allowed fields, ID uniqueness, ISO dates/times, URLs, and confirmed/projected submission conflicts. Unknown dates remain omitted, and empty deadline objects are valid. Keep its deadline types and accepted timestamp syntax aligned with `assets/calendar.js` when extending the format.

`.github/workflows/validate-conferences.yml` runs the validator and its regression checks on all pull requests and pushes, plus manual dispatches. Keep the `Validate conference JSON` job name stable so it can be required by a GitHub branch ruleset. Run validator tests locally with `python3 -m unittest discover -s scripts -p 'test_*.py'`.

Validate edited JSON and run `git diff --check`. For behavioral changes, check the relevant interactions in a browser. Pay particular attention to partial weeks/month boundaries, leap years, time zones, preference persistence, narrow layouts, keyboard focus, and live color-preference changes when affected. Documentation-only changes do not need browser checks.
