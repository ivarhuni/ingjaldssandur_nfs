#!/usr/bin/env python3
"""Regression test for the privacy audit in public_snapshot.py.

Builds a synthetic tree in a temporary folder, one file per detail the audit
must refuse, plus clean controls, and runs the helper on it. The details are
assembled at run time so this file passes the audit itself, which the last
test checks. Run: python3 -I -B scripts/release/test_public_snapshot.py
"""
import getpass, gzip, importlib.util, io, json, os, random, socket, struct, subprocess, sys, tempfile, time, unittest, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
HELPER = HERE / 'public_snapshot.py'
REPO = HERE.parent.parent

AT = '@'
HOME = '/' + 'Users' + '/someone/work'
EMAIL = 'jon.doe' + AT + 'example-mail.com'


def random_bytes(n, seed):
    return random.Random(seed).randbytes(n)


def jpeg(tags):
    from PIL import Image
    im = Image.new('RGB', (8, 8), 'red')
    exif = Image.Exif()
    for tag, value in tags.items(): exif[tag] = value
    out = io.BytesIO()
    im.save(out, 'JPEG', exif=exif)
    return out.getvalue()


def png():
    from PIL import Image
    out = io.BytesIO()
    Image.new('RGB', (8, 8), 'blue').save(out, 'PNG')
    return out.getvalue()


def png_text(key, text):
    """A PNG whose compressed zTXt chunk holds text, so the raw bytes do not show it."""
    from PIL import Image, PngImagePlugin
    info = PngImagePlugin.PngInfo()
    info.add_text(key, text, zip=True)
    out = io.BytesIO()
    Image.new('RGB', (8, 8), 'green').save(out, 'PNG', pnginfo=info)
    return out.getvalue()


def mp3_with_cover(cover):
    """Half a second of silent MP3 whose attached cover picture is these image bytes."""
    with tempfile.TemporaryDirectory() as tmp:
        Path(tmp, 'cover.jpg').write_bytes(cover)
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-t', '0.5', '-i', 'anullsrc=r=22050:cl=mono', '-i', 'cover.jpg',
                        '-map', '0:a', '-map', '1:v', '-c:a', 'libmp3lame', '-c:v', 'copy', '-disposition:v', 'attached_pic',
                        'song.mp3'], cwd=tmp, check=True, capture_output=True)
        return Path(tmp, 'song.mp3').read_bytes()


def zipped(members):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, data in members.items(): z.writestr(name, data)
    return out.getvalue()


def asar(members):
    """A minimal Electron app.asar holding these path -> bytes members."""
    tree, blob = {'files': {}}, b''
    for path, data in members.items():
        node = tree
        *folders, leaf = path.split('/')
        for folder in folders: node = node['files'].setdefault(folder, {'files': {}})
        node['files'][leaf] = {'size': len(data), 'offset': str(len(blob))}
        blob += data
    header = json.dumps(tree).encode()
    pickle = struct.pack('<I', len(header)) + header
    pickle = struct.pack('<I', len(pickle) + (-len(pickle) % 4)) + pickle + b'\0' * (-len(pickle) % 4)
    return struct.pack('<II', 4, len(pickle)) + pickle + blob


def host_name():
    try: name = subprocess.run(['scutil', '--get', 'LocalHostName'], capture_output=True, text=True).stdout.strip()
    except OSError: name = ''
    return name or socket.gethostname().split('.')[0]


