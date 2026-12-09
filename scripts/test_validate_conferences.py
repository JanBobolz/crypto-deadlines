"""Regression checks for the PR data validator."""

from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from validate_conferences import deadline, load_data, validate


class ConferenceValidationTests(unittest.TestCase):
    def setUp(self):
        self.data = {
            'schemaVersion': 1,
            'venues': [{
                'id': 'crypto', 'name': 'Crypto', 'shortName': 'C',
                'editions': [{'id': '2027', 'label': '2027', 'deadlines': {}}],
            }],
        }
        self.venue = self.data['venues'][0]
        self.edition = self.venue['editions'][0]

    def test_valid_deadline_formats(self):
        for value in ('2024-02-29', '2027-01-20', '2026-02-12T23:59:00-08:00',
                      '2026-01-14T23:59:59-12:00', '2026-01-01T10:20Z',
                      '2026-01-01T10:20:30.123+05:30'):
            with self.subTest(value=value):
                deadline(value, '$.deadline')

    def test_invalid_deadline_formats(self):
        for value in (None, '', 'TBA', '2026-02-29', '2026-13-01',
                      '2026-01-01T23:59', '2026-01-01T24:00Z',
                      '2026-01-01T12:60Z', '2026-01-01T12:00:60Z',
                      '2026-01-01T12:00+24:00'):
            with self.subTest(value=value), self.assertRaises(ValueError):
                deadline(value, '$.deadline')

    def test_optional_metadata_and_unknown_deadlines(self):
        validate(self.data)
        self.venue.update(officialName='International Cryptology Conference',
                          alternativeName='Another name', description='A conference',
                          url='https://example.org/')
        self.edition.update(sources=['https://example.org/cfp'], verifiedOn='2026-12-06')
        self.edition['internal-notes'] = 'Estimate based on the last three editions.'
        self.edition['deadlines']['submission-projected'] = '2027-02-11'
        validate(self.data)

    def test_invalid_fields_report_their_path(self):
        cases = [
            (self.data, 'schemaVersion', True, '$.schemaVersion'),
            (self.venue, 'name', '', '$.venues[0].name'),
            (self.venue, 'officialName', '   ', '$.venues[0].officialName'),
            (self.venue, 'officialName', None, '$.venues[0].officialName'),
            (self.venue, 'officialName', 123, '$.venues[0].officialName'),
            (self.venue, 'topics', [], '$.venues[0]'),
            (self.venue, 'url', 'javascript:alert(1)', '$.venues[0].url'),
            (self.edition, 'sources', 'https://example.org/', '$.venues[0].editions[0].sources'),
            (self.edition, 'verifiedOn', '2026-02-29', '$.venues[0].editions[0].verifiedOn'),
            (self.edition, 'internal-notes', '', '$.venues[0].editions[0].internal-notes'),
            (self.edition, 'deadlines', {'submision': '2027-01-01'}, '$.venues[0].editions[0].deadlines'),
            (self.edition, 'deadlines', {'submission': None}, '$.venues[0].editions[0].deadlines.submission'),
            (self.edition, 'deadlines', {'submission': '2027-01-01', 'submission-projected': '2027-01-02'},
             '$.venues[0].editions[0].deadlines'),
        ]
        for target, key, value, path in cases:
            with self.subTest(key=key, value=value):
                had_key = key in target
                original = target.get(key)
                target[key] = value
                with self.assertRaises(ValueError) as error:
                    validate(self.data)
                self.assertIn(path, str(error.exception))
                if had_key:
                    target[key] = original
                else:
                    del target[key]

    def test_unique_ids_and_required_fields(self):
        self.venue['editions'].append(deepcopy(self.edition))
        with self.assertRaisesRegex(ValueError, 'duplicate ID'):
            validate(self.data)
        self.venue['editions'].pop()
        self.data['venues'].append(deepcopy(self.venue))
        with self.assertRaisesRegex(ValueError, 'duplicate ID'):
            validate(self.data)
        self.data['venues'].pop()
        del self.edition['label']
        with self.assertRaisesRegex(ValueError, 'missing fields: label'):
            validate(self.data)

    def test_strict_json_and_cli_exit_status(self):
        script = Path(__file__).with_name('validate_conferences.py')
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'conferences.json'
            for source in ('{"venues":[],"venues":[]}', '{"schemaVersion":NaN}', '{'):
                path.write_text(source, encoding='utf-8')
                with self.subTest(source=source), self.assertRaises(ValueError):
                    load_data(path)
                result = subprocess.run([sys.executable, str(script), str(path)], capture_output=True, text=True)
                self.assertEqual(result.returncode, 1)
                self.assertIn(str(path), result.stderr)
            path.write_text(json.dumps(self.data), encoding='utf-8')
            result = subprocess.run([sys.executable, str(script), str(path)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == '__main__':
    unittest.main()
