#!/usr/bin/env python3
"""Scrub and privacy checks for a public snapshot of Need For Speed: Ingjaldssandur.

scripts/release/publish-public.zsh calls these subcommands. See README.md beside
this file. Standard library only, plus Pillow for image metadata and the
ffprobe and zstd commands. Run with python3 -I -B.

  export          drop excluded paths from an extracted tree and set the release version
  audit           fail closed on account or machine details in a tree
  scan            the same content checks on loose files or folders: notes, builds, messages
  compare-trees   the candidate commit must equal the source tree except as exported
  verify-release  check every asset of a published release anonymously
"""
import argparse, bz2, concurrent.futures, getpass, gzip, hashlib, io, json, lzma, os, re, socket, stat, struct, subprocess, sys, tarfile
import time, urllib.error, urllib.request, zipfile
from pathlib import Path

# Account and machine details. The patterns are written so this file does not match itself.
# A backslash may escape each slash, as JSON writes them. A path that follows a host name is part of a URL.
HOME_PATH = re.compile(rb'(?<![A-Za-z0-9._-])\\?/(?:Users|home)\\?/[A-Za-z0-9._-]+|[A-Za-z]:\\{1,2}Users\\{1,2}[A-Za-z0-9._~-]+')
# Temporary folders and mounted volumes; macOS's own /System/Volumes are not a detail of this Mac.
MACHINE_PATH = re.compile(rb'\\?/(?:private\\?/)?var\\?/folders\\?/[A-Za-z0-9_+-]{2}\\?/|(?<!System)(?<!System\\)\\?/Volumes\\?/[A-Za-z0-9._-]+')
# Domain labels may hold UTF-8 letters (an internationalised domain written out).
EMAIL = re.compile(rb'[A-Za-z0-9._%+-]+@(?!\d+x\.)(?:[A-Za-z0-9-]|[\xc2-\xf4][\x80-\xbf]+)+(?:\.(?:[A-Za-z0-9-]|[\xc2-\xf4][\x80-\xbf]+)+)*'
                   rb'\.[A-Za-z]{2,}\b')
# In binary data the generic pattern matches compressed bytes by chance; common top-level domains keep that rare.
BINARY_EMAIL = re.compile(rb'[A-Za-z0-9._%+-]{2,}@[A-Za-z0-9-]{2,}(?:\.[A-Za-z0-9-]+)*\.'
                          rb'(?:com|net|org|is|io|dev|app|co|uk|de|me|edu|gov|info|ai|us|eu|se|no|dk|fi|fr|nl|ch|ca|au)\b')
EMAIL_CHARS = frozenset(b'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._%+-')
NOREPLY = re.compile(rb'(?i)^[A-Za-z0-9._%+-]+@users\.noreply\.github\.com$')
SECRET = re.compile(
    rb'github_pat_[A-Za-z0-9_]{20,}|\bgh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----'
    rb'|\bAKIA[0-9A-Z]{16}\b|\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{28,}|\b[sr]k_(?:live_|test_)?[A-Za-z0-9]{24,}'
    rb'|\bxox[abprs]-[A-Za-z0-9-]{10,}|\bAIza[0-9A-Za-z_-]{35}\b|\bya29\.[A-Za-z0-9_-]{20,}|\bhf_[A-Za-z0-9]{30,}'
    rb'|\bnpm_[A-Za-z0-9]{36}\b|\bglpat-[A-Za-z0-9_-]{20,}|\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}'
    rb'|\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|(?i:\bbearer[ \t]+[A-Za-z0-9._~+/-]{20,})'
    rb'|https://hooks\.slack\.com/(?:services|workflows)/[A-Za-z0-9/_-]+'
    rb'|https://(?:[a-z]+\.)?discord(?:app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+'
    rb'|(?i:\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)["\x27]?[ \t]*[:=][ \t]*'
    rb'["\x27][^"\x27\s]{8,}["\x27])'
    rb'|https?://[^/\s:@"\x27]+:[^/\s@"\x27]+@|oauth_token:[ \t]+[A-Za-z0-9_]{20,}')
