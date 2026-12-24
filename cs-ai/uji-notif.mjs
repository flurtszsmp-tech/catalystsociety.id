// Uji endpoint /notif dan isi surat tanpa jaringan. Jalankan: node uji-notif.mjs  (tambah "tulis" untuk pratinjau HTML)
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import worker from './worker.js';
import { JENIS, suratNotif, aman } from './surat.js';

let baris, terkirim, ditandai, resendOk;
globalThis.fetch = async (url, opt = {}) => {
  url = String(url);
  if (url.endsWith('/rpc/email_ambil')) { const b = baris; baris = null; return new Response(JSON.stringify(b ? [b] : [])); }
  if (url.endsWith('/rpc/email_terkirim')) { ditandai.push(JSON.parse(opt.body).p_id); return new Response(null, { status: 204 }); }
  if (url === 'https://api.resend.com/emails') { terkirim.push({ header: opt.headers, isi: JSON.parse(opt.body) }); return new Response('{}', { status: resendOk ? 200 : 429 }); }
  throw new Error('fetch tak terduga ' + url);
};
const env = { RESEND_API_KEY: 'uji' };
const id = '11111111-2222-3333-4444-555555555555';
const minta = (isi, asal = 'https://catalystsociety.id') => worker.fetch(new Request('https://x.example/notif', {
  method: 'POST', headers: { Origin: asal, 'Content-Type': 'application/json' }, body: JSON.stringify(isi) }), env);
const awal = (b) => { baris = b; terkirim = []; ditandai = []; resendOk = true; };

awal(null);
assert.equal((await worker.fetch(new Request('https://x.example/notif', { method: 'POST', headers: { Origin: 'https://catalystsociety.id' }, body: '{}' }), {})).status, 503);
assert.equal((await minta({ id: 'bukan' })).status, 400);
assert.equal((await minta({ id }, 'https://jahat.example')).status, 403);
assert.deepEqual(await (await minta({ id })).json(), { kirim: false });           // nomor karangan atau sudah diambil
assert.equal(terkirim.length, 0);

awal({ ke: 'a@b.co', jenis: 'daftar', bahasa: 'en', data: { aksi: 'signup', hash: 'pkce_ab&c', tujuan: 'https://catalystsociety.id/login.html?mode=masuk-link' } });
assert.deepEqual(await (await minta({ id })).json(), { kirim: true });
assert.deepEqual(terkirim[0].isi.to, ['a@b.co']);
assert.equal(terkirim[0].header['Idempotency-Key'], `notif-${id}`);
assert.ok(terkirim[0].isi.text.includes('https://bznjrrzngarmjyfnjszi.supabase.co/auth/v1/verify?token=pkce_ab%26c&type=signup&redirect_to=https%3A%2F%2Fcatalystsociety.id%2Flogin.html%3Fmode%3Dmasuk-link'));
assert.deepEqual(ditandai, [id]);

awal({ ke: 'a@b.co', jenis: 'tahap', bahasa: 'id', data: { tahap: 'connector' } }); resendOk = false;
assert.equal((await minta({ id })).status, 502);                                   // Resend menolak: tetap di antrean
assert.deepEqual(ditandai, []);
awal({ ke: 'a@b.co', jenis: 'aneh', bahasa: 'id', data: {} });
assert.equal((await minta({ id })).status, 422);
assert.equal(suratNotif('lupa_sandi', 'id', {}), null);                            // tautan tidak lengkap jangan dikirim
assert.equal(suratNotif('constructor', 'id', {}), null);

// semua jenis, semua bahasa: lengkap, ter-escape, tanpa sisa undefined, tanpa tanda strip di kalimat
const contoh = { aksi: 'signup', hash: 'abc', tujuan: 'https://catalystsociety.id/', email: 'baru@b.co', email_lama: 'a@b.co', email_baru: 'c@d.co', kode: '123456', penyedia: 'google',
  klaim: 'finder', catatan: 'Lampirkan <bukti> peran Anda.', tahap: 'innovator', peringkat: 7, nama: 'Sari <b> evil.com', slug: 'sari', ref: 'KOL2612' };
if (process.argv[2] === 'tulis') mkdirSync('pratinjau-notif', { recursive: true });
for (const j of JENIS) for (const l of ['id', 'en', 'zh']) {
  const s = suratNotif(j, l, contoh), semua = s.subjek + s.html + s.teks;
  assert.ok(s.subjek && !/undefined|null|NaN|\[object/.test(semua), `${j} ${l}`);
  assert.ok(!s.html.includes('<bukti>') && !s.html.includes('<b>') && !semua.includes('evil.com'), `${j} ${l} escape`);
  assert.ok(!/[–—]| - |\w-\w/.test(s.subjek + s.teks.replace(/https?:\S+/g, '')), `${j} ${l} strip`);
  assert.ok(l !== 'zh' || /[\u4e00-\u9fff]/.test(s.subjek), `${j} zh`);
  if (process.argv[2] === 'tulis') writeFileSync(`pratinjau-notif/${j}-${l}.html`, s.html);
}
assert.equal(aman('Dr. Budi'), 'Dr. Budi');
console.log(`LULUS: /notif dan ${JENIS.length} jenis surat x 3 bahasa`);
