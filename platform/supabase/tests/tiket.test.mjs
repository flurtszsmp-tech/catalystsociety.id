// Uji migrasi 0012_tiket_pengajuan.sql dan 0013_tutup_unggah_lama.sql di PGlite.
// Jalankan: npm run test:db
//
// 0001 sampai 0011 dipasang lebih dulu, lalu 0012 dan 0013 (masing masing dua kali,
// karena migrasi ini harus aman dijalankan ulang dari SQL Editor).
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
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
const M = (n) => db.exec(read(`../migrations/${n}.sql`));
for (const m of ['0001_init', '0002_journey_v2', '0003_admin_dan_penyederhanaan', '0004_kolaborasi', '0005_founder_langsung', '0006_cms', '0007_cms_sampul', '0008_pengajuan_mitra', '0009_email_mitra', '0010_leaderboard', '0011_jumlah_pengguna']) await M(m);
await M('0012_tiket_pengajuan');
await M('0012_tiket_pengajuan');
await db.exec('reset role');

const admin = await signup('Admin', 'info@catalystsociety.id');
const anggota = await signup('Anggota Biasa');
const PUB = 'https://abcdefgh.supabase.co/storage/v1/object/public/cms/';

// permintaan lewat PostgREST membawa header, termasuk alamat pengirim dari Cloudflare
const header = (h) => db.query(`select set_config('request.headers', $1, false)`, [h ? JSON.stringify(h) : '']);
let urut = 0;
const ipBaru = () => `10.${(++urut >> 8) & 255}.${urut & 255}.7`;
const tiket = async (ip = ipBaru()) => {
  await header({ 'cf-connecting-ip': ip });
  try {
    return await as(null, () => val('select public.mulai_pengajuan()'));
  } finally {
    await header(null);
  }
};
const unggah = (bucket, nama, uid = null) => as(uid, () => db.query('insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)', [bucket, nama, { size: 1000 }]));
const berkas = async (t, sampul = false) => {
  await unggah('cms', `pengajuan/${t}-logo.webp`);
  if (sampul) await unggah('cms', `pengajuan/${t}-sampul.webp`);
  await unggah('kontrak', `pengajuan/${t}-ttd.png`);
};
const kirim = (id, x = {}) =>
  as(null, () =>
    db.query(
      `insert into public.cms_pengajuan (id, nama, kanal, logo, sampul, ttd, pic_nama, pic_jabatan, pic_email, pic_wa, setuju, email_klaim, email_masuk)
       values ($1, $2, 'business', $3, $4, $5, 'Andi Wijaya', 'Ketua', $6, '081234567890', true, $7, $7)`,
      [id, x.nama ?? 'Komunitas Uji', x.logo ?? `${PUB}pengajuan/${id}-logo.webp`, x.sampul ?? null, x.ttd ?? `pengajuan/${id}-ttd.png`, x.email ?? `${id.slice(0, 8)}@contoh.id`, x.klaim ?? null],
    ),
  );
const lengkap = async (x) => {
  const t = await tiket();
  await berkas(t);
  await kirim(t, x);
  return t;
};
const bersihTiket = () => db.exec('delete from private.tiket_pengajuan');
const mundur = (jeda) => db.query(`update public.cms_pengajuan set dibuat = dibuat - $1::interval, email_klaim = email_klaim - $1::interval`, [jeda]);

await test('0012: halaman lama di cache masih bisa mengirim', async () => {
  await unggah('cms', 'pengajuan/lama-1.webp');
  await kirim(randomUUID(), { logo: `${PUB}pengajuan/lama-1.webp`, ttd: `${PUB}pengajuan/lama-ttd.png` });
  await rejects(kirim(randomUUID()), /Waktu pengisian habis/, 'ttd privat tanpa tiket');
});

await db.exec('set role sql_editor');
await M('0013_tutup_unggah_lama');
await M('0013_tutup_unggah_lama');
await db.exec('reset role');

await test('T2: unggah tanpa tiket ditolak di kedua bucket', async () => {
  await rejects(unggah('cms', 'pengajuan/bebas-1.webp'), /policy/, 'nama lama');
  await rejects(unggah('cms', `pengajuan/${randomUUID()}-logo.webp`), /policy/, 'tiket karangan');
  await rejects(unggah('kontrak', `pengajuan/${randomUUID()}-ttd.png`), /policy/, 'ttd tiket karangan');
  await rejects(unggah('cms', `pengajuan/${randomUUID()}-logo.webp`, anggota), /policy/, 'anggota biasa');
});

