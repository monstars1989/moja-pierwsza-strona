# Moja pierwsza strona – portfolio Patryka

Statyczna strona portfolio: czysty HTML, CSS i JavaScript (+ three.js w pliku `nanoboty.js`). Bez frameworków, bez budowania, bez zasobów z sieci i bez śledzenia. Otwiera się dwuklikiem `index.html` albo przez dowolny serwer HTTP.

## Jedna historia, dwa światy

- **Ciemny = mózg AI / cyberprzestrzeń:** film mózgu w tle, dym, mini-drony i eskadry z laserami, radar i log w marginesie, deszcz znaków w intro.
- **Jasny = wyspa:** realistyczna scena 3D (niebo, woda, piasek, skały z jaskinią, palmy), kraby wnoszące sekcje, fale, mewy i stukot krabów.
- **W obu:** Agent 3D (składa się z cząsteczek, tańczy, opowiada i żartuje), kule disco, ta sama choreografia składania sekcji przy przewijaniu, ten sam mikser dźwięku i ten sam przycisk wyciszenia.

## Pliki

| Plik | Rola |
|---|---|
| `index.html` | treść i struktura (sekcje: start, o mnie, czym się zajmuję, ścieżka, nauka, projekty, kontakt) |
| `style.css` | jeden system wizualny: tokeny (kolory, krój, odstępy, promienie, cienie) + wspólne komponenty; motywy zmieniają tylko wartości tokenów |
| `config.js` | jeden plik jakości i wydajności (telefon/słaby laptop, DPR, liczby cząsteczek, dronów, krabów, poziomy miksera) |
| `script.js` | pętla animacji, składanie sekcji, intro, bitwa (ciemny), kule disco, efekty kliknięć |
| `agent.js` | Agent 3D: składanie z cząsteczek, taniec, narracja i kawały |
| `audio.js` | mikser: muzyka 3D z orbitami HRTF i pogłosem, efekty, narrator (limiter), ducking, ambient plaży |
| `wyspa.js` | scena wyspy (three.js), ładowana dopiero po przełączeniu na jasny |
| `nanoboty.js` | three.js + dron, Sky, Water, post-processing, GLTFLoader (jeden plik, działa z `file://`) |
| `assets/` | dane osadzone jako base64 w plikach JS (fetch nie działa z `file://`), film mózgu, plakaty, obrazy |
| `narzedzia/` | skrypty budujące `assets/glos.js` (lektor i kawały) i `assets/muzyka.js` (utwór) |

Podmiana muzyki: `assets/muzyka/utwor.mp3` (+ `intro.mp3`), potem `python narzedzia/muzyka-do-base64.py`. Podmiana głosu: pliki w `assets/glos/`, potem `python narzedzia/glos-do-base64.py` (pliki mp3 w `assets/glos` i `assets/muzyka` są źródłami dla tych skryptów, strona czyta wygenerowane `.js`).

## Wydajność, ruch i dostępność

- Na telefonie ta sama historia w lżejszej wersji: mniej cząsteczek, dronów i krabów, jedna mała kula disco, bez głębi ostrości i bloomu; plakat zamiast filmu.
- Jakość spada automatycznie przy niskim fps (pixel ratio, cząsteczki, głębia ostrości); pauza, gdy karta jest w tle.
- „Ogranicz ruch” w systemie: spokojna, kompletna strona (bez intro, animacji i scen 3D, treść widoczna od razu).
- Semantyczny HTML, link „Przejdź do treści”, widoczny fokus, kontrast AA, opisy obrazów, napisy do całej narracji.
- Dźwięk startuje dopiero po kliknięciu („WEJDŹ z dźwiękiem” albo „Włącz dźwięk”); to dźwięk przestrzenny HRTF (nie Dolby Atmos), najlepiej w słuchawkach.

## Zabawa

Kule disco (klik = konfetti), kawały Agenta (kliknij w postać), 5 kliknięć w logo = tryb disco, wpisz „kawa”.

## Licencje i źródła zasobów

| Zasób | Źródło | Licencja | Autor |
|---|---|---|---|
| Tekstury piasku (Coast Sand 01) | Poly Haven | CC0 | Rob Tuytel |
| Tekstury skał (Rock Boulder Cracked) | Poly Haven | CC0 | Dario Barresi (przetwarzanie), Dimitrios Savva (fotografie) |
| Mapa normalnych wody (`waternormals`) | przykłady three.js (r169) | MIT | autorzy three.js |
| three.js (Sky, Water, EffectComposer, BokehPass, UnrealBloomPass, GLTFLoader) | threejs.org | MIT | autorzy three.js |
| Dron 3D, kule, kraby, palmy, skały | własne, generowane w kodzie | – | – |

Obrazy i modele robotów (pomocnicy w marginesach, pomocnik 3D), film mózgu, muzyka i nagrania lektora pochodzą z materiałów przygotowanych dla tej strony.

Praca z kursu AI Master Mentoring (2026), rozwijana z Claude.
