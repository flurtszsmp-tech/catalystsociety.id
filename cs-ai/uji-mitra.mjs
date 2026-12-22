// Uji endpoint /mitra tanpa jaringan: fetch ke Supabase dan Resend dipalsukan.
// Jalankan: node uji-mitra.mjs   (opsional: node uji-mitra.mjs tulis  -> simpan pratinjau email ke folder pratinjau-mitra/)
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import worker from './worker.js';

const ASAL = 'https://catalystsociety.id';
const ID = '3f1c2b9a-1d2e-4f5a-8b6c-7d8e9f0a1b2c';
let baris, konfirmasi, terkirim, patch, resendGagal, tandai;
globalThis.fetch = async (url, opt = {}) => {
  const u = String(url);
  if (u.endsWith('/rpc/pengajuan_konfirmasi')) return new Response(JSON.stringify(konfirmasi ? [konfirmasi] : []), { status: 200 });
  if (u.endsWith('/rpc/pengajuan_konfirmasi_terkirim')) { tandai++; return new Response(null, { status: 204 }); }
  if (u.includes('/rest/v1/cms_pengajuan?')) {
    const admin = opt.headers.Authorization === 'Bearer token-admin';
    if (!opt.method) return new Response(JSON.stringify(admin && baris ? [baris] : []), { status: 200 });
    const isi = JSON.parse(opt.body);
    patch.push({ url: u, isi });
    if (!admin) return new Response('[]', { status: 200 });
    if (u.includes('email_hasil=is.null') && baris.email_hasil) return new Response('[]', { status: 200 });
    baris.email_hasil = isi.email_hasil;
    return new Response(JSON.stringify([{ id: ID }]), { status: 200 });
  }
  if (u === 'https://api.resend.com/emails') {
    terkirim.push({ header: opt.headers, isi: JSON.parse(opt.body) });
    return resendGagal ? new Response('{"message":"gagal"}', { status: 500 }) : new Response('{"id":"x"}', { status: 200 });
  }
  throw new Error('fetch tak terduga ' + u);
};

const minta = (isi, token = 'anon') =>
  new Request('https://catalyst-cs.example/mitra', {
    method: 'POST',
    headers: { Origin: ASAL, Authorization: `Bearer ${token}`, apikey: 'anon', 'Content-Type': 'application/json' },
    body: JSON.stringify(isi),
  });
const env = { RESEND_API_KEY: 'kunci-uji' };
const jalan = async (isi, token) => {
  const r = await worker.fetch(minta(isi, token), env);
  return { status: r.status, d: await r.json() };
};
const ulang = () => { terkirim = []; patch = []; resendGagal = false; tandai = 0; };
const PDF = Buffer.from('%PDF-1.7 uji').toString('base64');

// konfirmasi pengajuan baru
ulang(); konfirmasi = { nama: 'Komunitas <Uji>', pic_nama: 'Andi Wijaya', pic_email: 'andi@contoh.id' };
let h = await jalan({ jenis: 'masuk', id: ID });
assert.equal(h.status, 200); assert.equal(h.d.kirim, true);
assert.equal(terkirim.length, 1);
const masuk = terkirim[0];
assert.deepEqual(masuk.isi.to, ['andi@contoh.id']);
assert.equal(masuk.isi.reply_to, 'info@catalystsociety.id');
assert.equal(masuk.header['Idempotency-Key'], `mitra-masuk-${ID}`);
assert.equal(masuk.isi.subject, 'Pengajuan Community Partner Anda sudah kami terima', 'subjek tanpa isian pengirim');
assert.ok(masuk.isi.html.includes('Komunitas &lt;Uji&gt;') && !masuk.isi.html.includes('<Uji>'), 'nama di HTML di-escape');
assert.ok(!masuk.isi.attachments, 'konfirmasi tanpa lampiran');
assert.equal(tandai, 1, 'konfirmasi ditandai terkirim');

