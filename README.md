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
