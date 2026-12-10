#!/usr/bin/env python3
"""Check exact release package and preview bytes for accidentally shipped private material."""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import struct
import subprocess
import tarfile
import zipfile


TEXT_EXT = {'.cjs','.mjs','.js','.json','.jsonl','.map','.css','.html','.htm','.md','.svg','.xml','.txt',
            '.py','.c','.sh','.ini','.toml','.yml','.yaml','.desktop','.pem'}
PRIVATE_DIR = {'.git','.lancedb','.threadshelf','.ssh','.aws','local-storage-v2','session storage','local storage',
               'indexeddb','crashpad','owned-captures','gpucache','code cache','sessionstore-backups'}
PRIVATE_FILE = {'.env','.npmrc','.netrc','.git-credentials','cookies','login data','local state','credentials.json',
                'conversations.json','chat.html','user.json','id_rsa','id_ed25519','id_ecdsa','history','visited links',
                'places.sqlite','web data','login data for account'}
PROVIDER = re.compile(rb'\b(?:gh[pousr]_[0-9A-Za-z]{30,255}|github_pat_[0-9A-Za-z_]{40,255}|'
                      rb'sk-(?:proj-|svcacct-)?[0-9A-Za-z_-]{32,255}|AKIA[A-Z0-9]{16}|'
                      rb'AIza[0-9A-Za-z_-]{35}|hf_[0-9A-Za-z]{30,64}|glpat-[0-9A-Za-z_-]{20,255}|'
                      rb'xox[bpars]-[0-9]{6,20}-[A-Za-z0-9-]{15,200})\b')
PEM = re.compile(rb'-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----[\r\n]+[A-Za-z0-9+/=]{32,}')
HOME_PATH = re.compile(rb'(?i)(?:\b[A-Z]:(?:\\+|/)Users(?:\\+|/)|(?<![\w/])/(?:home|Users)/)([a-z0-9_.-]+)(?=[/\\])')
PRIVATE_URL = re.compile(rb'(?i)https?://(?:(?:192\.168|172\.(?:1[6-9]|2[0-9]|3[01]))\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.local)(?=[/:?#"\'\s]|$)')
PERSONAL_EDITION = re.compile(rb'(?i)\b(?:ThreadShelf[- ]Local[- ])?(?:Reader|Alternative)[- ](?:4\.0\.0|1\.0\.0)[- ]R(?:10|22|24)\b')
LITERAL = re.compile(rb'''(?i)\b(?:api[_-]?key|access[_-]?token|client[_-]?secret|refresh[_-]?token|password)["']?\s*[:=]\s*["']([a-z0-9+/_.=-]{24,255})["']''')
BEARER = re.compile(rb'''(?i)["']Bearer ([a-z0-9+/_.=-]{24,255})["']''')
DATA_TEXT = re.compile(rb'data:(?:text/[\w.+-]+|application/(?:javascript|json)|image/svg\+xml)(?:;charset=[\w.-]+)?;base64,([A-Za-z0-9+/]+={0,2})',re.I)
MAX_TEXT = 256*1024*1024

class Finding(ValueError):
    def __init__(self,rule,name):
        locator=hashlib.sha256(name.encode('utf-8','surrogatepass')).hexdigest()[:16]
        super().__init__(f'Package privacy check failed ({rule}, member identifier {locator})')

def text_checks(data,name,counts,depth=0):
    if PROVIDER.search(data) or PEM.search(data):
        raise Finding('credential signature',name)
    if any(found[1].lower() not in {b'example', b'username', b'public'} for found in HOME_PATH.finditer(data)):
        raise Finding('literal personal home path',name)
    if PRIVATE_URL.search(data):
        raise Finding('private network endpoint',name)
    if PERSONAL_EDITION.search(data):
        raise Finding('personal edition identity',name)
    for pattern in (LITERAL,BEARER):
        for match in pattern.finditer(data):
            value=match[1]
            if re.search(rb'[A-Za-z]',value) and re.search(rb'[0-9]',value) and len(set(value))>=8:
                raise Finding('literal credential',name)
    counts['textFiles']+=1
    for match in DATA_TEXT.finditer(data):
        if depth>=3:
            raise Finding('nested text data URL exceeds limit',name)
        try:
            decoded=base64.b64decode(match[1],validate=True)
        except ValueError:
            raise Finding('invalid embedded text data URL',name) from None
        counts['embeddedText']+=1
        text_checks(decoded,name,counts,depth+1)

def bounded(stream,name):
    data=stream.read(MAX_TEXT+1)
    if len(data)>MAX_TEXT:
        raise Finding('text or ASAR size exceeds limit',name)
    return data

def scan_asar(stream,counts,name):
    data=bounded(stream,name)
    try:
        # Electron ASAR stores the size of the JSON header Pickle in its first Pickle.
        size_field,header,payload,json_size=struct.unpack_from('<4I',data)
        start=8+header
        if size_field!=4 or header!=payload+4 or start>len(data) or json_size>payload-4:
            raise ValueError()
        tree=json.loads(data[16:16+json_size])
        def walk(directory,prefix):
            for leaf,entry in directory['files'].items():
                if leaf in ('','.','..') or '/' in leaf or '\\' in leaf:
                    raise ValueError()
                path=prefix+'/'+leaf
                if 'files' in entry:
                    walk(entry,path)
                elif entry.get('unpacked') or 'link' in entry:
                    raise Finding('unsupported ASAR indirection',path)
                else:
                    offset,size=int(entry['offset']),entry['size']
                    if type(size) is not int or min(offset,size)<0 or start+offset+size>len(data):
                        raise ValueError()
                    inspect(path,lambda:io.BytesIO(data[start+offset:start+offset+size]),counts)
        walk(tree,'resources/app')
    except Finding:
        raise
    except (ValueError, KeyError, TypeError, struct.error, AttributeError, RecursionError):
        raise Finding('unreadable ASAR header or member',name) from None

