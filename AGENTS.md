# Updating conference deadlines

Maintain deadline data in `data/conferences.json`. For site development, architecture, UI behavior, preferences, and implementation checks, read [DEVELOPMENT.md](DEVELOPMENT.md).

## Sources and dates

Use official conference sources when adding or changing dates. Retain source URLs in edition `sources` and the date checked in `verifiedOn`. Check the visible official call before promoting a forecast to confirmed; unfinished page metadata is not an announcement.

Use the edition's `internal-notes` for maintenance context, including how an estimate was derived, which historical dates were excluded, and what to recheck on an official site. Record discrepancies such as stale deadline tables, inconsistent dates, or differences between the visible call and its metadata. The website does not display `internal-notes`, but the field is accessible in the public JSON. Use `notes` for information readers need, such as a tentative date or an additional review-stage deadline.

Never copy deadlines into another year as confirmed or substitute an aggregator's prediction for a confirmed submission. Omit unknown values; an edition can have empty `deadlines`. An AoE designation with only a date means 23:59 AoE; encode it as `YYYY-MM-DDT23:59:00-12:00`. Preserve explicitly announced clock times, using the UTC−12 offset for AoE. Otherwise, do not infer a precise time from a date-only announcement.

Keep at least two years of actual submission history for every venue, including each round or journal issue. Retain final extended submission dates when officially announced. Multiple submission rounds are separate editions. Use `registration` for paper or abstract registration, `early-reject` for preliminary rejection notifications, `rebuttal` for the end of the rebuttal period, and `notification` for the final decision. Additional review-stage dates can go in `notes`.

Preserve stable venue and edition IDs because preferences reference them. Use commonly used venue names in `name`; `shortName` may be a shorter abbreviation. Store the full official title in `officialName`, which is metadata and is not displayed on the site or included in iCalendar exports. See [README.md](README.md#json-format) for the full JSON format. Do not restore mock data or sample disclaimers.

## Estimating future deadlines

Estimates are manually reviewed planning anchors within a likely seasonal window, not announced deadlines or promises that a deadline cannot be earlier.

- Put estimates only in `submission-projected`, with historical source URLs in `sources` and a brief explanation in the edition's `internal-notes`.
- Compare month/day in the submission year, independently of the conference edition year. Match rounds and journal issues, and do not combine incompatible review-cycle formats. Never use projections as input history for later estimates.
- Start with the median month/day of comparable confirmed submissions, using several recent editions when available. Do not copy the latest date forward 52 weeks or extrapolate year-to-year movement.
- A lone move does not establish a new schedule. Favor a recent cluster over older dates only when multiple comparable submissions support it; consider conference timing and changes affecting an entire journal volume.
- If a strict majority of comparable dates share a weekday, use the occurrence of that weekday nearest the median (earlier if equally near). Otherwise retain the median calendar date, moving a weekend estimate back to Friday. These adjustments choose a readable anchor; they do not establish an announced weekday rule.
- Do not anticipate an unannounced deadline extension or invent estimated times. Preserve explicitly requested external forecasts and their supplied times only when the exception and source are documented in the edition's `internal-notes` and `sources`.
- Replace projections with confirmed submissions when official dates appear. Update the sources and verification date, and remove superseded estimation notes from `internal-notes`.

## Validating updates

Run `python3 scripts/validate_conferences.py` after editing the JSON, then `git diff --check`. Run `python3 -m unittest discover -s scripts -p 'test_*.py'` if changing the validator.
