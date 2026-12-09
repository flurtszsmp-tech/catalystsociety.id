// Uji endpoint /sambut tanpa jaringan: fetch ke Supabase dan Resend dipalsukan.
// Jalankan: node uji-sambut.mjs   (opsional: node uji-sambut.mjs tulis  -> simpan pratinjau email ke folder pratinjau-sambut/)
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import worker from './worker.js';

const ASAL = 'https://catalystsociety.id';
let akun, terkirim;
globalThis.fetch = async (url, opt = {}) => {
  if (String(url).endsWith('/auth/v1/user')) {
    return opt.headers.Authorization === 'Bearer token-sah' ? new Response(JSON.stringify(akun), { status: 200 }) : new Response('{}', { status: 401 });
  }
  if (String(url) === 'https://api.resend.com/emails') {
    terkirim.push({ header: opt.headers, isi: JSON.parse(opt.body) });
    return new Response('{"id":"x"}', { status: 200 });
  }
  throw new Error('fetch tak terduga ' + url);
};

const minta = (token = 'token-sah', bahasa = 'en') =>
  new Request('https://catalyst-cs.example/sambut', {
    method: 'POST',
    headers: { Origin: ASAL, Authorization: `Bearer ${token}`, apikey: 'anon', 'Content-Type': 'application/json' },
    body: JSON.stringify({ bahasa }),
  });
const env = { RESEND_API_KEY: 'kunci-uji' };
const baru = () => ({ id: crypto.randomUUID(), email: 'a@b.co', email_confirmed_at: new Date().toISOString(), created_at: new Date().toISOString(), user_metadata: { full_name: 'Sari <b>' } });

// tanpa kunci Resend
terkirim = []; akun = baru();
assert.equal((await worker.fetch(minta(), {})).status, 503);
// token palsu
assert.equal((await worker.fetch(minta('palsu'), env)).status, 401);
// belum terkonfirmasi
akun = { ...baru(), email_confirmed_at: null };
assert.deepEqual(await (await worker.fetch(minta(), env)).json(), { kirim: false });
// akun lama
akun = { ...baru(), created_at: '2026-01-01T00:00:00Z' };
assert.deepEqual(await (await worker.fetch(minta(), env)).json(), { kirim: false });
// sudah disambut
akun = { ...baru(), user_metadata: { disambut: true } };
assert.deepEqual(await (await worker.fetch(minta(), env)).json(), { kirim: false });
assert.equal(terkirim.length, 0);
// anggota baru: terkirim sekali, ke emailnya sendiri, nama di-escape, bahasa diikuti
akun = baru();
assert.deepEqual(await (await worker.fetch(minta(), env)).json(), { kirim: true });
assert.equal(terkirim.length, 1);
assert.deepEqual(terkirim[0].isi.to, ['a@b.co']);
assert.equal(terkirim[0].header['Idempotency-Key'], `sambut-${akun.id}`);
assert.equal(terkirim[0].isi.subject, 'Welcome to Catalyst Society');
assert.ok(terkirim[0].isi.html.includes('Sari &lt;b&gt;') && !terkirim[0].isi.html.includes('Sari <b>'));
// panggilan kedua di isolate yang sama tidak mengirim lagi
assert.deepEqual(await (await worker.fetch(minta(), env)).json(), { kirim: false });
assert.equal(terkirim.length, 1);
// asal lain ditolak
const asing = new Request('https://catalyst-cs.example/sambut', { method: 'POST', headers: { Origin: 'https://jahat.example' } });
assert.equal((await worker.fetch(asing, env)).status, 403);

if (process.argv[2] === 'tulis') {
  mkdirSync('pratinjau-sambut', { recursive: true });
  for (const b of ['id', 'en', 'zh']) {
    terkirim = []; akun = baru(); akun.user_metadata.full_name = 'Bagas Dwi Putra';
    await worker.fetch(minta('token-sah', b), env);
    writeFileSync(`pratinjau-sambut/sambut-${b}.html`, terkirim[0].isi.html);
  }
}
console.log('uji sambut lulus');
