"""Zamienia assets/muzyka/utwor.mp3 (+ opcjonalnie intro.mp3) na assets/muzyka.js (base64),
bo przeglądarka nie pozwala wczytać plików przez fetch po dwukliku index.html (file://).
Uruchom z katalogu głównego repozytorium:  python narzedzia/muzyka-do-base64.py
Po zbudowaniu strona sama użyje nowego utworu zamiast podkładu 00-podklad."""
import base64, os
out = {}
for k, f in (("utwor", "assets/muzyka/utwor.mp3"), ("intro", "assets/muzyka/intro.mp3")):
    if os.path.exists(f):
        out[k] = base64.b64encode(open(f, "rb").read()).decode()
        print("dodano", f, round(os.path.getsize(f) / 1048576, 2), "MB")
if not out:
    raise SystemExit("Brak plików assets/muzyka/utwor.mp3 lub intro.mp3")
open("assets/muzyka.js", "w").write("window.__MUZYKA={" + ",".join('"%s":"%s"' % (k, v) for k, v in out.items()) + "};")
print("zapisano assets/muzyka.js")
