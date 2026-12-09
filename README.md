# Crypto Deadlines

A calendar of conference submission deadlines and related dates, helping researchers plan submissions, rebuttals, and final versions across venues and editions.

## JSON format

Conference data lives in [`data/conferences.json`](data/conferences.json), organized as **venues → editions → deadlines**. Each submission round is a separate edition, even when several rounds belong to the same conference year.

```json
{
  "schemaVersion": 1,
  "venues": [
    {
      "id": "crypto",
      "shortName": "Crypto",
      "name": "Crypto",
      "officialName": "International Cryptology Conference",
      "url": "https://crypto.iacr.org/",
      "editions": [
        {
          "id": "2026",
          "label": "2026 edition",
          "url": "https://crypto.iacr.org/2026/",
          "deadlines": {
            "submission": "2026-02-12T23:59:00-08:00",
            "early-reject": "2026-04-07",
            "rebuttal": "2026-04-13",
            "notification": "2026-05-04",
            "camera-ready": "2026-06-08"
          }
        }
      ]
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `schemaVersion` | Required; currently `1`. |
| Venue `id`, `shortName`, `name` | Required stable identifier, compact label, and commonly used venue name. Venue IDs must be unique. |
| Venue `officialName` | Optional nonempty full official title, stored as metadata and not displayed on the site or included in iCalendar exports. |
| Venue `editions` | Required list of editions or submission rounds. |
| Edition `id`, `label` | Required stable identifier, unique within its venue, and readable name. |
| Edition `deadlines` | Required object containing known deadline dates; may be empty. |
| Venue or edition `url` | Optional website for that venue or edition, independently. |
| Venue `alternativeName` | Optional alternative name or nickname, e.g. `"Oakland"` for S&P. |
| Venue `description` | Optional short description of the venue. |
| Edition `location`, `notes` | Optional descriptive strings displayed on the website. |
| Edition `internal-notes` | Optional maintenance text available in the JSON and omitted from the website interface. |
| Edition `sources`, `verifiedOn` | Optional source URL array and verification date (`YYYY-MM-DD`). |

Use `name` for what people commonly call the venue, rather than its long official title. It is often the same as `shortName`; `shortName` can be shorter, for example `"shortName": "AC"` and `"name": "Asiacrypt"`.

Supported deadline keys are `registration`, `submission`, `submission-projected`, `early-reject`, `rebuttal`, `notification`, and `camera-ready`. Use `registration` for a paper or abstract registration cutoff. Use `submission-projected` for an estimated submission date; replace it with `submission` once confirmed. Use `early-reject` for an early-rejection notification date. Use the end of a rebuttal period for `rebuttal`, and the final decision date for `notification`.

Dates use **ISO 8601**:

- `2026-04-13`: known date, unknown time.
- `2026-02-12T23:59:00-08:00`: known date and time with a UTC offset. `Z` is also accepted; seconds are optional.
- Anywhere on Earth deadlines use the offset `-12:00`.

Omit unknown deadlines rather than using `null`, empty strings, or `TBA`. Keep date-only values when the source gives no time; do not assume midnight or an end-of-day cutoff.
