#!/usr/bin/env python3
"""Bind a native verification run to the actual packages from its build."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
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
    if lane == 'devuan-deb':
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

def exercise(args):
    windows = args.lane == 'windows-zip'
    devuan = args.lane == 'devuan-deb'
    if windows != (os.name == 'nt') or not windows and sys.platform != 'linux':
        raise ValueError('Native host required')
    selection = json.loads((args.input/'selection.json').read_bytes())
    baseline = args.input/filename('analytics',BASELINE_VERSION,baseline_lane(args.lane))
    if selection['commit'] != args.commit or digest(baseline) != BASELINE[baseline_lane(args.lane)]:
        raise ValueError('Package selection or historical reference changed')
    if devuan:
        release = Path('/etc/os-release').read_text()
        if not re.search(r'^ID=["\']?devuan["\']?$',release,re.M) or not re.search(r'^VERSION_CODENAME=["\']?excalibur["\']?$',release,re.M):
            raise ValueError('Expected Devuan Excalibur')
        run(['dpkg-query','-s','openrc'],stdout=subprocess.DEVNULL)
    with tempfile.TemporaryDirectory(prefix='native-release-') as name:
        temp = Path(name)
        exes, runtimes, installed = {}, {}, {}
        for app in [*(APPS[:2] if windows else APPS),'baseline']:
            product = 'analytics' if app=='baseline' else app
            slug = 'threadshelf-local-'+product
            file = baseline if app=='baseline' else args.input/filename(product,args.version,args.lane)
            if app != 'baseline' and digest(file)!=selection['packages'][file.name]:
                raise ValueError('Selected package bytes changed')
            if devuan and app != 'baseline':
                entry, binary = Path('/usr/bin',slug), Path('/opt',slug,slug)
                status = subprocess.check_output(['dpkg-query','-W','-f=${db:Status-Abbrev} ${Version}',slug],text=True).split()
                if status != ['ii',args.version]:
                    raise RuntimeError('Candidate package is not installed')
                info = (binary.parent/'chrome-sandbox').stat()
                if info.st_uid != 0 or stat.S_IMODE(info.st_mode) != 0o4755:
                    raise RuntimeError('Installed sandbox helper permission mismatch')
                installed[app] = entry.as_posix()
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
    parser.add_argument('lane',choices=['windows-zip','linux-tar','devuan-deb'])
    parser.add_argument('--input',type=Path,required=True)
    parser.add_argument('--output',type=Path,default=Path('qualification'))
    parser.add_argument('--version',required=True)
    parser.add_argument('--commit',required=True)
    args = parser.parse_args()
    (select if args.action=='select' else exercise)(args)
