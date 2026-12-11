(function () {
  var root = document.documentElement;
  root.classList.add('js');

  // przełącznik motywu
  var btn = document.getElementById('theme');
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  function aktualny() {
    return root.dataset.motyw || (mq.matches ? 'ciemny' : 'jasny');
  }
  function odswiez() { btn.setAttribute('aria-pressed', aktualny() === 'ciemny' ? 'true' : 'false'); }
  btn.addEventListener('click', function () {
    var nowy = aktualny() === 'ciemny' ? 'jasny' : 'ciemny';
    root.dataset.motyw = nowy;
    try { localStorage.setItem('motyw', nowy); } catch (e) {}
    odswiez();
  });
  mq.addEventListener && mq.addEventListener('change', odswiez);
  odswiez();

  // pojawianie się sekcji przy przewijaniu
  var els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
  var io = new IntersectionObserver(function (wpisy) {
    wpisy.forEach(function (w) { if (w.isIntersecting) { w.target.classList.add('in'); io.unobserve(w.target); } });
  }, { threshold: 0.12 });
  els.forEach(function (e) { io.observe(e); });
})();
