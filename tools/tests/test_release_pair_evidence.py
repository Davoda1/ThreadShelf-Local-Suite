"""Native compatibility, release evidence and frozen manual regressions."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile


def module(name):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).resolve().parents[1]/(name+'.py'))
    out=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(out)
    return out

release=module('assemble-release')
qualifier=module('qualify-package-set')
recovery=module('validate-release-run')
lanes=('windows-zip','linux-tar','ubuntu-deb')


class PairEvidence(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.dir=self.root/'qualification'
        self.dir.mkdir()
        self.commit='a'*40
        self.version='1.5.0'
        self.assets={}
        self.receipts={}
        for lane in lanes:
            windows=lane=='windows-zip'
            records={}
            for app in release.APPS[:2] if windows else release.APPS:
                name=qualifier.filename(app,self.version,lane)
                file=self.root/name
                file.write_bytes(name.encode())
                records[name]=release.digest(file)
                self.assets[name]=file
            baseline_lane=qualifier.baseline_lane(lane)
            r=dict(lane=lane,version=self.version,commit=self.commit,packages=records,
                   baseline=qualifier.filename('analytics','1.4.7',baseline_lane),baselineDigest=qualifier.BASELINE[baseline_lane],
                   pair=[dict(codec=c,priorCaptureVersion='1.4.7' if c=='7z' else self.version,exactEvidence=True,
                           counts=[1,2,1],readerBytesUnchanged=True,mergeCleanup=True,offlineReindex=True,restored=True) for c in ('7z','zip6')])
            if not windows:
                r['wayland']=[dict(product=a,mappedFirstWindow=True,shell='xdg_shell',display='Wayland')
                             for a in ('reader','alternative','analytics')]
            if lane=='ubuntu-deb':
                r['installed']={a:'/usr/bin/threadshelf-local-'+a for a in release.APPS}
                r['host']={'id':'ubuntu','versionId':'24.04','codename':'noble'}
                r['installation']={'manager':'apt-get','packages':{a:{'name':'threadshelf-local-'+a,
                    'version':self.version,'architecture':'amd64','status':'install ok installed'} for a in release.APPS}}
            if lane=='linux-tar':
                r['serverIntegration']=dict(passed=True,adapterSha256={
                    'reader':release.digest(release.ROOT/'apps/reader/src/core/server.mjs'),
                    'alternative':release.digest(release.ROOT/'apps/alternative/core/server.cjs')},
                    servers=[dict(package=p,commit=sha,version='1.5.0',checks=19,adapters='extracted package adapters')
                    for p,sha in [('threadshelf','33b824901c19cc18628f525e656f86ef7fad61a0'),
                                  ('threadshelf-enhanced','fdd3f9b1a6ee902e7d218981a2ef405ea5f21875')]])
            self.receipts[lane]=r
            self.write(lane)

    def write(self,lane):
        (self.dir/(lane+'.json')).write_text(json.dumps(self.receipts[lane]))

    def check(self):
        return release.compatibility_receipts(self.dir,self.assets,self.version,self.commit)

    def test_exact_bound_package_results(self):
        self.assertEqual(len(self.check()),3)
        self.receipts['linux-tar']['commit']='b'*40
        self.write('linux-tar')
        with self.assertRaisesRegex(ValueError,'identity'):
            self.check()

    def test_rejects_replaced_archive(self):
        next(iter(self.assets.values())).write_bytes(b'different')
        with self.assertRaisesRegex(ValueError,'package bytes'):
            self.check()

    def test_rejects_partial_pair_wayland_or_install(self):
        for lane,key in [('windows-zip','pair'),('linux-tar','wayland'),('ubuntu-deb','installed')]:
            original=self.receipts[lane].pop(key)
            self.write(lane)
            with self.assertRaises(ValueError):self.check()
            self.receipts[lane][key]=original
            self.write(lane)

    def test_installed_debs_require_the_exact_ubuntu_host_apt_transaction_and_dpkg_metadata(self):
        receipt=self.receipts['ubuntu-deb']
        for fields, key, wrong in [
            (receipt,'host',{}), (receipt['host'],'id','debian'),
            (receipt['host'],'versionId','22.04'), (receipt['host'],'codename','jammy'),
            (receipt['installation'],'manager','dpkg-deb'), (receipt['installation'],'packages',{}),
            (receipt['installation']['packages']['reader'],'version','1.4.7'),
            (receipt['installation']['packages']['analytics'],'architecture','arm64'),
            (receipt['installation']['packages']['alternative'],'status','deinstall ok config-files'),
        ]:
            with self.subTest(field=key, wrong=wrong):
                original=fields[key];fields[key]=wrong;self.write('ubuntu-deb')
                with self.assertRaises(ValueError):self.check()
                fields[key]=original;self.write('ubuntu-deb')

    def test_rejects_relabelled_distribution_receipt(self):
        (self.dir/'ubuntu-deb.json').rename(self.dir/'devuan-deb.json')
        with self.assertRaisesRegex(ValueError,'exact compatibility receipts'):self.check()

    def test_rejects_different_upstream_and_extracted_adapter(self):
        integration=self.receipts['linux-tar']['serverIntegration']
        for target,key in [(integration['servers'][0],'commit'),(integration['adapterSha256'],'reader')]:
            original=target[key]
            target[key]='wrong'
            self.write('linux-tar')
            with self.assertRaisesRegex(ValueError,'server releases'):self.check()
            target[key]=original

    def test_recovery_requires_all_native_compatibility_jobs(self):
        jobs=[dict(name=f'packages ({a}, {os})',status='completed',conclusion='success') for a in release.APPS for os in ('ubuntu-24.04','windows-2022')]
        jobs.extend(dict(name=f'Package compatibility ({lane})',status='completed',conclusion='success') for lane in lanes)
        run=dict(path='.github/workflows/build.yml',event='push',head_branch='v1.5.0',head_sha=self.commit,status='completed',head_repository=dict(full_name='owner/suite'))
        def check(jobs):
            recovery.validate(run,dict(total_count=len(jobs),jobs=jobs),'v1.5.0',self.commit,'owner/suite')
        check(jobs)
        with self.assertRaises(ValueError):check(jobs[:-1])
        with self.assertRaises(ValueError):check(jobs+[jobs[-1]])
        jobs[-1]['conclusion']='skipped'
        with self.assertRaises(ValueError):check(jobs)

    def test_packaged_icon_import_and_privacy_required(self):
        for platform,kinds in [('linux',['TAR','DEB']),('win32',['ZIP'])]:
            app,version='reader','1.5.0'
            prefix=f'{app}-{platform}'
            names=release.expected_names(app,'linux' if platform=='linux' else 'windows',version)
            ledger=[dict(name=name,sha256=hashlib.sha256(name.encode()).hexdigest()) for name in names]
            record=dict(application=app,version=version,platform=platform,passed=True,assets={
                a['name']:dict(textFiles=1,appManifests=0 if a['name'].endswith('.html') else 1,sha256=a['sha256']) for a in ledger})
            importer=dict(publicShapes=2280,localOnlyShapes=177,packagedPython=True,settingsControl=True,nativePickerCancellation=True,
                          invalidViewerRejected=True,unchangedCatalogue=True,catalogueInputs=True)
            cases=[dict(archiveType=kind,iconImporter=dict(importer)) for kind in kinds]
            def check():
                release.require_150_platform_evidence(prefix,app,platform,version,{prefix+'-package-privacy.json':record},{'cases':cases},ledger)
            check()
            cases[-1]['iconImporter']['packagedPython']=False
            with self.assertRaisesRegex(ValueError,'icon importer'):check()
            cases[-1]['iconImporter']['packagedPython']=True
            record['assets'][names[-1]]['sha256']='0'*64
            with self.assertRaisesRegex(ValueError,'privacy scan'):check()


class ManualFreeze(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root=Path(t.name)
        self.ver='1.5.0'
        self.prefix=f'ThreadShelf-Local-Suite-{self.ver}-Manual/'
        self.folder=self.root/'maintainer/verification'/self.ver
        self.folder.mkdir(parents=True)
        self.archive=self.root/'manual.zip'
        data={'index.html':b'public page','_manual-source/chapter.md':b'editable source'}
        self.manifest=self.folder/'manual-payload-sha256.txt'
        self.manifest.write_text(''.join(f'{hashlib.sha256(value).hexdigest()}  {name}\n' for name,value in data.items()))
        (self.folder/'manual-qualification.json').write_text(json.dumps(dict(version=self.ver,
            frozenPayload=dict(files=2,manifestSha256=release.digest(self.manifest),gitArchiveMemberHashesMatch=True,
                               standaloneWorkingTreeMatches=True,standaloneOfflineRebuildMatches=True))))
        self.write(data)

    def write(self,data):
        with zipfile.ZipFile(self.archive,'w') as bundle:
            for name,value in data.items():bundle.writestr(self.prefix+name,value)

    def test_exact_archive_matches_frozen_publication(self):
        self.assertEqual(release.verify_offline_manual(self.archive,self.root,self.ver)[0],self.manifest)

    def test_rejects_changed_missing_and_extra(self):
        for files in [{'index.html':b'public page'},{'index.html':b'bad','_manual-source/chapter.md':b'editable source'},
                      {'index.html':b'public page','_manual-source/chapter.md':b'editable source','unreviewed':b'?'}]:
            self.write(files)
            with self.assertRaises(ValueError):release.verify_offline_manual(self.archive,self.root,self.ver)
