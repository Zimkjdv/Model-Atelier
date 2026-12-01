from types import SimpleNamespace
from contextlib import redirect_stderr, redirect_stdout
import io
import unittest
from unittest.mock import patch

from scripts.check_quality import ROOT, browser_stages, run_checks
from scripts import check_style


class QualityRunnerTests(unittest.TestCase):
    @patch('scripts.check_style.shutil.which', return_value='npm')
    def test_style_runner_uses_central_scope_and_explicit_ruff_configuration(self, _):
        seen = []

        def run(command, **options):
            seen.append((command, options))
            return SimpleNamespace(returncode=0)

        self.assertEqual(check_style.run_checks(run=run), 0)
        self.assertEqual(len(seen), 4)
        for command, options in seen[:2]:
            self.assertEqual(options['cwd'], ROOT)
            self.assertEqual(
                command[command.index('--config') + 1],
                str(ROOT / 'config/quality/ruff.toml'),
            )
            self.assertIn('backend/submissions.py', command)
        self.assertIn('--check', seen[0][0])
        self.assertEqual(seen[2][0], ['npm', 'run', 'format:check'])
        self.assertEqual(seen[3][0], ['npm', 'run', 'lint'])

    @patch('scripts.check_quality.shutil.which', return_value='npm')
    def test_every_stage_failure_is_nonzero_and_stops_subsequent_stages(self, _):
        for failure in range(5 + len(browser_stages(ROOT, 'npm'))):
            seen = []

            def run(command, **options):
                seen.append((command, options))
                return SimpleNamespace(returncode=7 if len(seen) == failure + 1 else 0)

            output = io.StringIO()
            with redirect_stdout(output), redirect_stderr(output):
                self.assertEqual(run_checks(run=run), 7)
            self.assertIn('FAILED:', output.getvalue())
            self.assertEqual(len(seen), failure + 1)
            self.assertEqual(seen[0][0][1:], ['scripts/check_doc_links.py'])
            self.assertTrue(all('ATELIER_TEST_PYTHON' in options['env'] for _, options in seen))

    @patch('scripts.check_quality.shutil.which', return_value=None)
    def test_missing_npm_fails(self, _):
        with redirect_stderr(io.StringIO()):
            self.assertEqual(run_checks(), 1)

    def test_browser_batches_cover_every_file_once_with_distinct_ports_and_evidence(self):
        stages = browser_stages(ROOT, 'npm')
        files = [
            argument
            for _, command, _, _ in stages
            for argument in command
            if argument.endswith('.spec.ts')
        ]
        expected = [
            'tests/' + path.name for path in sorted((ROOT / 'frontend/tests').glob('*.spec.ts'))
        ]
        self.assertEqual(files, expected)
        self.assertEqual(len(files), len(set(files)))
        self.assertGreater(len(stages), 1)
        self.assertEqual(len(stages), len({env['ATELIER_TEST_PORT'] for *_, env in stages}))
        self.assertEqual(
            len(stages), len({env['ATELIER_BROWSER_REPORT_DIR'] for *_, env in stages})
        )
        for _, command, cwd, _ in stages:
            self.assertEqual(cwd, ROOT / 'frontend')
            self.assertLessEqual(sum(arg.endswith('.spec.ts') for arg in command), 6)
            self.assertIn('--output', command)
        self.assertEqual(
            [name for name, command, _, _ in stages if '--config' in command],
            ['isolated browser journey'],
        )
        name, command, _, env = stages[-1]
        self.assertEqual(name, 'isolated browser journey')
        self.assertEqual(command[command.index('--config') + 1], 'playwright.journey.config.ts')
        self.assertEqual(
            command[command.index('--output') + 1], str(ROOT / 'runtime/quality/journey-results')
        )
        self.assertEqual(
            env['ATELIER_BROWSER_REPORT_DIR'], str(ROOT / 'runtime/quality/journey-report')
        )

    @patch('scripts.check_quality.shutil.which', return_value='npm')
    def test_later_batch_failure_stops_without_retry_or_discarding_prior_evidence(self, _):
        seen = []

        def run(command, **options):
            seen.append((command, options))
            return SimpleNamespace(returncode=9 if len(seen) == 7 else 0)

        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            self.assertEqual(run_checks(run=run), 9)
        self.assertEqual(len(seen), 7)
        self.assertNotEqual(
            seen[5][1]['env']['ATELIER_TEST_PORT'], seen[6][1]['env']['ATELIER_TEST_PORT']
        )
