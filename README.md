# Moja pierwsza strona – portfolio Patryka

Statyczna strona portfolio: czysty HTML, CSS i JavaScript (+ three.js w pliku `nanoboty.js`). Bez frameworków, bez budowania, bez zasobów z sieci i bez śledzenia. Otwiera się dwuklikiem `index.html` albo przez dowolny serwer HTTP.

## Dwa osobne światy

- **Ciemny = mózg AI / cyberprzestrzeń:** film mózgu w tle, dym, mini-drony, eskadry z laserami, radar i log, deszcz znaków w intro, Agent 3D (składa się z cząsteczek, gestykuluje, opowiada i żartuje).
- **Jasny = „Zatoka o zachodzie”, osobna strona** (inne teksty, ikony cienką linią, krój szeryfowy + humanistyczny, menu w postaci pionowej szyny stacji, inny układ i komponenty). Scena 3D: kamera płynie po turkusowej wodzie ku porośniętej skale, wlatuje do jaskini, w tunelu przy przewijaniu wyłaniają się sekcje, a wyjście odsłania lagunę o zachodzie słońca (piasek, palmy pod światło, domki na palach). Ruch jest spokojny; muzyka brzmi wieczornie (filtr dolnoprzepustowy, pogłos), do tego fale i mewy. Bez Agenta i bez „wojny”.
- **Wspólne:** przycisk dźwięku i motywu, narrator z napisami, mikser, przejście ciemny ↔ jasny (fala ze środka ekranu).

## Pliki

| Plik | Rola |
|---|---|
| `index.html` | treść i struktura (sekcje: start, o mnie, czym się zajmuję, ścieżka, nauka, projekty, kontakt) |
| `style.css` | świat ciemny: tokeny (kolory, krój, odstępy, promienie, cienie) + komponenty |
| `jasny.css` | świat jasny (ładowany dopiero po przełączeniu): osadzone fonty Cormorant Garamond i Source Sans 3 (OFL) + style osobnej strony |
| `config.js` | jeden plik jakości i wydajności: poziomy niski/średni/wysoki/ultra, wybór automatyczny, dynamiczne obniżanie, poziomy miksera |
| `script.js` | pętla animacji, składanie sekcji, intro, bitwa (ciemny), trasa kamery w jasnym, efekty kliknięć |
| `agent.js` | Agent 3D (ciemny): składanie z cząsteczek, gesty, narracja i kawały |
| `audio.js` | mikser: muzyka 3D z orbitami HRTF i pogłosem, efekty, narrator (limiter), ducking, ambient plaży |
| `robocik.js` | robocik-przewodnik (własny rysunek SVG): wprowadza na stronę i „pokazuje” sekcje; wybiera wolne miejsce poza strefami zakazanymi, wskazuje blok ręką i mówi krótką kwestię w dymku (obie wersje motywu, brak przy „ogranicz ruch”) |
| `zachod.js` | scena „Zatoka o zachodzie” (three.js), ładowana dopiero po przełączeniu na jasny |
| `nanoboty.js` | three.js + dron, Sky, Water, post-processing, GLTFLoader (jeden plik, działa z `file://`) |
| `assets/` | dane osadzone jako base64 w plikach JS (fetch nie działa z `file://`), film mózgu, plakaty, obrazy |
| `narzedzia/` | skrypty budujące `assets/glos.js` (lektor i kawały), `assets/muzyka.js` (utwór), `assets/plaza/*.js` (zdjęcie plaży) i `assets/wyspa-tex-2k.js` / `-4k.js` (tekstury Poly Haven) |

Podmiana muzyki: `assets/muzyka/utwor.mp3` (+ `intro.mp3`), potem `python narzedzia/muzyka-do-base64.py`. Podmiana głosu: pliki w `assets/glos/`, potem `python narzedzia/glos-do-base64.py` (pliki mp3 w `assets/glos` i `assets/muzyka` są źródłami dla tych skryptów, strona czyta wygenerowane `.js`).

## Wydajność, ruch i dostępność

- Na telefonie ta sama historia w lżejszej wersji: mniej cząsteczek i dronów, scena zatoki bez bloomu, plakat zamiast filmu.
- Jakość spada automatycznie przy niskim fps (pixel ratio, cząsteczki, głębia ostrości); pauza, gdy karta jest w tle.
- „Ogranicz ruch” w systemie: spokojna, kompletna strona (bez intro, animacji i scen 3D, treść widoczna od razu).
- Semantyczny HTML, link „Przejdź do treści”, widoczny fokus, kontrast AA, opisy obrazów, napisy do całej narracji.
- Dźwięk startuje dopiero po kliknięciu („WEJDŹ z dźwiękiem” albo „Włącz dźwięk”); to dźwięk przestrzenny HRTF (nie Dolby Atmos), najlepiej w słuchawkach.

