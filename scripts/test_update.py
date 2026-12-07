"""Regression checks for calendar dates, encoding, identity, and update failures."""

import copy
import subprocess
import unittest
from unittest.mock import patch

import update as exporter


class CalendarTests(unittest.TestCase):
    def setUp(self):
        self.data = {
            'schemaVersion': 1,
            'venues': [{
                'id': 'example', 'name': 'Example', 'shortName': 'Ex',
                'editions': [{
                    'id': '2027', 'label': '2027, round 1',
                    'url': 'https://example.org/2027/',
                    'deadlines': {
                        'registration': '2026-12-31',
                        'submission': '2027-01-03T23:59:00-12:00',
                        'notification': '2027-03-01',
                    },
                    'internal-notes': 'Do not export this maintenance note.',
                }, {
                    'id': '2028', 'label': '2028',
                    'deadlines': {'submission-projected': '2028-02-29'},
                }, {
                    'id': 'unknown', 'label': 'Unknown', 'deadlines': {},
                }],
            }],
        }

    def export(self, data=None):
        raw = exporter.build_calendar(self.data if data is None else data)
        return raw, raw.decode('utf-8').replace('\r\n ', '')

    def test_selected_types_titles_and_date_semantics(self):
        raw, calendar = self.export()
        self.assertEqual(calendar.count('BEGIN:VEVENT'), 3)
        self.assertIn('SUMMARY:🙋 Example registration\r\n', calendar)
        self.assertIn('SUMMARY:📤 Example submission\r\n', calendar)
        self.assertIn('SUMMARY:❓ Example submission (est.)\r\n', calendar)
        self.assertIn('DTSTART:20270104T115900Z\r\n', calendar)
        self.assertIn('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101', calendar)
        self.assertIn('DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301', calendar)
        self.assertEqual(calendar.count('STATUS:TENTATIVE'), 1)
        self.assertTrue(raw.endswith(b'END:VCALENDAR\r\n'))
        self.assertNotIn(b'\n', raw.replace(b'\r\n', b''))

    def test_descriptions_include_website_and_other_deadlines(self):
        _, calendar = self.export()
        registration = calendar.split('BEGIN:VEVENT\r\n')[1].split('END:VEVENT')[0]
        self.assertIn('DESCRIPTION:Example — 2027\\, round 1\\nhttps://example.org/2027/', registration)
        self.assertIn('Other deadlines:\\nSubmission: 2027-01-03T23:59:00-12:00', registration)
        self.assertIn('Notification: 2027-03-01', registration)
        self.assertNotIn('Registration:', registration)
        self.assertIn('URL:https://example.org/2027/\r\n', registration)
        projected = calendar.split('BEGIN:VEVENT\r\n')[3].split('END:VEVENT')[0]
        self.assertNotIn('URL:', projected)
        self.assertNotIn('Other deadlines:', projected)
        self.assertNotIn('Do not export', calendar)

    def test_unicode_line_folding_and_text_escaping(self):
        name = '安全📤,;\\\r\n' * 30
        self.data['venues'][0]['name'] = name
        raw, calendar = self.export()
        for line in raw.split(b'\r\n'):
            self.assertLessEqual(len(line), 75)
            line.decode('utf-8')
        escaped_name = ('安全📤\\,\\;\\\\\\n' * 30)
        self.assertIn(f'SUMMARY:📤 {escaped_name} submission\r\n', calendar)

    def test_uids_are_unique_and_survive_projection_confirmation(self):
        _, calendar = self.export()
        uids = [line for line in calendar.split('\r\n') if line.startswith('UID:')]
        self.assertEqual(len(set(uids)), 3)
        changed = copy.deepcopy(self.data)
        deadlines = changed['venues'][0]['editions'][1]['deadlines']
        deadlines['submission'] = deadlines.pop('submission-projected')
        _, updated = self.export(changed)
        self.assertEqual(uids, [line for line in updated.split('\r\n') if line.startswith('UID:')])

    def test_pull_precedes_loading_and_uses_project_root(self):
        with patch.object(exporter.subprocess, 'run') as pull, \
                patch.object(exporter, 'load_data', return_value=self.data) as load, \
                patch.object(exporter.Path, 'write_bytes') as write, \
                patch('builtins.print'):
            load.side_effect = lambda path: (pull.assert_called_once_with(
                ['git', 'pull', '--ff-only'], cwd=exporter.ROOT, check=True) or self.data)
            self.assertEqual(exporter.main(), 0)
            load.assert_called_once_with(exporter.ROOT / 'data/conferences.json')
            self.assertTrue(write.call_args.args[0].startswith(b'BEGIN:VCALENDAR\r\n'))

    def test_failed_pull_leaves_existing_calendar_untouched(self):
        with patch.object(exporter.subprocess, 'run', side_effect=subprocess.CalledProcessError(1, 'git')), \
                patch.object(exporter, 'load_data') as load, \
                patch.object(exporter.Path, 'write_bytes') as write, \
                patch('builtins.print'):
            self.assertEqual(exporter.main(), 1)
            load.assert_not_called()
            write.assert_not_called()


if __name__ == '__main__':
    unittest.main()
