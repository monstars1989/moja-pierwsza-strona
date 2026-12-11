# Moja pierwsza strona – portfolio Patryka

Statyczna strona portfolio: czysty HTML, CSS i odrobina JavaScriptu. Bez frameworków, bez budowania, bez zewnętrznych zasobów i śledzenia.

## Jak otworzyć

Pobierz repozytorium i kliknij dwa razy `index.html` – otworzy się w przeglądarce.

## Pliki

- `index.html` – treść i struktura (sekcje: start, o mnie, czym się zajmuję, ścieżka, nauka, projekty, kontakt)
- `style.css` – wygląd, motyw jasny i ciemny, układ na telefon
- `script.js` – intro, tło (mózg 3D, lasery, pył), roboty, animacje i przełącznik motywu
- `nanoboty.js` – modele 3D nanobotów (dron, nosiciel, pająk) z biblioteką three.js zapakowane w jeden plik (działa po dwukliku, bez serwera)

## Efekty

- intro z deszczem tokenów w 3D (przycisk „Pomiń intro”, klawisz Esc),
- roboty (3D drony oraz małe roboty rysowane na canvasie) dowożą i „montują” sekcje strony, także przy przewijaniu,
- w tle obracany mózg 3D (sieć neuronów z pulsami), pył, iskry, lasery i spadające znaki,
- neonowe okienka ze skanującymi liniami, efekt pisania na maszynie w hero,
- na słabszych urządzeniach mniej cząsteczek, pauza gdy karta jest w tle, wersja statyczna przy „ogranicz ruch”.

Wszystko lokalnie, bez zasobów z sieci. Gdy WebGL jest niedostępny, zostają roboty 2D.

Biblioteka three.js (licencja MIT) jest wbudowana w `nanoboty.js`.

## Cechy

- responsywna (telefon i komputer),
- motyw ciemny (domyślny) i jasny, przełącznik (wybór zapamiętany w przeglądarce),
- dostępność: semantyczny HTML, widoczny focus, link „Przejdź do treści”, dobry kontrast,
- animacje wyłączone przy ustawieniu systemowym „ogranicz ruch”.

Praca z kursu AI Master Mentoring (2026), rozwijana z Claude.

## Dźwięk i asystent

- Dźwięk startuje dopiero po kliknięciu „Włącz dźwięk” (wymóg przeglądarek); przycisk „Wycisz” jest zawsze widoczny. To dźwięk przestrzenny 3D (HRTF), najlepiej w słuchawkach, nie Dolby Atmos.
- Narrator: nagrane pliki mp3 w `assets/glos/` (lista sekcja → tekst → plik w `agent.js`), zapasowo syntezator przeglądarki.
- Układ warstw: roboty, drony i efekty latają pod treścią i omijają bloki tekstu; treść jest widoczna od razu.

## Tło i składanie

- Tło całej strony to film mózgu (1080p na komputerze, plakat na telefonie i przy „ogranicz ruch”), przyciemniony warstwą gradientu; nad nim lekki dym (shader w WebGL, reaguje na przewijanie).
- Strona składa się w trakcie przewijania: postęp każdego elementu zależy od pozycji na ekranie, a roboty-nosiciele wnoszą go na miejsce; przewijanie w górę cofa. Element jest gotowy, zanim dojedzie do ok. 60% wysokości ekranu.

## Ekran startowy, muzyka i zabawa

- Strona zaczyna się ekranem startowym: „WEJDŹ (z dźwiękiem)” albo „bez dźwięku” (wybór pamięta localStorage). Intro (6–8 s) ma wizualizację muzyki (AnalyserNode: słupki widma, pierścienie, fala, eksplozje na basie), potem kamera „wylatuje” z mózgu na stronę. Esc lub „Pomiń intro” kończy intro.
- Muzyka jest przestrzenna: bas w środku, pozostałe pasma krążą wokół głowy jako źródła HRTF (także za plecami), do tego pogłos hali; przy przewijaniu orbity się obracają. Efekty bitwy też mają pozycję 3D. Narrator wyciszą muzykę (ducking).
- Podmiana muzyki: wrzuć `assets/muzyka/utwor.mp3` (+ opcjonalnie `intro.mp3`) i uruchom `python narzedzia/muzyka-do-base64.py` (powstaje `assets/muzyka.js`; fetch nie działa z file://).
- W tle toczy się bitwa dronów (eskadry, lasery, wybuchy) z HUD-em (radar, log) w lewym marginesie na szerokich ekranach; wszystko latające omija bloki tekstu.
- Zabawa: dwie kule dyskotekowe (klik = konfetti), kawały Agenta (kliknij w postać), 5 kliknięć w logo = tryb disco, wpisz „kawa”.

## Taniec, tryb jasny, lektor

- Po złożeniu Agent tańczy (groove w rytm 120 BPM, zejście do parteru, obroty, windmill, headspin, freeze, wstaje i macha); klik w Agenta = jeszcze raz. Obok unosi się mały pomocnik 3D (`assets/pomocnik.js`, model z pakietu).
- Tryb jasny to osobna skórka „tropikalna wyspa”: scena rysowana w kodzie (niebo, woda, piasek, skały z jaskinią, palmy), krabie rave zamiast dronów, drewniane menu, piaskowe panele, dźwięki fal, mew i stukot krabów (syntezowane). Przełączenie to fala ze środka ekranu (View Transitions).
- Na starcie: deszcz znaków 3× gęstszy i kurtyna dymu, która się rozsuwa.
- Lektor i kawały przez Web Audio (wzmocnienie + limiter, mocniejszy ducking muzyki). Pliki w `assets/glos/`, build: `python narzedzia/glos-do-base64.py`.

## Tryb jasny: realistyczna wyspa 3D (three.js)

Scena w `wyspa.js` jest ładowana dopiero po przełączeniu na jasny (z teksturami z `assets/wyspa-tex.js`, osadzonymi jako data URI, bo WebGL nie wczyta obrazów z `file://`). Niebo to `Sky` (fizyczne rozpraszanie) z PMREM do oświetlenia, woda to `Water` z płycizną i pianą, kraby i palmy są proceduralne (PBR, wiatr w shaderze), do tego cienie, ACES, delikatny bloom i głębia ostrości (wyłączone na telefonie).

### Licencje i źródła zasobów

| Zasób | Źródło | Licencja | Autor |
|---|---|---|---|
| Tekstury piasku (Coast Sand 01) | Poly Haven | CC0 | Rob Tuytel |
| Tekstury skał (Rock Boulder Cracked) | Poly Haven | CC0 | Dario Barresi (przetwarzanie), Dimitrios Savva (fotografie) |
| Mapa normalnych wody (`waternormals`) | przykłady three.js (r169) | MIT | autorzy three.js |
| three.js (w tym Sky, Water, EffectComposer, BokehPass, UnrealBloomPass, GLTFLoader) | threejs.org | MIT | autorzy three.js |
| Nanoboty 3D, kule, kraby, palmy, skały | własne, generowane w kodzie | – | – |

Modele i obrazy robotów w marginesach i `pomocnik` pochodzą z pakietu przygotowanego dla tej strony.
