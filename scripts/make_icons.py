"""Genera los iconos (web y Android) a partir de assets/icon-source.png."""
import os, sys
from PIL import Image
PINK = (255, 209, 225, 255)
src = Image.open(os.path.join(os.path.dirname(__file__), '..', 'assets', 'icon-source.png')).convert('RGBA')

def compose(size, fill, bg=True):
    """Pega el sticker centrado ocupando `fill` del lado."""
    im = Image.new('RGBA', (size, size), PINK if bg else (0, 0, 0, 0))
    s = src.copy(); k = size * fill / max(s.size)
    s = s.resize((round(s.width * k), round(s.height * k)), Image.LANCZOS)
    im.alpha_composite(s, ((size - s.width) // 2, (size - s.height) // 2))
    return im

root = os.path.join(os.path.dirname(__file__), '..')
for n in (192, 512):
    compose(n, .86).save(os.path.join(root, 'www', f'icon-{n}.png'))

res = sys.argv[1] if len(sys.argv) > 1 else None
if res:
    dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
    for d, m in dens.items():
        dr = os.path.join(res, f'mipmap-{d}')
        if not os.path.isdir(dr): continue
        compose(round(48 * m), .9).save(os.path.join(dr, 'ic_launcher.png'))
        compose(round(48 * m), .9).save(os.path.join(dr, 'ic_launcher_round.png'))
        compose(round(108 * m), .56, bg=False).save(os.path.join(dr, 'ic_launcher_foreground.png'))
    vals = os.path.join(res, 'values', 'ic_launcher_background.xml')
    open(vals, 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFD1E1</color>\n</resources>\n')
    print('iconos Android escritos en', res)
