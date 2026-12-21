/* Halaman masuk: tombol "Kirim ulang email konfirmasi" plus petunjuk cek folder Spam.
   Menempel pada pesan pendaftaran berhasil (lg.daftarOk) dan galat email belum
   dikonfirmasi (lg.errKonfirmasi) yang ditulis login.html ke #pesan, jadi kode
   login.html tidak perlu diubah. Alamat diambil dari kolom #email. */
(function () {
  var pesan = document.getElementById('pesan');
  var PI = window.PI18N, C = window.CATALYST;
  if (!pesan || !PI || !C || !C.db) return;

  var TEKS = {
    id: { spam: 'Tidak ada di kotak masuk? Cek folder Spam atau Promosi.', tombol: 'Kirim ulang email konfirmasi', proses: 'Mengirim...', ok: 'Email konfirmasi baru sudah dikirim ke {e}. Buka tautan di email yang paling baru. Cek juga folder Spam.', email: 'Isi alamat email Anda dulu, lalu tekan kirim ulang.' },
    en: { spam: 'Not in your inbox? Check your Spam or Promotions folder.', tombol: 'Resend confirmation email', proses: 'Sending...', ok: 'A new confirmation email has been sent to {e}. Open the link in the newest email. Check your Spam folder too.', email: 'Enter your email address first, then press resend.' },
    zh: { spam: '收件箱里没有？请查看垃圾邮件或推广邮件文件夹。', tombol: '重新发送确认邮件', proses: '发送中...', ok: '新的确认邮件已发送至 {e}。请打开最新一封邮件中的链接，也请查看垃圾邮件文件夹。', email: '请先填写您的邮箱地址，再点击重新发送。' }
  };
  function t(k) { var l = (document.documentElement.lang || 'id').slice(0, 2); return (TEKS[l] || TEKS.id)[k]; }
  function teksPolos(html) { var d = document.createElement('div'); d.innerHTML = html; return d.textContent.trim(); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

  var gaya = document.createElement('style');
  gaya.textContent = '.msg .ku{display:block;margin-top:6px}' +
    '.msg .ku-btn{font:inherit;font-weight:600;color:inherit;background:none;border:0;padding:0;margin-left:2px;' +
    'text-decoration:underline;text-underline-offset:2px;cursor:pointer}.msg .ku-btn:disabled{opacity:.6;cursor:default}';
  document.head.appendChild(gaya);

  function tempel() {
    if (pesan.querySelector('.ku')) return;
    var isi = pesan.textContent.trim();
    if (!isi || (isi !== teksPolos(PI.t('lg.daftarOk')) && isi !== teksPolos(PI.t('lg.errKonfirmasi')))) return;
    var blok = document.createElement('span');
    blok.className = 'ku';
    blok.innerHTML = esc(t('spam')) + ' <button type="button" class="ku-btn"></button>';
    var b = blok.querySelector('button');
    b.textContent = t('tombol');
    b.addEventListener('click', kirimUlang);
    pesan.appendChild(blok);
  }

  async function kirimUlang(e) {
    var b = e.currentTarget, email = (document.getElementById('email').value || '').trim();
    if (email.indexOf('@') < 0) { pesan.className = 'msg err'; pesan.textContent = t('email'); return; }
    b.disabled = true; b.textContent = t('proses');
    try {
      var r = await C.db.auth.resend({ type: 'signup', email: email });
      if (r.error) throw r.error;
      pesan.className = 'msg ok';
      pesan.innerHTML = esc(t('ok')).replace('{e}', '<b>' + esc(email) + '</b>');
    } catch (err) {
      var m = (err && err.message) || '';
      pesan.className = 'msg err';
      pesan.textContent = /rate limit|too many|security purposes|seconds/i.test(m) ? PI.t('lg.errBatas') : (m || PI.t('lg.errUmum'));
    }
  }

  new MutationObserver(tempel).observe(pesan, { childList: true, characterData: true, subtree: true });
  tempel();
})();
