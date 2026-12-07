#!/usr/bin/env python3
"""Pull conference data and export submission and registration deadlines to iCalendar."""

from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import subprocess
import sys
from uuid import NAMESPACE_URL, uuid5

from scripts.validate_conferences import load_data, validate


ROOT = Path(__file__).resolve().parent
EVENT_TYPES = {
    'submission': ('📤', 'submission'),
    'submission-projected': ('❓', 'submission'),
    'registration': ('🙋', 'registration'),
}
DEADLINE_LABELS = {
    'registration': 'Registration',
    'submission': 'Submission',
    'submission-projected': 'Submission (estimated)',
    'early-reject': 'Early reject',
    'rebuttal': 'Rebuttal',
    'notification': 'Notification',
    'camera-ready': 'Camera ready',
}


def escape_text(value):
    """Escape an iCalendar TEXT value (RFC 5545)."""
    return (value.replace('\\', '\\\\').replace('\r\n', '\n').replace('\r', '\n')
            .replace('\n', '\\n').replace(';', '\\;').replace(',', '\\,'))


def fold_line(line):
    """Fold at 75 UTF-8 octets without splitting a Unicode character."""
    parts = []
    current = ''
    size = 0
    for character in line:
        length = len(character.encode('utf-8'))
        if size + length > 75:
            parts.append(current)
            current, size = ' ', 1
        current += character
        size += length
    parts.append(current)
    return '\r\n'.join(parts)


def event_description(venue, edition, kind):
    lines = [f'{venue["name"]} — {edition["label"]}']
    if edition.get('url'):
        lines.append(edition['url'])
    others = [f'{DEADLINE_LABELS[key]}: {value}'
              for key, value in edition['deadlines'].items() if key != kind]
    if others:
        lines.extend(['', 'Other deadlines:', *others])
    return '\n'.join(lines)


def build_calendar(data):
    validate(data)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Crypto Deadlines//Conference deadlines//EN',
        'CALSCALE:GREGORIAN',
        'X-WR-CALNAME:Conference deadlines',
    ]
    for venue in data['venues']:
        for edition in venue['editions']:
            for kind, value in edition['deadlines'].items():
                if kind not in EVENT_TYPES:
                    continue
                emoji, suffix = EVENT_TYPES[kind]
                # Keep the UID when a projected submission becomes confirmed.
                identity = repr((venue['id'], edition['id'], suffix))
                uid = uuid5(NAMESPACE_URL, identity)
                summary = f'{emoji} {venue["name"]} {suffix}'
                if kind == 'submission-projected':
                    summary += ' (est.)'
                lines.extend([
                    'BEGIN:VEVENT',
                    f'UID:{uid}@crypto-deadlines',
                    f'DTSTAMP:{stamp}',
                    'SUMMARY:' + escape_text(summary),
                ])
                if 'T' in value:
                    deadline = datetime.fromisoformat(value.replace('Z', '+00:00'))
                    lines.append('DTSTART:' + deadline.astimezone(timezone.utc)
                                 .strftime('%Y%m%dT%H%M%SZ'))
                else:
                    day = date.fromisoformat(value)
                    lines.extend([
                        'DTSTART;VALUE=DATE:' + day.strftime('%Y%m%d'),
                        'DTEND;VALUE=DATE:' + (day + timedelta(days=1)).strftime('%Y%m%d'),
                    ])
                lines.append('DESCRIPTION:' + escape_text(event_description(venue, edition, kind)))
                if edition.get('url'):
                    lines.append('URL:' + edition['url'])
                if kind == 'submission-projected':
                    lines.append('STATUS:TENTATIVE')
                lines.extend(['TRANSP:TRANSPARENT', 'END:VEVENT'])
    lines.append('END:VCALENDAR')
    return ('\r\n'.join(fold_line(line) for line in lines) + '\r\n').encode('utf-8')


def main():
    try:
        subprocess.run(['git', 'pull', '--ff-only'], cwd=ROOT, check=True)
        calendar = build_calendar(load_data(ROOT / 'data/conferences.json'))
        destination = ROOT / 'conferences.ical'
        destination.write_bytes(calendar)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f'Calendar export failed: {error}', file=sys.stderr)
        return 1
    print(f'Wrote {destination}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
