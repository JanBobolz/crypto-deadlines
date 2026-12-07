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

Static resources live under `assets/` and `data/`; keep URLs relative so deployment at a subdomain root or under `/crypto-deadlines/` works. JavaScript imports are relative to the importing module, and the JSON fetch resolves from `import.meta.url`. Manifest icon URLs are relative to the manifest in `assets/`; keep its `start_url` and `scope` set to `../` so they resolve to the site root rather than the assets directory in either deployment.

Keep the README limited to the general goal and conference JSON format. Put implementation and maintenance notes here.

## Data maintenance

Use official conference sources when adding or changing dates. Retain source URLs and verification dates in the edition metadata. Never infer a precise time from a date-only announcement, copy deadlines into another year as confirmed, or substitute an aggregator's prediction for a confirmed submission. Unknown values stay omitted; an edition can have empty deadlines.

Keep at least two years of actual submission history for every venue, including each round or journal issue. Future guesstimates belong only in `submission-projected`, with historical source URLs. Keep estimation explanations in this file, not in the JSON or edition `notes`. Omit estimated times. Preserve the separately sourced CCS 2027 projections requested from sec-deadlines, including their supplied times, as an explicit exception. Replace projections when official dates appear; never use projections as input history for later estimates.

### Estimation policy

Estimates are manually reviewed planning anchors within a likely seasonal window, not announced deadlines or promises that a deadline cannot be earlier. Do not copy the latest date forward 52 weeks: that gives a single unusual edition too much influence and causes artificial calendar drift. Compare month/day in the submission year, independently of the conference edition year. Match rounds and journal issues, and do not combine incompatible review-cycle formats.

Start with the median month/day of comparable confirmed submissions, using several recent editions when available. A lone move does not establish a new schedule. Favor a recent cluster over older dates only when multiple comparable submissions support it; consider conference timing and changes affecting an entire journal volume. If a strict majority of the comparable dates share a weekday, use the occurrence of that weekday nearest the median (earlier if equally near). Otherwise retain the median calendar date, moving a weekend estimate back to Friday. These weekday adjustments choose a readable planning anchor; they are not evidence of an announced weekday rule. Do not extrapolate year-to-year movement or anticipate an unannounced deadline extension.

The December 6, 2026 review added official history to distinguish seasonal patterns from exceptions. The following table records every locally derived forecast, including dates that remain unchanged after review. Evidence is retained in each historical edition and in the forecast's `sources`.

| Forecast edition | Evidence and interpretation | Planning estimate |
| --- | --- | --- |
| Crypto 2027 | Crypto 2022–2026 submissions were February 16, 16, 13, 13, and 12 in their respective years. The median is February 13; three of five were Thursdays. The nearest Thursday in 2027 is February 11. This estimate stays unchanged because of the multi-year mid-February pattern, not because it is 52 weeks after the latest deadline. | 2027-02-11 |
| Eurocrypt 2028 | Eurocrypt 2022–2027 submissions were October 1, October 6, October 6, October 2, October 2, and September 17, in 2021–2026. Five of six support early October; the lone September deadline is insufficient evidence of a permanent move. The median is October 2, with no strict weekday majority. October 2, 2027 is a Saturday, so use Friday October 1. Treat late September through early October as the likely window; do not make the September exception earlier still. | 2027-10-01 |
| Asiacrypt 2027 | Asiacrypt 2022–2026 submissions fell on May 27, 26, 26, 16, and 21. Four of five fall in May 21–27, with one earlier exception. The median is May 26; three of five were Fridays. The nearest Friday in 2027 is May 28. This represents the late-May cluster, not a drift inferred from the latest two dates. | 2027-05-28 |
| S&P 2028, Round 1 | The corresponding 2025–2027 editions had June 6, 2024; June 5, 2025; and June 11, 2026 deadlines, all Thursdays. Anchor near the median June 6, giving Thursday June 3, 2027. One second-Thursday edition does not establish a permanent one-week delay. Do not include S&P 2024, which had three cycles instead of two. | 2027-06-03 |
| S&P 2028, Round 2 | The corresponding 2025–2027 editions had November 14, 2024; November 13, 2025; and November 17, 2026 deadlines. The median is November 14; two of three were Thursdays. The nearest Thursday in 2027 is November 11. The latest Tuesday alone does not establish a new weekday. | 2027-11-11 |
| EuroS&P 2028 | The 2024–2027 editions submitted on November 2, 2023; October 24, 2024; November 20, 2025; and December 2, 2026. The last two both fall later than the older late-October/early-November window. Use their midpoint, November 26, as a late-November anchor, with early December also plausible. Two later editions justify more recency weight, but not extrapolating another delay beyond December. | 2027-11-26 |
| Financial Crypto 2028 | Conference timing separates the history: the February/March FC 2024, 2026, and 2027 editions had final submissions on September 20, 2023; September 20, 2025; and September 24, 2026. The April/May FC 2023 and 2025 editions instead submitted on October 19, 2022 and October 11, 2024. Favor the recent early-spring conference pattern and its September 20 median. Revisit October if the conference returns to April/May; the 2028 conference dates are not announced. Final historical dates include extensions, but no particular future extension is assumed. | 2027-09-20 |
| ACNS 2028, Round 1 | Corresponding submissions were September 9, 2024; September 26, 2025; and September 24, 2026. Two consecutive editions support the late-September cluster, so use their September 25 midpoint rather than the older early-September schedule. September 25, 2027 is Saturday; move back to Friday. | 2027-09-24 |
| ACNS 2028, Round 2 | Corresponding submissions were January 13, 2025; January 23, 2026; and January 21, 2027. The latest two support the later-January cluster. Their January 22 midpoint falls on Saturday in 2028; use the preceding Friday. | 2028-01-21 |
| PKC 2028 | PKC 2023–2027 submissions were November 1, 2022; October 15, 2023; October 16, 2024; October 24, 2025; and August 16, 2026. Three October deadlines plus one early-November date support an autumn center. The lone August deadline also coincided with moving the conference to March 2027, versus April/May for the other four editions. With no announced 2028 conference date, do not assume that early schedule persists. The full-series median is October 16; move the 2027 Saturday back to Friday October 15. Confidence is low: August remains possible if the March conference timing repeats. | 2027-10-15 |
| TCC 2027 | TCC 2022–2026 submitted on May 24, June 1, May 20, May 27, and May 19. The median is May 24; three of five were Tuesdays. Use the nearest Tuesday, May 25, 2027. The alternating earlier/later dates support a late-May window rather than further movement earlier than May 19. | 2027-05-25 |
| CiC 2027, Issues 1–4 | Every corresponding issue moved roughly three to four weeks later from 2025 to 2026, indicating a volume-wide schedule change rather than one exceptional deadline. Retain the 2026 seasonal slots and Monday cadence: first Monday of February and May, last Monday of July and October. These are working anchors inferred from the current volume, not established annual rules. They give the same four dates as before, now justified by the issue schedule rather than by a 52-week shift. Do not average the older and newer volume schedules together. | 2027-02-01; 2027-05-03; 2027-07-26; 2027-10-25 |