## Zabawa

Kawały Agenta (kliknij w postać w ciemnym), wpisz „kawa”.

## Zdjęcie plaży w tle laguny (jasny)

W scenie jest przygotowana płaszczyzna na zdjęcie (render) plaży/laguny, z parallaxem, wtapiana w wodę i mgłę, wczytywana leniwie wg poziomu jakości. Bez plików widać placeholder (odległy brzeg o zachodzie).

- Format: panorama **2,4 : 1**, JPG lub WEBP (jakość 82–88, sRGB), bez ramki i tekstu.
- Rozdzielczości: `plaza-1080` = 1920×800, `plaza-1440` = 2560×1067, `plaza-4k` = 3840×1600 (ta sama kompozycja).
- Horyzont: dokładnie na **55% wysokości od góry**. Niebo zachodu nad horyzontem, poniżej płytka turkusowa woda i w oddali brzeg z palmami; bez bliskiego piasku (piasek i palmy z przodu są w scenie 3D). Lewa i prawa krawędź wtapiają się w mgłę, dolna w wodę.
- Gdzie: wrzuć pliki do `assets/plaza/` i uruchom `python narzedzia/plaza-do-base64.py` (powstają `plaza-*.js` i `manifest.js`; base64, bo WebGL nie wczyta obrazów z `file://`). Poziom niski/średni ładuje 1080, wysoki 1440, ultra 4k.

## Poziomy jakości (config.js)

Poziom wybiera się automatycznie z rozdzielczości fizycznej ekranu (`screen × dpr`), GPU (nazwa renderera), rdzeni i pamięci; gdy fps spada, jakość obniża się dynamicznie (najpierw rozdzielczość renderu, potem poziom).

| Poziom | Kiedy | Co włącza |
|---|---|---|
| niski | słaby telefon / sprzęt | WebGL w 1× dpr, bez bloomu i post-processingu, plakat zamiast filmu, najmniej cząsteczek, jedna eskadra |
| średni | telefon z dobrym SoC, słaby GPU, ≤4 rdzenie | dpr do 1,25, antyaliasing, film 1080p, bez bloomu |
| wysoki | Full HD i 2K na zwykłym laptopie/desktopie | dpr WebGL do 2, bloom, pełna scena, film 1080p lub 1440p (wg wysokości ekranu) |
| ultra | 4K na mocnym GPU (≥8 rdzeni) | dpr WebGL do 2,5, film 1440p, więcej dronów i eskadr, 2D w dpr 2; scena jasna: tekstury 4K, cienie 4096, FXAA, anizotropia 16× |

Scena jasna wg poziomu: niski i średni = tekstury 1k (wbudowane), bez cieni; wysoki = tekstury 2k, cienie 2048, FXAA; ultra = tekstury 4k, cienie 4096, FXAA. Tekstury 2k/4k doładowują się po starcie sceny i podmieniają w miejscu. Wymuszenie poziomu do testów: `index.html?jakosc=ultra`.

Ostrość: tekstury z mipmapami i anizotropią, film w pełnych pikselach bez skali w spoczynku, ikony w SVG, bitmapy w webp o zapasie rozdzielczości.

## Licencje i źródła zasobów

| Zasób | Źródło | Licencja | Autor |
|---|---|---|---|
| Tekstury piasku (Coast Sand 01) | Poly Haven | CC0 | Rob Tuytel |
| Tekstury skał (Rock Boulder Cracked) | Poly Haven | CC0 | Dario Barresi (przetwarzanie), Dimitrios Savva (fotografie) |
| Mapa normalnych wody (`waternormals`) | przykłady three.js (r169) | MIT | autorzy three.js |
| three.js (Sky, Water, EffectComposer, BokehPass, UnrealBloomPass, GLTFLoader) | threejs.org | MIT | autorzy three.js |
| Fonty Cormorant Garamond i Source Sans 3 | Google Fonts (osadzone lokalnie) | SIL OFL 1.1 | Christian Thalmann (Cormorant), Paul D. Hunt (Source Sans) |
| Tekstury 2k i 4k (te same materiały + mapy chropowatości i AO, przetworzone do webp) | Poly Haven | CC0 | j.w. |
| Zdjęcie plaży (tło laguny, `assets/plaza/`) | wygenerowane na zlecenie Patryka | własne | – |
| Robot z kostek (pas w trybie ciemnym, `assets/wideo/kostki-*`) | wygenerowane na zlecenie Patryka | własne | – |
| Dron 3D, palmy, skały, domki, ikony | własne, generowane w kodzie / rysowane ręcznie (SVG) | – | – |

Obrazy i modele robotów (pomocnicy w marginesach), film mózgu, muzyka i nagrania lektora pochodzą z materiałów przygotowanych dla tej strony.

Praca z kursu AI Master Mentoring (2026), rozwijana z Claude.
