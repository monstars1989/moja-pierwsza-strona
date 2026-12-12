"""Zamienia assets/plaza/plaza-1080|1440|4k.(jpg|jpeg|png|webp) na assets/plaza/plaza-*.js (base64),
bo WebGL nie wczyta obrazów z file:// (a strona ma działać po dwukliku).
Uruchom z katalogu głównego repozytorium:  python narzedzia/plaza-do-base64.py"""
import base64, glob, os
MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
n = 0; have = []
for size in ("1080", "1440", "4k"):
    for ext in (".webp", ".jpg", ".jpeg", ".png"):
        f = "assets/plaza/plaza-%s%s" % (size, ext)
        if os.path.exists(f):
            data = base64.b64encode(open(f, "rb").read()).decode()
            open("assets/plaza/plaza-%s.js" % size, "w").write("window.__PLAZA='data:%s;base64,%s';" % (MIME[ext], data))
            print("zapisano assets/plaza/plaza-%s.js (%.2f MB)" % (size, os.path.getsize(f) / 1048576)); n += 1; have.append(size)
            break
open("assets/plaza/manifest.js", "w").write("window.__PLAZA_SIZES=%s;" % repr(have).replace("'", '"'))
if not n:
    raise SystemExit("Brak plików assets/plaza/plaza-1080|1440|4k.jpg")
