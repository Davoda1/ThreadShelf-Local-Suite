#!/usr/bin/env python3
"""Apply the verified original-source update to an unpatched 1.3.0 source tree.
Copyright (c) 2026 davoda1. MIT. Python 3.10+; Git for --apply-patches.
No downloads, upstream hooks or compilation are performed by this tool.
"""
from __future__ import annotations
import argparse, hashlib, importlib.util, json, os, re, shutil, tarfile, tempfile
from pathlib import Path
ROOT = Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('base_sources', ROOT/'assemble-base-sources.py')
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)

def sha(path): return base.digest_file(path)
def load():
    m=json.loads((ROOT/'manifest.json').read_text())
    if m.get('schema_version')!=1 or (m.get('suite_version'), m.get('electron_version')) not in {('1.4.7','45.3.0'), ('1.5.0','45.7.0')}: raise ValueError('Unsupported update manifest')
    for row in m['payloads']:
        p=base.safe_target(ROOT, row['file'])
        if not p.is_file() or p.stat().st_size!=row['size'] or sha(p)!=row['sha256']: raise ValueError('Changed update payload: '+row['file'])
    return m

def read_blobs(m):
    expected = {}
    for row in m['changes']:
        if 'unified_patch' in row and (not row['before'] or not row['after']):
            raise ValueError('Unified patch requires an original and a result')
        payload = row.get('unified_patch', row['after'])
        if payload is not None:
            digest, size = payload['sha256'], payload['size']
            if not base.valid_digest(digest) or type(size) is not int or size < 0 or expected.setdefault(digest, size) != size:
                raise ValueError('Invalid source blob metadata')
    blobs={}
    with tarfile.open(ROOT/'changed-files.tar.gz','r:gz') as t:
        for member in t:
            name=base.filename(member.name)
            if name in blobs or not member.isfile() or name not in expected or member.size!=expected[name]: raise ValueError('Unexpected source blob')
            data=t.extractfile(member).read()
            if hashlib.sha256(data).hexdigest()!=name: raise ValueError('Changed source blob')
            blobs[name]=data
    if set(blobs)!=set(expected): raise ValueError('Incomplete source blobs')
    return blobs

class Archives:
    def open(self, name): return (ROOT/'inputs'/base.filename(name.split('/')[-1])).open('rb')

def verify_inputs(m):
    for row in m['downloads']:
        p=base.safe_target(ROOT, 'inputs/'+row['file'])
        if not p.is_file() or p.stat().st_size!=row['size'] or sha(p)!=row['sha256']: raise ValueError('Missing/changed source input: '+row['file'])

def profile_targets(row):
    name=base.filename(row['file'])
    # Electron's release GN recipe consumes the V8 builtins profile at this fixed name.
    return (name,'electron-v8-builtins.profile') if re.fullmatch(r'electron-v8-x64-[A-Za-z0-9-]+\.profile',name) else (name,)

def install_profile(row,root):
    for name in profile_targets(row):
        dst=base.safe_target(root,'src/electron/build/pgo_profiles/'+name)
        dst.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(ROOT/'inputs'/row['file'],dst)

def lf_lines(data):
    # splitlines() also treats carriage returns and other source bytes as boundaries.
    parts = data.split(b'\n')
    return [part + b'\n' for part in parts[:-1]] + ([parts[-1]] if parts[-1] else [])


