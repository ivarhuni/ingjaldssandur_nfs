"""The view from the barn door: two photographs of the real valley, taken in the
game itself from above the yard at Brekka (drawPhoto, eye 43 m from the house,
11 m up, 79 degrees tall, 1536 x 1200).

python3 evening.py <aurora.jpg> <sunset.jpg> <bake folder> <hlada.car>

Cuts them to the window behind the door, brings the hills down behind the house,
writes them where export.py looks for them and puts them into the packed file.
"""
import io
import json
import struct
import sys
from PIL import Image, ImageDraw, ImageFilter

aurora, sunset, folder, out = sys.argv[1:]
across, top = 2534, 640
# The house with its flag, its balcony and the lamp of the yard, against the hills.
house = [(973, 997), (1096, 967), (1096, 930), (1101, 930), (1101, 937), (1133, 939), (1133, 957), (1230, 951), (1362, 980),
         (1353, 987), (1353, 1023), (1366, 1024), (1366, 1093), (1440, 1110), (2534, 1110), (2534, 1980), (0, 1980), (0, 1100), (986, 1090), (986, 1005)]
lamp = [(1467, 1200), (1467, 1002), (1475, 1001), (1492, 1006), (1503, 1026), (1480, 1026), (1475, 1010), (1474, 1200)]
seam, down = 980, 169


roof = [(973, 997), (1096, 967), (1137, 957), (1230, 951), (1362, 980), (1353, 985), (1160, 1012), (986, 1003)]


def view(path, lift, moon, green):
    """The hills and the sky come down behind the house, so that all three fit above a car."""
    im = Image.open(path).convert('RGB')
    im = im.resize((2534, round(im.height * 2534 / im.width)), Image.LANCZOS)
    far = im.copy()
    far.paste(im.crop([0, 0, im.width, seam - down]), (0, down))
    keep = Image.new('L', im.size, 0)
    pen = ImageDraw.Draw(keep)
    pen.rectangle([0, seam, im.width, im.height], fill=255)
    keep = keep.filter(ImageFilter.GaussianBlur(3))
    pen = ImageDraw.Draw(keep)
    pen.polygon(house, fill=255)
    pen.polygon(lamp, fill=255)
    im = Image.composite(im, far, keep.filter(ImageFilter.GaussianBlur(.7)))
    im = im.point([round(255 * (i / 255) ** lift) for i in range(256)] * 3)
    # The moon stands on the white walls.
    walls = Image.new('L', im.size, 0)
    ImageDraw.Draw(walls).polygon([(973, 997), (1096, 967), (1137, 957), (1230, 951), (1362, 980), (1353, 1130), (1157, 1178), (986, 1154)], fill=255)
    im = Image.composite(im.point([min(255, round(i * moon)) for i in range(256)] * 3), im, walls.filter(ImageFilter.GaussianBlur(1)))
    top_ = Image.new('L', im.size, 0)
    ImageDraw.Draw(top_).polygon(roof, fill=255)
    im = Image.composite(im.point([min(255, round(i * g * green)) for g in (.62, 1, .52) for i in range(256)]), im, top_.filter(ImageFilter.GaussianBlur(1)))
    return im.crop([0, top, across, top + across // 2]).resize((2048, 1024), Image.LANCZOS)


new = {'aurora': view(aurora, .66, 1.3, 1.05), 'sunset': view(sunset, .92, 1.12, 1.15)}
data = open(out, 'rb').read()
long = struct.unpack('<I', data[4:8])[0]
head, body = json.loads(data[8:8 + long]), data[8 + long:]
spots = sorted([(s['at'], kind, name) for kind in ('tables', 'pictures') for name, s in head[kind].items()])
fresh = b''
for at, kind, name in spots:
    spot = head[kind][name]
    part = body[at:at + spot['size']]
    if name in new:
        new[name].save(folder + '/' + name + '.png')
        wire = io.BytesIO()
        new[name].save(wire, 'WEBP', quality=86, method=6)
        part = wire.getvalue()
        spot.update(w=new[name].width, h=new[name].height)
        print(name, new[name].size, len(part))
    spot.update(at=len(fresh), size=len(part))
    fresh += part + b'\0' * (-len(part) % 4)
text = json.dumps(head, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
open(out, 'wb').write(b'NFC1' + struct.pack('<I', len(text)) + text + fresh)
print('whole file', 8 + len(text) + len(fresh))
