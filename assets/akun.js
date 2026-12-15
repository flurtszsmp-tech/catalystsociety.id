/* Tombol Get Passport berganti jadi tombol akun begitu sesi Supabase ditemukan, dan
   kembali lagi setelah pengguna keluar dari Passport. Nama dan foto diambil dari profil;
   bila profil belum terbaca, surel yang dipakai. */
addEventListener('DOMContentLoaded', function(){
  var tamu = document.querySelectorAll('.js-tamu'), akun = document.querySelectorAll('.js-akun');
  if(!window.CATALYST || !CATALYST.db) return;
  function pasang(sesi){
    var masuk = !!sesi;
    tamu.forEach(function(e){ e.hidden = masuk; });
    akun.forEach(function(e){ e.hidden = !masuk; });
    if(!masuk) return;
    var m = sesi.user.user_metadata || {};
    var email = (sesi.user.email || '').toLowerCase();
    // Akun admin tidak punya Passport; tombolnya membuka dashboard admin.
    if(email === 'info@catalystsociety.id'){ tampil('Admin', '', '/admincms/'); return; }
    tampil(m.full_name || m.name || email.split('@')[0] || 'Passport', m.avatar_url || m.picture || '', '/passport/');
    // Nama dan foto terbaru ada di profil Passport, termasuk foto yang diunggah sendiri.
    CATALYST.db.from('profiles').select('full_name, avatar_path, avatar_url, catalyst_id, journey_stage, slug').eq('id', sesi.user.id).maybeSingle()
      .then(function(r){
        var p = r && r.data;
        if(!p) return;
        var foto = p.avatar_path
          ? CATALYST_CONFIG.SUPABASE_URL + '/storage/v1/object/public/avatars/' + p.avatar_path.split('/').map(encodeURIComponent).join('/')
          : (p.avatar_url || '');
        tampil(p.full_name, foto, '/passport/', p);
      });
  }
  /* Tujuh tahap Journey, sama dengan platform/src/lib/repo/journey-rules.ts. */
  var TAHAP = [
    ['explorer', 'Explorer', 'Bergabung dengan Catalyst Society'],
    ['connector', 'Connector', 'Lima komunitas dan lima koneksi'],
    ['challenger', 'Challenger', 'Sertifikat dan sesi bootcamp'],
    ['innovator', 'Innovator', 'Membangun projek atau komunitas'],
    ['contributor', 'Contributor', 'Membantu projek di Catalyst Finder'],
    ['builder', 'Builder', 'Membangun projek di Catalyst Labs'],
    ['founder', 'Founder', 'Bisnis bervaluasi di atas Rp100 juta']
  ];
  function tampil(nama, foto, tujuan, prof){
    nama = nama || 'Passport';   // profil tanpa nama tidak boleh membuat tombol akun macet
    var admin = tujuan === '/admincms/';
    document.querySelectorAll('.akun-wrap').forEach(function(w){ w.classList.toggle('admin', admin); });
    document.querySelectorAll('.akun-utama').forEach(function(a){ a.href = tujuan; a.textContent = admin ? 'Dashboard admin' : 'Buka Passport'; });
    document.querySelectorAll('.akun-nama-full').forEach(function(e){ e.textContent = nama; });
    if(prof){
      var k = Math.max(0, TAHAP.findIndex(function(t){ return t[0] === prof.journey_stage; }));
      document.querySelectorAll('.akun-tahap').forEach(function(e){ e.textContent = TAHAP[k][1] + ' \u00b7 ' + (prof.catalyst_id || ''); });
      document.querySelectorAll('.akun-id').forEach(function(e){ e.textContent = prof.catalyst_id || ''; });
      document.querySelectorAll('.akun-tahap-nama').forEach(function(e){ e.textContent = TAHAP[k][1]; });
      document.querySelectorAll('.akun-tahap-ke').forEach(function(e){ e.textContent = 'Tahap ' + (k + 1) + ' dari 7'; });
      document.querySelectorAll('.akun-tahap-sum').forEach(function(e){ e.textContent = TAHAP[k][2]; });
      document.querySelectorAll('.akun-bar').forEach(function(b){ [].forEach.call(b.children, function(i, n){ i.classList.toggle('on', n <= k); i.className = 'stg-' + TAHAP[n][0] + (n <= k ? ' on' : ''); }); });
      document.querySelectorAll('.akun-wrap, .akun-jalan').forEach(function(w){ w.className = w.className.replace(/\s?stg-\w+/g, '') + ' stg-' + TAHAP[k][0]; });
      document.querySelectorAll('.akun-cincin').forEach(function(c){ c.style.setProperty('--p', ((k + 1) / 7).toFixed(3)); });
      if(prof.slug) document.querySelectorAll('.akun-publik').forEach(function(a){ a.href = '/pass/' + encodeURIComponent(prof.slug); });
    }
    tampilDasar(nama, foto, tujuan);
  }
  function tampilDasar(nama, foto, tujuan){
    // Hanya alamat https yang dipakai sebagai gambar latar, supaya isian tidak bisa keluar dari url().
    var aman = /^https:\/\/[^"'()\s]+$/.test(foto) ? foto : '';
    document.querySelectorAll('a.js-akun').forEach(function(e){ e.href = tujuan; });
    document.querySelectorAll('.akun').forEach(function(e){ e.setAttribute('aria-label', 'Akun ' + nama); });
    document.querySelectorAll('.akun-nama').forEach(function(e){ e.textContent = nama.split(' ')[0]; });
    document.querySelectorAll('.akun-ava').forEach(function(e){
      if(aman){ e.style.backgroundImage = 'url("' + aman + '")'; e.textContent = ''; }
      else { e.style.backgroundImage = ''; e.textContent = nama.trim().charAt(0).toUpperCase(); }
    });
  }
  /* token Supabase tersimpan di localStorage: dipakai lebih dulu supaya tombol akun
     langsung tampil tanpa menunggu jaringan. Hasil getSession tetap jadi penentu akhir. */
  try{
    var kunci = Object.keys(localStorage).filter(function(k){ return /^sb-.+-auth-token$/.test(k); })[0];
    if(kunci){
      var simpan = JSON.parse(localStorage.getItem(kunci) || 'null');
      if(simpan && simpan.user) pasang(simpan);
    }
  }catch(e){}
  /* Menu akun: dibuka dengan klik, ditutup dengan klik di luar atau Escape. */
  var tombol = document.querySelector('.akun-wrap .akun'), menu = document.getElementById('akunMenu');
  function setMenu(buka){
    if(!tombol || !menu) return;
    menu.hidden = !buka; tombol.setAttribute('aria-expanded', String(buka));
  }
  if(tombol){
    tombol.addEventListener('click', function(e){ e.stopPropagation(); setMenu(menu.hidden); });
    document.addEventListener('click', function(e){ if(!menu.hidden && !menu.contains(e.target)) setMenu(false); });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && !menu.hidden){ setMenu(false); tombol.focus(); } });
    document.querySelectorAll('.akun-keluar').forEach(function(b){
      b.addEventListener('click', function(){
        setMenu(false);
        CATALYST.db.auth.signOut().then(function(){ pasang(null); }, function(){ pasang(null); });
      });
    });
  }
  CATALYST.db.auth.getSession().then(function(r){ pasang(r.data.session); });
  CATALYST.db.auth.onAuthStateChange(function(_, sesi){ pasang(sesi); });
});

