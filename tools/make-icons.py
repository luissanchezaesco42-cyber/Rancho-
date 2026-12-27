"""Genera el ícono de la app y la pantalla de inicio de Android a partir del logo de la empresa.

Uso:  python3 tools/make-icons.py
Entrada: assets/logo-mejia.jpg (logo sobre fondo blanco)
Salida:  android/app/src/main/res/mipmap-*/ic_launcher*.png, drawable*/splash.png, values/ic_launcher_background.xml
"""
import math
import pathlib
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
LOGO = Image.open(ROOT / 'assets/logo-mejia.jpg').convert('RGB')
WHITE = (255, 255, 255)

# La marca (casa con enchufe) está arriba; el texto debajo es ilegible a tamaño de ícono.
MARK = LOGO.crop((100, 4, 246, 127))


def fit(img, width):
    """Escala con LANCZOS y un realce suave para compensar el tamaño reducido del original."""
    h = round(img.height * width / img.width)
    out = img.resize((width, h), Image.LANCZOS)
    return out.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2)) if width > img.width else out


def canvas(size, bg=WHITE):
    return Image.new('RGB', (size, size), bg)


def paste_center(base, img):
    base.paste(img, ((base.width - img.width) // 2, (base.height - img.height) // 2))
    return base


def mark_on(size, diag_fraction):
    """Marca centrada de modo que su diagonal ocupe diag_fraction del lienzo (cabe en la máscara circular)."""
    diag = math.hypot(MARK.width, MARK.height)
    width = round(size * diag_fraction * MARK.width / diag)
    return paste_center(canvas(size), fit(MARK, width))


def rounded(img, radius_frac):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.width - 1, img.height - 1), radius=round(img.width * radius_frac), fill=255)
    out = Image.new('RGBA', img.size, (0, 0, 0, 0))
    out.paste(img.convert('RGBA'), (0, 0), mask)
    return out


def circle(img):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, img.width - 1, img.height - 1), fill=255)
    out = Image.new('RGBA', img.size, (0, 0, 0, 0))
    out.paste(img.convert('RGBA'), (0, 0), mask)
    return out


# (carpeta, tamaño del ícono clásico, tamaño de la capa de primer plano del ícono adaptable)
DENSITIES = {'mdpi': (48, 108), 'hdpi': (72, 162), 'xhdpi': (96, 216), 'xxhdpi': (144, 324), 'xxxhdpi': (192, 432)}
for name, (legacy, fg) in DENSITIES.items():
    d = RES / f'mipmap-{name}'
    # Ícono adaptable: la marca queda dentro de la zona segura (círculo de 66/108 del lienzo)
    mark_on(fg, 0.62).save(d / 'ic_launcher_foreground.png')
    rounded(mark_on(legacy * 4, 0.74), 0.22).resize((legacy, legacy), Image.LANCZOS).save(d / 'ic_launcher.png')
    circle(mark_on(legacy * 4, 0.70)).resize((legacy, legacy), Image.LANCZOS).save(d / 'ic_launcher_round.png')

# Fondo del ícono adaptable: blanco, igual que el del logo
(RES / 'values/ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n')

# Pantalla de inicio: logo completo centrado sobre blanco, mismo tamaño que cada imagen existente
for f in RES.glob('drawable*/splash.png'):
    w, h = Image.open(f).size
    base = Image.new('RGB', (w, h), WHITE)
    logo = fit(LOGO, round(min(w, h) * 0.62 if w < h else min(w, h) * 0.9))
    base.paste(logo, ((w - logo.width) // 2, (h - logo.height) // 2))
    base.save(f)
print('ok')