# path -> bytes; every one must be a finding.
def leaks():
    user = getpass.getuser()
    return {
        'notes/host.txt': ('Built on ' + host_name() + ' last night\n').encode(),
        'notes/temp-path.txt': ('cache in /' + 'var/folders/ab/cdef0123/T/run\n').encode(),
        'notes/volume.txt': ('copied from /' + 'Volumes/' + 'BackupDisk/art\n').encode(),
        'data/escaped.json': ('{"path": "\\/' + 'Users\\/someone\\/x"}\n').encode(),
        'notes/utf16-home.txt': b'\xff\xfe' + ('saved in ' + HOME).encode('utf-16-le'),
        'notes/utf16-email.txt': b'\xfe\xff' + ('write to ' + EMAIL).encode('utf-16-be'),
        'bundle/notes.zip': zipped({'readme.txt': ('see ' + HOME + '\n').encode()}),
        'bundle/log.gz': gzip.compress(('from ' + EMAIL + '\n').encode()),
        'bundle/old.7z': b'7z\xbc\xaf\x27\x1c' + random_bytes(64, 1),
        'assets/blob.bin': random_bytes(4096, 2) + EMAIL.encode() + random_bytes(4096, 3),
        'keys/stripe.txt': ('sk' + '_' + '0123456789abcdef' * 3 + '\n').encode(),
        'keys/hugging.txt': ('hf' + '_' + 'Ab1' * 12 + '\n').encode(),
        'keys/npm.txt': ('npm' + '_' + 'a1' * 18 + '\n').encode(),
        'keys/jwt.txt': ('ey' + 'JhbGciOiJIUzI1NiJ9.' + 'ey' + 'JzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlLXZhbHVl\n').encode(),
        'keys/bearer.txt': ('Authorization: Bear' + 'er ' + 'abcdefghijklmnopqrstuvwxyz012345\n').encode(),
        'keys/password.ts': ('const pass' + 'word = "' + 'hunter2hunter2' + '"\n').encode(),
        'keys/slack.txt': ('https://hooks' + '.slack.com/services/' + 'T000/B000/XXXX\n').encode(),
        'keys/pgp.asc': ('-----BEGIN PGP ' + 'PRIVATE KEY BLOCK-----\nabc\n').encode(),
        'keys/github.txt': ('gh' + 'p_' + 'a' * 36 + '\n').encode(),
        'photos/camera.jpg': jpeg({0x010F: 'Canon', 0x0110: 'EOS R5', 0x013B: 'Someone'}),
        'audio/take.opus': random_bytes(256, 4),
        'audio/take.aac': random_bytes(256, 5),
        'audio/take.wav': random_bytes(256, 6),
        f'{user}-drafts/plan.txt': b'plain text\n',
        '.github/dependabot.yml': b'version: 2\n',
        '.DS_Store': b'\x00\x00\x00\x01Bud1' + random_bytes(64, 7),
        'art/.DS_Store': b'\x00\x00\x00\x01Bud1',
        'notes/home.txt': ('open ' + HOME + '\n').encode(),
        'notes/email.txt': ('mail ' + EMAIL + '\n').encode(),
        'notes/idn-email.txt': ('mail jon' + AT + 'p\u00f3stur.is\n').encode(),
        'img/ztxt.png': png_text('Comment', 'drawn in ' + HOME),
        'audio/cover.mp3': mp3_with_cover(jpeg({0x010F: 'Canon', 0x0110: 'EOS R5'})),
        'audio/stream.mp3': mp3_with_cover(png()) + EMAIL.encode() + b'\0' * 64,
        'secrets/.env': b'A=1\n',
        'keys/server.pem': b'certificate\n',
        'refs/photo.png': png(),
    }


# path -> bytes; none may be a finding.
def controls():
    return {
        'src/clean.ts': b'export const lap = (n: number) => n + 1\n',
        'img/logo@2x.png': png(),
        'notes/noreply.txt': ('by 1+someone' + AT + 'users.noreply.github.com\n').encode(),
        'notes/clean-utf16.txt': b'\xff\xfe' + 'Áin rennur um Ingjaldssand'.encode('utf-16-le'),
        'bundle/clean.zip': zipped({'readme.txt': b'nothing to see\n'}),
        'assets/noise.bin': random_bytes(1 << 16, 8),
        'photos/plain.jpg': jpeg({}),
        'audio/plain-cover.mp3': mp3_with_cover(png()),
    }


def write_tree(root, entries):
    for name, data in entries.items():
        path = Path(root) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def audit(tree, *extra):
    report = Path(tree).parent / (Path(tree).name + '-report.json')
    run = subprocess.run([sys.executable, '-I', '-B', str(HELPER), 'audit', '--tree', str(tree), '--report', str(report), *extra],
                         capture_output=True, text=True)
    return run, json.loads(report.read_text())


def flagged(findings, name):
    return any(f.startswith((name + ':', name + ' (', name + '!')) for f in findings)


class AuditTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_every_leak_is_found_and_controls_pass(self):
        tree = self.root / 'tree'
        write_tree(tree, {**leaks(), **controls()})
        run, report = audit(tree)
        self.assertEqual(run.returncode, 1, run.stdout + run.stderr)
        missed = [n for n in leaks() if not flagged(report['findings'], n)]
        self.assertEqual(missed, [], 'not flagged: %s' % missed)
        noisy = [f for f in report['findings'] if any(f.startswith(n) for n in controls())]
        self.assertEqual(noisy, [], 'clean files flagged')

    def test_controls_alone_pass(self):
        tree = self.root / 'clean'
        write_tree(tree, controls())
        run, report = audit(tree)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_allow_line_covers_a_label(self):
        tree = self.root / 'allowed'
        write_tree(tree, {'photos/camera.jpg': leaks()['photos/camera.jpg']})
        allow = self.root / 'allow.txt'
        allow.write_text(''.join(f'photos/camera.jpg\tEXIF {t}\tshipped photo\n' for t in ('Make', 'Model', 'Artist')))
        run, report = audit(tree, '--allow', str(allow))
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertEqual(report['unused_allow'], [])

    def test_site_rules(self):
        tree = self.root / 'site'
        write_tree(tree, {'index.html': b'<!doctype html>\n', '.nojekyll': b'', '.hidden.txt': b'x\n', '_app/a.js': b'1\n'})
        run, report = audit(tree, '--site')
        self.assertEqual(run.returncode, 1)
        self.assertTrue(flagged(report['findings'], '.hidden.txt'))
        self.assertFalse(flagged(report['findings'], '.nojekyll'))
        os.remove(tree / '.nojekyll')
        os.remove(tree / '.hidden.txt')
        run, report = audit(tree, '--site')
        self.assertEqual(run.returncode, 1)
        self.assertTrue(any(f.startswith('.nojekyll') for f in report['findings']))

    def test_build_scan_opens_asar_and_exempts_only_upstream_licences(self):
        build = self.root / 'build'
        app = 'need-for-sandur-win32-x64'
        mac_native = 'need-for-sandur-darwin-arm64/need-for-sandur.app/Contents/Resources/native'
        credit = ('Copyright Someone <' + EMAIL + '>\n').encode()
        packed = asar({
            'dist/game.js': b'export const lap = 1\n',
            'node_modules/dep/index.js': ('// by ' + EMAIL + '\n').encode(),
            'node_modules/dep/LICENSE': credit,
            'node_modules/@scope/pkg/LICENSE.md': credit,
            'node_modules/known/package.json': ('{"author": "' + EMAIL + '"}\n').encode(),
            'notes/home.txt': ('saved in ' + HOME + '\n').encode(),
            # Look-alike names outside the upstream licence places are not exempt.
            'dist/notice-board.json': credit,
            'dist/lyrics/notice-to-drivers.json': credit,
            'dist/LICENSE': credit,
        })
        write_tree(build, {
            f'{app}/resources/app.asar': packed,
            f'{app}/LICENSE': credit,
            f'{app}/LICENSES.chromium.html': credit,
            f'{app}/resources/native/sdl-license.txt': credit,
            f'{mac_native}/sdl-license.txt': credit,
            f'{app}/resources/references/authors-guide.md': credit,
            f'{app}/resources/native/sdl-license.txt.orig': credit,
            f'{app}/resources/.DS_Store': b'\x00\x00\x00\x01Bud1',
            f'{app}/resources/readme.txt': b'\xff\xfe' + ('write to ' + EMAIL).encode('utf-16-le'),
        })
        (build / app / 'resources' / 'shortcut').symlink_to(HOME + '/game')
        allow = self.root / 'build-allow.txt'
        allow.write_text(f'{app}/resources/app.asar!node_modules/known/package.json\t' + EMAIL + '\tupstream attribution\n')
        run = subprocess.run([sys.executable, '-I', '-B', str(HELPER), 'scan', '--binary', '--root', str(build), '--allow', str(allow),
                              str(build / app), str(build / 'need-for-sandur-darwin-arm64')], capture_output=True, text=True)
        self.assertEqual(run.returncode, 1, run.stdout + run.stderr)
        found = [l for l in run.stdout.splitlines() if l.startswith('FINDING')]
        def hit(name, label): return any(f'{name}:' in l and label in l or f'{name} (' in l and label in l for l in found)
        for name in ('app.asar!node_modules/dep/index.js', 'app.asar!dist/notice-board.json', 'app.asar!dist/lyrics/notice-to-drivers.json',
                     'app.asar!dist/LICENSE', 'resources/references/authors-guide.md', 'resources/native/sdl-license.txt.orig',
                     'resources/readme.txt'):
            self.assertTrue(hit(name, 'email'), (name, found))
        self.assertTrue(hit('app.asar!notes/home.txt', 'home path'), found)
        self.assertTrue(hit('resources/shortcut', 'home path'), found)
        self.assertTrue(hit('resources/.DS_Store', '.DS_Store'), found)
        exempt = ('node_modules/dep/LICENSE', 'node_modules/@scope/pkg/LICENSE.md', 'known/package.json', 'game.js',
                  f'{app}/LICENSE:', 'LICENSES.chromium.html', 'native/sdl-license.txt:')
        self.assertFalse([l for l in found if any(e in l for e in exempt)], found)
        self.assertNotIn('UNUSED ALLOW', run.stdout)

    def test_addresses_are_found_as_the_pattern_finds_them_and_in_linear_time(self):
        spec = importlib.util.spec_from_file_location('snapshot_under_test', HELPER)
        helper = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(helper)
        draw = random.Random(7)
        pieces = [b'@', b'@', b'.', b'a', b'bc', b'.com', b'.is', b'-', b' ', b'\0', b'9', b'2x.', b'\xc3\xa1', b'%', b'/']
        for _ in range(4000):
            data = b''.join(draw.choices(pieces, k=draw.randint(1, 40)))
            for rx in (helper.EMAIL, helper.BINARY_EMAIL):
                self.assertEqual([m.span() for m in helper.addresses(rx, data)], [m.span() for m in rx.finditer(data)], data)
        started = time.monotonic()
        self.assertEqual(list(helper.addresses(helper.EMAIL, b'A' * 4_000_000)), [])
        self.assertLess(time.monotonic() - started, 5)

    def test_release_tooling_passes_its_own_audit(self):
        tree = self.root / 'tooling'
        tree.mkdir()
        listed = subprocess.run(['git', '-C', str(REPO), 'ls-files', '-co', '--exclude-standard', '--', 'scripts/release'],
                                capture_output=True, text=True, check=True).stdout.split()
        for name in listed:
            (tree / name).parent.mkdir(parents=True, exist_ok=True)
            (tree / name).write_bytes((REPO / name).read_bytes())
        run, report = audit(tree, '--allow', str(HERE / 'public-audit-allow.txt'), '--repo', str(REPO))
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)


if __name__ == '__main__':
    unittest.main(verbosity=2)
