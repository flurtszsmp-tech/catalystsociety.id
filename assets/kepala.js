/* Perilaku kepala halaman yang sama dengan landing, untuk halaman di luar index.html:
   ganti tema, bilah sembunyi saat digulir turun, menu ponsel, dan tombol magnetis.
   Salinan logika di skrip inline index.html; ubah keduanya bersamaan.
   Pemilih bahasa ditangani i18n.js, submenu Program dan akun oleh akun.js. */
(function () {
  'use strict';
  var root = document.documentElement, body = document.body;
  var nav = document.querySelector('.nav');
  var menu = document.querySelector('.nav-menu');
  var burger = document.querySelector('.burger');
  var rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!nav) return;

  /* ---------- ganti tema, menyebar dari titik tombol ---------- */
  function tukarTema() {
    var on = root.classList.toggle('dark-theme');
    try { localStorage.setItem('catalyst-theme', on ? 'dark' : 'light'); } catch (e) {}
    document.querySelectorAll('.theme-toggle').forEach(function (b) { b.setAttribute('aria-pressed', on); });
  }
  document.querySelectorAll('.theme-toggle').forEach(function (btn) {
    btn.setAttribute('aria-pressed', root.classList.contains('dark-theme'));
    btn.addEventListener('click', function () {
      if (rm || !document.startViewTransition) { tukarTema(); return; }
      var r = btn.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var jauh = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
      var vt = document.startViewTransition(tukarTema);
      vt.updateCallbackDone.catch(function () {});
      vt.finished.catch(function () {});
      vt.ready.then(function () {
        root.animate(
          { clipPath: ['circle(0px at ' + cx + 'px ' + cy + 'px)', 'circle(' + jauh + 'px at ' + cx + 'px ' + cy + 'px)'] },
          { duration: 640, easing: 'cubic-bezier(.16,1,.3,1)', pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(function () {});
    });
  });

  /* ---------- bilah: hilang saat digulir turun, kembali saat digulir naik ---------- */
  var gulirLalu = scrollY, bingkai = 0;
  function terbuka() {
    return body.classList.contains('locked') || nav.contains(document.activeElement) ||
      !!nav.querySelector('.nav-dd.buka,.lang.buka') || !!document.querySelector('.akun-menu:not([hidden]),.nav-menu.open');
  }
  function perbaruiGulir() {
    var y = scrollY, beda = y - gulirLalu;
    if (y < 80 || terbuka()) nav.classList.remove('sembunyi');
    else if (beda > 6) nav.classList.add('sembunyi');
    else if (beda < -6) nav.classList.remove('sembunyi');
    if (Math.abs(beda) > 6 || y < 80) gulirLalu = y;
    nav.classList.toggle('scrolled', y > 40);
  }
  addEventListener('scroll', function () {
    if (bingkai) return;
    bingkai = requestAnimationFrame(function () { bingkai = 0; perbaruiGulir(); });
  }, { passive: true });
  nav.addEventListener('focusin', function () { nav.classList.remove('sembunyi'); });
  perbaruiGulir();

  /* ---------- menu ponsel ---------- */
  if (burger && menu) {
    burger.addEventListener('click', function () {
      menu.classList.toggle('open');
      body.classList.toggle('locked', menu.classList.contains('open'));
    });
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { menu.classList.remove('open'); body.classList.remove('locked'); });
    });
  }

  /* ---------- tombol magnetis: mengikuti kursor dengan peredaman ---------- */
  if (!rm && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    nav.querySelectorAll('.magnetic').forEach(function (el) {
      var tx = 0, ty = 0, cx = 0, cy = 0, aktif = false, hidup = false;
      function detak() {
        cx += (tx - cx) * .18; cy += (ty - cy) * .18;
        el.style.transform = 'translate3d(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px,0)';
        if (Math.abs(tx - cx) > .1 || Math.abs(ty - cy) > .1 || aktif) requestAnimationFrame(detak);
        else { hidup = false; el.style.transform = ''; }
      }
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        tx = (e.clientX - r.left - r.width / 2) * .28;
        ty = (e.clientY - r.top - r.height / 2) * .28;
        aktif = true;
        if (!hidup) { hidup = true; requestAnimationFrame(detak); }
      });
      el.addEventListener('pointerleave', function () { tx = 0; ty = 0; aktif = false; });
    });
  }
})();