// pengajuan tidak memenuhi syarat (lama, sudah dikonfirmasi, id asal): tidak ada email
ulang(); konfirmasi = null;
h = await jalan({ jenis: 'masuk', id: ID });
assert.equal(h.d.kirim, false); assert.equal(terkirim.length, 0);
h = await jalan({ jenis: 'masuk', id: 'bukan-uuid' });
assert.equal(h.status, 400);

// Resend gagal: konfirmasi tidak ditandai, galat 502
ulang(); konfirmasi = { nama: 'K', pic_nama: 'A', pic_email: 'a@b.co' }; resendGagal = true;
h = await jalan({ jenis: 'masuk', id: ID });
assert.equal(h.status, 502); assert.equal(tandai, 0);

// hasil: bukan admin ditolak
ulang(); baris = { status: 'disetujui', nama: 'Komunitas Uji', pic_nama: 'Andi Wijaya', pic_email: 'andi@contoh.id', slug: 'komunitas-uji', email_hasil: null };
h = await jalan({ jenis: 'hasil', id: ID, pdf: PDF });
assert.equal(h.status, 403); assert.equal(terkirim.length, 0);

// hasil disetujui: kontrak PDF wajib dan terlampir
h = await jalan({ jenis: 'hasil', id: ID }, 'token-admin');
assert.equal(h.status, 400);
h = await jalan({ jenis: 'hasil', id: ID, pdf: 'bukan pdf' }, 'token-admin');
assert.equal(h.status, 400);
h = await jalan({ jenis: 'hasil', id: ID, pdf: PDF }, 'token-admin');
assert.equal(h.status, 200); assert.equal(h.d.kirim, true); assert.ok(h.d.waktu);
const setuju = terkirim[0];
assert.match(setuju.isi.subject, /resmi menjadi Community Partner/);
assert.deepEqual(setuju.isi.attachments, [{ filename: 'Kontrak Community Partner Komunitas Uji.pdf', content: PDF }]);
assert.ok(setuju.isi.html.includes('https://catalystsociety.id/?k=komunitas-uji'), 'tautan profil');
assert.ok(patch[0].url.includes('email_hasil=is.null'), 'klaim sebelum kirim');

// klik kedua: sudah terkirim, tidak dikirim lagi
const sebelum = terkirim.length;
h = await jalan({ jenis: 'hasil', id: ID, pdf: PDF }, 'token-admin');
assert.equal(h.d.kirim, false); assert.equal(terkirim.length, sebelum);

// hasil ditolak: tanpa lampiran
ulang(); baris = { status: 'ditolak', nama: 'Komunitas Uji', pic_nama: 'Andi Wijaya', pic_email: 'andi@contoh.id', slug: null, email_hasil: null };
h = await jalan({ jenis: 'hasil', id: ID }, 'token-admin');
assert.equal(h.d.kirim, true);
const tolak = terkirim[0];
assert.match(tolak.isi.subject, /^Hasil pengajuan Community Partner/);
assert.ok(!tolak.isi.attachments);
assert.match(tolak.isi.text, /belum dapat kami terima/);

// Resend gagal: klaim dibatalkan supaya admin bisa kirim ulang
ulang(); baris = { ...baris, email_hasil: null }; resendGagal = true;
h = await jalan({ jenis: 'hasil', id: ID }, 'token-admin');
assert.equal(h.status, 502); assert.equal(baris.email_hasil, null, 'klaim dibatalkan');

// pengajuan belum diputuskan
ulang(); baris = { ...baris, status: 'baru' };
h = await jalan({ jenis: 'hasil', id: ID }, 'token-admin');
assert.equal(h.status, 400); assert.equal(terkirim.length, 0);

if (process.argv[2] === 'tulis') {
  mkdirSync('pratinjau-mitra', { recursive: true });
  for (const [n, e] of [['konfirmasi', masuk], ['disetujui', setuju], ['ditolak', tolak]]) writeFileSync(`pratinjau-mitra/${n}.html`, e.isi.html);
  console.log('pratinjau ditulis ke pratinjau-mitra/');
}
console.log('uji /mitra: semua lolos');