# UTF-16 text inside any file, little and big endian, read back as ASCII.
UTF16_RUNS = ((re.compile(rb'(?:[\x20-\x7e]\x00){5,}'), 'utf-16-le'), (re.compile(rb'(?:\x00[\x20-\x7e]){5,}'), 'utf-16-be'))
# Login state and key material by file name.
CREDENTIAL_NAME = re.compile(
    r'(?i)(?:^|/)(?:\.env(?:\.[^/]*)?|\.netrc|\.npmrc|\.pypirc|\.git-credentials|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?'
    r'|hosts\.ya?ml|credentials?(?:\.[^/]*)?|secrets?(?:\.[^/]*)?|cookies(?:-journal)?|login data|local state)$'
    r'|\.(?:pem|key|p12|pfx|keystore|jks|mobileprovision|provisionprofile|kdbx|ovpn|cer|crt)$')
# Raw source formats that the game never ships: reference recordings and photos.
RAW_MEDIA = re.compile(r'(?i)\.(?:wav|aif|aiff|flac|m4a|caf|opus|aac|amr|3gp|3g2|avi|mkv|mts|m2ts|mov|heic|heif|dng|cr2|cr3|nef|arw|raf|orf|rw2'
                       r'|psd|psb|tif|tiff)$')
# Folder metadata a Mac or Windows desktop leaves behind.
JUNK_NAME = re.compile(r'(?:^|/)(?:\.DS_Store|\._[^/]+|Thumbs\.db|desktop\.ini|\.Spotlight-V100|\.Trashes|\.fseventsd)(?:/|$)')
REFERENCE_DIR = re.compile(r'(?i)(?:^|/)(?:refs?|references?|reference-(?:photos|recordings))/')
IMAGE = re.compile(r'(?i)\.(?:jpe?g|png|webp)$')
AV = re.compile(r'(?i)\.(?:mp3|mp4|m4v|ogg|webm)$')
AV_TAG = re.compile(r'(?i)location|gps|iso6709|serial|owner|host')
# EXIF tags that name a machine, an account or a place, and the camera tags of an original photo, which ships
# only with an allow line: Make, Model, Artist, HostComputer, CameraOwnerName, BodySerialNumber, LensSerialNumber.
EXIF_TAGS = {0x010F: 'Make', 0x0110: 'Model', 0x013B: 'Artist', 0x013C: 'HostComputer', 0xA430: 'CameraOwnerName',
             0xA431: 'BodySerialNumber', 0xA435: 'LensSerialNumber'}
# Licence files of bundled software list their authors' addresses, which ship; the build scan's email rule skips
# them by exact place only: Electron's two notices beside each app, the notices in the apps' resources/native/
# and the licence files of npm packages inside app.asar. Paths are relative to the release folder.
LICENSE_PATH = re.compile(
    r'^[^/]+/(?:LICENSE|LICENSES\.chromium\.html)$'
    r'|^[^/]+/(?:[^/]+\.app/Contents/Resources|resources)/native/[a-z0-9-]+-license\.txt$'
    r'|^[^/]+/[^!]*/app\.asar!(?:node_modules/(?:@[^/!]+/)?[^/!]+/)+(?:LICENSE|LICENCE|COPYING|NOTICE|AUTHORS)(?:\.(?:md|txt|markdown))?$')
UTF16_BOMS = {b'\xff\xfe': 'utf-16-le', b'\xfe\xff': 'utf-16-be'}
# Generic names that would flag every mention of a model.
GENERIC_MACHINE = {'localhost', 'macbook', 'macbook pro', 'macbook-pro', 'macbook air', 'macbook-air', 'imac', 'mac mini',
                   'mac-mini', 'mac studio', 'mac-studio', 'mac pro', 'mac-pro'}
MAX_EXPANDED = 4 << 30


def addresses(rx, data):
    """The matches of rx.finditer(data) for an address pattern, found from each at sign backwards. finditer starts again
    at every byte of a long run without one, such as the zeros of a packed model: 26 minutes on the portable file."""
    end, at = 0, data.find(b'@')
    while at != -1:
        start = at
        while start > end and data[start - 1] in EMAIL_CHARS: start -= 1
        m = rx.match(data, start)
        if m:
            yield m
            end = m.end()
        at = data.find(b'@', max(at + 1, end))


def fail(message):
    print('FAIL ' + message, file=sys.stderr)
    raise SystemExit(1)


def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args])


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        while chunk := f.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def files(root):
    root = Path(root)
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if not (Path(dirpath) == root and d == '.git'))
        for name in sorted(filenames + [d for d in dirnames if (Path(dirpath) / d).is_symlink()]):
            yield (Path(dirpath) / name).relative_to(root).as_posix()


