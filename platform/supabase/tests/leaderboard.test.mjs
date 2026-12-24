// Uji migrasi 0010_leaderboard.sql dan 0015_leaderboard_podium.sql di PGlite.
// Jalankan: npm run test:db
//
// 0001 sampai 0006 dipasang lebih dulu, lalu 0010 di atasnya (dua kali,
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
for (const m of ['0001_init', '0002_journey_v2', '0003_admin_dan_penyederhanaan', '0004_kolaborasi', '0005_founder_langsung', '0006_cms']) {
  await db.exec(read(`../migrations/${m}.sql`));
}
await db.exec(read('../migrations/0010_leaderboard.sql'));
await db.exec(read('../migrations/0010_leaderboard.sql'));
for (const m of ['0007_cms_sampul', '0008_pengajuan_mitra', '0009_email_mitra', '0014_batas_pemakaian', '0015_leaderboard_podium', '0015_leaderboard_podium'])
  await db.exec(read(`../migrations/${m}.sql`));
await db.exec('reset role');

const A = await signup('Madani Alfairuz');
const B = await signup('bagas dwi putra');
const C = await signup('Citra');
const D = await signup('Dodi Nol');
// mulai dari nol supaya peringkat hanya dari poin yang diberi di sini
await db.exec('delete from public.point_events; update public.profiles set cata_points = 0;');
const poin = (u, alasan, n) => db.query('select private.give_points($1, $2, $3)', [u, alasan, n]);
await poin(A, 'stage:builder', 200);
await poin(A, 'cert:satu', 50);
await poin(A, 'community:aico', 50);
await poin(B, 'stage:connector', 100);
await poin(C, 'stage:connector', 100);
const papan = (uid, periode = 'total', batas = 50) => as(uid, () => q('select * from public.leaderboard($1, $2)', [periode, batas]));

await test('nama disamarkan: inisial + xxx', async () => {
  eq(await val(`select private.samar('Madani Alfairuz')`), 'Mxxx Axxx', 'dua kata');
  eq(await val(`select private.samar('bagas dwi putra')`), 'Bxxx Dxxx', 'tiga kata jadi dua');
  eq(await val(`select private.samar('  ')`), 'Axxx', 'kosong');
});

await test('tamu tidak bisa membuka leaderboard', async () => {
  await rejects(as(null, () => q('select * from public.leaderboard()')), /permission denied/, 'anon');
  await rejects(as(null, () => q('select public.cek_leaderboard()')), /permission denied/, 'anon cek');
});

await test('leaderboard sepanjang masa: nama asli, satu orang per posisi, tanpa yang nol', async () => {
  const r = await papan(B);
  eq(r.map((x) => [x.peringkat, x.nama, x.poin, x.saya, x.peserta]), [
    [1, 'Madani Alfairuz', null, false, 3],
    [2, 'bagas dwi putra', 100, true, 3],
    [3, 'Citra', null, false, 3],
  ], 'urutan');
  eq(Object.keys(r[0]).sort(), ['foto_path', 'foto_url', 'nama', 'peringkat', 'peserta', 'poin', 'saya', 'slug', 'tahap'], 'tanpa id dan email');
});

await test('EXP sama: yang lebih dulu mencapainya di atas, urutan tetap', async () => {
  await db.query(`update public.point_events set created_at = now() - interval '1 minute' where user_id = $1`, [C]);
  eq((await papan(B)).map((x) => [x.peringkat, x.nama]), [[1, 'Madani Alfairuz'], [2, 'Citra'], [3, 'bagas dwi putra']], 'C lebih dulu');
  await db.query(`update public.point_events set created_at = now() - interval '2 minutes' where user_id = $1`, [B]);
  eq((await papan(A)).map((x) => x.nama), ['Madani Alfairuz', 'bagas dwi putra', 'Citra'], 'B lebih dulu');
});

