"""Buduje assets/wyspa-tex-2k.js i assets/wyspa-tex-4k.js z tekstur Poly Haven (CC0): coast_sand_01 i rock_boulder_cracked.
Użycie: python -I narzedzia/tekstury-do-base64.py <folder_z_jpg_4k>
Folder musi zawierać pliki <nazwa>_diff_4k.jpg, _nor_gl_4k.jpg, _rough_4k.jpg, _ao_4k.jpg (pobrane z polyhaven.com, licencja CC0).
Powstają mapy: d (kolor sRGB), n (normalne), o (ORM: R = AO, G = chropowatość) w webp, jako data URI (fetch nie działa z file://)."""
import base64, io, json, os, sys
from PIL import Image

src = sys.argv[1] if len(sys.argv) > 1 else '.'
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
SET = {'sand': 'coast_sand_01', 'rock': 'rock_boulder_cracked'}
QUALITY = {'2k': (2048, 82, 84, 80), '4k': (4096, 80, 82, 78)}  # (rozmiar, q kolor, q normalne, q ORM)

def load(name, kind):
    im = Image.open(os.path.join(src, '%s_%s_4k.jpg' % (name, kind)))
    im.load(); return im

def data_uri(im, q):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode(), len(b.getvalue())

for tier, (size, qd, qn, qo) in QUALITY.items():
    res, total = {}, 0
    for key, name in SET.items():
        d = load(name, 'diff').convert('RGB'); n = load(name, 'nor_gl').convert('RGB')
        ao = load(name, 'ao').convert('L'); ro = load(name, 'rough').convert('L')
        orm = Image.merge('RGB', (ao, ro, Image.new('L', ao.size, 255)))
        for k, im, q in ((key + '_d', d, qd), (key + '_n', n, qn), (key + '_o', orm, qo)):
            if im.size[0] != size: im = im.resize((size, size), Image.LANCZOS)
            res[k], l = data_uri(im, q); total += l
            print(tier, k, l // 1024, 'KB')
    with open(os.path.join(out, 'wyspa-tex-%s.js' % tier), 'w') as f:
        f.write('window.__WYSPA_TEX_HI=' + json.dumps(res) + ';\n')
    print(tier, 'razem', total // 1024, 'KB')