# gitignore-style patterns: '#' comments, '!' re-includes, a trailing '/' names a directory,
# a pattern without an inner '/' matches at any depth, and the last matching line wins.
def compile_pattern(line):
    negate = line.startswith('!')
    p = line[1:] if negate else line
    anchored = '/' in p.rstrip('/')
    directory = p.endswith('/')
    body, rx, i = p.strip('/'), '', 0
    while i < len(body):
        if body.startswith('**/', i): rx, i = rx + '(?:.*/)?', i + 3
        elif body.startswith('**', i): rx, i = rx + '.*', i + 2
        elif body[i] == '*': rx, i = rx + '[^/]*', i + 1
        elif body[i] == '?': rx, i = rx + '[^/]', i + 1
        else: rx, i = rx + re.escape(body[i]), i + 1
    return negate, re.compile('^' + ('' if anchored else '(?:.*/)?') + rx + ('/.*' if directory else '(?:/.*)?') + '$'), line


def read_patterns(path):
    return [compile_pattern(l.strip()) for l in Path(path).read_text().splitlines() if l.strip() and not l.lstrip().startswith('#')]


def excluded(name, patterns):
    hit = None
    for negate, rx, line in patterns:
        if rx.match(name): hit = None if negate else line
    return hit


def set_version(tree, version):
    for name, count in (('package.json', 1), ('package-lock.json', 2)):
        p = tree / name
        raw = p.read_bytes()
        meta = json.loads(raw)
        old = meta['version']
        meta['version'] = version
        if name == 'package-lock.json': meta['packages']['']['version'] = version
        new = raw.replace(('"version": "%s"' % old).encode(), ('"version": "%s"' % version).encode(), count)
        if json.loads(new) != meta: fail('could not set the version in ' + name)
        p.write_bytes(new)
        yield name, old


def cmd_export(a):
    tree = Path(a.tree).resolve()
    patterns = read_patterns(a.exclude)
    dropped, used = {}, set()
    for name in list(files(tree)):
        line = excluded(name, patterns)
        if line:
            (tree / name).unlink()
            dropped[name] = line
            used.add(line)
    for dirpath, dirnames, filenames in sorted(os.walk(tree, topdown=False), reverse=False):
        if Path(dirpath) != tree and not os.listdir(dirpath): os.rmdir(dirpath)
    versions = dict(set_version(tree, a.version))
    report = {'excluded': dropped, 'unused_patterns': [l for n, r, l in patterns if not n and l not in used],
              'version': {'from': versions, 'to': a.version}, 'files': sum(1 for _ in files(tree))}
    Path(a.report).write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
    for name, line in dropped.items(): print('excluded', name, '(' + line + ')')
    print('version', versions, '->', a.version)
    print(report['files'], 'files in the public tree')


def machine_ids():
    """This Mac's computer and host names, serial number and hardware UUID."""
    ids = set()
    def run(*cmd):
        try: return subprocess.run(cmd, capture_output=True, text=True, timeout=20).stdout
        except (OSError, subprocess.SubprocessError): return ''
    for key in ('ComputerName', 'LocalHostName', 'HostName'):
        ids.add(run('scutil', '--get', key).strip())
    host = socket.gethostname()
    ids |= {host, host.split('.')[0]}
    platform = run('ioreg', '-rd1', '-c', 'IOPlatformExpertDevice')
    for key in ('IOPlatformSerialNumber', 'IOPlatformUUID'):
        m = re.search(r'"%s" = "([^"]+)"' % key, platform)
        if m: ids.add(m.group(1))
    for name in list(ids):
        ids.add(name.replace('’', "'"))
    return sorted(i for i in ids if len(i) >= 4 and i.lower() not in GENERIC_MACHINE)


def container_kind(data):
    if data[:4] in (b'PK\x03\x04', b'PK\x05\x06'): return 'zip'
    if data[:2] == b'\x1f\x8b': return 'gzip'
    if data[:4] == b'\x28\xb5\x2f\xfd': return 'zstd'
    if data[:3] == b'BZh' and data[4:10] == b'\x31\x41\x59\x26\x53\x59': return 'bzip2'
    if data[:6] == b'\xfd7zXZ\x00': return 'xz'
    if data[:6] == b'7z\xbc\xaf\x27\x1c': return '7z'
    if data[:7] == b'Rar!\x1a\x07': return 'rar'
    if data[257:262] == b'ustar': return 'tar'
    return None


