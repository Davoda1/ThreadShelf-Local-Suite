#!/usr/bin/env python3
"""Bind a native verification run to the actual packages from its build."""
import argparse
import hashlib
import json
import os
import platform
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
import zipfile

ROOT = Path(__file__).resolve().parents[1]
APPS = ('reader','analytics','alternative')
BASELINE_VERSION = '1.4.7'
BASELINE = {'windows-zip':'e5a48ef67e857659f2cdab0ba9644fd67c9654239ff94627e7b34dc9c41ec241',
            'linux-tar':'a81545407023e45505c3fbc57ca860e499ef00cb762d1a322b86c2cdf91c35e5'}

def run(args, **kw):
    subprocess.run(args, check=True, timeout=kw.pop('timeout',600), **kw)

def digest(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

def filename(app, version, lane):
    if lane == 'ubuntu-deb':
        return f'threadshelf-local-{app}_{version}_amd64.deb'
    suffix = 'Windows-x64-Portable.zip' if lane == 'windows-zip' else 'Linux-amd64.tar.gz'
    return f'ThreadShelf-Local-{app.title()}-{version}-{suffix}'

def baseline_lane(lane):
    return lane if lane == 'windows-zip' else 'linux-tar'

def select(args):
    args.input.mkdir(parents=True,exist_ok=True)
    windows = args.lane == 'windows-zip'
    platform, target = ('win32','windows') if windows else ('linux','linux')
    records = {}
    for app in APPS[:2] if windows else APPS:
        with tempfile.TemporaryDirectory() as name:
            temp = Path(name)
            artifact = f'{app}-{target}-{args.version}'
            run(['gh','run','download',os.environ['GITHUB_RUN_ID'],'--repo',os.environ['GITHUB_REPOSITORY'],'--name',artifact,'--dir',temp])
            file = temp / filename(app,args.version,args.lane)
            pub = json.loads((temp/'verification'/f'{app}-{platform}-publication.json').read_bytes())
            if (pub.get('application'),pub.get('version'),pub.get('platform'),pub.get('commit')) != (app,args.version,platform,args.commit):
                raise ValueError('Selected publication came from a different build')
            sha = digest(file)
            if [r for r in pub['assets'] if r['name']==file.name] != [{'name':file.name,'bytes':file.stat().st_size,'sha256':sha}]:
                raise ValueError('Selected package differs from the original publication ledger')
            records[file.name] = sha
            shutil.move(file,args.input/file.name)
    lane = baseline_lane(args.lane)
    baseline = filename('analytics',BASELINE_VERSION,lane)
    run(['gh','release','download','v'+BASELINE_VERSION,'--repo',os.environ['GITHUB_REPOSITORY'],'--pattern',baseline,'--dir',args.input])
    if digest(args.input/baseline) != BASELINE[lane]:
        raise ValueError('Historical reference hash mismatch')
    (args.input/'selection.json').write_text(json.dumps(dict(commit=args.commit,packages=records,baseline=baseline,baselineDigest=BASELINE[lane]))+'\n')

def extract(file,dest):
    dest.mkdir()
    if file.suffix == '.zip':
        with zipfile.ZipFile(file) as package:
            package.extractall(dest)
    else:
        with tarfile.open(file) as package:
            package.extractall(dest,filter='data')

def wayland(node,layout,result,temp):
    runtime = temp/'xdg'
    runtime.mkdir(mode=0o700)
    env = dict(os.environ,XDG_RUNTIME_DIR=str(runtime),XDG_SESSION_TYPE='wayland',WLR_BACKENDS='headless',WLR_RENDERER='pixman',WLR_LIBINPUT_NO_DEVICES='1')
    for key in ('DISPLAY','SWAYSOCK','WAYLAND_DISPLAY'):
        env.pop(key,None)
    config = temp/'sway.conf'
    config.write_text('xwayland disable\noutput * mode 1600x1200\n')
    with subprocess.Popen(['sway','-c',config],env=env) as compositor:
        try:
            end = time.monotonic()+20
            while time.monotonic()<end and compositor.poll() is None:
                sockets = list(runtime.glob('sway-ipc.*.sock'))
                displays = [f for f in runtime.glob('wayland-*') if f.is_socket()]
                if len(sockets)==len(displays)==1:
                    env.update(SWAYSOCK=str(sockets[0]),WAYLAND_DISPLAY=displays[0].name)
                    break
                time.sleep(0.1)
            if 'WAYLAND_DISPLAY' not in env:
                raise RuntimeError('No live native Wayland display')
            run([node,ROOT/'tools/qualify-packaged-pair.mjs','wayland',layout,result],env=env)
        finally:
            compositor.terminate()

def ubuntu_host():
    release = platform.freedesktop_os_release()
    host = {'id': release.get('ID'), 'versionId': release.get('VERSION_ID'),
            'codename': release.get('VERSION_CODENAME')}
    if host != {'id': 'ubuntu', 'versionId': '24.04', 'codename': 'noble'}:
        raise ValueError('Installed DEB qualification requires an Ubuntu 24.04 Noble host')
    if subprocess.check_output(['dpkg', '--print-architecture'], text=True).strip() != 'amd64':
        raise ValueError('Installed DEB qualification requires native amd64')
    return host


def install_ubuntu_packages(files, version):
    for app, file in files.items():
        identity = subprocess.check_output(['dpkg-deb', '--show', '--showformat=${Package} ${Version} ${Architecture}',
                                            file], text=True).split()
        if identity != ['threadshelf-local-' + app, version, 'amd64']:
            raise ValueError(f'{file.name}: candidate DEB control metadata mismatch')
    run(['sudo', '-n', 'env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', 'install', '-y',
         '--no-install-recommends', '--reinstall', *(file.resolve() for file in files.values())], timeout=900)


def installed_ubuntu_package(app, version):
    slug = 'threadshelf-local-' + app
    record = subprocess.check_output(['dpkg-query', '--show', '--showformat=${Package}\t${Version}\t${Architecture}\t${Status}',
                                      slug], text=True).strip().split('\t')
    if record != [slug, version, 'amd64', 'install ok installed']:
        raise RuntimeError(f'{slug}: unexpected installed package status, version or architecture')
    entry, binary = Path('/usr/bin', slug), Path('/opt', slug, slug)
    files = subprocess.check_output(['dpkg-query', '--listfiles', slug], text=True).splitlines()
    for path, mode in ((entry, 0o755), (binary, 0o755), (binary.parent / 'chrome-sandbox', 0o4755)):
        if str(path) not in files:
            raise RuntimeError(f'{path}: path is missing from the installed package manifest')
        info = path.lstat()
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_gid != 0
                or stat.S_IMODE(info.st_mode) != mode):
            raise RuntimeError(f'{path}: expected a root-owned regular file with mode {mode:04o}')
        with path.open('rb') as stream:
            if stream.read(4) != b'\x7fELF':
                raise RuntimeError(f'{path}: expected a native ELF executable')
    return entry, binary, dict(zip(('name', 'version', 'architecture', 'status'), record))


