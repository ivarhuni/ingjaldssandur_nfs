"""Packs the pictures of skins.py into the one file the game reads (src/yard-skins.ts).

    python3 art/trackside/pack.py <dir of pictures> public/trackside/yard.skins

YRD1, the length of a JSON header, the header, then WebP pictures. Order is the order of the layers.
"""
import io, json, struct, sys
from PIL import Image

names = ['oxide', 'zinc', 'chequer', 'board', 'sleeper', 'sheet', 'concrete', 'tyre', 'rope', 'cloth', 'stone', 'earth', 'net', 'buoy']
folder, out = sys.argv[1:3]
body, layers = b'', []
for name in names:
    entry = {'name': name}
    for kind, quality in (('a', 84), ('b', 88)):
        picture = Image.open(f'{folder}/{name}-{kind}.png').convert('RGBA')
        data = io.BytesIO()
        picture.save(data, 'WEBP', quality=quality, alpha_quality=80, method=6, exact=True)
        entry[kind] = [len(body), data.tell()]
        body += data.getvalue() + b'\0' * (-data.tell() % 4)
    layers.append(entry)
    print(name, entry)
head = json.dumps({'layers': layers}, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
with open(out, 'wb') as f: f.write(b'YRD1' + struct.pack('<I', len(head)) + head + body)
print(out, round((len(head) + len(body)) / 1e6, 2), 'MB')