def asar_spans(data):
    """The files packed inside an Electron app.asar: (path, first byte, size). Unpacked files sit beside it and are scanned there."""
    _, header_size = struct.unpack_from('<II', data, 0)
    _, json_size = struct.unpack_from('<II', data, 8)
    header = json.loads(data[16:16 + json_size])
    base = 8 + header_size
    def walk(node, prefix):
        for name, item in node.get('files', {}).items():
            path = prefix + name
            if 'files' in item: yield from walk(item, path + '/')
            elif 'offset' in item and not item.get('unpacked'):
                yield path, base + int(item['offset']), int(item['size'])
    return list(walk(header, ''))


def asar_members(data):
    return [(path, data[start:start + size]) for path, start, size in asar_spans(data)]


def decompress(kind, data):
    if kind == 'gzip': return gzip.decompress(data)
    if kind == 'bzip2': return bz2.decompress(data)
    if kind == 'xz': return lzma.decompress(data)
    return subprocess.run(['zstd', '-dcq'], input=data, capture_output=True, check=True).stdout


class Checks:
    def __init__(self, allow=None, repo=None, emails='text'):
        # emails: 'text' runs the generic email pattern on text and, rarer, binary data; 'none' only the known addresses.
        self.emails = emails
        self.allow = {}
        if allow:
            for line in Path(allow).read_text().splitlines():
                if not line.strip() or line.startswith('#'): continue
                path, match, why = (line.split('\t') + ['', ''])[:3]
                if not why.strip(): fail('every allow line needs path, match and reason separated by tabs: ' + line)
                self.allow.setdefault(path, set()).add(match.encode())
        # Each allow list beside this one quotes its allowed matches, so its own copy in the tree is allowed too.
        self.lists = {}
        if allow:
            for other in Path(allow).resolve().parent.glob('*-audit-allow.txt'):
                quoted = {(l.split('\t') + [''])[1].encode() for l in other.read_text().splitlines() if l.strip() and not l.startswith('#')}
                self.lists[other.name] = quoted
        self.used = set()
        home = os.path.realpath(os.path.expanduser('~')).encode()
        user = getpass.getuser().encode()
        local = [re.escape(home), rb'\b' + re.escape(user) + rb'\b']
        local += [rb'(?<![A-Za-z0-9])' + re.escape(i.encode()) + rb'(?![A-Za-z0-9])' for i in machine_ids()]
        self.local = re.compile(b'|'.join(local), re.I)
        # Exact non-noreply addresses from the source history and this machine's Git config.
        emails = set()
        if repo:
            emails |= set(git(repo, 'log', '--all', '--format=%ae%n%ce').split())
        for scope in ('--global', '--system'):
            try: emails |= set(subprocess.check_output(['git', 'config', scope, '--get-all', 'user.email']).split())
            except subprocess.CalledProcessError: pass
        self.known = sorted(e for e in emails if e and not NOREPLY.match(e))
        self.known_rx = re.compile(b'|'.join(re.escape(e) for e in self.known), re.I) if self.known else None
        self.findings = []
        self.expanded = 0

    def allowed(self, name, text):
        if text in self.lists.get(name.split('/')[-1], ()):
            return True
        if text in self.allow.get(name, ()):
            self.used.add((name, text))
            return True
        return False

    # A finding without matched text, such as a file name rule or an image tag. An allow line names it by its label.
    def flag(self, name, label):
        if not self.allowed(name, label.encode()): self.findings.append(f'{name}: {label}')

    def hit(self, name, kind, data, m, where=''):
        text = m.group(0)
        if self.allowed(name, text): return
        line = data.count(b'\n', 0, m.start()) + 1
        self.findings.append(f'{name}:{line}{where}: {kind}: {text[:120].decode("utf8", "replace")}')

    def patterns(self, name, data, binary, where='', emails=True):
        rules = [('home path', HOME_PATH), ('machine path', MACHINE_PATH), ('credential', SECRET), ('local account', self.local)]
        if self.known_rx: rules.append(('account email', self.known_rx))
        if emails: rules.append(('email', BINARY_EMAIL if binary else EMAIL))
        for kind, rx in rules:
            for m in addresses(rx, data) if kind == 'email' else rx.finditer(data):
                if kind == 'email' and NOREPLY.match(m.group(0)): continue
                self.hit(name, kind, data, m, where)

    # deep=False skips the email and UTF-16 searches.
    # emails: None follows the Checks setting; True or False overrides it for this content.
    def content(self, name, data, text=None, deep=True, emails=None):
        if text is None: text = b'\0' not in data[:8192]
        if emails is None: emails = self.emails == 'text'
        self.patterns(name, data, binary=not text, emails=deep and emails)
        if deep and b'\0' in data:
            for rx, enc in UTF16_RUNS:
                for m in rx.finditer(data):
                    self.patterns(name, m.group(0).decode(enc).encode(), binary=False, where=f' ({enc} text at byte {m.start()})',
                                  emails=emails)

    # A file of a packaged build. Text gets the email rule unless it is a licence or notice file; binary code does
    # not, since compiled libraries carry upstream strings. An app.asar is opened and each member checked the same way.
    def build_file(self, name, data):
        if name.endswith('.asar'):
            self.content(name, data, text=False, emails=False)
            try: members = asar_members(data)
            except (struct.error, ValueError, KeyError): return self.flag(name, 'unreadable app.asar')
            for member, raw in members: self.build_file(f'{name}!{member}', raw)
            return
        self.patterns(name + ' (file name)', name.encode(), binary=False)
        base = name.rsplit('!', 1)[-1]
        if JUNK_NAME.search(base): self.flag(name, 'desktop folder metadata such as .DS_Store')
        if CREDENTIAL_NAME.search(base): self.flag(name, 'credential or login-state file name')
        licence = bool(LICENSE_PATH.search(name))
        text = b'\0' not in data[:8192]
        self.content(name, data, text=text, emails=text and not licence)
        if data[:2] in UTF16_BOMS:
            self.content(name + ' (UTF-16 text)', data.decode(UTF16_BOMS[data[:2]], 'replace').encode(), text=True, emails=not licence)
        if container_kind(data) == 'zip': self.archive(name, data, 'zip', 0, False)

    # The name rules for every file, also inside archives.
    def name_rules(self, name, site=False):
        base = name.rsplit('!', 1)[-1]
        self.patterns(name + ' (file name)', name.encode(), binary=False)
        if JUNK_NAME.search(base): self.flag(name, 'desktop folder metadata such as .DS_Store')
        if CREDENTIAL_NAME.search(base): self.flag(name, 'credential or login-state file name')
        if base == '.github' or base.startswith('.github/'): self.flag(name, 'GitHub configuration; it can start runs on the public repository')
        if RAW_MEDIA.search(base): self.flag(name, 'raw source media; list it in public-exclude.txt')
        if REFERENCE_DIR.search(base) and not base.endswith(('.md', '.txt')):
            self.flag(name, 'file in a reference folder; list it in public-exclude.txt')
        if site and any(part.startswith('.') for part in base.split('/')) and base != '.nojekyll':
            self.flag(name, 'hidden file in the site; only .nojekyll may start with a dot')

    def file(self, name, data, path=None, depth=0, site=False):
        self.name_rules(name, site)
        low = name.lower()
        self.content(name, data)
        if low.endswith('.blend'): return self.blend(name, data)
        kind = container_kind(data)
        if kind: return self.archive(name, data, kind, depth, site)
        if IMAGE.search(low): self.image(name, data)
        elif AV.search(low):
            if path: self.media(name, path)
            else: self.flag(name, 'audio or video inside an archive; unpack it into the tree')

    def archive(self, name, data, kind, depth, site):
        if kind in ('7z', 'rar'): return self.flag(name, kind + ' archive the audit cannot open')
        if depth >= 3: return self.flag(name, 'archive nested too deep to check')
        def member(member_name, raw):
            self.expanded += len(raw)
            if self.expanded > MAX_EXPANDED: return self.flag(name, 'archives too large to check')
            self.file(member_name, raw, depth=depth + 1, site=site)
        try:
            if kind == 'zip':
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    for info in z.infolist():
                        if info.is_dir(): continue
                        if info.flag_bits & 1: self.flag(f'{name}!{info.filename}', 'encrypted archive member'); continue
                        member(f'{name}!{info.filename}', z.read(info))
            elif kind == 'tar':
                with tarfile.open(fileobj=io.BytesIO(data)) as t:
                    for m in t.getmembers():
                        if m.isfile(): member(f'{name}!{m.name}', t.extractfile(m).read())
                        elif not m.isdir(): self.flag(f'{name}!{m.name}', 'link or device inside an archive')
            else:
                member(name + '!', decompress(kind, data))
        except (zipfile.BadZipFile, tarfile.TarError, OSError, EOFError, lzma.LZMAError, subprocess.CalledProcessError, RuntimeError):
            self.flag(name, f'unreadable {kind} archive')

    def blend(self, name, data):
        raw = data
        kind = container_kind(data)
        try:
            if kind in ('zstd', 'gzip'): raw = decompress(kind, data)
        except (OSError, EOFError, subprocess.CalledProcessError):
            raw = b''
        if not raw.startswith(b'BLENDER'): return self.flag(name, 'unreadable Blender file')
        self.content(name + ' (decompressed)', raw, text=False)

    def image(self, name, data):
        from PIL import Image, UnidentifiedImageError
        try:
            im = Image.open(io.BytesIO(data))
        except (UnidentifiedImageError, OSError):
            return self.flag(name, 'unreadable image')
        with im:
            # PNG text chunks, zTXt and iTXt compressed, and JPEG comments or XMP, decoded by Pillow.
            texts = dict(getattr(im, 'text', None) or {})
            for key in ('comment', 'xmp', 'XML:com.adobe.xmp', 'Description', 'Author', 'Comment'):
                if key in im.info: texts.setdefault(key, im.info[key])
            for key, value in texts.items():
                raw = value if isinstance(value, bytes) else str(value).encode()
                self.content(f'{name} (image text {key})', raw, text=True)
            exif = im.getexif()
            for tag, label in EXIF_TAGS.items():
                if exif.get(tag) or exif.get_ifd(0x8769).get(tag): self.flag(name, 'EXIF ' + label)
            if exif.get_ifd(0x8825): self.flag(name, 'EXIF GPS location')

    def media(self, name, path):
        probe = subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
                                'format_tags:stream_tags:stream=index,codec_type:stream_disposition=attached_pic', '-of', 'json', str(path)],
                               capture_output=True)
        if probe.returncode: return self.flag(name, 'unreadable audio or video')
        out = probe.stdout
        meta = json.loads(out)
        for item in [meta.get('format', {}), *meta.get('streams', [])]:
            for key, value in (item.get('tags') or {}).items():
                if AV_TAG.search(key): self.flag(name, 'media tag ' + key)
        self.content(name + ' (tags)', out, text=True)
        # Cover pictures embedded in audio get the image checks.
        for stream in meta.get('streams', []):
            if (stream.get('disposition') or {}).get('attached_pic'):
                pic = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-map', f'0:{stream["index"]}', '-c', 'copy',
                                      '-f', 'image2pipe', '-'], capture_output=True)
                if pic.returncode or not pic.stdout: self.flag(name, 'unreadable cover picture')
                else: self.image(f'{name} (cover picture)', pic.stdout)

    def unused(self):
        return [f'{p}\t{m.decode()}' for p, ms in self.allow.items() for m in ms if (p, m) not in self.used]


