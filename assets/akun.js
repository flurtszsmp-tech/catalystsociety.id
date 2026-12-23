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
    CATALYST.db.from('profiles').select('full_name, avatar_path, avatar_url').eq('id', sesi.user.id).maybeSingle()
      .then(function(r){
        var p = r && r.data;
        if(!p) return;
        var foto = p.avatar_path
          ? CATALYST_CONFIG.SUPABASE_URL + '/storage/v1/object/public/avatars/' + p.avatar_path.split('/').map(encodeURIComponent).join('/')
          : (p.avatar_url || '');
        tampil(p.full_name, foto, '/passport/');
      });
  }
  function tampil(nama, foto, tujuan){
    nama = nama || 'Passport';   // profil tanpa nama tidak boleh membuat tombol akun macet
    document.querySelectorAll('.akun-utama').forEach(function(a){ a.href = tujuan; a.textContent = tujuan === '/admincms/' ? 'Dashboard admin' : 'Buka Passport'; });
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