def apply_unified_patch(original, patch, row):
    """Apply one ordinary Git text diff at its declared offsets with exact context."""
    old_name = base.relative(row['before_relative_path'])
    new_name = base.relative(row['relative_path'])
    if old_name != new_name or row['before_path'] != row['path']:
        raise ValueError('Unsupported unified patch rename')
    if row['path'] != base.relative(row['checkout']) + '/' + new_name:
        raise ValueError('Unified patch checkout and source path disagree')
    path = old_name.encode('utf-8')
    lines = lf_lines(patch)
    if (len(lines) < 5 or lines[0] != b'diff --git a/' + path + b' b/' + path + b'\n'
            or lines[2:4] != [b'--- a/' + path + b'\n', b'+++ b/' + path + b'\n']):
        raise ValueError('Unified patch headers disagree with the source path')
    index = re.fullmatch(rb'index ([0-9a-f]{4,40})\.\.([0-9a-f]{4,40}) (100644|100755)\n', lines[1])
    if not index:
        raise ValueError('Invalid unified patch index')
    for state, prefix in zip((row['before'], row['after']), index.groups()[:2]):
        git_id = state['git_blob']
        if (not re.fullmatch(r'[0-9a-f]{40}', git_id) or not git_id.startswith(prefix.decode('ascii'))
                or state['mode'] != int(index[3], 8)):
            raise ValueError('Unified patch index differs from the manifest')

    source = lf_lines(original)
    result = []
    position = 0
    cursor = 4
    while cursor < len(lines):
        hunk = re.fullmatch(rb'@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: [^\n]*)?\n', lines[cursor])
        if not hunk:
            raise ValueError('Invalid unified patch hunk')
        old_start, old_count, new_start, new_count = (int(value) if value is not None else 1 for value in hunk.groups())
        old_index = old_start - int(old_count > 0)
        new_index = new_start - int(new_count > 0)
        if old_index < position or old_index + old_count > len(source) or not (old_count or new_count):
            raise ValueError('Invalid unified patch original offset')
        result.extend(source[position:old_index])
        if len(result) != new_index:
            raise ValueError('Invalid unified patch result offset')
        position = old_index
        cursor += 1
        consumed = produced = 0
        while cursor < len(lines) and lines[cursor][:1] in (b' ', b'+', b'-'):
            op, content = lines[cursor][:1], lines[cursor][1:]
            cursor += 1
            if not content.endswith(b'\n'):
                raise ValueError('Unterminated unified patch line')
            if cursor < len(lines) and lines[cursor] == b'\\ No newline at end of file\n':
                content = content[:-1]
                cursor += 1
            if op != b'+':
                if position >= len(source) or content != source[position]:
                    raise ValueError('Unified patch original context differs')
                position += 1
                consumed += 1
            if op != b'-':
                result.append(content)
                produced += 1
        if consumed != old_count or produced != new_count:
            raise ValueError('Unified patch hunk lengths disagree')
    result.extend(source[position:])
    updated = b''.join(result)
    if any(not line.endswith(b'\n') for line in result[:-1]):
        raise ValueError('Misplaced no-newline marker in unified patch')
    for data, state in ((original, row['before']), (updated, row['after'])):
        git_id = hashlib.sha1(f'blob {len(data)}\0'.encode('ascii') + data).hexdigest()
        if git_id != state['git_blob']:
            raise ValueError('Unified patch Git blob differs')
    return updated


def apply_changes(m, root, blobs):
    # Check every expected original and every new/renamed target before any write.
    destinations=set(); originals=set(); prepared={}
    for row in m['changes']:
        if row['path'] in destinations or row['before_path'] in originals: raise ValueError('Repeated delta target')
        destinations.add(row['path']); originals.add(row['before_path'])
        if not row['before'] and not row['after']: raise ValueError('Empty source delta')
        old=base.safe_target(root,row['before_path']);new=base.safe_target(root,row['path']);before=row['before']
        if before:
            if not old.is_file() or old.stat().st_size!=before['size'] or sha(old)!=before['sha256']: raise ValueError('Original source differs: '+row['before_path'])
        elif old.exists(): raise ValueError('Expected original source absence: '+row['before_path'])
        if 'unified_patch' in row and (not before or not row['after']):
            raise ValueError('Unified patch requires an original and a result')
        if row['after']:
            payload = row.get('unified_patch', row['after'])
            data = blobs.get(payload['sha256'])
            if data is None or len(data) != payload['size'] or hashlib.sha256(data).hexdigest() != payload['sha256']:
                raise ValueError('Missing or changed source blob')
            if 'unified_patch' in row:
                data = apply_unified_patch(old.read_bytes(), data, row)
                if len(data) != row['after']['size'] or hashlib.sha256(data).hexdigest() != row['after']['sha256']:
                    raise ValueError('Unified patch result differs from the release hash')
            prepared[row['path']] = data
        if row['path']!=row['before_path'] and new.exists(): raise ValueError('Rename target already exists: '+row['path'])
        for state in (row['before'],row['after']):
            if state and state['mode'] not in (0o100644,0o100755): raise ValueError('Unsupported delta file mode')
    for row in m['changes']:
        old=base.safe_target(root,row['before_path']);new=base.safe_target(root,row['path'])
        if row['before'] and (not row['after'] or old!=new):old.unlink()
        if row['after']:
            new.parent.mkdir(parents=True,exist_ok=True);new.write_bytes(prepared[row['path']]);new.chmod(0o755 if row['after']['mode']&0o111 else 0o644)
    for row in m['changes']:
        if row['after'] and sha(base.safe_target(root,row['path']))!=row['after']['sha256']:raise ValueError('Updated source differs')