# The files are independent of each other, so several processes share them. Each one builds the same Checks and
# hands back what it found; the report lists the files in their usual order.
worker = None


def start_worker(allow, repo, emails):
    global worker
    worker = Checks(allow, repo, emails)


def check_one(job):
    how, name, path, extra = job
    worker.findings, worker.used, worker.expanded = [], set(), 0
    if how == 'tree':
        worker.file(name, Path(path).read_bytes(), path=Path(path), site=extra)
    elif how == 'loose':
        worker.content(name, Path(path).read_bytes())
    elif how == 'build':
        worker.build_file(name, Path(path).read_bytes())
    elif how == 'asar':
        # The packed files are jobs of their own.
        worker.content(name, Path(path).read_bytes(), text=False, emails=False)
    else:
        with open(path, 'rb') as f:
            for member, start, size in extra:
                f.seek(start)
                worker.build_file(f'{name}!{member}', f.read(size))
    return worker.findings, worker.used, worker.expanded


def check_all(checks, jobs, allow, repo, emails):
    def weight(job): return sum(size for _, _, size in job[3]) if job[0] == 'members' else os.path.getsize(job[2])
    order = sorted(range(len(jobs)), key=lambda i: -weight(jobs[i]))
    if not jobs: return
    with concurrent.futures.ProcessPoolExecutor(min(8, os.cpu_count() or 1, len(jobs)), initializer=start_worker,
                                                initargs=(allow, repo, emails)) as pool:
        results = dict(zip(order, pool.map(check_one, [jobs[i] for i in order])))
    if len(results) != len(jobs): fail('not every file was checked')
    for i in range(len(jobs)):
        findings, used, expanded = results[i]
        checks.findings += findings
        checks.used |= used
        checks.expanded += expanded
    if checks.expanded > MAX_EXPANDED: checks.findings.append('archives too large to check')


