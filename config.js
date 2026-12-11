/* Jeden plik konfiguracji jakości i wydajności (czytają go script.js, agent.js, audio.js, wyspa.js).
   „small” = telefon albo słaby laptop (<=4 rdzenie): ta sama historia, mniej obiektów. */
(function () {
  'use strict';
  var small = innerWidth < 700 || (navigator.hardwareConcurrency || 8) <= 4;
  var dpr = window.devicePixelRatio || 1;
  window.PS_CFG = {
    small: small,
    reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
    quality: small ? 0.5 : 1,                 // mnożnik startowy, adaptacyjnie maleje przy niskim fps
    dpr: Math.min(dpr, small ? 1.25 : 1.5),   // płótna 2D
    glDpr: small ? 1.25 : Math.min(dpr, 2),   // WebGL (adaptacyjnie w dół)
    burstScale: small ? 0.4 : 1,              // wielkość wybuchów cząsteczek
    particles: small ? 240 : 600,             // pula cząsteczek bitwy/konfetti
    introParticles: small ? 140 : 360,
    rainColumns: small ? 66 : 150,            // deszcz znaków w intro
    squads: small ? 1 : 3, squadSize: small ? 6 : 5, // eskadry dronów (ciemny)
    swarm: small ? 5 : 10,                    // mini-drony na orbitach (ciemny)
    carriers: small ? 3 : 6,                  // nosiciele sekcji (drony / kraby)
    ballRings: small ? 24 : 56,               // gęstość lusterek na kuli disco
    agentParticles: small ? 1100 : 2800,      // cząsteczki składania Agenta
    crabs: small ? 6 : 14, palms: small ? 2 : 4, // jasny: scena wyspy
    audio: { music: 0.34, duck: 0.16, voice: 1.55, fx: 1, ambient: 0.09 } // mikser: poziomy i ducking w jednym miejscu
  };
})();
