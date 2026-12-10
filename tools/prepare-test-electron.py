#!/usr/bin/env python3
"""Prepare the hash-verified package runtime for native source tests.

Copyright (c) 2026 davoda1. MIT; see ../LICENSE.
Only the optional startup preflight may fetch a missing pinned archive.
"""
import argparse
import importlib.util
import json
import shutil
import subprocess
from pathlib import Path
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--platform', choices=('linux', 'win32'), required=True)
    parser.add_argument('--startup-preflight', action='store_true',
                        help='Fetch the pinned archive if needed and validate native GUI startup before packaging.')
    args = parser.parse_args()
    spec = importlib.util.spec_from_file_location('alternative_package', ROOT / 'apps/alternative/scripts/build.py')
    package = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(package)
    for app in ('reader', 'analytics', 'alternative'):
        manifest = json.loads((ROOT / 'apps' / app / 'package.json').read_text())
        if manifest['devDependencies']['electron'] != package.ELECTRON:
            raise ValueError('The native test runtime must match all application manifests.')
    cache = ROOT / '.cache/electron' / package.ELECTRON
    # Alternative uses a flat cache; @electron/get keeps hash-named subfolders.
    candidates = sorted(cache.rglob(f'electron-v{package.ELECTRON}-{args.platform}-x64.zip'))
    if args.startup_preflight:
        node = shutil.which('node')
        display = shutil.which('xvfb-run') if args.platform == 'linux' else None
        if not node or (args.platform == 'linux' and not display):
            raise ValueError('The startup preflight needs Node and, on Linux, xvfb-run.')
        archive = package.runtime(candidates[0].parent if candidates else cache, args.platform, True)
        with tempfile.TemporaryDirectory(prefix='threadshelf-electron-preflight-') as directory:
            destination = Path(directory)
            package.extract(archive, destination)
            executable = destination / ('electron.exe' if args.platform == 'win32' else 'electron')
            command = [node, str(ROOT / 'tools/check-browser-driver.mjs'), str(executable)]
            subprocess.run(([display, '-a'] if display else []) + command, check=True, timeout=100)
        return
    if not candidates:
        raise ValueError('Build the native package before preparing its test runtime.')
    archive = package.runtime(candidates[0].parent, args.platform, False)
    verification = ROOT / '.verification'
    verification.mkdir(exist_ok=True)
    destination = Path(tempfile.mkdtemp(prefix='native-html-preview-', dir=verification))
    package.extract(archive, destination)
    print(destination / ('electron.exe' if args.platform == 'win32' else 'electron'))


if __name__ == '__main__':
    main()
