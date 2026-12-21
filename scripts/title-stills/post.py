import sys, json
from PIL import Image, ImageDraw, ImageFont, ImageChops, ImageFilter
# usage: post.py matte <black.png> <white.png> <out.png>
#        post.py crop169 <in.png> <out.png>
#        post.py sheet <out.png> <title> <label=png> ...
#        post.py bands <plate.png> <heights.json> [band m] [min distance m]
#        post.py thirds <png>
#        post.py sample <png> <name=x,y> ...
def _flat(im):
    # Pillow 12 deprecates getdata; get_flattened_data is its replacement.
    return im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata()

def matte(b, w, out):
    from PIL import ImageMath
    B = Image.open(b).convert('RGB'); Wt = Image.open(w).convert('RGB')
    # A pixel over black is a*C and over white a*C + (1 - a): a = 1 - (white - black).
    d = [ImageChops.subtract(x, y) for x, y in zip(Wt.split(), B.split())]
    alpha = ImageMath.lambda_eval(lambda e: e['convert'](255 - (e['r'] + e['g'] + e['b']) / 3, 'L'), r=d[0], g=d[1], b=d[2])
    alpha = alpha.point(lambda v: 0 if v < 3 else v)
    chans = [ImageMath.lambda_eval(lambda e: e['convert'](e['min'](e['c'] * 255 / e['max'](e['a'], 1), 255), 'L'), c=c, a=alpha) for c in B.split()]
    img = Image.merge('RGBA', (*chans, alpha))
    bbox = alpha.getbbox()
    img.save(out, optimize=True)
    print(json.dumps({'out': out, 'bbox': bbox, 'corner_black': B.getpixel((5, 5)), 'corner_white': Wt.getpixel((5, 5))}))
def crop169(i, out):
    im = Image.open(i); w, h = im.size; nh = round(w * 9 / 16); top = (h - nh) // 2
    im.crop((0, top, w, top + nh)).save(out, optimize=True); print(out, w, nh)
def sheet(out, title, pairs):
    cols = 3; pad = 28; cap = 46; head = 90
    w0, h0 = Image.open(pairs[0][1]).size; pw = 960; ph = round(pw * h0 / w0)  # panel aspect follows the first image
    rows = (len(pairs) + cols - 1) // cols
    S = Image.new('RGB', (cols*pw + (cols+1)*pad, head + rows*(ph+cap) + (rows+1)*pad), (14, 18, 26))
    d = ImageDraw.Draw(S)
    try:
        f1 = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 40); f2 = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 26)
    except Exception:
        f1 = f2 = ImageFont.load_default()
    d.text((pad, 24), title, fill=(240, 240, 240), font=f1)
    for k, (label, path) in enumerate(pairs):
        r, c = divmod(k, cols)
        x = pad + c*(pw+pad); y = head + pad + r*(ph+cap+pad)
        im = Image.open(path).convert('RGB')
        iw, ih = im.size; s = max(pw/iw, ph/ih); im = im.resize((round(iw*s), round(ih*s)), Image.LANCZOS)
        L = (im.size[0]-pw)//2; T = (im.size[1]-ph)//2; im = im.crop((L, T, L+pw, T+ph))
        S.paste(im, (x, y)); d.text((x, y+ph+8), label, fill=(225, 225, 225), font=f2)
    S.save(out, optimize=True); print(out, S.size)
def _hsv(rgb):
    import colorsys
    r, g, b = [c / 255 for c in rgb]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    return round(h * 360), round(s, 2), round(v, 2)
def bands(png, heights, size='100', near='60'):
    # White fraction (min channel > 165, spread < 45, the data lenses' test),
    # mean luminance and mean colour per altitude band of the terrain hits.
    im = Image.open(png).convert('RGB'); H = json.load(open(heights)); size = float(size); near = float(near)
    sx = im.size[0] / H['width']; acc = {}
    for i, a in enumerate(H['alt']):
        d = H['dist'][i]
        if a is None or d < near: continue
        r, c = divmod(i, H['cols'])
        x = int((c + .5) * H['step'] * sx); y = int((r + .5) * H['step'] * sx)
        p = im.getpixel((min(x, im.size[0]-1), min(y, im.size[1]-1)))
        b = int(a // size) * size
        e = acc.setdefault(b, [0, 0, 0.0, [0, 0, 0]])
        e[0] += 1; e[1] += min(p) > 165 and max(p) - min(p) < 45; e[2] += .299*p[0] + .587*p[1] + .114*p[2]
        for k in range(3): e[3][k] += p[k]
    out = []
    for b in sorted(acc):
        n, w, l, s = acc[b]; mean = [round(v / n) for v in s]
        out.append({'band': [b, b + size], 'n': n, 'white': round(w / n, 3), 'lum': round(l / n, 1), 'rgb': mean, 'hsv': _hsv(mean)})
    print(json.dumps({'png': png, 'bands': out}))
def thirds(png):
    im = Image.open(png).convert('L').filter(ImageFilter.FIND_EDGES); w, h = im.size
    from PIL import ImageStat
    e = [round(ImageStat.Stat(im.crop((k * w // 3, 0, (k + 1) * w // 3, h))).mean[0], 1) for k in range(3)]
    print(json.dumps({'png': png, 'edgeEnergyThirds': e}))
def sample(png, points, r='6'):
    im = Image.open(png).convert('RGB'); r = int(r); out = {}
    for spec in points:
        name, xy = spec.split('=') if '=' in spec else (spec, spec)
        x, y = [int(float(v)) for v in xy.split(',')]
        box = im.crop((x - r, y - r, x + r + 1, y + r + 1)); px = list(_flat(box))
        mean = [round(sum(p[k] for p in px) / len(px)) for k in range(3)]
        out[name] = {'xy': [x, y], 'rgb': mean, 'hsv': _hsv(mean)}
    print(json.dumps(out))
if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'matte': matte(*sys.argv[2:5])
    elif cmd == 'crop169': crop169(*sys.argv[2:4])
    elif cmd == 'sheet': sheet(sys.argv[2], sys.argv[3], [a.split('=', 1) for a in sys.argv[4:]])
    elif cmd == 'bands': bands(*sys.argv[2:6])
    elif cmd == 'thirds': thirds(sys.argv[2])
    elif cmd == 'sample': sample(sys.argv[2], sys.argv[3:])
