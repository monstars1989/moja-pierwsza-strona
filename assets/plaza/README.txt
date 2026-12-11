Tu wrzuć zdjęcie (render) plaży/laguny dla trybu jasnego.

Pliki (jedno ZDJĘCIE w trzech rozdzielczościach, ta sama kompozycja):
  plaza-1080.jpg   1920 x 800 px   (telefon, słabszy sprzęt, Full HD)
  plaza-1440.jpg   2560 x 1067 px  (2K, standard)
  plaza-4k.jpg     3840 x 1600 px  (4K, ultra)
Format: panorama 2,4:1 (szerokość : wysokość), JPG lub WEBP (jakość 82-88, sRGB), bez ramki i bez tekstu.
Horyzont: dokładnie na 55% wysokości licząc od góry (np. 440 px od góry przy 800 px wysokości).
Kompozycja: niebo zachodu ponad horyzontem; poniżej płytka turkusowa woda i w oddali brzeg z palmami (bez bliskiego piasku w kadrze – piasek i palmy na pierwszym planie jest w scenie 3D). Lewa i prawa krawędź są wtapiane w mgłę, dolna w wodę 3D.
Potem uruchom:  python narzedzia/plaza-do-base64.py   (powstaną plaza-1080.js, plaza-1440.js, plaza-4k.js)
Strona wczytuje właściwy plik leniwie wg poziomu jakości; bez plików widać placeholder (odległy brzeg o zachodzie).