def exercise(args):
    windows = args.lane == 'windows-zip'
    deb = args.lane == 'ubuntu-deb'
    if windows != (os.name == 'nt') or not windows and sys.platform != 'linux':
        raise ValueError('Native host required')
    host = ubuntu_host() if deb else None
    selection = json.loads((args.input/'selection.json').read_bytes())
    baseline = args.input/filename('analytics',BASELINE_VERSION,baseline_lane(args.lane))
    if selection['commit'] != args.commit or digest(baseline) != BASELINE[baseline_lane(args.lane)]:
        raise ValueError('Package selection or historical reference changed')
    apps = APPS[:2] if windows else APPS
    candidates = {app: args.input / filename(app, args.version, args.lane) for app in apps}
    if selection['packages'] != {file.name: digest(file) for file in candidates.values()}:
        raise ValueError('Selected package bytes changed')
    if deb:
        install_ubuntu_packages(candidates, args.version)
    installed_status = {}
    with tempfile.TemporaryDirectory(prefix='native-release-') as name:
        temp = Path(name)
        exes, runtimes, installed = {}, {}, {}
        for app in [*apps, 'baseline']:
            product = 'analytics' if app=='baseline' else app
            slug = 'threadshelf-local-'+product
            file = baseline if app=='baseline' else candidates[app]
            if deb and app != 'baseline':
                entry, binary, installed_status[app] = installed_ubuntu_package(app, args.version)
                installed[app] = str(entry)
            else:
                folder = temp/app
                extract(file,folder)
                entry = binary = folder/(f'ThreadShelf Local {product.title()}.exe' if windows else slug)
            if not entry.is_file() or not binary.is_file():
                raise RuntimeError('Missing native entry for '+app)
            exes[app], runtimes[app] = str(entry),str(binary)
        layout, result = temp/'layout.json',temp/'result.json'
        layout.write_text(json.dumps(dict(executables=exes,runtimeExecutables=runtimes,version=args.version)))
        node = shutil.which('node')
        command = [node,ROOT/'tools/qualify-packaged-pair.mjs','pair',layout,result]
        run(command if windows else ['xvfb-run','-a','-s','-screen 0 1600x1200x24',*command],timeout=1200)
        receipt = dict(selection,lane=args.lane,version=args.version,installed=installed,pair=json.loads(result.read_bytes()))
        if deb:
            receipt['host'] = host
            receipt['installation'] = {'manager': 'apt-get', 'packages': installed_status}
        if args.lane == 'linux-tar':
            server = temp/'server.json'
            run([sys.executable,ROOT/'server-patch/tests/qualify-packaged.py',
                 Path(runtimes['reader']).parent/'resources/app',Path(runtimes['alternative']).parent/'resources/app','--report',server],timeout=1200)
            receipt['serverIntegration'] = json.loads(server.read_bytes())
        if not windows:
            wayland(node,layout,result,temp)
            receipt['wayland'] = json.loads(result.read_bytes())
        args.output.mkdir(parents=True,exist_ok=True)
        (args.output/(args.lane+'.json')).write_text(json.dumps(receipt,indent=2)+'\n')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['select','exercise'])
    parser.add_argument('lane',choices=['windows-zip','linux-tar','ubuntu-deb'])
    parser.add_argument('--input',type=Path,required=True)
    parser.add_argument('--output',type=Path,default=Path('qualification'))
    parser.add_argument('--version',required=True)
    parser.add_argument('--commit',required=True)
    args = parser.parse_args()
    (select if args.action=='select' else exercise)(args)
