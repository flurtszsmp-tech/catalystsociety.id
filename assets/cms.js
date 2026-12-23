/* ===========================================================
   Isi landing dari Admin CMS (catalystsociety.id/admincms/).

   Sumber: tabel cms_komunitas dan cms_teks di Supabase.
   1. Hasil terakhir yang tersimpan di browser dipakai langsung, jadi
      kunjungan berikutnya tampil versi CMS tanpa berkedip.
   2. Sesudah halaman siap, data segar diambil (batas 4 detik). Kalau
      berbeda, kartu komunitas dan teks digambar ulang.
   3. Kalau Supabase tidak bisa dihubungi, web tetap memakai
      komunitas/daftar.js dan teks bawaan di assets/i18n.js.

   Dipasang sesudah komunitas/daftar.js dan sebelum assets/communities.js.
   Teks dari CMS di-escape; hanya *tanda bintang* (huruf miring) dan
   baris baru yang menjadi format.
   =========================================================== */
(function () {
  var SIMPAN = 'catalyst-cms-v1';
  var TAUTAN = ['web', 'wa', 'discord', 'ig', 'tiktok'];
  var KANAL = { investments: 1, ai_technology: 1, business: 1, builders: 1, social_impact: 1 };
  var BAHASA = ['id', 'en', 'zh'];

  function aman(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function format(t) {
    return aman(t).replace(/\*([^*\n]+)\*/g, '<em>$1</em>').replace(/\r?\n/g, '<br>');
  }

  function bersihKomunitas(baris) {
    if (!Array.isArray(baris)) return [];
    return baris.filter(function (r) {
      return r && r.nama && r.logo && r.slug && KANAL[r.kanal] && r.tampil !== false;
    }).map(function (r) {
      var k = {
        nama: String(r.nama), slug: String(r.slug), kanal: r.kanal, kategori: r.kategori || '',
        logo: String(r.logo), topik: Array.isArray(r.topik) ? r.topik : [],
        anggota: Array.isArray(r.anggota) ? r.anggota : [],
        deskripsi: r.deskripsi && typeof r.deskripsi === 'object' ? r.deskripsi : {}
      };
      TAUTAN.forEach(function (n) { if (typeof r[n] === 'string' && /^https:\/\//.test(r[n])) k[n] = r[n]; });
      /* backdrop: foto unggahan (https) atau nama berkas di komunitas/sampul/; kosong = logo dikaburkan */
      if (typeof r.sampul === 'string' && /^(https:\/\/|[A-Za-z0-9._-]+$)/.test(r.sampul)) k.sampul = r.sampul;
      return k;
    });
  }
  function bersihTeks(baris) {
    var t = {};
    (Array.isArray(baris) ? baris : []).forEach(function (r) {
      if (r && typeof r.kunci === 'string' && r.isi && typeof r.isi === 'object') t[r.kunci] = r.isi;
    });
    return t;
  }

  /* Teks CMS menimpa kamus bahasa. Nilai bawaan disimpan supaya teks yang
     dikembalikan ke bawaan di admin juga kembali tanpa memuat ulang. */
  var asli = {};
  function pasangTeks(teks) {
    var K = window.CATALYST_I18N;
    if (!K || !teks) return;
    Object.keys(asli).forEach(function (x) { var p = x.split('|'); if (K[p[0]]) K[p[0]][p[1]] = asli[x]; });
    Object.keys(teks).forEach(function (kunci) {
      BAHASA.forEach(function (l) {
        var v = teks[kunci][l];
        if (!K[l] || typeof v !== 'string' || !v.trim()) return;
        var x = l + '|' + kunci;
        if (!(x in asli)) asli[x] = K[l][kunci];
        K[l][kunci] = format(v.trim());
      });
    });
  }
  /* Deretan angka pencapaian: seluruhnya sembunyi sampai rd.n5_tampil dinyalakan
     di Admin CMS. Angka 5 memakai angka custom (rd.n5), selain itu jumlah akun. */
  function pasangPengguna(data) {
    var deret = document.querySelector('.rd-stats');
    var el = document.querySelector('.rd-pengguna');
    if (!deret || !el || !data) return;
    var t = data.teks || {};
    var custom = t['rd.n5'] && typeof t['rd.n5'].id === 'string' ? t['rd.n5'].id.trim() : '';
    var angka = custom || (typeof data.jumlah === 'number' ? data.jumlah.toLocaleString('id-ID') : '');
    el.querySelector('b').textContent = angka;
    el.hidden = !angka;
    deret.hidden = !(t['rd.n5_tampil'] && t['rd.n5_tampil'].id === 'ya');
  }
  /* Bagian yang disembunyikan dari Admin CMS (aturan CSS-nya di rapi.css).
     Semua komunitas disembunyikan = bagian Komunitas, pita logonya, dan tombol ke sana ikut hilang.
     Pita logo punya sakelar sendiri: pm.tampil dan cp.tampil, 'tidak' = disembunyikan. */
  function pasangBagian(data) {
    var akar = document.documentElement.classList, t = data.teks || {};
    function mati(k) { return !!(t[k] && t[k].id === 'tidak'); }
    akar.toggle('tanpa-komunitas', !data.komunitas.length);
    akar.toggle('tanpa-pm', mati('pm.tampil'));
    akar.toggle('tanpa-cp', mati('cp.tampil'));
    if (window.CATALYST_UKUR_PITA) window.CATALYST_UKUR_PITA();
  }
  function bahasaKini() {
    var l = (document.documentElement.lang || 'id').slice(0, 2);
    return l === 'zh' || l === 'en' ? l : 'id';
  }

  var simpanan = null;
  try { simpanan = JSON.parse(localStorage.getItem(SIMPAN) || 'null'); } catch (e) {}
  if (simpanan && Array.isArray(simpanan.komunitas)) {
    window.CATALYST_DAFTAR_KOMUNITAS = simpanan.komunitas;
    pasangBagian(simpanan);
  } else simpanan = null;

  function ambil() {
    var c = window.CATALYST_CONFIG || {};
    if (!c.SUPABASE_URL || !c.SUPABASE_ANON_KEY || !window.fetch) return;
    var kepala = { apikey: c.SUPABASE_ANON_KEY };
    if (/^eyJ/.test(c.SUPABASE_ANON_KEY)) kepala.Authorization = 'Bearer ' + c.SUPABASE_ANON_KEY;
    var batas = window.AbortController ? new AbortController() : null;
    if (batas) setTimeout(function () { batas.abort(); }, 4000);
    var akar = String(c.SUPABASE_URL).replace(/\/+$/, '') + '/rest/v1/';
    function minta(jalur) {
      return fetch(akar + jalur, { headers: kepala, signal: batas ? batas.signal : undefined, cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('cms ' + r.status); return r.json(); });
    }
    Promise.all([
      minta('cms_komunitas?select=*&tampil=eq.true&order=urutan.asc,nama.asc'),
      minta('cms_teks?select=kunci,isi'),
      /* fungsi belum dipasang atau gagal: angka 5 tetap tersembunyi, isi lain jalan terus */
      minta('rpc/jumlah_pengguna').catch(function () { return null; })
    ]).then(function (h) {
      var data = { komunitas: bersihKomunitas(h[0]), teks: bersihTeks(h[1]), jumlah: typeof h[2] === 'number' ? h[2] : null };
      var baru = JSON.stringify(data);
      if (simpanan && JSON.stringify(simpanan) === baru) return;
      try { localStorage.setItem(SIMPAN, baru); } catch (e) {}
      simpanan = data;
      pasangTeks(data.teks);
      pasangPengguna(data);
      /* daftar kosong = semua komunitas disembunyikan di Admin CMS, jadi landing juga kosong */
      if (window.CATALYST_PASANG_KOMUNITAS) window.CATALYST_PASANG_KOMUNITAS(data.komunitas);
      pasangBagian(data);
      if (window.terapkanBahasa) window.terapkanBahasa(bahasaKini());
    }).catch(function () { /* Supabase mati atau tabel belum ada: isi bawaan tetap tampil */ });
  }

  /* Pendengar ini terdaftar lebih dulu dari i18n.js, jadi teks tersimpan
     sudah masuk kamus sebelum bahasa pertama kali diterapkan. */
  document.addEventListener('DOMContentLoaded', function () {
    if (simpanan) { pasangTeks(simpanan.teks); pasangPengguna(simpanan); }
    ambil();
  });
})();
