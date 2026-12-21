#!/usr/bin/env python3
"""Split the title poster into layers for the animated arrival.

Input: public/art/blue-hour.png and a soft car matte (L8, same size) lifted
with Apple Vision (scripts/poster-matte.swift). Output in src/poster/:

  car.webp    the Mazda alone, RGBA, cropped (offset in src/poster-rig.ts)
  glow.webp   the car's own light on the wet road and the rear spray, RGBA
  road.webp   the empty road and valley behind the car, RGB (only seen while
              the car drives in or away; the settled frame is the original)

The spinning rims and the aurora come from scripts/poster-wheels.py.

Pillow only (no numpy). Run: python3 -I scripts/poster-layers.py <matte.png>
"""
import math, sys, os
from PIL import Image, ImageChops, ImageFilter, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'public/art/blue-hour.png')
OUT = os.path.join(ROOT, 'src/poster')
os.makedirs(OUT, exist_ok=True)

poster = Image.open(SRC).convert('RGB')
W, H = poster.size
matte = Image.open(sys.argv[1]).convert('L').resize((W, H))

# --- car -----------------------------------------------------------------
CAR_BOX = (596, 283, 1672, 716)
car = poster.copy()
car.putalpha(matte)
car.crop(CAR_BOX).save(os.path.join(OUT, 'car.webp'), quality=92, method=6)

# --- glow: orange reflections under the car and the rear spray -------------
r, g, b = poster.split()
# orange-ness: red well above blue, and bright enough to be light
orange = ImageChops.subtract(r, b, scale=1, offset=0)
orange = orange.point(lambda v: max(0, min(255, (v - 38) * 3)))
lum = ImageOps.grayscale(poster)
bright = lum.point(lambda v: max(0, min(255, (v - 46) * 4)))
refl = ImageChops.multiply(orange, bright.point(lambda v: min(255, v * 2)))
# only below the sills, right of the front splitter
region = Image.new('L', (W, H), 0)
reg_px = region.load()
for y in range(H):
    for x in range(W):
        fy = min(1, max(0, (y - 610) / 25))
        fx = min(1, max(0, (x - 520) / 60))
        reg_px[x, y] = int(255 * fy * fx)
refl = ImageChops.multiply(refl, region)
# spray: bright, pale pixels around the rear wheel (not the car body)
sat = ImageChops.subtract(ImageChops.lighter(ImageChops.lighter(r, g), b), ImageChops.darker(ImageChops.darker(r, g), b))
pale = sat.point(lambda v: 255 if v < 70 else max(0, 255 - (v - 70) * 6))
spray = ImageChops.multiply(pale, lum.point(lambda v: max(0, min(255, (v - 70) * 3))))
spray_region = Image.new('L', (W, H), 0)
sp_px = spray_region.load()
for y in range(H):
    for x in range(W):
        d = math.hypot((x - 1600) / 170, (y - 600) / 150)
        sp_px[x, y] = int(255 * max(0, min(1, (1.25 - d) * 2)))
spray = ImageChops.multiply(spray, spray_region)
# the headlight's blue flare in the air left of the bumper and white glints on the road
flare_region = Image.new('L', (W, H), 0)
fr_px = flare_region.load()
for y in range(H):
    for x in range(W):
        d = math.hypot((x - 625) / 120, (y - 500) / 30)
        fr_px[x, y] = int(255 * max(0, min(1, (1.2 - d) * 3)))
flare = ImageChops.multiply(lum.point(lambda v: max(0, min(255, (v - 40) * 3))), flare_region)
glints = ImageChops.multiply(lum.point(lambda v: max(0, min(255, (v - 110) * 3))), region)
glow_a = ImageChops.lighter(ImageChops.lighter(refl, spray), ImageChops.lighter(flare, glints)).filter(ImageFilter.GaussianBlur(1.2))
glow_a = ImageChops.subtract(glow_a, matte)  # the car layer already owns its pixels
glow = poster.copy(); glow.putalpha(glow_a)
GLOW_BOX = (480, 360, 1672, 941)
glow.crop(GLOW_BOX).save(os.path.join(OUT, 'glow.webp'), quality=88, method=6)

# --- road: diffuse the hole (car + glow) from its surroundings --------------
hole = ImageChops.lighter(matte.point(lambda v: 255 if v > 4 else 0).filter(ImageFilter.MaxFilter(15)),
                          glow_a.point(lambda v: 255 if v > 30 else 0).filter(ImageFilter.MaxFilter(7)))
# never let the car's own red reach the estimate: start the hole as night road
prefill = Image.composite(Image.new('RGB', (W, H), (12, 18, 30)), poster, hole)

def diffuse(img, hole, scale, iters, radius, seed=None):
    img = prefill
    w, h = img.width // scale, img.height // scale
    small = img.resize((w, h), Image.BOX)
    m = hole.resize((w, h), Image.BOX).point(lambda v: 255 if v > 20 else 0)
    cur = seed.resize((w, h), Image.BILINEAR) if seed is not None else small
    cur = Image.composite(cur, small, m)
    for _ in range(iters):
        bl = cur.filter(ImageFilter.GaussianBlur(radius))
        cur = Image.composite(bl, small, m)
    return cur

est = diffuse(poster, hole, 16, 80, 2)
est = diffuse(poster, hole, 4, 40, 2, est)
est = diffuse(poster, hole, 1, 12, 3, est)
# horizontal streaks for the wet road, grain for the painting
streak = est.filter(ImageFilter.BoxBlur(0)).resize((W // 24, H), Image.BOX).resize((W, H), Image.BICUBIC)
lower = Image.new('L', (W, H), 0)
lw = lower.load()
for y in range(H):
    v = int(255 * min(1, max(0, (y - 600) / 60)))
    for x in range(W):
        lw[x, y] = v
est = Image.composite(Image.blend(est, streak, .5), est, lower)
noise = Image.effect_noise((W, H), 22).convert('L')
grain = Image.merge('RGB', (noise, noise, noise))
est = Image.composite(ImageChops.add(ImageChops.multiply(est, Image.new('RGB', (W, H), (236, 236, 236))),
                                     grain.point(lambda v: max(0, v - 118) // 6)), est, hole)
road = Image.composite(est, poster, hole.filter(ImageFilter.GaussianBlur(4)))
road.save(os.path.join(OUT, 'road.webp'), quality=84, method=6)

print('ok', W, H)