await test('profil privat tetap disamarkan untuk orang lain, utuh untuk pemiliknya', async () => {
  const foto = `${B}/foto.webp`;
  await db.query('update public.profiles set is_public = false, avatar_path = $2 where id = $1', [B, foto]);
  const lain = (await papan(A)).find((x) => x.peringkat === 2);
  eq([lain.nama, lain.foto_path, lain.foto_url, lain.slug, lain.tahap, lain.poin], ['Bxxx Dxxx', null, null, null, null, null], 'dilihat A');
  const sendiri = (await papan(B)).find((x) => x.saya);
  eq([sendiri.nama, sendiri.foto_path, sendiri.poin], ['bagas dwi putra', foto, 100], 'dilihat B');
  await db.query('update public.profiles set is_public = true where id = $1', [B]);
  eq((await papan(A)).find((x) => x.peringkat === 2).foto_path, foto, 'publik lagi: foto tampil');
});

await test('batas daftar tetap menyertakan baris saya', async () => {
  const r = await papan(C, 'total', 1);
  eq(r.map((x) => [x.peringkat, x.saya]), [[1, false], [3, true]], 'top 1 + saya');
  eq((await papan(D)).some((x) => x.saya), false, 'poin nol tidak diperingkat');
});

await test('leaderboard mingguan hanya poin sejak Senin', async () => {
  await db.query(`update public.point_events set created_at = now() - interval '30 days' where user_id = $1 and reason = 'stage:builder'`, [A]);
  const r = await papan(B, 'minggu');
  eq(r.map((x) => x.peringkat), [1, 2, 3], 'EXP sama tidak seri');
  eq((await papan(A, 'minggu')).find((x) => x.saya).poin, 100, 'poin lama tidak dihitung minggu ini');
  eq(r.filter((x) => !x.saya).map((x) => x.poin), [null, null], 'EXP orang lain tidak terkirim');
  eq(r.find((x) => x.saya).nama, 'bagas dwi putra', 'baris saya');
});

await test('masuk 50 besar membuat satu notifikasi dengan rincian', async () => {
  const c = await as(A, () => val('select public.cek_leaderboard()'));
  eq([c.peringkat, c.peserta, c.poin, c.masuk, c.gelar_publik], [1, 3, 300, true, false], 'hasil cek');
  await as(A, () => val('select public.cek_leaderboard()'));
  const n = await as(A, () => q('select kind, data from public.notifications'));
  eq(n.length, 1, 'tidak dobel');
  eq([n[0].kind, n[0].data.peringkat, n[0].data.rincian], ['leaderboard_masuk', 1, { journey: 200, komunitas: 50, sertifikat: 50 }], 'isi');
  const d = await as(D, () => val('select public.cek_leaderboard()'));
  eq([d.peringkat, d.masuk], [null, false], 'poin nol tidak masuk');
  eq(await as(D, () => val('select count(*)::int from public.notifications')), 0, 'D tanpa notifikasi');
});

await test('notifikasi hanya milik sendiri dan hanya bisa ditandai dibaca', async () => {
  eq(await as(B, () => val('select count(*)::int from public.notifications where user_id = $1', [A])), 0, 'B tidak melihat milik A');
  await rejects(as(A, () => db.query(`insert into public.notifications (user_id, kind) values ($1, 'leaderboard_masuk')`, [A])), /permission denied/, 'insert langsung');
  await rejects(as(A, () => db.query(`update public.notifications set data = '{}'`)), /permission denied/, 'ubah isi');
  await as(A, () => db.query('update public.notifications set read_at = now()'));
  eq(await val('select count(*)::int from public.notifications where read_at is not null'), 1, 'dibaca');
  await as(B, () => db.query('update public.notifications set read_at = null'));
  eq(await val('select count(*)::int from public.notifications where read_at is not null'), 1, 'B tidak bisa mengubah milik A');
});

await test('keluar lalu masuk lagi memberi notifikasi baru', async () => {
  await db.query('update private.leaderboard_saya set dalam = false where user_id = $1', [A]);
  await as(A, () => val('select public.cek_leaderboard()'));
  eq(await val('select count(*)::int from public.notifications where user_id = $1', [A]), 2, 'dua notifikasi');
});