await test('T2: satu tiket hanya untuk berkas bernama tetap', async () => {
  const t = await tiket();
  await berkas(t, true);
  await rejects(unggah('cms', `pengajuan/${t}-logo.webp`), /duplicate/, 'berkas kedua dengan nama sama');
  await rejects(unggah('cms', `pengajuan/${t}-logo2.webp`), /policy/, 'nama lain');
  await rejects(unggah('cms', `pengajuan/${t}-ttd.png`), /policy/, 'ttd ke bucket publik');
  await rejects(unggah('kontrak', `pengajuan/${t}-logo.webp`), /policy/, 'logo ke bucket privat');
  await rejects(unggah('kontrak', 'ttd-catalyst.png'), /policy/, 'menimpa ttd Catalyst');
  await rejects(unggah('cms', `logo/${t}-logo.webp`), /policy/, 'folder lain');
});

await test('T2: tiket kedaluwarsa dan tiket terpakai tidak bisa mengunggah', async () => {
  const t = await tiket();
  await db.query(`update private.tiket_pengajuan set dibuat = now() - interval '31 minutes' where id = $1`, [t]);
  await rejects(unggah('cms', `pengajuan/${t}-logo.webp`), /policy/, 'kedaluwarsa');
  const u = await lengkap();
  await rejects(unggah('cms', `pengajuan/${u}-sampul.webp`), /policy/, 'terpakai');
});

await test('T2: tiket dibatasi per jaringan, jaringan lain tidak terganggu', async () => {
  await bersihTiket();
  for (let i = 0; i < 10; i++) await tiket('203.0.113.5');
  await rejects(tiket('203.0.113.5'), /jaringan ini/, 'ke 11 dalam sejam');
  await tiket('203.0.113.6');
  await db.exec(`update private.tiket_pengajuan set dibuat = now() - interval '2 hours'`);
  for (let i = 0; i < 10; i++) await tiket('203.0.113.5');
  await db.exec(`update private.tiket_pengajuan set dibuat = now() - interval '2 hours'`);
  await rejects(tiket('203.0.113.5'), /jaringan ini/, 'ke 21 dalam sehari');
  await bersihTiket();
  for (let i = 0; i < 10; i++) await tiket(`2001:db8:1:2::${i + 1}`);
  await rejects(tiket('2001:db8:1:2:ffff::9'), /jaringan ini/, 'IPv6 dihitung per /64');
  await tiket('2001:db8:1:3::1');
});

await test('T2: batas total berlaku, termasuk saat alamat tidak terbaca', async () => {
  await bersihTiket();
  for (let i = 0; i < 60; i++) await as(null, () => val('select public.mulai_pengajuan()'));
  await rejects(tiket(), /sedang ramai/, 'ke 61 dalam sejam');
  await rejects(tiket('bukan-alamat'), /sedang ramai/, 'alamat rusak');
  await db.exec(`update private.tiket_pengajuan set dibuat = now() - interval '3 days'`);
  await tiket();
  eq(await val('select count(*)::int from private.tiket_pengajuan'), 1, 'tiket lama dibersihkan');
});

