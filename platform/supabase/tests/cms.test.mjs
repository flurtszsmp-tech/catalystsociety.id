// Uji migrasi 0006_cms.sql dan 0007_cms_sampul.sql di PGlite.
// Jalankan: npm run test:db
//
// 0001 sampai 0005 dipasang lebih dulu, lalu 0006 di atasnya (dua kali,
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
async function signup(meta = {}, email, confirmed = true) {
  const id = randomUUID();
  await db.exec('set role supabase_auth_admin');
  try {
    await db.query(
      'insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ($1, $2, ($3::text)::jsonb, $4)',
      [id, email ?? `u${id.slice(0, 8)}@example.com`, JSON.stringify(meta), confirmed ? new Date().toISOString() : null],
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
for (const m of ['0001_init', '0002_journey_v2', '0003_admin_dan_penyederhanaan', '0004_kolaborasi', '0005_founder_langsung']) {
  await db.exec(read(`../migrations/${m}.sql`));
}
await db.exec(read('../migrations/0006_cms.sql'));
await db.exec(read('../migrations/0006_cms.sql'));
await db.exec(read('../migrations/0007_cms_sampul.sql'));
await db.exec(read('../migrations/0007_cms_sampul.sql'));
await db.exec(read('../migrations/0008_pengajuan_mitra.sql'));
await db.exec(read('../migrations/0008_pengajuan_mitra.sql'));
await db.exec(read('../migrations/0009_email_mitra.sql'));
await db.exec(read('../migrations/0009_email_mitra.sql'));
await db.exec('reset role');

const admin = await signup({}, 'info@catalystsociety.id');
const anggota = await signup({ full_name: 'Anggota Biasa' });
const KOM = `insert into public.cms_komunitas (slug, nama, kanal, logo) values ($1, $2, 'business', 'contoh.webp')`;

await test('isi awal 19 komunitas, riwayat masih kosong', async () => {
  eq(await val('select count(*)::int from public.cms_komunitas'), 19, 'jumlah');
  eq(await val('select count(*)::int from public.cms_riwayat'), 0, 'riwayat');
  eq(await val(`select nama from public.cms_komunitas order by urutan limit 1`), 'Blockplay', 'urutan pertama');
});

await test('tamu membaca komunitas yang tampil dan semua teks', async () => {
  await db.query(`insert into public.cms_teks (kunci, isi) values ('hero.desc', '{"id":"Halo"}')`);
  await db.query(`update public.cms_komunitas set tampil = false where slug = 'isp'`);
  eq(await as(null, () => val('select count(*)::int from public.cms_komunitas')), 18, 'tamu tanpa yang disembunyikan');
  eq(await as(anggota, () => val('select count(*)::int from public.cms_komunitas')), 18, 'anggota juga');
  eq(await as(admin, () => val('select count(*)::int from public.cms_komunitas')), 19, 'admin melihat semua');
  eq(await as(null, () => val(`select isi->>'id' from public.cms_teks where kunci = 'hero.desc'`)), 'Halo', 'teks terbaca');
  await db.query(`update public.cms_komunitas set tampil = true where slug = 'isp'`);
});

await test('tamu dan anggota tidak bisa menulis', async () => {
  await rejects(as(null, () => db.query(KOM, ['tamu', 'Tamu'])), /permission|policy/, 'tamu tambah');
  await rejects(as(anggota, () => db.query(KOM, ['anggota', 'Anggota'])), /policy/, 'anggota tambah');
  await as(anggota, () => db.query(`update public.cms_komunitas set nama = 'Diretas' where slug = 'blockplay'`));
  await as(anggota, () => db.query(`delete from public.cms_komunitas where slug = 'blockplay'`));
  eq(await val(`select nama from public.cms_komunitas where slug = 'blockplay'`), 'Blockplay', 'tidak berubah');
  await rejects(as(anggota, () => db.query(`insert into public.cms_teks (kunci, isi) values ('hero.judul', '{"id":"x"}')`)), /policy/, 'anggota teks');
  eq(await as(null, () => q('select * from public.cms_riwayat')).catch(() => 'ditolak'), 'ditolak', 'tamu tidak membaca riwayat');
  eq(await as(anggota, () => val('select count(*)::int from public.cms_riwayat')), 0, 'anggota tidak melihat riwayat');
});

await test('admin menambah, mengubah, dan menghapus; riwayat tercatat', async () => {
  await as(admin, () => db.query(KOM, ['komunitas-baru', 'Komunitas Baru']));
  await as(admin, () => db.query(`update public.cms_komunitas set kategori = 'Startup', tampil = false where slug = 'komunitas-baru'`));
  const r = await one(`select diubah_oleh from public.cms_komunitas where slug = 'komunitas-baru'`);
  eq(r.diubah_oleh, admin, 'diubah_oleh');
  await as(admin, () => db.query(`delete from public.cms_komunitas where slug = 'komunitas-baru'`));
  await as(admin, () =>
    db.query(`insert into public.cms_teks (kunci, isi) values ('rd.n1', '{"id":"12.000+"}') on conflict (kunci) do update set isi = excluded.isi`),
  );
  const riw = await as(admin, () => q(`select tabel, kunci, aksi, oleh from public.cms_riwayat order by id`));
  eq(
    riw.map((x) => `${x.tabel}:${x.kunci}:${x.aksi}`),
    ['cms_teks:hero.desc:tambah', 'cms_komunitas:isp:ubah', 'cms_komunitas:isp:ubah', 'cms_komunitas:komunitas-baru:tambah', 'cms_komunitas:komunitas-baru:ubah', 'cms_komunitas:komunitas-baru:hapus', 'cms_teks:rd.n1:tambah'],
    'urutan riwayat',
  );
  eq(riw[3].oleh, admin, 'oleh admin');
});

await test('tautan berbahaya dan isi salah ditolak database', async () => {
  const set = (kolom, nilai) => as(admin, () => db.query(`update public.cms_komunitas set ${kolom} = $1 where slug = 'blockplay'`, [nilai]));
  await rejects(set('wa', 'javascript:alert(1)'), /check/, 'javascript:');
  await rejects(set('web', 'http://contoh.com'), /check/, 'http polos');
  await rejects(set('ig', 'https://a.com/"><script>'), /check/, 'kutip');
  await rejects(set('logo', 'https://jahat.com/x.png'), /check/, 'logo dari luar');
  await rejects(set('logo', '../../etc.webp'), /check/, 'logo jalur');
  await set('logo', 'https://abcdefgh.supabase.co/storage/v1/object/public/cms/logo/x-1.webp');
  await set('logo', 'blockplay.webp');
  await rejects(set('kanal', 'lainnya'), /check/, 'kanal');
  await rejects(as(admin, () => db.query(KOM, ['Slug Salah', 'X'])), /check/, 'slug');
  await rejects(as(admin, () => db.query(`update public.cms_komunitas set anggota = array['vip'] where slug = 'blockplay'`)), /check/, 'anggota');
  await rejects(as(admin, () => db.query(`insert into public.cms_teks (kunci, isi) values ('<b>', '{}')`)), /check/, 'kunci teks');
});

await test('backdrop: kosong, foto bucket cms, atau nama berkas; selain itu ditolak', async () => {
  const set = (nilai) => as(admin, () => db.query(`update public.cms_komunitas set sampul = $1 where slug = 'blockplay'`, [nilai]));
  eq(await val(`select count(*)::int from public.cms_komunitas where sampul is not null`), 0, 'awalnya bawaan semua');
  await set('https://abcdefgh.supabase.co/storage/v1/object/public/cms/sampul/blockplay-1.webp');
  eq(await as(null, () => val(`select sampul from public.cms_komunitas where slug = 'blockplay'`)), 'https://abcdefgh.supabase.co/storage/v1/object/public/cms/sampul/blockplay-1.webp', 'tamu membaca');
  await set('blockplay.jpg');
  await rejects(set('https://jahat.com/x.webp'), /check/, 'foto dari luar');
  await rejects(set('javascript:alert(1)'), /check/, 'javascript:');
  await rejects(set('../x.webp'), /check/, 'jalur');
  await rejects(set('x.svg'), /check/, 'svg');
  await set(null);
  await rejects(as(anggota, () => db.query(`update public.cms_komunitas set sampul = 'a.webp' where slug = 'blockplay' returning slug`)).then((r) => { if (!r.rows.length) throw new Error('policy: tidak berubah'); }), /policy/, 'anggota');
});

await test('admin yang email belum terkonfirmasi bukan admin', async () => {
  // admin kedua dengan alamat yang sama tidak mungkin; uji lewat staff manual
  const palsu = await signup({}, 'palsu@example.com', false);
  await db.query('insert into private.staff (user_id) values ($1)', [palsu]);
  await rejects(as(palsu, () => db.query(KOM, ['palsu', 'Palsu'])), /policy/, 'belum konfirmasi');
});

await test('bucket cms: hanya admin yang mengunggah', async () => {
  const b = await one(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'cms'`);
  eq([b.public, Number(b.file_size_limit), b.allowed_mime_types], [true, 1048576, ['image/png', 'image/jpeg', 'image/webp']], 'bucket');
  const unggah = (uid, nama) => as(uid, () => db.query(`insert into storage.objects (bucket_id, name, owner) values ('cms', $1, $2)`, [nama, uid]));
  await rejects(unggah(anggota, `logo/${anggota}.webp`), /policy/, 'anggota');
  await rejects(unggah(null, 'logo/tamu.webp'), /policy|permission/, 'tamu');
  await unggah(admin, 'logo/baru.webp');
  eq(await val(`select count(*)::int from storage.objects where bucket_id = 'cms'`), 1, 'satu berkas');
});

const URL_CMS = 'https://abcdefgh.supabase.co/storage/v1/object/public/cms/pengajuan/';
const AJU = `insert into public.cms_pengajuan (nama, kanal, logo, pic_nama, pic_jabatan, pic_email, pic_wa, setuju, wa, status, ttd, id, email_masuk)
  values ($1, 'business', $2, 'Andi Wijaya', 'Ketua', $6, '+62 812-3456-7890', true, $3, coalesce($4, 'baru'), $5, coalesce($7, gen_random_uuid()), $8)`;
// email PIC berbeda per nama komunitas, kecuali diatur (batas 3 pengajuan per email per hari)
const aju = (uid, nama, extra = {}) =>
  as(uid, () =>
    db.query(AJU, [
      nama,
      extra.logo ?? `${URL_CMS}logo-1.webp`,
      extra.wa ?? null,
      extra.status ?? null,
      'ttd' in extra ? extra.ttd : `${URL_CMS}ttd-1.png`,
      extra.email ?? `${nama.replace(/[^A-Za-z0-9]/g, '').toLowerCase()}@contoh.id`,
      extra.id ?? null,
      extra.email_masuk ?? null,
    ]),
  );

await test('pengajuan: tamu bisa mengirim tetapi tidak bisa membaca', async () => {
  await aju(null, 'Komunitas Tamu');
  await aju(anggota, 'Komunitas Anggota', { wa: 'https://chat.whatsapp.com/abc' });
  eq(await as(null, () => q('select * from public.cms_pengajuan')).then((r) => r.length, () => 0), 0, 'tamu tidak membaca');
  eq(await as(anggota, () => val('select count(*)::int from public.cms_pengajuan')), 0, 'anggota tidak melihat');
  eq(await as(admin, () => val('select count(*)::int from public.cms_pengajuan')), 2, 'admin melihat semua');
  eq(await val(`select status from public.cms_pengajuan where nama = 'Komunitas Tamu'`), 'baru', 'status baru');
});

await test('pengajuan: tamu tidak bisa mengatur status, dan isian berbahaya ditolak', async () => {
  await rejects(aju(null, 'Langsung Setuju', { status: 'disetujui' }), /policy/, 'status disetujui');
  await rejects(aju(null, 'Logo Luar', { logo: 'https://jahat.com/x.png' }), /check/, 'logo dari luar');
  await rejects(aju(null, 'Logo Folder Lain', { logo: 'https://abcdefgh.supabase.co/storage/v1/object/public/cms/logo/x.webp' }), /check/, 'logo bukan folder pengajuan');
  await rejects(aju(null, 'Tautan Jahat', { wa: 'javascript:alert(1)' }), /check/, 'javascript:');
  await rejects(aju(null, 'Tanpa TTD', { ttd: null }), /null value/, 'tanpa tanda tangan');
  await rejects(aju(null, 'TTD Luar', { ttd: 'https://jahat.com/ttd.png' }), /check/, 'tanda tangan dari luar');
  await rejects(as(null, () => db.query(`insert into public.cms_pengajuan (nama, kanal, logo, pic_nama, pic_jabatan, pic_email, pic_wa, setuju, ttd)
    values ('Tanpa Setuju', 'business', $1, 'A B', 'Ketua', 'a@b.id', '081234567890', false, $2)`, [`${URL_CMS}x.webp`, `${URL_CMS}t.png`])), /check/, 'belum setuju');
  await rejects(as(null, () => db.query(`insert into public.cms_pengajuan (nama, kanal, logo, pic_nama, pic_jabatan, pic_email, pic_wa, setuju, ttd)
    values ('Email Salah', 'business', $1, 'A B', 'Ketua', 'bukan-email', '081234567890', true, $2)`, [`${URL_CMS}x.webp`, `${URL_CMS}t.png`])), /check/, 'email');
  await as(null, () => db.query(`update public.cms_pengajuan set status = 'disetujui'`));
  eq(await val(`select count(*)::int from public.cms_pengajuan where status <> 'baru'`), 0, 'tamu tidak bisa mengubah');
});

await test('pengajuan: admin menyetujui dan menghapus', async () => {
  const id = await val(`select id from public.cms_pengajuan where nama = 'Komunitas Tamu'`);
  await as(admin, () => db.query(`update public.cms_pengajuan set status = 'disetujui', slug = 'komunitas-tamu' where id = $1`, [id]));
  const r = await one(`select status, slug, diubah_oleh from public.cms_pengajuan where id = $1`, [id]);
  eq([r.status, r.slug, r.diubah_oleh], ['disetujui', 'komunitas-tamu', admin], 'disetujui');
  await as(admin, () => db.query(`delete from public.cms_pengajuan where id = $1`, [id]));
  eq(await val('select count(*)::int from public.cms_pengajuan'), 1, 'terhapus');
});

await test('pengajuan: banjir kiriman dibatasi 40 per jam', async () => {
  for (let i = 0; i < 39; i++) await aju(null, `Banjir ${i}`);
  await rejects(aju(null, 'Banjir 40'), /Terlalu banyak/, 'kiriman ke-41');
  await db.query(`update public.cms_pengajuan set dibuat = now() - interval '2 hours'`);
});

await test('pengajuan: satu email PIC paling banyak 3 pengajuan per hari', async () => {
  for (const n of ['Satu', 'Dua', 'Tiga']) await aju(null, `Sama ${n}`, { email: 'sama@contoh.id' });
  await rejects(aju(null, 'Sama Empat', { email: 'SAMA@contoh.id' }), /3 pengajuan hari ini/, 'pengajuan ke-4 email sama');
  await db.query(`update public.cms_pengajuan set dibuat = now() - interval '2 days' where pic_email = 'sama@contoh.id'`);
  await aju(null, 'Sama Besok', { email: 'sama@contoh.id' });
});

await test('pengajuan: konfirmasi email hanya sekali, untuk pengajuan baru yang sah', async () => {
  const id = randomUUID();
  // tamu tidak bisa mengisi sendiri kolom email
  await aju(null, 'Konfirmasi Tamu', { id, email_masuk: new Date().toISOString() });
  eq(await val('select email_masuk from public.cms_pengajuan where id = $1', [id]), null, 'email_masuk dikosongkan');
  const ambil = (uid, x) => as(uid, () => q('select * from public.pengajuan_konfirmasi($1)', [x]));
  eq(await ambil(null, id), [{ nama: 'Konfirmasi Tamu', pic_nama: 'Andi Wijaya', pic_email: 'konfirmasitamu@contoh.id' }], 'data untuk Worker');
  eq((await ambil(null, randomUUID())).length, 0, 'id asal tidak dapat apa pun');
  await as(null, () => db.query('select public.pengajuan_konfirmasi_terkirim($1)', [id]));
  eq((await one('select email_masuk is not null as ada from public.cms_pengajuan where id = $1', [id])).ada, true, 'tercatat terkirim');
  eq((await ambil(null, id)).length, 0, 'konfirmasi kedua ditolak');
  // pengajuan lama atau yang sudah diproses admin tidak dilayani
  const lama = randomUUID();
  await aju(null, 'Konfirmasi Lama', { id: lama });
  await db.query(`update public.cms_pengajuan set dibuat = now() - interval '31 minutes' where id = $1`, [lama]);
  eq((await ambil(null, lama)).length, 0, 'lebih dari 30 menit');
  const diproses = randomUUID();
  await aju(null, 'Konfirmasi Diproses', { id: diproses });
  await db.query(`update public.cms_pengajuan set status = 'ditolak' where id = $1`, [diproses]);
  eq((await ambil(null, diproses)).length, 0, 'sudah diproses admin');
  // tamu tetap tidak bisa membaca atau mengubah tabel secara langsung
  eq(await as(null, () => q('select email_hasil from public.cms_pengajuan')).then((r) => r.length, () => 0), 0, 'tamu tidak membaca');
  await as(null, () => db.query(`update public.cms_pengajuan set email_hasil = now()`));
  eq(await val('select count(*)::int from public.cms_pengajuan where email_hasil is not null'), 0, 'tamu tidak mengubah email_hasil');
  await db.query(`update public.cms_pengajuan set dibuat = now() - interval '2 hours'`);
});

await test('pengajuan: admin mencatat email hasil, anggota biasa tidak bisa', async () => {
  const id = randomUUID();
  await aju(null, 'Hasil Admin', { id });
  await as(anggota, () => db.query(`update public.cms_pengajuan set email_hasil = now() where id = $1`, [id]));
  eq(await val('select email_hasil from public.cms_pengajuan where id = $1', [id]), null, 'anggota tidak bisa');
  const r = await as(admin, () => q(`update public.cms_pengajuan set status = 'ditolak', email_hasil = now() where id = $1 and email_hasil is null returning id`, [id]));
  eq(r.length, 1, 'klaim pertama berhasil');
  const r2 = await as(admin, () => q(`update public.cms_pengajuan set email_hasil = now() where id = $1 and email_hasil is null returning id`, [id]));
  eq(r2.length, 0, 'klaim kedua kosong, email tidak terkirim dua kali');
  // ditolak lalu disetujui: email penerimaan harus bisa terkirim
  await as(admin, () => db.query(`update public.cms_pengajuan set status = 'disetujui' where id = $1`, [id]));
  eq(await val('select email_hasil from public.cms_pengajuan where id = $1', [id]), null, 'status berubah, email hasil dikosongkan');
});

await test('storage: tamu hanya mengunggah ke cms/pengajuan/', async () => {
  const unggah = (uid, nama) => as(uid, () => db.query(`insert into storage.objects (bucket_id, name, owner) values ('cms', $1, $2)`, [nama, uid]));
  await unggah(null, 'pengajuan/tamu-1.webp');
  await rejects(unggah(null, 'logo/tamu.webp'), /policy|permission/, 'folder logo');
  await rejects(unggah(null, 'pengajuan/../logo/x.webp'), /policy|permission/, 'jalur naik');
  await rejects(unggah(null, 'sampul/x.webp'), /policy|permission/, 'folder sampul');
});

await test('bucket kontrak: privat, hanya admin membaca dan mengunggah tanda tangan Catalyst', async () => {
  const b = await one(`select public, allowed_mime_types from storage.buckets where id = 'kontrak'`);
  eq([b.public, b.allowed_mime_types], [false, ['image/png']], 'bucket privat');
  const unggah = (uid) => as(uid, () => db.query(`insert into storage.objects (bucket_id, name, owner) values ('kontrak', 'ttd-catalyst.png', $1)`, [uid]));
  await rejects(unggah(null), /policy|permission/, 'tamu');
  await rejects(unggah(anggota), /policy/, 'anggota');
  await unggah(admin);
  const baca = (uid) => as(uid, () => q(`select name from storage.objects where bucket_id = 'kontrak'`)).then((r) => r.length, () => 0);
  eq(await baca(null), 0, 'tamu tidak melihat');
  eq(await baca(anggota), 0, 'anggota tidak melihat');
  eq(await baca(admin), 1, 'admin melihat');
});

// ------------------------------------------------------------
const gagal = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'GAGAL'} ${r.name}${r.ok ? '' : `\n      ${r.msg}`}`);
console.log(`\n${results.length - gagal.length} lolos, ${gagal.length} gagal`);
process.exit(gagal.length ? 1 : 0);