/* Submenu Program di kepala halaman (landing dan Catalyst Passport). */
(function(){
  var dd=document.querySelector('.nav-dd');if(!dd)return;
  var t=dd.querySelector('.nav-dd-t');
  function set(b){dd.classList.toggle('buka',b);t.setAttribute('aria-expanded',b?'true':'false');}
  dd.addEventListener('mouseenter',function(){set(true)});
  dd.addEventListener('mouseleave',function(){set(false);dd.classList.remove('tutup');});
  dd.addEventListener('focusin',function(){dd.classList.remove('tutup');set(true);});
  dd.addEventListener('focusout',function(e){if(!dd.contains(e.relatedTarget))set(false)});
  /* Escape menutup panel walau fokus masih di dalamnya: fokus kembali ke Program, panel ditahan kelas tutup */
  document.addEventListener('keydown',function(e){if(e.key!=='Escape'||!dd.classList.contains('buka'))return;if(dd.contains(document.activeElement))t.focus();set(false);dd.classList.add('tutup');});
  /* sesudah memilih program panel ditutup walau kursor masih di atasnya (hover CSS ditahan kelas tutup) */
  dd.querySelectorAll('.dd-panel a').forEach(function(a){a.addEventListener('click',function(){set(false);dd.classList.add('tutup');a.blur();});});
  /* layar sentuh: ketuk Program membuka submenu dulu, ketukan kedua pergi ke bagian */
  if(window.matchMedia('(hover:none)').matches){
    t.addEventListener('click',function(e){if(!dd.classList.contains('buka')){e.preventDefault();set(true);}});
    document.addEventListener('click',function(e){if(!dd.contains(e.target))set(false);});
  }
})();