def run(root, apply_patches=False):
    root=root.resolve();m=load();blobs=read_blobs(m);verify_inputs(m)
    report=base.safe_target(root,'SOURCE-ASSEMBLY.json')
    previous=json.loads(report.read_text())
    if previous.get('manifest_sha256')!=m['base']['manifest_sha256'] or previous.get('status')!='assembled-unpatched' or previous.get('patches'):
        raise ValueError('Use the exact 1.3.0 original source collection assembled WITHOUT --apply-patches')
    if (root/'SOURCE-UPDATE.json').exists():raise ValueError('Source update was already applied')
    replacements=set()
    for row in m['replacement_archives']:
        target=base.safe_target(root,row['path'])
        if row['path'] not in ('src/electron','src/third_party/electron_node') or row['path'] in replacements or not target.is_dir(): raise ValueError('Invalid replacement source root')
        replacements.add(row['path'])
    if replacements != {'src/electron','src/third_party/electron_node'}: raise ValueError('Incomplete replacement source roots')
    for row in m['changes']:
        for name in (row['path'],row['before_path']):
            if any(name==prefix or name.startswith(prefix+'/') for prefix in replacements): raise ValueError('Source delta overlaps replacement archive')
    for row in m['profiles']:
        for name in profile_targets(row):base.safe_target(root,'src/electron/build/pgo_profiles/'+name)
    with tempfile.TemporaryDirectory(prefix='threadshelf-source-update-') as work:
        inv=base.Inventory(Path(work)/'inventory.sqlite')
        try:
            # Fully inspect replacement archives before updating the destination.
            for row in m['replacement_archives']:base.inspect_archive(Archives(),row,inv)
            inv.check_links()
            apply_changes(m,root,blobs)
            for row in m['replacement_archives']:
                target=base.safe_target(root,row['path'])
                if row['path'] not in ('src/electron','src/third_party/electron_node') or not target.is_dir():raise ValueError('Invalid replacement source root')
                shutil.rmtree(target)
                base.inspect_archive(Archives(),row,inv,root)
            for path,target in inv.db.execute("SELECT path,link FROM entries WHERE kind='symlink' ORDER BY path").fetchall():
                out=base.safe_target(root,path);out.parent.mkdir(parents=True,exist_ok=True);out.symlink_to(target)
            for row in m['profiles']:
                install_profile(row,root)
            patches=base.apply_patches(root,inv) if apply_patches else []
        finally:inv.close()
    result={'schema_version':1,'electron_version':m['electron_version'],'chromium_version':m['chromium_version'],'embedded_node_version':m['embedded_node_version'],'update_manifest_sha256':sha(ROOT/'manifest.json'),'changed_files':len(m['changes']),'replacement_archives':len(m['replacement_archives']),'patches':patches,'source_update_complete':True,'runtime_rebuilt':False}
    (root/'SOURCE-UPDATE.json').write_text(json.dumps(result,indent=2)+'\n')
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--destination',required=True,type=Path);p.add_argument('--apply-patches',action='store_true');args=p.parse_args()
    print(json.dumps(run(args.destination,args.apply_patches),indent=2))
if __name__=='__main__':main()
