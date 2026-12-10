"""Exercise the installed Ubuntu package selection and native entry checks."""
import importlib.util
import io
from pathlib import Path
import shutil
import stat
import subprocess
import tempfile
import unittest
from unittest import mock


spec = importlib.util.spec_from_file_location('ubuntu_qualification', Path(__file__).resolve().parents[1] / 'qualify-package-set.py')
qualifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qualifier)


class UbuntuInstall(unittest.TestCase):
    def test_exact_native_host(self):
        release = {'ID': 'ubuntu', 'VERSION_ID': '24.04', 'VERSION_CODENAME': 'noble'}
        with mock.patch.object(qualifier.platform, 'freedesktop_os_release', return_value=release), \
             mock.patch.object(subprocess, 'check_output', return_value='amd64\n') as dpkg:
            self.assertEqual(qualifier.ubuntu_host(), {'id': 'ubuntu', 'versionId': '24.04', 'codename': 'noble'})
            for field, value in (('ID', 'debian'), ('VERSION_ID', '22.04'), ('VERSION_CODENAME', 'jammy')):
                with self.subTest(field=field), mock.patch.dict(release, {field: value}), self.assertRaisesRegex(ValueError, 'Noble'):
                    qualifier.ubuntu_host()
            dpkg.return_value = 'arm64\n'
            with self.assertRaisesRegex(ValueError, 'amd64'):
                qualifier.ubuntu_host()

    @unittest.skipUnless(shutil.which('dpkg-deb'), 'Debian package tools required')
    def test_apt_receives_all_verified_local_candidates(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            files = {}
            for app in qualifier.APPS:
                package = root / app
                (package / 'DEBIAN').mkdir(parents=True)
                (package / 'DEBIAN/control').write_text(
                    f'Package: threadshelf-local-{app}\nVersion: 1.5.0\nArchitecture: amd64\n'
                    'Maintainer: Fixture <fixture@example.invalid>\nDescription: Synthetic qualification fixture\n')
                file = root / qualifier.filename(app, '1.5.0', 'ubuntu-deb')
                subprocess.run(['dpkg-deb', '--root-owner-group', '--build', package, file], check=True, stdout=subprocess.DEVNULL)
                files[app] = file
            with mock.patch.object(qualifier, 'run') as transaction:
                qualifier.install_ubuntu_packages(files, '1.5.0')
                argv = transaction.call_args.args[0]
                self.assertIn('apt-get', argv)
                self.assertIn('--reinstall', argv)
                self.assertEqual(argv[-3:], list(files.values()))
                transaction.reset_mock()
                files['alternative'] = files['reader']
                with self.assertRaisesRegex(ValueError, 'control metadata'):
                    qualifier.install_ubuntu_packages(files, '1.5.0')
                transaction.assert_not_called()

    def test_installed_ownership_permissions_identity_and_elf(self):
        slug = 'threadshelf-local-reader'
        entry, binary = Path('/usr/bin', slug), Path('/opt', slug, slug)
        helper = binary.parent / 'chrome-sandbox'
        files = [entry, binary, helper]
        state = {'record': f'{slug}\t1.5.0\tamd64\tinstall ok installed', 'mode': 0o4755, 'magic': b'\x7fELF'}
        def query(args, **kwargs):
            return state['record'] if '--show' in args else '\n'.join(map(str, files))
        def metadata(path):
            mode = state['mode'] if path == helper else 0o755
            return mock.Mock(st_mode=stat.S_IFREG | mode, st_uid=0, st_gid=0)
        with mock.patch.object(subprocess, 'check_output', side_effect=query), \
             mock.patch.object(Path, 'lstat', autospec=True, side_effect=metadata), \
             mock.patch.object(Path, 'open', autospec=True, side_effect=lambda *a: io.BytesIO(state['magic'])):
            observed_entry, observed_binary, record = qualifier.installed_ubuntu_package('reader', '1.5.0')
            self.assertEqual((observed_entry, observed_binary), (entry, binary))
            self.assertEqual(record, {'name': slug, 'version': '1.5.0', 'architecture': 'amd64', 'status': 'install ok installed'})
            for field, value, error in [('record', state['record'].replace('installed', 'unpacked'), 'installed package'),
                                        ('record', state['record'].replace('amd64', 'arm64'), 'installed package'),
                                        ('mode', 0o755, '4755'), ('magic', b'#!/b', 'native ELF')]:
                with self.subTest(field=field), mock.patch.dict(state, {field: value}), self.assertRaisesRegex(RuntimeError, error):
                    qualifier.installed_ubuntu_package('reader', '1.5.0')
            files.remove(entry)
            with self.assertRaisesRegex(RuntimeError, 'installed package manifest'):
                qualifier.installed_ubuntu_package('reader', '1.5.0')