# An app.asar holds the whole game: its packed files go out in handfuls of about 16 MB.
def build_jobs(name, path):
    if not name.endswith('.asar'): return [('build', name, str(path), None)]
    try: spans = asar_spans(path.read_bytes())
    except (struct.error, ValueError, KeyError): return [('build', name, str(path), None)]
    jobs, hand, weight = [('asar', name, str(path), None)], [], 0
    for span in spans:
        hand.append(span)
        weight += span[2]
        if weight > 16 << 20:
            jobs.append(('members', name, str(path), hand))
            hand, weight = [], 0
    if hand: jobs.append(('members', name, str(path), hand))
    return jobs


def cmd_audit(a):
    tree = Path(a.tree).resolve()
    checks = Checks(a.allow, a.repo)
    names = list(files(tree))
    jobs = []
    for name in names:
        path = tree / name
        mode = path.lstat().st_mode
        if not stat.S_ISREG(mode):
            checks.flag(name, 'not a regular file')
            continue
        jobs.append(('tree', name, str(path), a.site))
    check_all(checks, jobs, a.allow, a.repo, 'text')
    if a.site and '.nojekyll' not in names and any(p.startswith('_') for n in names for p in n.split('/')):
        checks.findings.append('.nojekyll: missing, so Pages would drop the folders and files that start with _')
    unused = checks.unused()
    report = {'files': len(names), 'findings': checks.findings, 'unused_allow': unused,
              'emails_checked': len(checks.known), 'archive_bytes_checked': checks.expanded}
    Path(a.report).write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
    for f in checks.findings: print('FINDING', f)
    for u in unused: print('UNUSED ALLOW', u)
    if checks.findings: fail(f'{len(checks.findings)} privacy findings in {len(names)} files')
    print(f'PASS {len(names)} files: no home or machine paths, machine names, account emails, credentials, login state,'
          ' raw media, camera originals, desktop metadata or GitHub configuration')


