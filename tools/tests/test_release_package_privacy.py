"""Generate synthetic fixtures and verify privacy diagnostics never expose values."""
import base64
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import shutil
import struct
import subprocess
import tarfile
import tempfile
import unittest
import zipfile


spec=importlib.util.spec_from_file_location('package_privacy',Path(__file__).resolve().parents[1]/'package_privacy.py')
privacy=importlib.util.module_from_spec(spec)
spec.loader.exec_module(privacy)


def marker():
    return b'gh'+b'p_'+hashlib.sha256(b'public synthetic regression').hexdigest()[:36].encode()


def asar(files):
    offset,entries=0,{}
    for key,data in files.items():
        entries[key]={'offset':str(offset),'size':len(data)}
        offset+=len(data)
    tree=json.dumps({'files':entries}).encode()
    pad=(-len(tree))%4
    payload=4+len(tree)+pad
    return struct.pack('<4I',4,payload+4,payload,len(tree))+tree+bytes(pad)+b''.join(files.values())


class PackagePrivacy(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.files={'resources/app/package.json':b'{}','resources/app/dist/index.html':b'Public synthetic demo',
                    'resources/app/licenses/example.txt':marker(),'resources/app/node_modules/lib/index.js':marker()}

    def test_scans_real_zip_tar_and_deb_containers(self):
        archive=self.root/'safe.zip'
        with zipfile.ZipFile(archive,'w') as bundle:
            for name,data in self.files.items():bundle.writestr(name,data)
        self.assertEqual(privacy.scan(archive)['textFiles'],2)
        archive=self.root/'safe.tar.gz'
        with tarfile.open(archive,'w:gz') as bundle:
            for name,data in self.files.items():
                member=tarfile.TarInfo(name)
                member.size=len(data)
                bundle.addfile(member,io.BytesIO(data))
        self.assertEqual(privacy.scan(archive)['textFiles'],2)
        if shutil.which('dpkg-deb'):
            control=self.root/'debian/DEBIAN/control'
            control.parent.mkdir(parents=True)
            control.write_text('Package: privacy-fixture\nVersion: 1.0\nMaintainer: Test <qa@example.invalid>\nArchitecture: all\nDescription: Synthetic\n')
            for name,data in self.files.items():
                f=self.root/'debian/opt/threadshelf-local-reader'/name
                f.parent.mkdir(parents=True,exist_ok=True)
                f.write_bytes(data)
            archive=self.root/'safe.deb'
            subprocess.run(['dpkg-deb','--root-owner-group','--build',str(self.root/'debian'),str(archive)],check=True,stdout=subprocess.DEVNULL)
            self.assertEqual(privacy.scan(archive)['textFiles'],2)

    def test_redacts_sensitive_names_and_values(self):
        archive=self.root/'bad.zip'
        for name,value in [('private-name/.env.local',b''),('private-name.js',marker()),
                          ('private-name.js',b'const apiKey = "'+marker()[4:]+b'"')]:
            with zipfile.ZipFile(archive,'w') as bundle:
                bundle.writestr('resources/app/package.json',b'{}')
                bundle.writestr('resources/app/'+name,value)
            with self.assertRaises(privacy.Finding) as error:privacy.scan(archive)
            self.assertNotIn('private-name',str(error.exception))
            self.assertNotIn(marker()[4:].decode(),str(error.exception))

    def test_decodes_embedded_preview_script(self):
        preview=self.root/'preview.html'
        preview.write_bytes(b'<script src="data:text/javascript;base64,'+base64.b64encode(marker())+b'"></script>')
        with self.assertRaisesRegex(privacy.Finding,'credential signature'):privacy.scan(preview)
        preview.write_text('<p>Synthetic evidence, apiKey="placeholder"</p>')
        self.assertEqual(privacy.scan(preview)['textFiles'],1)

    def test_detects_personal_paths_private_urls_and_personal_edition_labels(self):
        preview=self.root/'preview.html'
        for value in (b'/home/synthetic-account/archive', b'C:\\Users\\Synthetic\\Archive',
                      b'https://192.168.1.23:4444/test',b'http://field-station.local/test',
                      b'Reader-4.0.0-R24'):
            preview.write_bytes(value)
            with self.assertRaises(privacy.Finding) as error:privacy.scan(preview)
            self.assertNotIn(value.decode(),str(error.exception))

    def test_rejects_private_first_party_identity(self):
        archive=self.root/'identity.zip'
        with zipfile.ZipFile(archive,'w') as bundle:
            bundle.writestr('resources/app/package.json',json.dumps({'name':'threadshelf-local-reader',
                            'author':{'name':'davoda1','email':'synthetic@example.invalid'}}))
        with self.assertRaisesRegex(privacy.Finding,'first-party author'):privacy.scan(archive)

    def test_checks_asar_payload_and_rejects_bad_header(self):
        archive=self.root/'release.zip'
        for value,error in [(asar({'package.json':b'{}','main.js':b'const ok=true'}),None),
                (asar({'package.json':b'{}','main.js':marker()}),'credential signature'),(b'invalid','unreadable ASAR')]:
            with zipfile.ZipFile(archive,'w') as bundle:bundle.writestr('resources/app.asar',value)
            if error:
                with self.assertRaisesRegex(privacy.Finding,error):privacy.scan(archive)
            else:
                self.assertEqual(privacy.scan(archive)['asarFiles'],1)

    def test_missing_first_party_manifest_fails_closed(self):
        archive=self.root/'empty.zip'
        with zipfile.ZipFile(archive,'w') as bundle:bundle.writestr('readme.txt',b'Missing application')
        with self.assertRaisesRegex(privacy.Finding,'missing first-party assets'):privacy.scan(archive)
