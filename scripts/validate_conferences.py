#!/usr/bin/env python3
"""Validate conference data using only the Python standard library."""

import argparse
from datetime import date
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

DEADLINE_TYPES = {
    'registration', 'submission', 'submission-projected', 'early-reject',
    'rebuttal', 'notification', 'camera-ready',
}
DATE = re.compile(r'\d{4}-\d{2}-\d{2}', re.ASCII)
TIMESTAMP = re.compile(
    r'(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})'
    r'(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})', re.ASCII,
)


def require(condition, path, message):
    if not condition:
        raise ValueError(f'{path}: {message}')


def object_fields(value, required, optional, path):
    require(isinstance(value, dict), path, 'expected an object')
    missing = required - value.keys()
    unknown = value.keys() - required - optional
    require(not missing, path, f'missing fields: {", ".join(sorted(missing))}')
    require(not unknown, path, f'unknown fields: {", ".join(sorted(unknown))}')


def text(value, path):
    require(isinstance(value, str) and bool(value.strip()), path, 'expected a nonempty string')


def url(value, path):
    text(value, path)
    try:
        parsed = urlsplit(value)
        valid = parsed.scheme in {'http', 'https'} and bool(parsed.hostname)
        # Accessing the port also checks malformed port numbers.
        parsed.port
    except ValueError:
        valid = False
    require(valid and not any(c.isspace() for c in value), path, 'expected an HTTP(S) URL')


def iso_date(value, path):
    require(isinstance(value, str) and bool(DATE.fullmatch(value)), path, 'expected YYYY-MM-DD')
    try:
        date.fromisoformat(value)
    except ValueError:
        raise ValueError(f'{path}: invalid calendar date {value!r}') from None


def deadline(value, path):
    text(value, path)
    if DATE.fullmatch(value):
        iso_date(value, path)
        return
    match = TIMESTAMP.fullmatch(value)
    require(match is not None, path, 'expected an ISO date or timestamp with Z/UTC offset')
    day, hours, minutes, seconds, offset = match.groups()
    iso_date(day, path)
    require(int(hours) <= 23 and int(minutes) <= 59 and int(seconds or 0) <= 59,
            path, 'invalid time')
    if offset != 'Z':
        require(int(offset[1:3]) <= 23 and int(offset[4:]) <= 59, path, 'invalid UTC offset')


def unique_id(value, seen, path):
    text(value, path)
    require(value not in seen, path, f'duplicate ID {value!r}')
    seen.add(value)


def validate(data):
    object_fields(data, {'schemaVersion', 'venues'}, set(), '$')
    require(type(data['schemaVersion']) is int and data['schemaVersion'] == 1,
            '$.schemaVersion', 'expected 1')
    require(isinstance(data['venues'], list), '$.venues', 'expected an array')
    venue_ids = set()
    for i, venue in enumerate(data['venues']):
        path = f'$.venues[{i}]'
        object_fields(venue, {'id', 'name', 'shortName', 'editions'},
                      {'officialName', 'alternativeName', 'description', 'url'}, path)
        unique_id(venue['id'], venue_ids, f'{path}.id')
        for field in ('name', 'shortName', 'officialName', 'alternativeName', 'description'):
            if field in venue:
                text(venue[field], f'{path}.{field}')
        if 'url' in venue:
            url(venue['url'], f'{path}.url')
        require(isinstance(venue['editions'], list), f'{path}.editions', 'expected an array')
        edition_ids = set()
        for j, edition in enumerate(venue['editions']):
            edition_path = f'{path}.editions[{j}]'
            object_fields(edition, {'id', 'label', 'deadlines'},
                          {'url', 'location', 'notes', 'internal-notes', 'sources', 'verifiedOn'}, edition_path)
            unique_id(edition['id'], edition_ids, f'{edition_path}.id')
            for field in ('label', 'location', 'notes', 'internal-notes'):
                if field in edition:
                    text(edition[field], f'{edition_path}.{field}')
            if 'url' in edition:
                url(edition['url'], f'{edition_path}.url')
            if 'sources' in edition:
                require(isinstance(edition['sources'], list), f'{edition_path}.sources', 'expected an array')
                for k, source in enumerate(edition['sources']):
                    url(source, f'{edition_path}.sources[{k}]')
            if 'verifiedOn' in edition:
                iso_date(edition['verifiedOn'], f'{edition_path}.verifiedOn')
            deadlines = edition['deadlines']
            object_fields(deadlines, set(), DEADLINE_TYPES, f'{edition_path}.deadlines')
            require(not {'submission', 'submission-projected'} <= deadlines.keys(),
                    f'{edition_path}.deadlines', 'use either submission or submission-projected, not both')
            for kind, value in deadlines.items():
                deadline(value, f'{edition_path}.deadlines.{kind}')


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f'duplicate JSON key {key!r}')
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError(f'{value} is not valid JSON')


def load_data(path):
    return json.loads(path.read_text(encoding='utf-8'), object_pairs_hook=unique_object,
                      parse_constant=reject_constant)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', nargs='?', type=Path,
                        default=Path(__file__).resolve().parents[1] / 'data/conferences.json')
    args = parser.parse_args()
    try:
        data = load_data(args.file)
        validate(data)
    except (OSError, ValueError) as error:
        print(f'{args.file}: {error}', file=sys.stderr)
        return 1
    editions = sum(len(venue['editions']) for venue in data['venues'])
    print(f'Valid conference data: {len(data["venues"])} venues, {editions} editions.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
