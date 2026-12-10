"""Preserve actual GUI execution evidence when a packaged application check fails."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile


TOOLS = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('validate_suite', TOOLS / 'validate-suite.py')
validation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(validation)


class GuiReportingTests(unittest.TestCase):
    def validate(self, partial, returncode):
        with tempfile.TemporaryDirectory() as temporary, contextlib.ExitStack() as stack:
            out = Path(temporary)
            manifest = json.loads((TOOLS.parent / 'apps/analytics/package.json').read_text(encoding='utf-8'))
            archive = out / f'ThreadShelf-Local-Analytics-{manifest["version"]}-Windows-x64-Portable.zip'
            with zipfile.ZipFile(archive, 'w') as package:
                package.writestr('resources/app/package.json', json.dumps(manifest))
            report = dict(application='analytics', platform='win32', version=manifest['version'],
                          electron=manifest['devDependencies']['electron'], passed=False, nativeGUIExecuted=True,
                          checks=['production boot', 'settings'], packageFilesUnchanged=False,
                          chromiumSandboxEnabled=True, errors=[])
            reports = out / 'verification'
            reports.mkdir()
            # A report from a previous run can share every release identifier.
            (reports / 'analytics-win32-gui.json').write_text(json.dumps(report), encoding='utf-8')
            run = validation.run_checked

            def fixture(command, cwd, env, replacements, timeout=1200):
                if '--report' in command:
                    Path(command[command.index('--report') + 1]).write_text('{}', encoding='utf-8')
                    return ''
                self.assertIn(str(TOOLS / 'packaged-gui-smoke.mjs'), command)
                data = None if partial is None else {**report, **partial}
                write_report = ('from pathlib import Path; import sys; '
                                'Path(sys.argv[1]).write_text(sys.argv[2], encoding="utf-8") if sys.argv[2] else None; '
                                'sys.exit(int(sys.argv[3]))')
                return run([sys.executable, '-c', write_report, command[-1], json.dumps(data) if data else '',
                            str(returncode)], cwd, env, replacements, timeout)

            stack.enter_context(patch.object(validation, 'run_checked', side_effect=fixture))
            stack.enter_context(patch.object(validation, 'prepare_runtime_cache', return_value={}))
            stack.enter_context(patch.object(validation, 'staged_runtime', return_value=(out, out / 'app.exe')))
            stack.enter_context(patch.object(validation, 'native_identity', return_value={}))
            stack.enter_context(patch.object(validation.shutil, 'which', return_value='node'))
            stack.enter_context(patch.object(sys, 'platform', 'win32'))
            stack.enter_context(patch.object(sys, 'argv', ['validate-suite', '--app', 'analytics', '--platform',
                                                          'win32', '--out', str(out)]))
            stdout = stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
            stack.enter_context(contextlib.redirect_stderr(io.StringIO()))
            status = validation.main()
            summary = json.loads((reports / 'analytics-win32-validation.json').read_text(encoding='utf-8'))
            return status, summary, stdout.getvalue()

    def test_child_failure_preserves_its_observed_checks(self):
        status, summary, log = self.validate({}, 1)
        self.assertEqual((status, summary['result'], summary['nativeGUIExecuted']), (1, 'FAIL', True))
        self.assertEqual(summary['nativeGUIObservations'][0]['checks'], ['production boot', 'settings'])
        self.assertIn('exited 1', summary['error'])
        self.assertIn('native GUI executed, validation failed', log)

    def test_missing_and_unrelated_evidence_do_not_confirm_execution(self):
        for partial in (None, {'version': 'unrelated'}, {'nativeGUIExecuted': False}):
            with self.subTest(partial=partial):
                status, summary, log = self.validate(partial, 1)
                self.assertEqual((status, summary['result'], summary['nativeGUIExecuted']), (1, 'FAIL', False))
                self.assertNotIn('nativeGUIObservations', summary)
                self.assertIn('native GUI execution unconfirmed', log)

    def test_normal_success_and_incomplete_success_exit(self):
        valid = dict(passed=True, packageFilesUnchanged=True, checks=['boot', 'settings', 'index', 'open', 'read'])
        status, summary, log = self.validate(valid, 0)
        self.assertEqual((status, summary['result'], summary['nativeGUIExecuted']), (0, 'PASS', True))
        self.assertIn('native GUI verified', log)
        status, summary, _ = self.validate({**valid, 'checks': ['boot']}, 0)
        self.assertEqual((status, summary['result'], summary['nativeGUIExecuted']), (1, 'FAIL', True))
        self.assertNotIn('guiReport', summary)


if __name__ == '__main__':
    unittest.main()
