# Turns the baked maps into the pictures the game loads: public/land/hills.webp, lift.webp and plan.webp.
# usage: python3 art/ground/pack.py   (needs Pillow; mountains.py and valley-plan.py first)
#        python3 art/ground/pack.py sky   lays only the open sky of mountains.py into the lift.webp that is there
import array, os, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, '../../.studio/ground/maps/'); OUT = os.path.join(HERE, '../../public/land/')
os.makedirs(OUT, exist_ok=True)
W, H = 2561, 3121
raw = lambda name: open(D + name + '.bin', 'rb').read()
def save(name, picture, **how):
    path = OUT + name + '.webp'; picture.save(path, 'WEBP', method=6, **how); print(name, picture.size, os.path.getsize(path) // 1024, 'KB')
def sky():
    # Every fourth sample, side by side in the corner of the blue: 1 is .45 of the sky, 255 all of it, 0 nothing known.
    blue = Image.new('L', (W, H)); blue.paste(Image.frombytes('L', (641, 781), raw('valley-open')), (0, 0)); return blue
if sys.argv[1:] == ['sky']:
    lift, hollow, _ = Image.open(OUT + 'lift.webp').convert('RGB').split()
    save('lift', Image.merge('RGB', (lift, hollow, sky())), lossless=True); sys.exit()
if sys.argv[1:] == ['footings']:
    # The four plots of art/blender/farms/footings.py, two by two: red the sky a place has lost, green the lamps.
    from itertools import product
    loss, warm = (Image.new('L', (1024, 1024)) for _ in range(2)); both = raw('footings'); size = 512 * 512 * 2
    for k, (j, i) in enumerate(product((0, 512), repeat=2)):
        for picture, part in ((loss, 0), (warm, 1)): picture.paste(Image.frombytes('L', (512, 512), both[k * size + part:(k + 1) * size:2]), (i, j))
    OUT = os.path.join(HERE, '../../public/farms/'); save('footings', Image.merge('RGB', (loss, warm, Image.new('L', loss.size))), lossless=True); sys.exit()
x, z, wall, hollow = Image.frombytes('RGBA', (W, H), raw('valley-map')).split()
stone = Image.frombytes('L', (W, H), raw('valley-stone'))
# One scale from turf over loose stone (.5) to standing rock (1), so that neighbours blend the way they do outside.
rock = Image.composite(wall.point(lambda v: 128 + (v >> 1)), stone.point(lambda v: v >> 1), wall.point(lambda v: 255 if v > 40 else 0))
# The change of height in steps of 15 cm, 128 is none.
cm = array.array('h'); cm.frombytes(raw('valley-delta'))
steps = bytes(max(0, min(255, round(v / 15) + 128)) if v else 128 for v in cm)
lift = Image.frombytes('L', (W, H), steps)
save('hills', Image.merge('RGB', (x, z, rock)), quality=93)
save('lift', Image.merge('RGB', (lift, hollow.point(lambda v: v & 0xfc), sky())), lossless=True)
bog, gravel, tended, springs = Image.frombytes('RGBA', (1281, 1561), raw('valley-cover')).split()
plan = Image.new('RGB', (1281, 3122)); plan.paste(Image.merge('RGB', (bog, gravel, tended)), (0, 0)); plan.paste(Image.merge('RGB', (springs, springs, springs)), (0, 1561))
save('plan', plan, quality=88)
