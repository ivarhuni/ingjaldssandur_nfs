"""Develops the pictures of the garage's shelves: python3 develop.py <folder of png>

booth.js photographs every part and vehicle from the game's own models. It runs
inside a page that has the garage open as window.stage (scripts/title-stills or
the look tool do) and gives back [name, picture] pairs; keep each as name.png in
one folder. This writes them as src/art/garage/<name>.webp at the size a shelf
shows on a 4K television.
"""
import sys
from pathlib import Path
from PIL import Image

folder, out = Path(sys.argv[1]), Path(__file__).resolve().parents[2] / 'src/art/garage'
out.mkdir(parents=True, exist_ok=True)
total = 0
for f in sorted(folder.glob('*.png')):
    a = Image.open(f).convert('RGB')
    wide = a.width > a.height
    a = a.resize((304, 209) if wide else (240, 240), Image.LANCZOS)
    to = out / (f.stem + '.webp')
    a.save(to, quality=82, method=6)
    total += to.stat().st_size
print('pictures', len(list(out.glob('*.webp'))), 'bytes this time', total)