# Loose files, or every file under a folder. Names are relative to --root when given, so allow lines can name them.
def cmd_scan(a):
    emails = 'none' if a.binary else 'text'
    checks, jobs = Checks(a.allow, a.repo, emails), []
    # Absolute but not resolved, so a link given as an argument is read as a link.
    roots = [Path(os.path.abspath(r)) for r in a.root or []]
    count = 0
    for p in a.files:
        p = Path(os.path.abspath(p))
        base = next((r for r in roots if p.is_relative_to(r)), None)
        if roots and not base: fail(f'{p} is under no --root')
        for path in ([p / n for n in files(p)] if p.is_dir() and not p.is_symlink() else [p]):
            name = path.relative_to(base).as_posix() if base else str(path)
            count += 1
            if path.is_symlink():
                checks.content(name + ' (link target)', os.readlink(path).encode(), text=True)
                continue
            if not path.is_file():
                continue
            jobs += build_jobs(name, path) if a.binary else [('loose', name, str(path), None)]
    check_all(checks, jobs, a.allow, a.repo, emails)
    for f in checks.findings: print('FINDING', f)
    for u in checks.unused(): print('UNUSED ALLOW', u)
    if checks.findings: fail(f'{len(checks.findings)} privacy findings')
    print('PASS', count, 'files scanned')


def tree_entries(repo, rev):
    out = {}
    for row in git(repo, 'ls-tree', '-rz', '--full-tree', rev).split(b'\0')[:-1]:
        meta, name = row.split(b'\t', 1)
        mode, kind, oid = meta.decode().split()
        out[name.decode()] = (mode, kind, oid)
    return out


def cmd_compare_trees(a):
    source = tree_entries(a.source_repo, a.source)
    candidate = tree_entries(a.candidate_repo, a.candidate)
    export = json.loads(Path(a.export_report).read_text())
    gone = set(export['excluded'])
    changed = set(export['version']['from'])
    problems = []
    for name in sorted(source.keys() | candidate.keys()):
        if name in gone:
            if name in candidate: problems.append('excluded but present: ' + name)
        elif name in changed:
            if name not in candidate: problems.append('missing ' + name)
        elif source.get(name) != candidate.get(name):
            problems.append('differs from source: ' + name)
    for p in problems: print(p)
    if problems: fail(f'{len(problems)} differences between candidate and source')
    print(f'PASS candidate equals source except {len(gone)} excluded paths and the version in {len(changed)} files')