await test('T2: penyimpanan pengajuan berhenti di 500 MB', async () => {
  await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('cms', 'pengajuan/besar.webp', '{"size": 524288000}')`);
  await rejects(tiket(), /belum bisa menerima/, 'penuh');
  await db.exec(`delete from storage.objects where name = 'pengajuan/besar.webp'`);
  await tiket();
});

await test('T3: pengajuan tanpa tiket atau tanpa berkas nyata ditolak', async () => {
  await rejects(kirim(randomUUID()), /Waktu pengisian habis/, 'tanpa tiket');
  await rejects(kirim(randomUUID(), { ttd: `${PUB}pengajuan/x.png` }), /Waktu pengisian habis/, 'jalur lama');
  const t = await tiket();
  await rejects(kirim(t), /tidak lengkap/, 'belum mengunggah apa pun');
  await unggah('cms', `pengajuan/${t}-logo.webp`);
  await rejects(kirim(t), /tidak lengkap/, 'tanpa ttd');
  await unggah('kontrak', `pengajuan/${t}-ttd.png`);
  await rejects(kirim(t, { sampul: `${PUB}pengajuan/${t}-sampul.webp` }), /tidak lengkap/, 'sampul fiktif');
  await rejects(kirim(t, { logo: `${PUB}pengajuan/lain-logo.webp` }), /tidak lengkap/, 'logo milik orang lain');
  await kirim(t);
  await rejects(kirim(t), /Waktu pengisian habis|duplicate/, 'tiket sekali pakai');
});

const konfirmasi = (id) => as(null, () => q('select * from public.pengajuan_konfirmasi($1)', [id]));

await test('T3: konfirmasi keluar sekali, kuota diklaim sebelum kirim', async () => {
  await mundur('3 days');
  const t = await lengkap({ nama: 'Komunitas Satu', email: 'satu@contoh.id', klaim: '2020-01-01' });
  eq(await val('select email_klaim from public.cms_pengajuan where id = $1', [t]), null, 'klaim kiriman tamu dikosongkan');
  await as(null, () => q('select public.pengajuan_konfirmasi_terkirim($1)', [t]));
  eq(await val('select email_masuk from public.cms_pengajuan where id = $1', [t]), null, 'belum diklaim, tidak bisa ditandai');
  eq(await konfirmasi(t), [{ nama: 'Komunitas Satu', pic_nama: 'Andi Wijaya', pic_email: 'satu@contoh.id' }], 'data email');
  eq((await konfirmasi(t)).length, 0, 'panggilan kedua kosong');
  eq(await val('select email_masuk from public.cms_pengajuan where id = $1', [t]), null, 'belum dianggap terkirim');
  await as(null, () => q('select public.pengajuan_konfirmasi_terkirim($1)', [t]));
  eq((await val('select email_masuk from public.cms_pengajuan where id = $1', [t])) !== null, true, 'tercatat terkirim');
  eq((await konfirmasi(randomUUID())).length, 0, 'id asal');
});

await test('T3: paling banyak 2 email per alamat per hari', async () => {
  const kena = [];
  for (let i = 0; i < 3; i++) kena.push((await konfirmasi(await lengkap({ email: i % 2 ? 'Korban@contoh.id' : 'korban@contoh.id' }))).length);
  eq(kena, [1, 1, 0], 'yang ketiga tidak dikirim');
});

await test('T3: paling banyak 10 email per jam dan 30 per hari', async () => {
  await mundur('3 days');
  await bersihTiket();
  let n = 0;
  for (let i = 0; i < 12; i++) n += (await konfirmasi(await lengkap())).length;
  eq(n, 10, 'per jam');
  for (let putaran = 0; putaran < 3; putaran++) {
    await mundur('2 hours');
    await bersihTiket();
    for (let i = 0; i < 11; i++) n += (await konfirmasi(await lengkap())).length;
  }
  eq(n, 30, 'per hari');
  await mundur('1 day');
  await bersihTiket();
  eq((await konfirmasi(await lengkap())).length, 1, 'besok bisa lagi');
});

await test('T6: tanda tangan PIC hanya terbaca admin', async () => {
  const baca = (uid) => as(uid, () => val(`select count(*)::int from storage.objects where bucket_id = 'kontrak' and name like 'pengajuan/%'`));
  eq(await val(`select public from storage.buckets where id = 'kontrak'`), false, 'bucket privat');
  eq([await baca(null), await baca(anggota), (await baca(admin)) > 0], [0, 0, true], 'tamu, anggota, admin');
  await as(admin, () => db.query(`delete from storage.objects where bucket_id = 'kontrak' and name like 'pengajuan/%'`));
  eq(await val(`select count(*)::int from storage.objects where bucket_id = 'kontrak' and name like 'pengajuan/%'`), 0, 'admin bisa menghapus');
});

await test('T6: admin memindahkan tanda tangan lama ke jalur privat', async () => {
  const id = await val(`select id from public.cms_pengajuan where ttd like 'https://%' limit 1`);
  await as(admin, () => db.query(`insert into storage.objects (bucket_id, name) values ('kontrak', $1)`, [`pengajuan/${id}-ttd.png`]));
  await as(admin, () => db.query('update public.cms_pengajuan set ttd = $1 where id = $2', [`pengajuan/${id}-ttd.png`, id]));
  eq(await val(`select count(*)::int from public.cms_pengajuan where ttd like 'https://%'`), 0, 'tidak ada yang publik lagi');
});

await test('tiket dan fungsi dalam tidak bisa dibaca tamu', async () => {
  await rejects(as(null, () => q('select * from private.tiket_pengajuan')), /permission denied/, 'tabel tiket');
  await rejects(as(null, () => q('select private.pakai_tiket(gen_random_uuid(), null, null, null)')), /permission denied/, 'pakai_tiket');
});

// ------------------------------------------------------------
const gagal = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'GAGAL'} ${r.name}${r.ok ? '' : `\n      ${r.msg}`}`);
console.log(`\n${results.length - gagal.length} lolos, ${gagal.length} gagal`);
process.exit(gagal.length ? 1 : 0);
