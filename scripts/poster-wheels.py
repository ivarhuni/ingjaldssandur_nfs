#!/usr/bin/env python3
"""Lift the two painted rims off the title poster so the menu can spin them.

Output in src/poster/ (positions in src/poster-rig.ts):
  wheel-front-spokes.webp  the rim face inside the lip, RGBA, around the hub,
                           with the caliper's sector refilled from the far side
  wheel-front-blur.webp    the same face with an angular blur, for speed
  wheel-front-caliper.webp the brake caliper alone; it stays still
  wheel-rear-spokes.webp   the rear rim face (already blurred in the painting)
  wheel-rear-blur.webp
  aurora.webp              the painted aurora alone, for a slow shimmer

Every layer is unwarped from the rim ellipse to a circle of radius R so CSS
can rotate it and map it back with rotate() scale(). Pillow only.
Run: python3 -I scripts/poster-wheels.py
"""
import math, os
from PIL import Image, ImageChops, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
poster = Image.open(os.path.join(ROOT, 'public/art/blue-hour.png')).convert('RGB')
OUT = os.path.join(ROOT, 'src/poster')
os.makedirs(OUT, exist_ok=True)
R = 200

def unwarp(cx, cy, a, b, rot):
    rr = math.radians(rot)
    ca, sa = math.cos(rr), math.sin(rr)
    A = a * ca / R; B = -b * sa / R; D = a * sa / R; E = b * ca / R
    return poster.transform((2 * R, 2 * R), Image.AFFINE,
                            (A, B, cx - A * R - B * R, D, E, cy - D * R - E * R), resample=Image.BICUBIC)

def smooth(v, lo, hi):
    t = max(0.0, min(1.0, (v - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)

def radial(cx, cy, r0, r1):
    m = Image.new('L', (2 * R, 2 * R), 0)
    px = m.load()
    for y in range(2 * R):
        for x in range(2 * R):
            d = math.hypot(x - cx, y - cy)
            px[x, y] = int(255 * (1 - smooth(d, r0, r1)))
    return m

def inpaint(img, hole):
    cur = img
    small = img
    for _ in range(60):
        cur = Image.composite(cur.filter(ImageFilter.GaussianBlur(3)), small, hole)
    return cur

def angular(rgba, centre, arc, steps=28):
    acc = None
    for i in range(steps):
        ang = (i / (steps - 1) - .5) * arc
        f = rgba.rotate(ang, resample=Image.BICUBIC, center=centre)
        acc = f if acc is None else Image.blend(acc, f, 1 / (i + 1))
    return acc

def save(img, name, q=88):
    img.save(os.path.join(OUT, name), quality=q, method=6)

# --- front: a turning rim face under a still caliper ----------------------
# Rim ellipse on the 1672 x 941 poster: centre, semi-axes, tilt. The hub sits
# left of the lip centre because the face is dished.
disc = unwarp(1210, 588, 63, 91, 4)
hub = (R - .09 * R, R + .03 * R)
r, g, b = disc.split()
orange = ImageChops.subtract(r, b).point(lambda v: int(255 * smooth(v, 45, 110)))
# the caliper as one solid shape: close the gaps the spokes cut into it
solid = orange.point(lambda v: 255 if v > 60 else 0).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(9))
solid = ImageChops.multiply(solid, radial(hub[0], hub[1], .72 * R, .76 * R)).filter(ImageFilter.GaussianBlur(1.4))
# the turning face: the caliper's sector is refilled from the opposite side of
# the rim (the face repeats every spoke), so nothing orange turns with it
opposite = disc.rotate(180, resample=Image.BICUBIC, center=hub)
fill = solid.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(3))
face = Image.composite(opposite, disc, fill)
face.putalpha(radial(hub[0], hub[1], .76 * R, .82 * R))
save(face, 'wheel-front-spokes.webp')
save(angular(face, hub, 150), 'wheel-front-blur.webp', 80)
# the caliper: an arc fitted to the painted orange around the hub, shaded
# like the painting, with the painted pixels kept where they show
op = orange.load(); pts = []
for y in range(2 * R):
    for x in range(2 * R):
        if op[x, y] > 150:
            pts.append((math.atan2(y - hub[1], x - hub[0]), math.hypot(x - hub[0], y - hub[1])))
angs = sorted(a if a > 0 else a + 2 * math.pi for a, _ in pts)
rads = sorted(d for _, d in pts)
q = lambda s, f: s[int(f * (len(s) - 1))]
a0, a1, r0, r1 = q(angs, .03), q(angs, .97), q(rads, .06), q(rads, .96)
col = [sorted(c)[len(c) // 2] for c in zip(*[disc.getpixel((int(hub[0] + d * math.cos(a)), int(hub[1] + d * math.sin(a)))) for a, d in pts[::7]])]
arc = Image.new('L', disc.size, 0); ap = arc.load()
cal_rgb = Image.new('RGB', disc.size); cp = cal_rgb.load()
for y in range(2 * R):
    for x in range(2 * R):
        a = math.atan2(y - hub[1], x - hub[0]); a = a if a > 0 else a + 2 * math.pi
        d = math.hypot(x - hub[0], y - hub[1])
        # rounded ends: fade over a few degrees and a few pixels
        k = smooth(a, a0 - .02, a0 + .05) * (1 - smooth(a, a1 - .05, a1 + .02)) * smooth(d, r0 - 2, r0 + 3) * (1 - smooth(d, r1 - 3, r1 + 2))
        ap[x, y] = int(255 * k)
        t = (d - r0) / max(1, r1 - r0)          # outer edge catches the light
        u = (a - a0) / max(.01, a1 - a0)        # lower end falls into shadow
        lit = .62 + .5 * t - .22 * u
        cp[x, y] = tuple(max(0, min(255, int(c * lit))) for c in col)
cal = Image.composite(disc, cal_rgb, orange.point(lambda v: 255 if v > 120 else 0).filter(ImageFilter.GaussianBlur(1)))
cal.putalpha(arc.filter(ImageFilter.GaussianBlur(.8)))
print('caliper arc', round(math.degrees(a0)), round(math.degrees(a1)), round(r0), round(r1), col)
save(cal, 'wheel-front-caliper.webp')

# --- rear: the painting already shows it at speed ---------------------------
rear = unwarp(1570, 555, 34, 76, 2)
rear.putalpha(radial(R, R, .78 * R, .86 * R))
save(rear, 'wheel-rear-spokes.webp')
save(angular(rear, (R, R), 120), 'wheel-rear-blur.webp', 80)

# --- aurora: teal ribbons only, top right ------------------------------------
W, H = poster.size
box = (836, 0, W, 300)
sky = poster.crop(box)
sr, sg, sb = sky.split()
m = Image.new('L', sky.size, 0)
mp = m.load(); rp, gp, bp = sr.load(), sg.load(), sb.load()
for y in range(sky.height):
    for x in range(sky.width):
        v = gp[x, y] - max(rp[x, y], bp[x, y] * .82)
        mp[x, y] = int(255 * smooth(v, 6, 60) * smooth(gp[x, y], 70, 150) * (1 - smooth(y, 210, 300)))
m = m.filter(ImageFilter.GaussianBlur(2))
sky.putalpha(m)
save(sky, 'aurora.webp', 82)
print('ok', R)
