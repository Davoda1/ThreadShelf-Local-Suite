#!/usr/bin/env python3
"""Assemble one tagged release from the six successful native package jobs.

Copyright (c) 2026 davoda1. MIT; see ../LICENSE.
No dependencies beyond Python, Git and (for publication) the GitHub CLI.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
from urllib.parse import quote
import zipfile

ROOT = Path(__file__).resolve().parents[1]
APPS = ('reader', 'analytics', 'alternative')
PLATFORMS = (('linux', 'linux'), ('windows', 'win32'))
# One original v1.4.4 capture mixed native diagnostics with a successful result.
# Recover only these exact, reviewed bytes; future package jobs require pure JSON.
LEGACY_HOST_CAPTURE = ('1.4.4', '3ad8623607f5929c7228cf28bbd67b1998e17722',
                       'reader-linux-html-preview-host.json',
                       'b9ed182292b961d30e9f91145e2456dac133b8088c14d800e44c1b761d1ffd21')


def run(*args, cwd=ROOT):
    return subprocess.check_output(list(map(str, args)), cwd=cwd, text=True).strip()


def digest(path):
    value = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            value.update(block)
    return value.hexdigest()


def version_for_tag(tag, root=ROOT):
    if not re.fullmatch(r'v[0-9]+\.[0-9]+\.[0-9]+', tag):
        raise ValueError('Publication requires an exact stable vX.Y.Z tag.')
    version = tag[1:]
    versions = json.loads((root / 'tools/release-versions.json').read_text())
    for app in APPS:
        manifest = json.loads((root / 'apps' / app / 'package.json').read_text())
        if versions.get(app) != version or manifest.get('version') != version:
            raise ValueError(f'{app}: application version does not match {tag}.')
    return version


def expected_names(app, target, version):
    stem = f'ThreadShelf-Local-{app.title()}-{version}'
    if target == 'windows':
        return [stem + '-Windows-x64-Portable.zip']
    names = [stem + '-Linux-amd64.tar.gz', f'threadshelf-local-{app}_{version}_amd64.deb']
    if app in ('reader', 'alternative'):
        names.append(stem + ('-Preview.html' if app == 'reader' else '-Demo.html'))
    return names


def read_verification_report(path, *, release_identity=None):
    """Keep process diagnostics out of machine-readable release evidence."""
    if (not path.is_file() or path.is_symlink() or path.suffix != '.json'
            or path.stat().st_size > 20 * 1024 * 1024):
        raise ValueError(f'{path.name}: verification evidence must be a bounded regular JSON file.')
    raw = path.read_bytes()
    try:
        report = json.loads(raw.decode('utf-8'))
    except (UnicodeError, json.JSONDecodeError) as error:
        if (release_identity == LEGACY_HOST_CAPTURE[:2] and path.name == LEGACY_HOST_CAPTURE[2]
                and hashlib.sha256(raw).hexdigest() == LEGACY_HOST_CAPTURE[3]):
            report = json.loads(raw.decode('utf-8').splitlines()[-1])
        else:
            raise ValueError(f'{path.name}: invalid verification JSON; write reports directly to a file, '
                             'separately from native process output.') from error
    if not isinstance(report, dict):
        raise ValueError(f'{path.name}: verification JSON must contain one object.')
    return report


def record_inputs(directory, app, platform, root=ROOT):
    version = json.loads((root / 'apps' / app / 'package.json').read_text())['version']
    target = 'windows' if platform == 'win32' else 'linux'
    reports = directory / 'verification'
    if reports.is_symlink() or not reports.is_dir():
        raise ValueError('Verification evidence must be a nonempty regular directory.')
    report_paths = sorted(reports.glob('*.json'))
    if not report_paths:
        raise ValueError('At least one verification JSON report is required.')
    # Fail the originating package job before uploading an unusable artifact.
    # Screenshots share this directory but the workflow uploads only *.json.
    for path in report_paths:
        read_verification_report(path)
    assets = []
    for name in expected_names(app, target, version):
        path = directory / name
        if not path.is_file() or path.is_symlink() or not path.stat().st_size:
            raise ValueError(f'Missing or invalid publication input: {name}')
        assets.append({'name': name, 'bytes': path.stat().st_size, 'sha256': digest(path)})
    record = {'application': app, 'version': version, 'platform': platform,
              'commit': run('git', 'rev-parse', 'HEAD', cwd=root), 'assets': assets}
    (reports / f'{app}-{platform}-publication.json').write_text(json.dumps(record, indent=2) + '\n')
    (directory / 'SHA256SUM.txt').write_text(''.join(f'{a["sha256"]}  {a["name"]}\n' for a in assets))


def collect_inputs(artifacts, version, commit):
    """Fail closed on missing, duplicate, stale or failed platform results."""
    assets, evidence, summaries, all_records = {}, {}, [], {}
    expected_directories = {f'{app}-{target}-{version}' for app in APPS for target, _ in PLATFORMS}
    if {p.name for p in artifacts.iterdir()} != expected_directories:
        raise ValueError('Exactly the six named application/platform artifacts are required.')
    for app in APPS:
        for target, platform in PLATFORMS:
            directory = artifacts / f'{app}-{target}-{version}'
            if directory.is_symlink():
                raise ValueError('Artifact directories must not be symlinks.')
            names = set(expected_names(app, target, version))
            if {p.name for p in directory.iterdir()} != names | {'verification', 'SHA256SUM.txt'}:
                raise ValueError(f'{directory.name}: unexpected or missing publication files.')
            reports = directory / 'verification'
            if reports.is_symlink() or not reports.is_dir():
                raise ValueError('Verification evidence must be a regular directory.')
            prefix = f'{app}-{platform}'
            records = {}
            for path in reports.iterdir():
                if path.name in evidence:
                    raise ValueError(f'Duplicate evidence: {path.name}')
                records[path.name] = read_verification_report(path, release_identity=(version, commit))
                evidence[path.name] = path
            all_records.update(records)
            summary = records.get(prefix + '-validation.json', {})
            if any(summary.get(k) != v for k, v in {'application': app, 'version': version,
                    'platform': platform, 'result': 'PASS', 'nativeGUIExecuted': True}.items()):
                raise ValueError(f'{prefix}: successful native validation is required.')
            for field in ('packageReport', 'guiReport') + (('storageReport',) if app == 'reader' else ()):
                if summary.get(field) not in records:
                    raise ValueError(f'{prefix}: missing {field}.')
            gui = records[summary['guiReport']]
            if gui.get('passed') is not True or gui.get('nativeGUIExecuted') is not True:
                raise ValueError(f'{prefix}: native GUI evidence is not successful.')
            publication = records.get(prefix + '-publication.json', {})
            if app in ('reader', 'alternative'):
                speech = records.get(summary.get('ttsReport', ''), {})
                if any(speech.get(k) != v for k, v in {'passed': True, 'application': app,
                        'version': version, 'platform': platform, 'packagedModuleExecuted': True}.items()):
                    raise ValueError(f'{prefix}: successful packaged CPU speech validation is required.')
                if set(speech.get('cases', {})) != {'buffered', 'streaming'} or any(
                        case.get('ok') is not True for case in speech['cases'].values()):
                    raise ValueError(f'{prefix}: buffered and streaming CPU speech must both pass.')
            if any(publication.get(k) != v for k, v in {'application': app, 'version': version,
                    'platform': platform, 'commit': commit}.items()):
                raise ValueError(f'{prefix}: inputs were not produced from the tagged commit.')
            ledger = publication.get('assets', [])
            if len(ledger) != len(names) or {a.get('name') for a in ledger} != names:
                raise ValueError(f'{prefix}: incomplete publication ledger.')
            if tuple(map(int,version.split('.'))) >= (1,5,0):
                require_150_platform_evidence(prefix,app,platform,version,records,gui,ledger)
            for asset in ledger:
                path = directory / asset['name']
                if path.is_symlink() or not path.is_file() or path.stat().st_size != asset.get('bytes') or digest(path) != asset.get('sha256'):
                    raise ValueError(f'{prefix}: publication bytes differ for {path.name}.')
                assets[path.name] = path
            summaries.append(summary)
    if len(assets) != 11 or len(summaries) != 6:
        raise ValueError('Release requires nine native packages, two previews and six successful jobs.')
    math = all_records.get('reader-linux-mathjax.json', {})
    reader = all_records.get('reader-linux-file-citations.json', {})
    alternative = all_records.get('alternative-linux-file-citations.json', {})
    if math.get('passed') is not True or alternative.get('passed') is not True:
        raise ValueError('Focused rendering checks must pass.')
    if not reader.get('checks') or not reader.get('passed') or reader.get('errors') != [] or reader.get('remoteRequests') != []:
        raise ValueError('Reader file-citation rendering checks must pass.')
    if tuple(map(int, version.split('.'))) >= (1, 4, 3):
        for name, count in [('reader-linux-chatgpt.json', 'checks'),
                            ('reader-linux-grok.json', 'views'),
                            ('alternative-linux-compat.json', 'checks')]:
            report = all_records.get(name, {})
            if (report.get('passed') is not True or type(report.get(count)) is not int or report[count] < 4
                    or type(report.get('networkRequests')) is not int or report['networkRequests'] != 0
                    or type(report.get('pageErrors')) is not int or report['pageErrors'] != 0):
                raise ValueError(f'{name}: four successful Grok/ChatGPT views without requests or page errors are required.')
    if tuple(map(int, version.split('.'))) >= (1, 4, 4):
        def report_for(name):
            return all_records.get(name, {})

        for app in ('reader', 'alternative'):
            name = f'{app}-linux-inline-html.json'
            report = report_for(name)
            if (report.get('passed') is not True or type(report.get('checks')) is not int or report['checks'] < 4
                    or type(report.get('networkRequests')) is not int or report['networkRequests'] != 0
                    or type(report.get('pageErrors')) is not int or report['pageErrors'] != 0):
                raise ValueError(f'{name}: successful inline HTML/citation views without requests or page errors are required.')
        for _, platform in PLATFORMS:
            name = f'reader-{platform}-html-preview-host.json'
            report = report_for(name)
            required = ('passed', 'separateProcess', 'sandbox', 'chromiumSandboxEnabled', 'privateRequestsBlocked',
                        'navigationBlocked', 'staleOpenCancelled', 'runawayIsolated', 'rendererCanRestrictNetwork')
            if any(report.get(key) is not True for key in required) or type(report.get('checks')) is not int or report['checks'] < 11:
                raise ValueError(f'{name}: successful native HTML preview isolation is required.')
            name = f'reader-{platform}-html-preview-ui.json'
            report = report_for(name)
            if (report.get('passed') is not True or report.get('chromiumSandboxEnabled') is not True
                    or type(report.get('checks')) is not int or report['checks'] < 4
                    or type(report.get('pageErrors')) is not int or report['pageErrors'] != 0):
                raise ValueError(f'{name}: successful native HTML preview layouts are required.')
            name = f'alternative-{platform}-html-preview.json'
            report = report_for(name)
            required = ('passed', 'productionApplication', 'sandbox', 'chromiumSandboxEnabled',
                        'singleInstanceLockUnmodified', 'svgUnchanged', 'embeddedJavascript',
                        'noApplicationBridge', 'copyUnchanged', 'codeTeardown', 'settingsTeardown',
                        'externalDisabled', 'privateAndFileBlocked')
            if (any(report.get(key) is not True for key in required)
                    or type(report.get('eligibleSwitches')) is not int or report['eligibleSwitches'] < 3
                    or type(report.get('pageErrors')) is not int or report['pageErrors'] != 0):
                raise ValueError(f'{name}: successful production HTML preview isolation is required.')
        name = 'reader-linux-deduplication.json'
        report = report_for(name)
        if (report.get('passed') is not True or report.get('sandbox') is not True
                or report.get('chromiumSandboxEnabled') is not True
                or report.get('socketlessHarness') is not False or report.get('pageErrors') != []
                or not isinstance(report.get('checks'), list) or len(report['checks']) < 4
                or not isinstance(report.get('geometry'), list) or len(report['geometry']) < 80):
            raise ValueError(f'{name}: successful native duplicate-cleanup and settings layouts are required.')
        name = 'alternative-linux-privacy.json'
        report = report_for(name)
        if (report.get('passed') is not True or report.get('chromiumSandboxEnabled') is not True
                or report.get('uploadToServer') is not False
                or any(type(report.get(key)) is not int or report[key] != 0
                       for key in ('nativeStarts', 'nativeUploadChanges'))
                or any(report.get(key) != [] for key in ('captureRequests', 'crashFilesBefore', 'crashFilesAfter'))):
            raise ValueError(f'{name}: successful native crash-reporting privacy checks are required.')
    if tuple(map(int, version.split('.'))) >= (1, 4, 5):
        name = 'reader-linux-deduplication-review.json'
        report = all_records.get(name, {})
        if (report.get('passed') is not True or report.get('chromiumSandboxEnabled') is not True
                or report.get('socketlessHarness') is not False or report.get('pageErrors') != []
                or not isinstance(report.get('checks'), list) or len(report['checks']) < 8
                or not isinstance(report.get('geometry'), list) or len(report['geometry']) < 42):
            raise ValueError(f'{name}: successful native cleanup review lifecycle and layouts are required.')
        # These are native source-harness checks in addition to the independent
        # packaged GUI, speech, privacy and isolation evidence required above.
        for _, platform in PLATFORMS:
            name = f'reader-{platform}-code-options.json'
            report = all_records.get(name, {})
            required = ('passed', 'chromiumSandboxEnabled', 'nativeClipboardExact',
                        'blockCopyExact', 'messageCopyExact', 'copyPayloadExact', 'desktopCopyBridge',
                        'wrapFits', 'logicalLineNumbers',
                        'mermaidSourceRestored', 'largeBlockCapped', 'defaultsOff')
            gutters = report.get('renderGutterIsolation')
            if (any(report.get(key) is not True for key in required)
                    or type(report.get('checks')) is not int or report['checks'] < 4
                    or type(report.get('optionCombinations')) is not int or report['optionCombinations'] != 4
                    or type(report.get('pageErrors')) is not int or report['pageErrors'] != 0
                    or not isinstance(gutters, dict) or set(gutters) != {'html', 'svg', 'mermaid'}
                    or any(value is not True for value in gutters.values())):
                raise ValueError(f'{name}: successful native code presentation is required.')
            name = f'alternative-{platform}-code-options.json'
            report = all_records.get(name, {})
            required = ('passed', 'productionApplication', 'chromiumSandboxEnabled',
                        'singleInstanceLockUnmodified', 'wrapping', 'lineNumbers',
                        'renderGuttersAbsent', 'copyUnchanged', 'exportUnchanged', 'persistence',
                        'defaultsOff', 'largeBlockLimit')
            if (any(report.get(key) is not True for key in required)
                    or type(report.get('combinations')) is not int or report['combinations'] != 4
                    or type(report.get('pageErrors')) is not int or report['pageErrors'] != 0):
                raise ValueError(f'{name}: successful native code presentation is required.')
            for app, suffix in (('reader', 'html-preview-ui'), ('alternative', 'html-preview')):
                name = f'{app}-{platform}-{suffix}.json'
                report = all_records.get(name, {})
                if any(report.get(key) is not True for key in
                       ('initialPlacement', 'fullWidth16by9', 'scrollContained')):
                    raise ValueError(f'{name}: successful initial and scrolling HTML geometry is required.')
                if app == 'alternative' and any(report.get(key) is not True for key in
                                                ('transparentLoading', 'errorCodeRestored', 'htmlOnlySpacing')):
                    raise ValueError(f'{name}: transparent loading and failed-preview source restoration are required.')
            for app, minimum in (('reader', 32), ('alternative', 64)):
                name = f'{app}-{platform}-html-margin-scope.json'
                report = all_records.get(name, {})
                required = ('passed', 'chromiumSandboxEnabled', 'htmlOnlySpacing')
                if app == 'alternative':
                    required += ('productionApplication', 'singleInstanceLockUnmodified')
                if (any(report.get(key) is not True for key in required)
                        or type(report.get('checks')) is not int or report['checks'] < minimum
                        or type(report.get('pageErrors')) is not int or report['pageErrors'] != 0):
                    raise ValueError(f'{name}: successful paired HTML spacing comparisons are required.')
    return assets, evidence, summaries


def compatibility_receipts(directory, assets, version, commit, source_root=ROOT):
    lanes = ('windows-zip','linux-tar','ubuntu-deb')
    if directory.is_symlink() or not directory.is_dir() or {p.name for p in directory.iterdir()} != {lane+'.json' for lane in lanes}:
        raise ValueError('Three exact compatibility receipts are required.')
    result = {}
    for lane in lanes:
        file = directory/(lane+'.json')
        receipt = read_verification_report(file)
        if (receipt.get('lane'),receipt.get('version'),receipt.get('commit')) != (lane,version,commit):
            raise ValueError('Compatibility receipt differs from the release identity.')
        linux = lane != 'windows-zip'
        products = APPS if linux else ('reader','analytics')
        names = [expected_names(app,'linux' if linux else 'windows',version)[1 if lane=='ubuntu-deb' else 0] for app in products]
        if receipt.get('packages') != {name:digest(assets[name]) for name in names}:
            raise ValueError(f'{lane}: paired package bytes differ from the release.')
        name = expected_names('analytics','linux' if linux else 'windows','1.4.7')[0]
        baseline = ('a81545407023e45505c3fbc57ca860e499ef00cb762d1a322b86c2cdf91c35e5' if linux else
                    'e5a48ef67e857659f2cdab0ba9644fd67c9654239ff94627e7b34dc9c41ec241')
        if (receipt.get('baseline'),receipt.get('baselineDigest')) != (name,baseline):
            raise ValueError('Historical reference differs from 1.4.7.')
        cases = [dict(codec=codec,priorCaptureVersion='1.4.7' if codec=='7z' else version,exactEvidence=True,
                      counts=[1,2,1],readerBytesUnchanged=True,mergeCleanup=True,offlineReindex=True,restored=True) for codec in ('7z','zip6')]
        if receipt.get('pair') != cases:
            raise ValueError('Incomplete native archive or capture evidence.')
        if linux and receipt.get('wayland') != [dict(product=app,mappedFirstWindow=True,shell='xdg_shell',display='Wayland')
                                               for app in ('reader','alternative','analytics')]:
            raise ValueError('Missing native compositor evidence for the first window.')
        if lane == 'linux-tar':
            integration = receipt.get('serverIntegration',{})
            targets = {'threadshelf':'33b824901c19cc18628f525e656f86ef7fad61a0','threadshelf-enhanced':'fdd3f9b1a6ee902e7d218981a2ef405ea5f21875'}
            adapters = {'reader':digest(source_root/'apps/reader/src/core/server.mjs'),'alternative':digest(source_root/'apps/alternative/core/server.cjs')}
            servers = integration.get('servers',[])
            if (integration.get('passed') is not True or integration.get('adapterSha256') != adapters or len(servers)!=len(targets)
                    or {s.get('package'):s.get('commit') for s in servers} != targets or any(s.get('version')!='1.5.0'
                    or type(s.get('checks')) is not int or s['checks']<19 or s.get('adapters')!='extracted package adapters' for s in servers)):
                raise ValueError('Require both exact server releases qualified with packaged search adapters.')
        if lane == 'ubuntu-deb':
            if receipt.get('host') != {'id':'ubuntu', 'versionId':'24.04', 'codename':'noble'}:
                raise ValueError('The installed DEB receipt must identify an Ubuntu 24.04 Noble host.')
            if receipt.get('installed') != {a:'/usr/bin/threadshelf-local-'+a for a in APPS}:
                raise ValueError('Missing installed native entry-point evidence on Ubuntu 24.04.')
            packages = {app:dict(name='threadshelf-local-'+app, version=version, architecture='amd64',
                                 status='install ok installed') for app in APPS}
            if receipt.get('installation') != {'manager':'apt-get', 'packages':packages}:
                raise ValueError('APT installation and dpkg records for all three candidate DEBs are required.')
        result['compatibility-'+file.name] = file
    return result


def verify_offline_manual(archive_path, source_root, version):
    folder = source_root/'maintainer/verification'/version
    file = folder/'manual-payload-sha256.txt'
    receipt_file = folder/'manual-qualification.json'
    receipt = read_verification_report(receipt_file)
    expected = {}
    for line in file.read_text(encoding='utf-8').splitlines():
        match = re.fullmatch(r'([a-f0-9]{64})  (.+)',line)
        if not match:
            raise ValueError('Malformed manual payload manifest.')
        sha, name = match.groups()
        if ('\\' in name or any(part in ('','.','..') for part in name.split('/')) or name in expected):
            raise ValueError('Unsafe or duplicate manual payload path.')
        expected[name] = sha
    frozen = receipt.get('frozenPayload',{})
    if (not expected or receipt.get('version')!=version or frozen.get('files')!=len(expected)
            or any(frozen.get(check) is not True for check in ('gitArchiveMemberHashesMatch','standaloneWorkingTreeMatches',
                                                              'standaloneOfflineRebuildMatches'))
            or frozen.get('manifestSha256')!=digest(file)):
        raise ValueError('The manual qualification does not match the reviewed manifest.')
    prefix = f'ThreadShelf-Local-Suite-{version}-Manual/'
    actual = {}
    with zipfile.ZipFile(archive_path) as package:
        for entry in package.infolist():
            if not entry.filename.startswith(prefix):
                raise ValueError('Unexpected manual ZIP path.')
            if entry.is_dir():
                continue
            name = entry.filename[len(prefix):]
            if name in actual or name not in expected or (entry.external_attr>>16)&0o170000 == 0o120000:
                raise ValueError('Unexpected, duplicate or linked manual ZIP member.')
            with package.open(entry) as stream:
                actual[name] = hashlib.file_digest(stream,'sha256').hexdigest()
    if actual != expected:
        raise ValueError('Manual ZIP bytes differ from the reviewed full website payload.')
    return file,receipt_file


def require_150_platform_evidence(prefix, app, platform, version, records, gui, ledger):
    if app in ('reader','alternative'):
        cases = gui.get('cases',[])
        if sorted(c.get('archiveType','') for c in cases) != (['ZIP'] if platform=='win32' else ['DEB','TAR']):
            raise ValueError(f'{prefix}: packaged icon importer verification is required.')
        for case in cases:
            icons = case.get('iconImporter',{})
            if (icons.get('publicShapes')!=2280 or icons.get('localOnlyShapes')!=177 or any(icons.get(k) is not True for k in
                    ('settingsControl','nativePickerCancellation','invalidViewerRejected','unchangedCatalogue','packagedPython','catalogueInputs'))):
                raise ValueError(f'{prefix}: packaged icon importer verification is required.')
    privacy = records.get(prefix+'-package-privacy.json',{})
    scanned = privacy.get('assets',{})
    if (privacy.get('passed') is not True or privacy.get('application')!=app or privacy.get('platform')!=platform or
            privacy.get('version')!=version or set(scanned)!={a['name'] for a in ledger} or any(
            scanned[a['name']].get('sha256')!=a['sha256'] or scanned[a['name']].get('textFiles',0)<1 or
            scanned[a['name']].get('appManifests')!=(0 if a['name'].endswith('.html') else 1) for a in ledger)):
        raise ValueError(f'{prefix}: required privacy scan must match every package and preview.')


def write_evidence_member(archive, name, content):
    """Keep release evidence identical across downloads and publication retries."""
    member = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
    member.create_system = 3
    member.external_attr = 0o100644 << 16
    member.compress_type = zipfile.ZIP_DEFLATED
    archive.writestr(member, content)


def write_verification_evidence(archive, evidence, version, commit):
    for name, path in sorted(evidence.items()):
        raw = path.read_bytes()
        if ((version, commit, name, hashlib.sha256(raw).hexdigest()) == LEGACY_HOST_CAPTURE):
            if 'host-report-recovery.json' in evidence:
                raise ValueError('The generated recovery receipt must not overwrite original evidence.')
            report = read_verification_report(path, release_identity=(version, commit))
            canonical = (json.dumps(report, indent=2) + '\n').encode('utf-8')
            original_name = 'raw-output/' + name.removesuffix('.json') + '.log'
            write_evidence_member(archive, original_name, raw)
            write_evidence_member(archive, 'verification/' + name, canonical)
            write_evidence_member(archive, 'verification/host-report-recovery.json', json.dumps({
                'version': version, 'commit': commit, 'report': name,
                'original_capture': original_name, 'original_sha256': hashlib.sha256(raw).hexdigest(),
                'report_sha256': hashlib.sha256(canonical).hexdigest(),
                'reason': 'Separate ten native diagnostic lines from the original successful JSON result; '
                          'all release validation requirements remain enforced.'}, indent=2) + '\n')
        else:
            write_evidence_member(archive, 'verification/' + name, raw)


def release_title(version):
    suffix = {
        '1.4.2': ' — SVG previews and upstream 1.4.1 search patch',
        '1.4.3': ' — Grok and ChatGPT rendering improvements',
        '1.4.4': ' — Isolated HTML previews and duplicate cleanup',
        '1.4.5': ' — Faster archive merging and improved code previews',
        '1.4.6': ' — Reliable Reader imports and bounded Analytics',
        '1.4.7': ' — Reading controls and rendering',
        '1.5.0': ' — Rich reading, archive compatibility and server search',
    }.get(version, '')
    return f'ThreadShelf Local Suite {version}{suffix}'


def build_runtime_source_update(output, version, root=ROOT):
    """Build the tagged, hash-pinned source supplement before packaging assets.

    Older historical tags predate this companion. Current releases must supply
    it; missing provenance or an unsuccessful builder cannot silently omit it.
    """
    if tuple(map(int, version.split('.'))) < (1, 4, 3):
        return None
    directory = root / 'maintainer/runtime-source-update'
    manifest_path = directory / 'manifest.json'
    builder = directory / 'build-source-update.py'
    updater = directory / 'update-runtime-sources.py'
    for path in (directory, manifest_path, builder, updater):
        if path.is_symlink() or not (path.is_dir() if path == directory else path.is_file()):
            raise ValueError('The tagged runtime source-update inputs are required.')
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    electron = manifest.get('electron_version')
    if (manifest.get('schema_version') != 1 or manifest.get('suite_version') != version
            or not isinstance(electron, str) or not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', electron)):
        raise ValueError('Runtime source-update manifest identity does not match the release.')
    for app in APPS:
        package = json.loads((root / 'apps' / app / 'package.json').read_text(encoding='utf-8'))
        if package.get('devDependencies', {}).get('electron') != electron:
            raise ValueError(f'{app}: runtime source-update Electron version differs from the package.')
    if any(output.iterdir()):
        raise ValueError('Build runtime source update in an empty release output directory.')
    receipt = json.loads(run(sys.executable, builder, '--out', output.resolve(), '--version', version, cwd=root))
    name = f'ThreadShelf-Local-Suite-{version}-Runtime-Source-Update.tar.gz'
    path = output / name
    if (not isinstance(receipt, dict) or any(receipt.get(key) != value for key, value in {
            'schema': 'threadshelf-runtime-source-update-v1', 'version': version,
            'electron': electron, 'file_name': name, 'manifest_sha256': digest(manifest_path)}.items())
            or receipt.get('verified') is not True):
        raise ValueError('Runtime source-update builder verification is missing or stale.')
    if ({p.name for p in output.iterdir()} != {name} or path.is_symlink() or not path.is_file()
            or not 0 < path.stat().st_size < 2_000_000_000
            or type(receipt.get('bytes')) is not int or path.stat().st_size != receipt['bytes']
            or digest(path) != receipt.get('sha256')):
        raise ValueError('Runtime source-update output bytes do not match the verified archive.')
    # Inspect without extraction. The companion contains source archives and
    # regular updater/data files; it must never install links or traversal paths.
    required = {'runtime-source-update/manifest.json': manifest_path,
                'runtime-source-update/update-runtime-sources.py': updater}
    seen, verified, total = set(), set(), 0
    with tarfile.open(path, 'r:gz') as archive:
        for member in archive:
            name = member.name.rstrip('/')
            components = name.split('/')
            if (name in seen or len(seen) >= 100000 or components[0] != 'runtime-source-update'
                    or any(part in ('', '.', '..') or '\\' in part or ':' in part for part in components)
                    or not (member.isdir() or member.isfile()) or member.size < 0):
                raise ValueError('Runtime source-update archive contains an unsafe or duplicate member.')
            seen.add(name); total += member.size
            if total > 4 * 1024 * 1024 * 1024:
                raise ValueError('Runtime source-update archive exceeds its inspection limit.')
            if name in required:
                source = required[name]
                if not member.isfile() or member.size != source.stat().st_size:
                    raise ValueError('Runtime source-update provenance does not match the tagged inputs.')
                stream = archive.extractfile(member)
                if stream is None or hashlib.sha256(stream.read()).hexdigest() != digest(source):
                    raise ValueError('Runtime source-update provenance does not match the tagged inputs.')
                verified.add(name)
    if verified != set(required):
        raise ValueError('Runtime source-update archive is missing its tagged manifest or offline updater.')
    return receipt


def release_notes(version, repository):
    base = f'https://github.com/{repository}/releases/download'
    source_update = (f'- [Runtime source update]({base}/v{version}/ThreadShelf-Local-Suite-{version}-Runtime-Source-Update.tar.gz): verified changed runtime sources and an offline updater, used with all six original [v1.3.0 runtime source parts and matching metadata](https://github.com/{repository}/releases/tag/v1.3.0). Assemble the historical base without applying its old Electron patches, then follow the update instructions.\n'
                     if tuple(map(int, version.split('.'))) >= (1, 4, 3) else '')
    manual_scope = ('The offline manual is refreshed from the current manual website, including editable sources and corrected davoda1 attribution. Its content version remains 1.4.5 for this fix release.'
                    if tuple(map(int, version.split('.'))) >= (1, 4, 6)
                    else 'The offline manual includes the 1.4.5 cleanup, code presentation and preview controls; existing screenshots retain their original provenance.'
                    if tuple(map(int, version.split('.'))) >= (1, 4, 5)
                    else 'The offline manual includes the 1.4.4 controls and safety boundaries; existing screenshots retain their original provenance.'
                    if tuple(map(int, version.split('.'))) >= (1, 4, 4)
                    else 'The offline manual and screenshots retain their original 1.4.0 provenance; current rendering behavior is documented in the application READMEs and support notes.')
    qualified = tuple(map(int, version.split('.'))) >= (1, 5, 0)
    if qualified:
        manual_scope = f'The offline manual shows the public {version} Linux desktop applications in 44 screenshots covering Reader (18), Analytics (13) and Alternative (13). Six more show the matching Reader and Analytics browser Previews and Alternative Demo. After extracting it, open `ThreadShelf-Local-Suite-{version}-Manual/index.html`.'
        improvements = f'''- Reader recognizes the same server conversation across supported provider aliases and archive-member names. It retains local-only conversations, provenance, bookmarks and reading positions when reconciling copies. Reader and Analytics can open their first native Wayland window when the compositor delays its first paint.
- Reader and Alternative display saved charts, responsive layouts, checklists and message-specific carousels. Browse the field-kit and survey notebooks in Alternative’s offline Demo. Both desktop apps include 2,280 icons. Import a matching local export viewer from Settings to use all 2,457 on that computer.
- Analytics reads committed Reader archives and retained public captures, including full-text evidence. Archive copying, cleanup and offline reindexing are covered by paired release checks for both supported archive compression profiles.
- The search patch supports exact upstream ThreadShelf 1.5.0, 1.4.1 and 1.3.0 sources. ThreadShelf Enhanced 1.5.0 already serves the paginated search endpoint. Reader and Alternative use the same search contract.
- All three applications run on Electron 45.7.0. Build with Node.js 26.15.0 and managed npm 12.2.3. Both reading applications ship the updated Mermaid, DOMPurify and KaTeX bundle.'''
    elif tuple(map(int, version.split('.'))) >= (1, 4, 7):
        improvements = f'''- Improve archived ChatGPT link previews, badges, inline layouts, supported local widgets and slider expressions, chart rings and values, saved raster attachments and timestamps. Keep source copying, literal code, offline rendering and existing image and preview protections.
- Add optional visual hiding of intermediate JSON-only assistant responses in Reader Local/Server and Alternative. Omit eligible search hits only after the ordinary query returns; preserve indexing, ranking, totals, dates, sorting, pagination, analytics and archived data. Work is limited to the current result page and toggling reuses its visibility decisions.
- Add a themed Reader header with neutral, aligned SVG controls beside Close. Roll up/down over 240 ms to a 40 px title/provider/date strip and remember the last position across conversations, Local/Server switches and restarts. Respect the existing motion preference.
- Align all three application versions and About metadata at **{version}**. Retain the 1.4.6 Analytics behavior, public profiles and storage formats, pinned runtimes/dependencies, and existing tests and GitHub workflows.'''
    elif tuple(map(int, version.split('.'))) >= (1, 4, 6):
        improvements = f'''- Restore Analytics imports from the current public Reader archive, including retained history, collection changes and cleanup/deduplication operations. Capture validates a coherent committed publication without changing Reader files.
- Process conversations incrementally into owned SQLite captures and perform exact analysis on disk. Replace the archive-wide object counter and whole-dataset renderer transfer with per-document validation, bounded result pages and streamed exports. The analytical worker heap ceiling remains **2 GiB**; disk space, processing time and individual-document safety limits still apply.
- Preserve the public edition's full text on owned disk storage, excerpt/full-text search semantics, safe Markdown/code evidence, historical evidence and explicit private-text exports. Migrate valid completed public captures without requiring the original Reader source or discarding settings and retained history.
- Compare logical Reader data when detecting changes, so checkpoints, recompression and nonanalytical housekeeping do not create false stale alerts. Preserve the last complete result when a refresh fails.
- Show phase-specific progress and detailed import/startup errors, recover missing reports on Retry, and keep model-filter searches independent. Keep the established layout, public profiles and unversioned operating-system window titles.
- Align all three desktop applications at **{version}** and refresh the pinned Node LTS and stable Electron runtime. Reader and Alternative retain their 1.4.5 application features, including rendering, speech and isolated HTML-preview protections.'''
    elif tuple(map(int, version.split('.'))) >= (1, 4, 5):
        improvements = f'''- Merge and deduplicate Reader imports and server copies as they are processed, with bounded worker concurrency and visible progress. Within a collection, reliable providers match by provider and conversation ID; distinct IDs remain separate even when titles or prompts match. VeniceAI uses content-aware matching because its IDs are unreliable. Identical records and supported shorter histories consolidate into the complete survivor while saved references follow it.
- Correct Grok single-unanswered-prompt cleanup, clarify the separate option for providers that are not Grok, and improve cleanup progress, review reopening and size alignment.
- Keep complete HTML previews inside their code block during initial display, resizing, zooming and scrolling. The preview uses the available width at a 16:9 aspect ratio without an extra HTML frame or margin, and loading stays transparent. Failed previews restore Code mode.
- Add optional **Wrap long code lines** and **Show code line numbers** preferences under Reading, both disabled by default. Line numbers are display-only and appear only in Code mode; HTML, SVG, Mermaid and chart rendering retain their own layout. Copying and export retain the original source.
- Retain isolated, temporary native HTML previews with Chromium sandboxing, no Node.js or application APIs, and the existing guarded public-HTTPS resource policy. Code is selected initially; preview resources remain controlled by the existing external-resource preference.
- Preserve public application identities, profile locations, image-request isolation and archive formats. Analytics is rebuilt at **{version}** without application-functionality or dependency changes; all three applications retain the existing pinned runtime and toolchain.'''
    elif tuple(map(int, version.split('.'))) >= (1, 4, 4):
        improvements = f'''- Render bounded inline HTML/CSS formatting in ordinary conversation text and theme-aware VeniceAI `^1^` citation badges. Code, math, original message copying and existing Grok/ChatGPT rendering retain their source-preserving behavior.
- Preview eligible complete HTML5 code blocks in a separate temporary, sandboxed native view. Code is selected initially; Render permits embedded page JavaScript only inside that isolated preview, without Node.js or application APIs. Copy and download retain the original source.
- Add a Reading preference for external HTML-preview resources, enabled by default. A guarded public-HTTPS path rejects local/private destinations and unsupported protocols. Disabling it tears down active previews and blocks further external requests. Permission requests, popups, downloads and automatic navigation remain restricted.
- Add Reader duplicate cleanup under Database Manager, with automatic checks and a separate manual review. Matching preserves collection, provider, model, attachment and answered-branch differences; exact duplicates and supported shorter histories consolidate while saved references follow the survivor. Stale reviews cannot be applied to changed archives.
- Handle Grok prompt-only and unanswered export variants conservatively. Prompt-only cleanup for other providers is an independent option, disabled by default and confirmed before automatic use.
- Preserve public application identities, profile locations, image-request isolation and archive formats. Analytics is rebuilt at **{version}** without application-functionality or dependency changes; all three applications retain the existing pinned runtime and toolchain.'''
    else:
        improvements = f'''- Render Grok XML/custom elements, citation markers, saved cards, image/file/media references and artifacts as bounded archive content with SVG icons. Unknown or incomplete records retain readable, inspectable fallbacks; source URLs are resolved only from matching saved metadata.
- Expand ChatGPT citation/file-citation markers, saved filenames and line ranges, entities, source lists, archived widget envelopes, nested markers and chart data adapters. Supported chart data is rendered locally as SVG.
- Preserve original message/code copying and literal code examples. Archived tools, tasks, HTML and interactive components remain passive and never execute. Existing Markdown, math, Mermaid, SVG previews, image controls and TTS remain available.
- Bound repeated card metadata and parser output. Reader authorizes only referenced, exactly matched Grok image metadata through its existing image loading and network policy.
- Fix three Reader resource-exhaustion paths: oversized Ollama responses/progress, repeated backup-content expansion and forged ZIP read lengths.
- Refresh the selected runtime, build-tool and parser dependencies recorded in the tagged manifests. Analytics is rebuilt at **{version}** with the aligned toolchain; its application functionality and persisted formats are unchanged.'''
    if qualified:
        native_summary = 'The verification report and evidence ZIP identify the exact Windows ZIP, Linux TAR.GZ and Ubuntu 24.04 installed DEB combinations, their package digests and their results.'
        deb_scope = 'DEB qualification covers installation and the first Wayland window of each application on Ubuntu 24.04 Noble.'
    else:
        native_summary = 'All six Windows/Linux package jobs passed their archive, native runtime and GUI gates before publication.'
        deb_scope = 'DEB payloads are validated and exercised after extraction; system-wide installation and every Linux distribution are not claimed tested.'
    return f'''Reader, Analytics and Alternative are now **{version}**.

{improvements}
- Retain the optional [search patches for supported upstream ThreadShelf versions](https://github.com/{repository}/tree/v{version}/server-patch). {manual_scope}
- Windows portable ZIPs contain the application EXE at their root. Linux TAR.GZ packages contain a root native binary; DEB packages install a real native executable in `/usr/bin`.

Choose one of the nine native packages for your application and OS. Analytics also has new **{version}** Windows and Linux packages. The Reader Preview and Alternative Demo HTML files provide offline demonstrations using synthetic data. Missing metadata or assets in an export cannot be reconstructed. Native packages include their runtime and do not require Node.js or npm.

{native_summary} See `ThreadShelf-Local-Suite-{version}-Verification.md` and the matching evidence ZIP for exact checks and limits. Independent Checks workflow results are reported separately and are not inferred here. Verify downloads using the single **SHA256SUM.txt**.

The release includes the exact tagged suite source as ZIP and TAR.GZ. Versioned dependency notices identify the corresponding source coverage, exact pins and retrieval/build instructions:

{source_update}- [Electron source access](https://github.com/{repository}/blob/v{version}/apps/reader/licenses/ELECTRON-SOURCE-ACCESS.md) and [ONNX source access](https://github.com/{repository}/blob/v{version}/apps/reader/licenses/ONNX-SOURCE-ACCESS.md).
- [Native sharp/libvips sources (v1.0.0)]({base}/v1.0.0/ThreadShelf-Local-Suite-1.0.0-Native-Sources.tar.gz), with the [v1.0.0 checksum manifest]({base}/v1.0.0/SHA256SUM.txt).

For multipart source companions, keep every numbered source part with its matching metadata/assembler ZIP and verify it against its original release manifest. Speech payloads include their own notices, voice attribution and corresponding GPL source archives. Windows packages remain unsigned. {deb_scope} Remote speech services require a configured endpoint and any credentials required by that provider; their availability and output are not verified by the offline package gates.
'''


def assemble(artifacts, output, tag, repository, run_url, root=ROOT):
    version = version_for_tag(tag, root)
    commit = run('git', 'rev-parse', 'HEAD', cwd=root)
    if run('git', 'rev-parse', f'refs/tags/{tag}^{{commit}}', cwd=root) != commit:
        raise ValueError('Checkout HEAD must be the exact release tag.')
    assets, evidence, summaries = collect_inputs(artifacts, version, commit)
    qualified = tuple(map(int,version.split('.'))) >= (1,5,0)
    if qualified:
        evidence.update(compatibility_receipts(artifacts.parent/'qualification', assets, version, commit, root))
    output.mkdir(parents=True, exist_ok=True)
    if any(output.iterdir()):
        raise ValueError('Use an empty release output directory.')
    source_update = build_runtime_source_update(output, version, root)
    for name, source in assets.items():
        try:
            os.link(source, output / name)
        except OSError:
            shutil.copyfile(source, output / name)
    stem = f'ThreadShelf-Local-Suite-{version}'
    for fmt, suffix in [('zip', '.zip'), ('tar.gz', '.tar.gz')]:
        run('git', 'archive', f'--format={fmt}', f'--prefix={stem}-Source/',
            f'--output={output / (stem + "-Source" + suffix)}', commit, cwd=root)
    # A subtree archive lacks the parent attributes and commit timestamp.
    # Preserve the frozen bytes and reuse the tag's commit time on retries.
    tagged_time = run('git', 'show', '-s', '--format=%cI', commit, cwd=root)
    run('git', '-c', 'core.autocrlf=false', 'archive', '--format=zip', f'--mtime={tagged_time}', f'--prefix={stem}-Manual/',
        f'--output={output / (stem + "-Manual.zip")}', f'{commit}:docs', cwd=root)
    with zipfile.ZipFile(output / (stem + '-Verification-Evidence.zip'), 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        write_verification_evidence(archive, evidence, version, commit)
        if qualified:
            for file in verify_offline_manual(output/(stem+'-Manual.zip'), root, version):
                write_evidence_member(archive,'verification/'+file.name,file.read_bytes())
        if source_update:
            write_evidence_member(archive, 'verification/runtime-source-update.json', json.dumps(source_update, indent=2) + '\n')
    rows = '\n'.join(f'| {s["application"].title()} | {s["platform"]} | PASS | Executed |'
                     for s in summaries)
    update_report = (f'The attached [runtime source update](https://github.com/{repository}/releases/download/{tag}/{source_update["file_name"]}) was built from the tagged source manifest and its pinned upstream inputs. Its archive SHA-256 is `{source_update["sha256"]}`; the evidence ZIP includes its verified build receipt. Use it with all six original v1.3.0 runtime source parts and metadata, assembling that base without applying the old Electron patches. The update provides the changed runtime sources and offline update instructions.\n\n'
                     if source_update else '')
    preview_report = ('\nNative HTML preview isolation is exercised on Windows and Linux for Reader and Alternative. Reader also runs preview-control layout checks on both hosts. Linux inline-formatting checks require four light/dark and narrow/wide views without network requests or page errors. Reader duplicate-cleanup checks use its actual native application and synthetic archive, cover confirmation and selected cleanup, and inspect at least 80 settings/review layouts across the supported locales. Alternative native Linux crash-reporting checks require no native reporter startup, upload-setting changes, captured requests or crash files. These focused native source harnesses use the same hash-verified Electron runtime as the packages; packaged GUI execution remains a separate required gate.\n'
                      if tuple(map(int, version.split('.'))) >= (1, 4, 4) else '')
    if tuple(map(int, version.split('.'))) >= (1, 4, 5):
        preview_report += '\nBoth native hosts additionally require all four code-presentation preference combinations, source-only copying, logical line numbers, wrapping and absence of gutters in rendered HTML/SVG/Mermaid. Alternative also exercises production export and preference persistence across restart. Initial placement, full-width 16:9 sizing and containment while scrolling must pass for both applications. Paired spacing comparisons cover at least 32 Reader and 64 Alternative layouts per host, including code, SVG, Mermaid and charts. The Linux Reader cleanup-review lifecycle harness requires eight checks and 42 geometry observations across all five locales and both themes, covering progress, close/reopen, cancellation, size alignment and completion warnings. These source harnesses supplement the separate unchanged-package GUI and speech gates; they do not replace them.\n'
    legacy_report = ('If the original v1.4.4 Linux host capture contains native diagnostics, only its exact reviewed hash is accepted. The evidence ZIP includes the clean report, the byte-for-byte original under `raw-output/`, and a recovery receipt binding both hashes to the tagged commit. Every application, security and package-integrity gate still applies.\n'
                     if (version, commit) == LEGACY_HOST_CAPTURE[:2] else '')
    analytics_scope = ('Analytics uses incremental owned captures and disk-based exact analysis while preserving public text evidence and search. Existing public profile and Reader archive/schema identities remain supported.'
                       if tuple(map(int, version.split('.'))) >= (1, 4, 6)
                       else 'Analytics functionality and the existing application storage/schema identifiers are unchanged.')
    if qualified:
        qualification_report = f'''### Paired archives, servers and offline manual

The three compatibility receipts bind their results to these exact package digests. Reader and Analytics opened both supported archive profiles, checked retained public captures and full-text evidence, and exercised merge, cleanup, offline reindex and restoration. The Linux TAR.GZ lane also used the extracted Reader and Alternative adapters against patched upstream ThreadShelf 1.5.0 and unmodified Enhanced 1.5.0. Both Linux packaging lanes observed the first Wayland window of each application. The Ubuntu 24.04 Noble lane installed all three DEBs using APT, verified their dpkg versions and exercised the installed `/usr/bin` entry points.

The manual ZIP passed a member-by-member SHA-256 comparison with the frozen site. Extract the archive and open `ThreadShelf-Local-Suite-{version}-Manual/index.html`. The evidence ZIP includes the reviewed manifest and the independent offline rebuild result.
'''
        platform_scope = 'Windows x64, Linux portable and an Ubuntu 24.04 Noble amd64 DEB installation were exercised with synthetic fixtures.'
    else:
        qualification_report = ''
        platform_scope = 'Hosted Windows x64 and Ubuntu amd64 runners were used; other OS versions and real user archives were not exhaustively tested.\n- DEB payloads were extracted and exercised; system-wide DEB installation is not claimed.'
    report = f'''# ThreadShelf Local Suite {version} verification

Tag: `{tag}`

Commit: `{commit}`

Package workflow: {run_url}

This report is generated only after all six package jobs complete successfully. Input ledgers bind every published package and HTML preview to the exact tagged commit and SHA-256 digest. Nine native packages and two HTML previews were collected; two suite source archives and the offline manual ZIP were created using `git archive` from that commit.

| Application | Native host | Package/runtime validation | Native GUI |
| --- | --- | --- | --- |
{rows}

The evidence ZIP contains each original validator, native GUI and publication ledger JSON; Reader additionally includes its packaged-storage checks. Reader and Alternative execute their packaged CPU speech module and bundled workers for buffered and streaming inference on each native host. Package jobs run the source tests, build steps and native validators. The Linux Reader and Alternative jobs also run the focused MathJax/file-citation and Grok/ChatGPT compatibility browser checks before publication. The new compatibility gates require four successful layout/theme views per suite, with no unsolicited requests or page errors. HTML previews are generated from the tagged application sources; they are demonstrations with synthetic data, not substitutes for native tests.
{legacy_report}{preview_report}
{qualification_report}
The independent Checks workflow has its own status and is not asserted successful by this report. The local implementation review is [recorded at the tag](https://github.com/{repository}/blob/{tag}/maintainer/REVIEW-{version}.md).

## Limits

- {platform_scope}
- Focused rendering checks use synthetic test harnesses and test-only browser flags. The separate packaged-GUI validators check the application builds with Chromium's sandbox enabled.
- Windows packages are unsigned. No byte-identical rebuild of Electron/ONNX is claimed.
- {analytics_scope}
- Speech checks exercise bundled CPU engines with synthetic text. External provider accounts and real remote-service availability are not tested by these offline gates.

## Sources and checksums

{update_report}Use this release's `SHA256SUM.txt` for every attached asset, including the bundled manual and runtime source update. The exact tagged package manifests, lockfiles and toolchain manifests record the release dependency versions. Consult the tagged [Electron](https://github.com/{repository}/blob/{tag}/apps/reader/licenses/ELECTRON-SOURCE-ACCESS.md) and [ONNX](https://github.com/{repository}/blob/{tag}/apps/reader/licenses/ONNX-SOURCE-ACCESS.md) source notices for version-specific source coverage and instructions. The unchanged native sharp/libvips source companion remains at v1.0.0 with its original manifest. Speech models, runtimes and sources are pinned in each application's `tts/cpu/assets-manifest.json`, with notices and corresponding GPL sources retained in the packaged speech payload.
'''
    (output / (stem + '-Verification.md')).write_text(report, encoding='utf-8')
    ledger = [{'name': p.name, 'bytes': p.stat().st_size, 'sha256': digest(p)} for p in sorted(output.iterdir())]
    (output / 'SHA256SUM.txt').write_text(''.join(f'{a["sha256"]}  {a["name"]}\n' for a in ledger))
    ledger.append({'name': 'SHA256SUM.txt', 'bytes': (output / 'SHA256SUM.txt').stat().st_size,
                   'sha256': digest(output / 'SHA256SUM.txt')})
    return version, ledger


def verify_uploaded(remote, tag, ledger):
    if (remote.get('tag_name') != tag or len(remote.get('assets', [])) != len(ledger)
            or {a['name'] for a in remote.get('assets', [])} != {a['name'] for a in ledger}):
        raise ValueError('Uploaded release asset names do not match the complete local ledger.')
    uploaded = {a['name']: a for a in remote['assets']}
    for asset in ledger:
        found = uploaded[asset['name']]
        if (found.get('state') != 'uploaded' or found.get('size') != asset['bytes']
                or found.get('digest') != 'sha256:' + asset['sha256']):
            raise ValueError(f'Uploaded asset size/digest not verified: {asset["name"]}')


def validate_release_identity(remote, release_id, tag):
    if not isinstance(release_id, int) or isinstance(release_id, bool) or release_id < 1:
        raise ValueError('GitHub must return a positive numeric release ID.')
    if not isinstance(remote, dict) or remote.get('id') != release_id or remote.get('tag_name') != tag:
        raise ValueError('Resolved GitHub release identity does not match the requested tag.')
    return remote


def read_release(repository, release_id, tag):
    validate_release_identity({'id': release_id, 'tag_name': tag}, release_id, tag)
    remote = json.loads(run('gh', 'api', f'repos/{repository}/releases/{release_id}'))
    return validate_release_identity(remote, release_id, tag)


def resolve_release(repository, tag):
    """Authenticated listing includes drafts that the tag endpoint can omit."""
    matches = []
    for page in range(1, 11):
        records = json.loads(run('gh', 'api', f'repos/{repository}/releases?per_page=100&page={page}'))
        if not isinstance(records, list):
            raise ValueError('GitHub release listing did not return an array.')
        matches.extend(record for record in records if record.get('tag_name') == tag)
        if len(records) < 100:
            break
    else:
        raise ValueError('Release lookup exceeded its bounded 1,000-release limit.')
    if len(matches) > 1:
        raise ValueError('Multiple GitHub releases use this tag; refusing an ambiguous update.')
    if not matches:
        return None
    return read_release(repository, matches[0].get('id'), tag)


def publication_event_allowed(tag, environment=os.environ):
    pushed_tag = (environment.get('GITHUB_EVENT_NAME') == 'push'
                  and environment.get('GITHUB_REF') == 'refs/tags/' + tag)
    verified_recovery = (environment.get('GITHUB_EVENT_NAME') == 'workflow_dispatch'
                         and environment.get('GITHUB_REF') == 'refs/heads/master'
                         and environment.get('GITHUB_WORKFLOW') == 'Publish validated release'
                         and environment.get('RELEASE_TAG') == tag)
    return pushed_tag or verified_recovery


def verify_remote_tag(repository, tag, commit):
    """Bind publication to the tested commit, including annotated tag chains."""
    if not isinstance(commit, str) or not re.fullmatch(r'[0-9a-f]{40}', commit):
        raise ValueError('The full tested commit is required before publication.')
    reference = json.loads(run('gh', 'api', f'repos/{repository}/git/ref/tags/{tag}'))
    if not isinstance(reference, dict) or reference.get('ref') != 'refs/tags/' + tag:
        raise ValueError('The release tag must already exist in the remote repository.')
    target, seen = reference.get('object'), set()
    for _ in range(8):
        if (not isinstance(target, dict) or target.get('type') not in ('tag', 'commit')
                or not isinstance(target.get('sha'), str)
                or not re.fullmatch(r'[0-9a-f]{40}', target['sha'])):
            raise ValueError('The remote release tag has an invalid Git object.')
        if target['type'] == 'commit':
            if target['sha'] != commit:
                raise ValueError('The remote release tag changed from the tested commit; refusing publication.')
            return
        if target['sha'] in seen:
            break
        seen.add(target['sha'])
        annotated = json.loads(run('gh', 'api', f'repos/{repository}/git/tags/{target["sha"]}'))
        target = annotated.get('object') if isinstance(annotated, dict) else None
    raise ValueError('The remote release tag contains a cyclic or excessive annotated-tag chain.')


def create_draft(repository, tag, version, notes):
    reference = json.loads(run('gh', 'api', f'repos/{repository}/git/ref/tags/{tag}'))
    if reference.get('ref') != 'refs/tags/' + tag:
        raise ValueError('The release tag must already exist in the remote repository.')
    request = notes.with_name(f'{tag}-release-create.json')
    request.write_text(json.dumps({'tag_name': tag, 'draft': True,
        'name': release_title(version), 'body': notes.read_text(encoding='utf-8')}), encoding='utf-8')
    remote = json.loads(run('gh', 'api', '--method', 'POST', f'repos/{repository}/releases',
        '--header', 'Content-Type: application/json', '--input', request))
    validate_release_identity(remote, remote.get('id') if isinstance(remote, dict) else None, tag)
    if remote.get('draft') is not True:
        raise ValueError('GitHub did not return the requested draft release.')
    # Use the creation response: release listings can lag behind a successful POST.
    return remote


def upload_assets(output, repository, current, ledger):
    release_id = current['id']
    assets = current.get('assets', [])
    existing = {asset['name']: asset for asset in assets}
    expected_names = {asset['name'] for asset in ledger}
    if len(existing) != len(assets) or set(existing) - expected_names:
        raise ValueError('The draft contains duplicate or unexpected release assets.')
    for asset in ledger:
        previous = existing.get(asset['name'])
        if previous is not None:
            if (previous.get('state') == 'uploaded' and previous.get('size') == asset['bytes']
                    and previous.get('digest') == 'sha256:' + asset['sha256']):
                print(f'Reusing verified asset: {asset["name"]}', flush=True)
                continue
            asset_id = previous.get('id')
            if not isinstance(asset_id, int) or isinstance(asset_id, bool) or asset_id < 1:
                raise ValueError('GitHub must return a positive numeric asset ID before replacement.')
            run('gh', 'api', '--method', 'DELETE', f'repos/{repository}/releases/assets/{asset_id}')
        # gh api streams --input from disk, including multi-gigabyte packages.
        endpoint = (f'https://uploads.github.com/repos/{repository}/releases/{release_id}/assets'
                    f'?name={quote(asset["name"], safe="")}')
        print(f'Uploading asset: {asset["name"]}', flush=True)
        uploaded = json.loads(run('gh', 'api', '--method', 'POST', endpoint,
            '--header', 'Content-Type: application/octet-stream',
            '--header', f'Content-Length: {asset["bytes"]}', '--input', output / asset['name']))
        verify_uploaded({'tag_name': current['tag_name'], 'assets': [uploaded]}, current['tag_name'], [asset])


def publish(output, tag, repository, version, ledger, *, commit):
    if not publication_event_allowed(tag):
        raise ValueError('Publication requires a tag push or the verified master release-recovery workflow.')
    verify_remote_tag(repository, tag, commit)
    notes = output.parent / f'{tag}-release-notes.md'
    notes.write_text(release_notes(version, repository), encoding='utf-8')
    current = resolve_release(repository, tag)
    if current is not None and current.get('draft') is not True:
        # A retry of already published identical bytes is harmless. Never
        # partially replace a live release if a rebuild produced new bytes.
        verify_uploaded(current, tag, ledger)
        return
    if current is None:
        current = create_draft(repository, tag, version, notes)
    release_id = current['id']
    upload_assets(output, repository, current, ledger)
    remote = read_release(repository, release_id, tag)
    verify_uploaded(remote, tag, ledger)
    # A tag can move while multi-gigabyte draft assets are uploading. Never
    # publish their tested commit under a different current tag target.
    verify_remote_tag(repository, tag, commit)
    update = output.parent / f'{tag}-release-update.json'
    update.write_text(json.dumps({'draft': False, 'make_latest': 'true',
        'name': release_title(version), 'body': notes.read_text(encoding='utf-8')}), encoding='utf-8')
    published = json.loads(run('gh', 'api', '--method', 'PATCH', f'repos/{repository}/releases/{release_id}',
        '--header', 'Content-Type: application/json', '--input', update))
    validate_release_identity(published, release_id, tag)
    if published.get('draft') is not False:
        raise ValueError('GitHub did not confirm publication of the verified release.')
    verify_uploaded(published, tag, ledger)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--record-inputs', type=Path)
    parser.add_argument('--app', choices=APPS)
    parser.add_argument('--platform', choices=('linux', 'win32'))
    parser.add_argument('--artifacts', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT / 'release-assets')
    parser.add_argument('--source-root', type=Path, default=ROOT)
    parser.add_argument('--tag')
    parser.add_argument('--repository', default=os.environ.get('GITHUB_REPOSITORY', 'Davoda1/ThreadShelf-Local-Suite'))
    parser.add_argument('--run-url', default='Not supplied')
    parser.add_argument('--publish', action='store_true')
    args = parser.parse_args()
    if args.record_inputs:
        if not args.app or not args.platform:
            parser.error('--record-inputs requires --app and --platform')
        record_inputs(args.record_inputs.resolve(), args.app, args.platform, args.source_root.resolve())
        return
    if not args.tag or not args.artifacts:
        parser.error('--tag and --artifacts are required for assembly')
    version, ledger = assemble(args.artifacts.resolve(), args.out.resolve(), args.tag, args.repository,
                               args.run_url, args.source_root.resolve())
    if args.publish:
        commit = run('git', 'rev-parse', 'HEAD', cwd=args.source_root.resolve())
        publish(args.out.resolve(), args.tag, args.repository, version, ledger, commit=commit)
    print(f'Assembled {len(ledger)} assets for {args.tag}; all six native validation records passed.')


if __name__ == '__main__':
    main()