CCS 2027 remains the separately requested sec-deadlines forecast: January 15 and April 19, 2027. Its official call still lists important dates as TBD; these entries remain projected, not confirmed. This is the exception to the locally derived method above.

Check the visible official call before promoting any forecast to confirmed. For example, the Crypto 2027 call still says dates will be announced, even though its unfinished page metadata contains dates; those template values must not be treated as an announcement. Eurocrypt 2024's historical October 6, 2023 date is retained from its official metadata because the current pages removed past submission dates. Eurocrypt 2025 specifies AoE without a clock time; PKC 2023/2026 and TCC 2026 also have date-only submission announcements, so those entries retain dates without inferred times. Financial Crypto history uses final extended deadlines, including the resolved Satoshi grace periods for FC 2024 and FC 2025.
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
- Deadline links scroll to and briefly outline the destination. Respect reduced motion. Each venue card has one compact Deadline history list containing at most the ten most recent passed actual submissions, newest first, including submissions from editions hidden as completed. Exclude future submissions and projected dates; omit empty history. History dates outside the calendar range remain non-clickable but use the standard text color and full opacity, rather than a greyed-out disabled style.
- Registration (📝) is visible without enabling edition calendar details and uses neutral styling.
- In calendar search, typing never filters or removes calendar entries. Enter jumps to the first matching displayed entry in the displayed month or later, wraps when needed, and cycles through subsequent results on further Enter presses without clearing the search term or moving input focus. The Venues search still filters its card list. Manual calendar navigation resets the search cursor.
- Submission cards use pastel orange; estimates are transparent with dashed outlines and ❓. Early rejections (🙅), rebuttals (🛡️), notifications (🏁), and camera-ready deadlines (📷) share neutral styling. Keep these emoji visible in compact calendar layouts.
- Venue star controls are icon-only hollow/filled stars directly before venue names, with accessible labels and `aria-pressed`. Editions with known early-reject, rebuttal, notification, or camera-ready dates have a native checkbox labeled Show all dates in calendar below their deadline list, with an edition-specific accessible label. Keep the caption stable when toggled. Use the same control in Venues and calendar details; omit it when none of these dates are known.
- Starred venues use bold text and stronger borders. Their calendar cards have a wider left border containing three tiny vertically stacked stars, marked decorative with `aria-hidden`; preserve deadline emoji and readable contrast in light/dark mode and compact layouts. Hidden venues stay accessible in Venues with a Show control. Starring and hiding a venue are mutually exclusive; edition calendar-detail preferences remain independent and retain the existing `editionStars` storage format for compatibility.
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