await test('gelar di profil publik hanya kalau dipilih tampil', async () => {
  const slugA = await val('select slug from public.profiles where id = $1', [A]);
  eq(await as(null, () => val('select public.gelar_profil($1)', [slugA])), null, 'bawaan private');
  await as(A, () => q('select public.set_gelar_publik(true)'));
  eq(await as(null, () => val('select public.gelar_profil($1)', [slugA])), 1, 'tampil');
  await db.query('update public.profiles set is_public = false where id = $1', [A]);
  eq(await as(null, () => val('select public.gelar_profil($1)', [slugA])), null, 'profil privat');
  await db.query('update public.profiles set is_public = true where id = $1', [A]);
  await as(A, () => q('select public.set_gelar_publik(false)'));
  eq(await as(null, () => val('select public.gelar_profil($1)', [slugA])), null, 'disembunyikan lagi');
  await rejects(as(null, () => q('select public.set_gelar_publik(true)')), /permission denied/, 'tamu');
});

await test('poin CATA hanya untuk pemilik dan admin', async () => {
  await rejects(as(null, () => q('select cata_points from public.profiles')), /permission denied/, 'tamu');
  await rejects(as(B, () => q('select cata_points from public.profiles')), /permission denied/, 'anggota');
  eq((await as(B, () => q('select full_name from public.profiles where id = $1', [B]))).length, 1, 'kolom lain tetap terbaca');
  eq(await as(A, () => val('select public.poin_saya()')), 300, 'poin sendiri');
  await rejects(as(B, () => q('select * from public.admin_poin()')), /Hanya tim/, 'anggota bukan admin');
  await rejects(as(B, () => q('select * from public.admin_leaderboard()')), /Hanya tim/, 'anggota bukan admin (leaderboard)');
  const admin = await signup('Admin', 'info@catalystsociety.id');
  eq((await as(admin, () => q('select * from public.admin_poin() where id = $1', [A])))[0].cata_points, 300, 'admin lihat poin');
  const L = await as(admin, () => q('select * from public.admin_leaderboard()'));
  eq(L.map((x) => [x.peringkat, x.nama, x.poin, !!x.email, !!x.sejak]), [
    [1, 'Madani Alfairuz', 300, true, true],
    [2, 'bagas dwi putra', 100, true, true],
    [3, 'Citra', 100, true, true],
  ], 'admin lihat nama asli, email, poin, sejak');
});

await test('sejak kapan di peringkat ikut berubah saat disalip', async () => {
  const sejak = async (u) => val('select peringkat_sejak from private.leaderboard_saya where user_id = $1', [u]);
  await db.query(`update private.leaderboard_saya set peringkat_sejak = '2026-01-01' where user_id in ($1, $2)`, [A, B]);
  await poin(C, 'cert:baru', 500); // C naik ke #1: A turun ke #2, B turun ke #3
  const rank = async (u) => val('select peringkat_total from private.leaderboard_saya where user_id = $1', [u]);
  eq([await rank(C), await rank(A), await rank(B)], [1, 2, 3], 'peringkat baru');
  eq(new Date(await sejak(A)).getFullYear() > 2026 || new Date(await sejak(A)) > new Date('2026-06-01'), true, 'A dicatat ulang');
  await poin(D, 'cert:kecil', 10); // D masuk di #4: peringkat A, B, C tidak berubah
  eq((await sejak(B)) > new Date('2026-06-01'), true, 'B dicatat saat turun');
  const sebelum = await sejak(A);
  await poin(D, 'cert:kecil2', 5);
  eq(String(await sejak(A)), String(sebelum), 'tidak berubah kalau peringkat tetap');
});

await test('hapus akun ikut menghapus status dan notifikasi', async () => {
  await db.exec('set role supabase_auth_admin');
  await db.query('delete from auth.users where id = $1', [A]);
  await db.exec('reset role');
  eq(await val('select count(*)::int from private.leaderboard_saya where user_id = $1', [A]), 0, 'status');
  eq(await val('select count(*)::int from public.notifications where user_id = $1', [A]), 0, 'notifikasi');
});

// ------------------------------------------------------------
const gagal = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'GAGAL'} ${r.name}${r.ok ? '' : `\n      ${r.msg}`}`);
console.log(`\n${results.length - gagal.length} lolos, ${gagal.length} gagal`);
process.exit(gagal.length ? 1 : 0);
