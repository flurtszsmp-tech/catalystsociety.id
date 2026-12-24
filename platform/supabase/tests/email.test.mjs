// Uji migrasi 0016_email_resend.sql di PGlite. pg_net dan pg_cron ditiru supabase-stub.sql.
// Jalankan: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/^create extension .*pg_(net|cron).*$/gm, '');
const db = new PGlite();
await db.waitReady;

const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
const val = async (sql, params) => {
  const r = await one(sql, params);
  return r ? Object.values(r)[0] : undefined;
};
async function resetIdentity() {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claims', '', false)`);
}
async function as(uid, fn) {
  const claims = uid ? { sub: uid, role: 'authenticated' } : { role: 'anon' };
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims)]);
  await db.exec(uid ? 'set role authenticated' : 'set role anon');
  try {
    return await fn();
  } finally {
    await resetIdentity();
  }
}
async function signup(nama, email) {
  const id = randomUUID();
  await db.exec('set role supabase_auth_admin');
  try {
    await db.query(
      'insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ($1, $2, ($3::text)::jsonb, now())',
      [id, email ?? `u${id.slice(0, 8)}@example.com`, JSON.stringify({ full_name: nama })],
    );
  } finally {
    await db.exec('reset role');
  }
  return id;
}
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${msg}: dapat ${JSON.stringify(actual)}, harap ${JSON.stringify(expected)}`);
  }
}
async function rejects(promise, pattern, msg) {
  try {
    await promise;
  } catch (e) {
    if (pattern && !pattern.test(e.message)) throw new Error(`${msg}: galat lain "${e.message}"`);
    return;
  }
  throw new Error(`${msg}: seharusnya ditolak`);
}
const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, msg: e.message });
  } finally {
    await resetIdentity();
  }
}

await db.exec(read('./supabase-stub.sql'));
await db.exec('set role sql_editor');
const migrasi = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort();
for (const f of [...migrasi, '0016_email_resend.sql']) await db.exec(read('../migrations/' + f));   // 0016 dua kali: aman diulang
await db.exec('reset role');

const antre = (jenis) => q('select * from private.email_antrean where jenis = $1 order by dibuat, id', [jenis]);
const kosongkan = () => db.exec('delete from private.email_antrean; delete from net.panggilan');
const ambil = (id) => as(null, () => q('select * from public.email_ambil($1)', [id]));
const beres = (id) => as(null, () => q('select public.email_terkirim($1)', [id]));
const hook = async (event) => {
  await db.exec('set role supabase_auth_admin');
  try {
    return await val('select private.kirim_email_auth($1::jsonb)', [JSON.stringify(event)]);
  } finally {
    await db.exec('reset role');
  }
};
const acara = (aksi, x = {}, u = {}) => ({
  user: { id: randomUUID(), email: 'sari@contoh.id', user_metadata: { bahasa: 'en' }, ...u },
  email_data: { token: '305805', token_hash: 'HASH', redirect_to: 'https://catalystsociety.id/login.html', email_action_type: aksi, site_url: '', token_new: '', token_hash_new: '', old_email: '', provider: '', ...x },
});

const admin = await signup('Admin', 'info@catalystsociety.id');
const sari = await signup('Sari Dewi', 'sari@contoh.id');
const budi = await signup('Budi Santoso', 'budi@contoh.id');
await db.query(`update auth.users set raw_user_meta_data = raw_user_meta_data || '{"bahasa":"zh"}' where id = $1`, [budi]);

await test('pendaftaran: hook mengantre lalu memanggil Worker dengan nomor saja', async () => {
  await kosongkan();
  eq(await hook(acara('signup')), {}, 'jawaban hook');
  const [b] = await antre('daftar');
  eq([b.ke, b.bahasa, b.akun, b.data], ['sari@contoh.id', 'en', true, { aksi: 'signup', hash: 'HASH', tujuan: 'https://catalystsociety.id/login.html' }], 'baris');
  const [p] = await q('select * from net.panggilan');
  eq([p.url, p.body, p.headers.Origin], ['https://catalyst-cs.catalystsociety.workers.dev/notif', { id: b.id }, 'https://catalystsociety.id'], 'panggilan');
});
await test('Worker mengambil sekali, sesudah terkirim isinya kosong', async () => {
  const [b] = await antre('daftar');
  eq((await ambil(b.id)).map((x) => [x.ke, x.jenis, x.bahasa, x.data.hash]), [['sari@contoh.id', 'daftar', 'en', 'HASH']], 'ambil');
  eq(await ambil(b.id), [], 'ambil kedua');
  eq(await ambil(randomUUID()), [], 'nomor karangan');
  await beres(b.id);
  const [s] = await antre('daftar');
  eq([s.data, s.terkirim !== null], [{}, true], 'sesudah terkirim');
  await db.query(`update private.email_antrean set klaim = now() - interval '1 hour' where id = $1`, [b.id]);
  eq(await ambil(b.id), [], 'yang sudah terkirim tidak keluar lagi');
});
await test('jenis email akun lain dan bahasa bawaan', async () => {
  await kosongkan();
  for (const [aksi, jenis] of [['recovery', 'lupa_sandi'], ['magiclink', 'tautan_masuk'], ['email', 'tautan_masuk'], ['invite', 'undangan'], ['password_changed_notification', 'sandi_diganti'],
    ['identity_linked_notification', 'masuk_ditautkan'], ['identity_unlinked_notification', 'masuk_dilepas'], ['mfa_factor_enrolled_notification', 'keamanan']]) {
    await kosongkan();
    eq(await hook(acara(aksi, { provider: 'google' }, { user_metadata: {} })), {}, aksi);
    const r = await q('select jenis, bahasa from private.email_antrean');
    eq(r, [{ jenis, bahasa: 'id' }], aksi);
  }
  await kosongkan();
  await hook(acara('reauthentication'));
  eq((await antre('kode'))[0].data, { kode: '305805' }, 'kode');
  eq((await hook(acara('entah'))).error.http_code, 500, 'jenis tidak dikenal dilaporkan ke Supabase');
});
await test('ganti email: dua alamat, pasangan token sesuai dokumen Supabase', async () => {
  await kosongkan();
  await hook(acara('email_change', { token_hash: 'UNTUK_BARU', token_hash_new: 'UNTUK_LAMA' }, { new_email: 'baru@contoh.id' }));
  eq((await antre('ganti_email')).map((b) => [b.ke, b.data.hash]).sort(), [['baru@contoh.id', 'UNTUK_BARU'], ['sari@contoh.id', 'UNTUK_LAMA']], 'aman');
  await kosongkan();
  await hook(acara('email_change', { token_hash: 'SATU' }, { new_email: 'baru@contoh.id' }));
  eq((await antre('ganti_email')).map((b) => [b.ke, b.data.hash]), [['baru@contoh.id', 'SATU']], 'tunggal');
  await kosongkan();
  await hook(acara('email_changed_notification', { old_email: 'lama@contoh.id' }));
  eq((await antre('email_diganti')).map((b) => [b.ke, b.data.email]), [['lama@contoh.id', 'sari@contoh.id']], 'pemberitahuan ke alamat lama');
});
await test('email akun dibatasi 30 per jam, pemberitahuan keamanan tetap jalan', async () => {
  await kosongkan();
  for (let i = 0; i < 30; i++) eq(await hook(acara('signup')), {}, 'ke ' + i);
  eq((await hook(acara('signup'))).error.http_code, 429, 'ke 31');
  eq(await hook(acara('password_changed_notification')), {}, 'keamanan');
});
await test('Resend gagal: diulang pg_cron, paling banyak 6 kali, tautan lama dibuang', async () => {
  await kosongkan();
  await hook(acara('recovery'));
  const [b] = await antre('lupa_sandi');
  await db.exec('delete from net.panggilan');
  await db.exec('select private.email_ulang()');
  eq((await q('select * from net.panggilan')).length, 0, 'belum 2 menit');
  for (let i = 0; i < 6; i++) {
    eq((await ambil(b.id)).length, 1, 'percobaan ' + i);
    await db.query(`update private.email_antrean set klaim = now() - interval '3 minutes' where id = $1`, [b.id]);
  }
  eq(await ambil(b.id), [], 'percobaan ketujuh');
  await db.query(`update private.email_antrean set coba = 1 where id = $1`, [b.id]);
  await db.exec('select private.email_ulang()');
  eq((await q('select body from net.panggilan')).map((x) => x.body.id), [b.id], 'diulang');
  await db.query(`update private.email_antrean set dibuat = now() - interval '61 minutes' where id = $1`, [b.id]);
  await db.exec('select private.email_ulang()');
  eq((await antre('lupa_sandi'))[0].data, {}, 'tautan kedaluwarsa dikosongkan');
  eq(await ambil(b.id), [], 'kedaluwarsa');
});
await test('pengajuan tahap: diterima, disetujui, ditolak dengan catatan', async () => {
  await kosongkan();
  const klaim = (kind) => as(sari, () => val(`insert into public.journey_claims (kind, detail) values ($1, 'Ikut bootcamp angkatan pertama') returning id`, [kind]));
  const a = await klaim('bootcamp');
  eq((await antre('klaim_diterima')).map((x) => [x.ke, x.data]), [['sari@contoh.id', { klaim: 'bootcamp' }]], 'diterima');
  await as(admin, () => q('select public.staff_review_claim($1, true)', [a]));
  eq((await antre('klaim_disetujui')).length, 1, 'disetujui');
  const b = await klaim('finder');
  await as(admin, () => q(`select public.staff_review_claim($1, false, 'Lampirkan bukti')`, [b]));
  eq((await antre('klaim_ditolak'))[0].data, { klaim: 'finder', catatan: 'Lampirkan bukti' }, 'ditolak');
});
await test('naik tahap: satu email untuk tahap tertinggi, tidak berulang', async () => {
  await kosongkan();
  const id = await as(budi, () => val(`insert into public.journey_claims (kind, detail, valuation) values ('founder', 'Bisnis saya sudah berjalan', 200000000) returning id`));
  await as(admin, () => q('select public.staff_review_claim($1, true)', [id]));
  eq((await antre('tahap')).map((x) => [x.ke, x.bahasa, x.data.tahap]), [['budi@contoh.id', 'zh', 'founder']], 'tahap');
  await db.query(`update public.profiles set journey_stage = 'explorer' where id = $1`, [budi]);
  await db.query(`update public.profiles set journey_stage = 'founder' where id = $1`, [budi]);
  eq((await antre('tahap')).length, 1, 'tidak dobel, turun tahap tidak dikirim');
});
await test('koneksi: satu per hari, profil privat tidak disebut namanya', async () => {
  await kosongkan();
  const c = await signup('Citra Rahasia');
  await db.query('update public.profiles set is_public = false where id = $1', [c]);
  await as(c, () => q('insert into public.connections (following_id) values ($1)', [sari]));
  eq((await antre('koneksi')).map((x) => [x.ke, x.data]), [['sari@contoh.id', {}]], 'privat');
  await as(budi, () => q('insert into public.connections (following_id) values ($1)', [sari]));
  eq((await antre('koneksi')).length, 1, 'yang kedua hari itu');
  await kosongkan();
  await as(budi, () => q('delete from public.connections where following_id = $1', [sari]));
  await db.query('update public.profiles set is_public = true where id = $1', [budi]);
  await as(budi, () => q('insert into public.connections (following_id) values ($1)', [sari]));
  eq((await antre('koneksi'))[0].data.nama, 'Budi Santoso', 'publik');
});
await test('leaderboard dan masukan', async () => {
  await kosongkan();
  await db.query(`insert into public.notifications (user_id, kind, data) values ($1, 'leaderboard_masuk', '{"peringkat":7}')`, [sari]);
  await db.query(`insert into public.notifications (user_id, kind, data) values ($1, 'leaderboard_masuk', '{"peringkat":9}')`, [sari]);
  eq((await antre('leaderboard')).map((x) => x.data), [{ peringkat: 7 }], 'sekali seminggu');
  await as(sari, () => q(`insert into public.feedback (kind, message) values ('saran', 'Tambah mode gelap')`));
  const id = await val('select max(id) from public.feedback');
  await as(admin, () => q(`update public.feedback set status = 'dibaca' where id = $1`, [id]));
  eq((await antre('masukan_selesai')).length, 0, 'baru dibaca');
  await as(admin, () => q(`update public.feedback set status = 'selesai' where id = $1`, [id]));
  eq((await antre('masukan_selesai')).length, 1, 'selesai');
});
await test('kolaborasi tamu: paling banyak 2 per alamat per hari, formulir tetap diterima', async () => {
  await kosongkan();
  const kirim = () => as(null, () => val('select public.submit_collaboration($1::jsonb)', [JSON.stringify({ full_name: 'Rina', email: 'Rina@Contoh.id', kinds: ['sponsor'], message: 'Halo, kami ingin bekerja sama dengan Catalyst.' })]));
  const ref = await kirim();
  await kirim();
  if (!/^KOL-/.test(await kirim())) throw new Error('formulir ketiga ditolak');
  eq((await antre('kolaborasi')).map((x) => x.ke), ['rina@contoh.id', 'rina@contoh.id'], 'jumlah');
  eq((await antre('kolaborasi'))[0].data.ref, ref, 'nomor');
});
await test('sakelar email aktivitas: aktivitas berhenti, jawaban pengajuan tetap', async () => {
  await kosongkan();
  eq(await as(sari, () => val('select public.email_aktivitas()')), true, 'bawaan aktif');
  eq(await as(sari, () => val('select public.email_aktivitas(false)')), false, 'mati');
  await db.query(`insert into public.notifications (user_id, kind, data) values ($1, 'leaderboard_masuk', '{"peringkat":3}')`, [sari]);
  eq((await antre('leaderboard')).length, 0, 'aktivitas');
  await as(sari, () => q(`insert into public.journey_claims (kind, detail) values ('labs', 'Membangun projek di Labs')`));
  eq((await antre('klaim_diterima')).length, 1, 'pengajuan');
  eq(await as(sari, () => val('select public.email_aktivitas(true)')), true, 'nyala lagi');
  await rejects(as(null, () => q('select public.email_aktivitas()')), /permission denied/, 'tamu');
});
await test('kuota aktivitas 60 per hari tidak menahan email akun', async () => {
  await kosongkan();
  await db.exec(`insert into private.email_antrean (ke, jenis, terkirim) select 'x@y.z', 'koneksi', now() from generate_series(1, 60)`);
  const id = await val(`insert into private.email_antrean (ke, jenis) values ('a@b.co', 'koneksi') returning id`);
  eq(await ambil(id), [], 'aktivitas ditahan');
  await hook(acara('recovery'));
  eq((await ambil((await antre('lupa_sandi'))[0].id)).length, 1, 'akun jalan');
  await db.exec(`update private.email_antrean set terkirim = now() - interval '25 hours' where terkirim is not null`);
  eq((await ambil(id)).length, 1, 'jalan lagi besok');
});
await test('email belum terkonfirmasi tidak dikirimi aktivitas', async () => {
  await kosongkan();
  const d = await signup('Dodi', 'dodi@contoh.id');
  await db.query('update auth.users set email_confirmed_at = null where id = $1', [d]);
  await as(budi, () => q('insert into public.connections (following_id) values ($1)', [d]));
  eq((await antre('koneksi')).length, 0, 'koneksi');
});
await test('pg_net rusak tidak menggagalkan pendaftaran atau aktivitas', async () => {
  await kosongkan();
  await db.exec('alter function net.http_post(text, jsonb, jsonb, jsonb, integer) rename to rusak');
  try {
    eq(await hook(acara('signup')), {}, 'hook');
    eq((await antre('daftar')).length, 1, 'tetap antre');
  } finally {
    await db.exec('alter function net.rusak(text, jsonb, jsonb, jsonb, integer) rename to http_post');
  }
});
await test('hapus akun: satu email penutup, antrean lama dibuang', async () => {
  await kosongkan();
  const e = await signup('Eka', 'eka@contoh.id');
  await as(budi, () => q('insert into public.connections (following_id) values ($1)', [e]));
  await as(e, () => q('select public.delete_my_account()'));
  eq((await q(`select jenis, user_id from private.email_antrean where ke = 'eka@contoh.id'`)), [{ jenis: 'akun_dihapus', user_id: null }], 'antrean');
  eq(await val('select count(*)::int from auth.users where id = $1', [e]), 0, 'akun');
});
await test('tamu dan anggota tidak bisa membaca antrean atau memicu email', async () => {
  for (const uid of [null, sari]) {
    await rejects(as(uid, () => q('select * from private.email_antrean')), /permission denied/, 'tabel');
    await rejects(as(uid, () => q(`select private.antre_email($1, 'tahap')`, [budi])), /permission denied/, 'antre_email');
    await rejects(as(uid, () => q(`select private.kirim_email_auth('{}')`)), /permission denied/, 'hook');
  }
  eq((await q('select jobname, schedule from cron.job')), [{ jobname: 'email-ulang', schedule: '*/2 * * * *' }], 'jadwal tunggal');
});

// ------------------------------------------------------------
const gagal = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'GAGAL'} ${r.name}${r.ok ? '' : `\n      ${r.msg}`}`);
console.log(`\n${results.length - gagal.length} lolos, ${gagal.length} gagal`);
process.exit(gagal.length ? 1 : 0);