def cmd_verify_release(a):
    expected = json.loads(Path(a.expected).read_text())
    api = f'https://api.github.com/repos/{a.repo}/'
    def get(url):
        req = urllib.request.Request(url, headers={'User-Agent': 'release-check', 'Accept': 'application/vnd.github+json'})
        waited = 0
        while True:
            try:
                with urllib.request.urlopen(req, timeout=60) as r: return json.load(r)
            except urllib.error.HTTPError as e:
                # Other clients on this address share the anonymous API limit: wait for its reset, at most 30 minutes.
                if e.code not in (403, 429) or e.headers.get('X-RateLimit-Remaining') != '0' or waited >= 1800: raise
                pause = min(1800 - waited, max(5, int(e.headers.get('X-RateLimit-Reset', '0')) - int(time.time()) + 2))
                print(f'Anonymous API rate limit reached; waiting {pause} s for its reset', flush=True)
                time.sleep(pause)
                waited += pause
    latest = get(api + 'releases/latest')
    if latest['tag_name'] != a.tag or latest['draft'] or latest['prerelease']: fail('latest release is ' + latest['tag_name'])
    assets = {x['name']: x for x in latest['assets']}
    if set(assets) != set(expected): fail('asset names differ: ' + repr(sorted(set(assets) ^ set(expected))))
    def check(name):
        item = assets[name]
        url = f'https://github.com/{a.repo}/releases/download/{a.tag}/{name}'
        if item['browser_download_url'] != url: return name + ' unexpected URL ' + item['browser_download_url']
        if item.get('digest') and item['digest'] != 'sha256:' + expected[name]['sha256']: return name + ' API digest differs'
        h, size = hashlib.sha256(), 0
        req = urllib.request.Request(url, headers={'User-Agent': 'release-check'})
        with urllib.request.urlopen(req, timeout=300) as r:
            while chunk := r.read(1 << 20):
                h.update(chunk); size += len(chunk)
        if size != expected[name]['size'] or size != item['size']: return f'{name} size {size} expected {expected[name]["size"]}'
        if h.hexdigest() != expected[name]['sha256']: return name + ' SHA-256 differs'
        return None
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        results = dict(zip(sorted(expected), pool.map(check, sorted(expected))))
    for name, problem in results.items():
        print(problem or f'{name} {expected[name]["size"]} bytes, anonymous download SHA-256 {expected[name]["sha256"]} OK')
    if any(results.values()): fail('anonymous download check failed')
    print('PASS', latest['html_url'], 'is the latest release, published', latest['published_at'])


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('export'); e.add_argument('--tree', required=True); e.add_argument('--exclude', required=True)
    e.add_argument('--version', required=True); e.add_argument('--report', required=True)
    u = sub.add_parser('audit'); u.add_argument('--tree', required=True); u.add_argument('--allow')
    u.add_argument('--repo'); u.add_argument('--report', required=True)
    u.add_argument('--site', action='store_true', help='a static site: no hidden files except .nojekyll')
    s = sub.add_parser('scan'); s.add_argument('files', nargs='+'); s.add_argument('--allow'); s.add_argument('--repo')
    s.add_argument('--root', action='append', help='report names relative to this folder; repeat for several')
    s.add_argument('--binary', action='store_true',
                   help='builds: open app.asar and zip files; the generic email pattern skips binaries and licence files')
    c = sub.add_parser('compare-trees')
    for k in ('source-repo', 'source', 'candidate-repo', 'candidate', 'export-report'): c.add_argument('--' + k, required=True)
    v = sub.add_parser('verify-release'); v.add_argument('--repo', required=True); v.add_argument('--tag', required=True)
    v.add_argument('--expected', required=True, help='JSON object: asset name -> {size, sha256}')
    a = p.parse_args()
    {'export': cmd_export, 'audit': cmd_audit, 'scan': cmd_scan, 'compare-trees': cmd_compare_trees,
     'verify-release': cmd_verify_release}[a.cmd](a)


if __name__ == '__main__':
    main()