def inspect(name,opener,counts):
    path=PurePosixPath(name.replace('\\','/').lower())
    parts=path.parts
    if not parts or 'node_modules' in parts or ('resources' in parts and 'tts-assets' in parts):
        return
    if (PRIVATE_DIR.intersection(parts) or path.name in PRIVATE_FILE or path.name.startswith('.env.')
            or re.fullmatch(r'conversations[-_][0-9]+\.json',path.name) or path.suffix in {'.key','.p12','.pfx','.sqlite','.sqlite3','.db','.har','.dmp','.mbox','.eml'}):
        raise Finding('private-state filename',name)
    if path.name=='app.asar':
        with opener() as stream:
            scan_asar(stream,counts,name)
        counts['asarFiles']+=1
        return
    if parts[-3:]==('resources','app','package.json'):
        counts['appManifests']+=1
        with opener() as stream:
            try:
                data=bounded(stream,name)
                metadata=json.loads(data)
            except (ValueError,TypeError):
                raise Finding('invalid package identity',name) from None
        if not isinstance(metadata,dict):
            raise Finding('invalid package identity',name)
        if str(metadata.get('name','')).startswith('threadshelf-local-'):
            def public_owner(owner):
                if isinstance(owner,str):
                    return owner=='davoda1' or bool(re.fullmatch(r'davoda1 <(?:[0-9]+\+)?davoda1@users\.noreply\.github\.com>',owner,re.I))
                return (isinstance(owner,dict) and owner.get('name')=='davoda1' and
                        (not owner.get('email') or re.fullmatch(r'(?:[0-9]+\+)?davoda1@users\.noreply\.github\.com',owner['email'],re.I)))
            if not all(public_owner(who) for who in [metadata.get('author'),*metadata.get('maintainers',[]),*metadata.get('contributors',[])]):
                raise Finding('unexpected first-party author or email',name)
        text_checks(data,name,counts)
        return
    if (('licenses' in parts and path.suffix in {'.txt','.md','.html'})
            or path.name in {'license','copying','license.txt','licenses.chromium.html'}
            or re.fullmatch(r'(?:third-party|renderer|bundle)-notices\.(?:txt|md|html)',path.name)):
        return
    if path.suffix in TEXT_EXT or path.name in {'readme','changelog'}:
        with opener() as stream:
            text_checks(bounded(stream,name),name,counts)

def scan_tar(members,counts):
    for member in members:
        if member.isfile():
            inspect(member.name,lambda:members.extractfile(member),counts)

def scan(file):
    counts=dict(textFiles=0,embeddedText=0,asarFiles=0,appManifests=0)
    if file.suffix=='.zip':
        with zipfile.ZipFile(file) as package:
            for entry in package.infolist():
                if not entry.is_dir():
                    inspect(entry.filename,lambda:package.open(entry),counts)
    elif file.suffix=='.deb':
        with subprocess.Popen(['dpkg-deb','--fsys-tarfile',str(file)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL) as reader:
            try:
                with tarfile.open(fileobj=reader.stdout,mode='r|*') as package:
                    scan_tar(package,counts)
            finally:
                reader.stdout.close()
            if reader.wait()!=0:
                raise Finding('unreadable DEB data',file.name)
    elif file.name.endswith('.tar.gz'):
        with tarfile.open(file,'r|gz') as package:
            scan_tar(package,counts)
    elif file.suffix=='.html':
        with file.open('rb') as stream:
            text_checks(bounded(stream,file.name),file.name,counts)
    else:
        raise Finding('unexpected public artifact type',file.name)
    if counts['textFiles']==0 or (file.suffix!='.html' and counts['appManifests']!=1):
        raise Finding('missing first-party assets',file.name)
    with file.open('rb') as stream:
        return {'sha256':hashlib.file_digest(stream,'sha256').hexdigest(),**counts}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--app',required=True,choices=('reader','analytics','alternative'))
    parser.add_argument('--platform',required=True,choices=('linux','win32'))
    parser.add_argument('--directory',type=Path,required=True)
    parser.add_argument('--version',required=True)
    args=parser.parse_args()
    base=f'ThreadShelf-Local-{args.app.title()}-{args.version}'
    names=[base+'-Windows-x64-Portable.zip'] if args.platform=='win32' else [
        base+'-Linux-amd64.tar.gz',f'threadshelf-local-{args.app}_{args.version}_amd64.deb']
    if args.platform=='linux' and args.app!='analytics':
        names.append(base+('-Preview.html' if args.app=='reader' else '-Demo.html'))
    results={name:scan(args.directory/name) for name in names}
    report=dict(passed=True,application=args.app,version=args.version,platform=args.platform,assets=results)
    (args.directory/'verification'/f'{args.app}-{args.platform}-package-privacy.json').write_text(json.dumps(report,indent=2)+'\n')
