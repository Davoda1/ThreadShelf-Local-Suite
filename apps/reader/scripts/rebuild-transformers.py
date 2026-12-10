#!/usr/bin/env python3
"""Create the deterministic local Transformers dependency from verified sources."""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ROOT / 'vendor' / 'transformers'
LOCK = json.loads((VENDOR / 'source-lock.json').read_text())
DESTINATION = VENDOR / 'transformers-4.3.2-onnx-1.31.1.tgz'

with tempfile.TemporaryDirectory(prefix='threadshelf-transformers-') as temporary:
    generated = Path(temporary) / 'dist'
    subprocess.run(['node', str(ROOT / 'scripts/build-transformers-runtime.mjs'), str(generated)], cwd=ROOT, check=True)
    members = {'package.json': (VENDOR / 'package-template.json').read_bytes(),
               'THREADSHELF-BUILD.md': (VENDOR / 'README.md').read_bytes()}
    for relative in LOCK['sourceFiles']:
        content = (VENDOR / 'source' / relative).read_bytes()
        assert hashlib.sha256(content).hexdigest() == LOCK['sourceFiles'][relative]
        members[relative] = content
    members['src/utils/hub.js'] = (generated / 'privacy-hub.js').read_bytes()
    for path in generated.iterdir():
        if path.name != 'privacy-hub.js':
            members['dist/' + path.name] = path.read_bytes()
    with DESTINATION.open('wb') as target:
        with gzip.GzipFile(filename='', mode='wb', fileobj=target, compresslevel=9, mtime=0) as compressed:
            with tarfile.open(fileobj=compressed, mode='w|', format=tarfile.GNU_FORMAT) as archive:
                for relative, content in sorted(members.items()):
                    entry = tarfile.TarInfo('package/' + relative)
                    entry.size = len(content)
                    entry.mode = 0o644
                    entry.mtime = entry.uid = entry.gid = 0
                    entry.uname = entry.gname = ''
                    archive.addfile(entry, io.BytesIO(content))
        target.flush()
        os.fsync(target.fileno())
    report = json.loads((generated / 'threadshelf-build.json').read_text())
    report.update({'archive': DESTINATION.name, 'archiveSha256': hashlib.sha256(DESTINATION.read_bytes()).hexdigest()})
    (VENDOR / 'build-report.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'archive': str(DESTINATION), 'sha256': report['archiveSha256']}, indent=2))
