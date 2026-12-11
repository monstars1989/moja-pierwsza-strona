"""Zamienia assets/glos/*.mp3 (narrator i kawały) na assets/glos.js (base64) – fetch nie działa z file://.
Uruchom z katalogu głównego repozytorium:  python narzedzia/glos-do-base64.py"""
import base64, glob, os
out = []
for f in sorted(glob.glob("assets/glos/*.mp3")):
    out.append('"%s":"%s"' % (os.path.basename(f)[:-4], base64.b64encode(open(f, "rb").read()).decode()))
open("assets/glos.js", "w").write("window.__GLOS={" + ",".join(out) + "};")
print("zapisano assets/glos.js,", len(out), "plików")
