// Uji migrasi 0014_batas_pemakaian.sql di PGlite.
// Jalankan dari folder platform: node supabase/tests/batas.test.mjs
// Semua migrasi dipasang, lalu 0014 sekali lagi (harus aman dijalankan ulang).
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

// PGlite tidak punya pg_net dan pg_cron; tiruannya ada di supabase-stub.sql
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/^create extension .*pg_(net|cron).*$/gm, '');
const db = new PGlite();
await db.waitReady;
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const val = async (sql, params) => Object.values((await q(sql, params))[0] ?? {})[0];
async function as(uid, fn, header = {}) {
  await q(`select set_config('request.jwt.claims', $1, false), set_config('request.headers', $2, false)`,
    [JSON.stringify(uid ? { sub: uid, role: 'authenticated' } : { role: 'anon' }), JSON.stringify(header)]);
  await db.exec(uid ? 'set role authenticated' : 'set role anon');
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
    await q(`select set_config('request.jwt.claims', '', false), set_config('request.headers', '', false)`);
  }
}
async function signup(nama, email) {
  const id = randomUUID();
  await db.exec('set role supabase_auth_admin');
  await q('insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ($1, $2, ($3::text)::jsonb, now())',
    [id, email ?? `u${id.slice(0, 8)}@example.com`, JSON.stringify({ full_name: nama })]);
  await db.exec('reset role');
  return id;
}
function eq(a, b, msg) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: dapat ${JSON.stringify(a)}, harap ${JSON.stringify(b)}`);
}
async function rejects(promise, pattern, msg) {
  try { await promise; } catch (e) {
    if (!pattern.test(e.message)) throw new Error(`${msg}: galat lain "${e.message}"`);
    return;
  }
  throw new Error(`${msg}: seharusnya ditolak`);
}
let gagal = 0;
async function test(nama, fn) {
  try { await fn(); console.log('ok   ', nama); } catch (e) { gagal++; console.log('GAGAL', nama, '|', e.message); }
}

const migrasi = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort();
await db.exec(read('./supabase-stub.sql'));
await db.exec('set role sql_editor');
// 0014 dua kali, lalu migrasi sesudahnya (0015 mengubah bentuk public.leaderboard)
const sampai14 = migrasi.filter((f) => f < '0015');
for (const f of [...sampai14, '0014_batas_pemakaian.sql', ...migrasi.filter((f) => f >= '0015')]) await db.exec(read('../migrations/' + f));
await db.exec('reset role');

const A = await signup('Andi Uji'), B = await signup('Budi Uji');
const slugB = await val('select slug from public.profiles where id = $1', [B]);
const kolab = (email) => q('select public.submit_collaboration(($1::text)::jsonb) as ref',
  [JSON.stringify({ full_name: 'Uji', email, phone: '0812', organization: 'X', message: 'halo halo halo', kinds: ['Lainnya'], industries: ['Lainnya'] })]);

await test('kunjungan tamu berhenti di 200 per profil, tanpa galat', async () => {
  await as(null, async () => { for (let i = 0; i < 230; i++) await q('select public.record_profile_view($1)', [slugB]); });
  eq(await val('select count(*)::int from public.profile_views where profile_id = $1', [B]), 200, 'jumlah baris');
});
await test('kunjungan anggota tetap tercatat walau batas tamu penuh', async () => {
  await as(A, () => q('select public.record_profile_view($1)', [slugB]));
  eq(await val('select count(*)::int from public.profile_views where viewer_id = $1', [A]), 1, 'jumlah baris');
});
await test('kunjungan tamu total per hari berhenti di 3000', async () => {
  await db.exec(`set session_replication_role = replica`);
  await q(`insert into public.profile_views (profile_id) select $1 from generate_series(1, 2800)`, [B]);
  await db.exec(`set session_replication_role = origin`);
  const slugA = await val('select slug from public.profiles where id = $1', [A]);
  await as(null, () => q('select public.record_profile_view($1)', [slugA]));
  eq(await val('select count(*)::int from public.profile_views where profile_id = $1', [A]), 0, 'jumlah baris');
});
await test('kolaborasi: satu jaringan 10 per jam walau email berganti, jaringan lain tetap bisa', async () => {
  const ip = { 'cf-connecting-ip': '203.0.113.7' };
  for (let i = 0; i < 10; i++) await as(null, () => kolab(`a${i}@contoh.id`), ip);
  await rejects(as(null, () => kolab('a99@contoh.id'), ip), /Terlalu banyak/, 'kiriman ke 11');
  await as(null, () => kolab('lain@contoh.id'), { 'cf-connecting-ip': '198.51.100.9' });
});
await test('kolaborasi: total 40 per jam dari jaringan mana pun', async () => {
  for (let i = 0; i < 29; i++) await as(null, () => kolab(`b${i}@contoh.id`), { 'cf-connecting-ip': `10.0.0.${i + 1}` });
  await rejects(as(null, () => kolab('b99@contoh.id'), { 'cf-connecting-ip': '10.0.1.1' }), /Terlalu banyak/, 'kiriman ke 41');
  eq(await val('select count(*)::int from public.collaboration_requests'), 40, 'jumlah baris');
});
await test('kolaborasi: sidik jaringan tidak bisa dibaca dari API dan dihapus sesudah 2 hari', async () => {
  await rejects(as(A, () => q('select * from private.jejak_kolaborasi')), /permission denied/, 'baca jejak');
  await q(`update private.jejak_kolaborasi set dibuat = now() - interval '3 days'`);
  await q(`update public.collaboration_requests set created_at = now() - interval '3 days'`);
  await as(null, () => kolab('baru@contoh.id'), { 'cf-connecting-ip': '203.0.113.7' });
  eq(await val('select count(*)::int from private.jejak_kolaborasi'), 1, 'sisa jejak');
});
await test('masukan: 10 per hari per anggota, anggota lain tidak terganggu', async () => {
  const kirim = (u) => as(u, () => q(`insert into public.feedback (kind, message, page) values ('saran', 'pesan uji', '/')`));
  for (let i = 0; i < 10; i++) await kirim(A);
  await rejects(kirim(A), /^Batas 10 masukan/, 'masukan ke 11');
  await kirim(B);
});
const unggah = (u, bucket, nama, size) => as(u, () => q('insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)', [bucket, nama, { size }]));
await test('berkas: berhenti di 50 MB, folder orang lain tetap ditolak', async () => {
  for (let i = 0; i < 10; i++) await unggah(A, 'certificates', `${A}/s${i}.png`, 5 * 1024 * 1024);
  await rejects(unggah(A, 'avatars', `${A}/a.png`, 1000), /row-level security/, 'lewat 50 MB');
  await unggah(B, 'avatars', `${B}/a.png`, 1000);
  await rejects(unggah(B, 'avatars', `${A}/x.png`, 1000), /row-level security/, 'folder orang lain');
});
await test('berkas: berhenti di 130 berkas, mengganti CV tetap boleh', async () => {
  await unggah(B, 'cvs', `${B}/cv.pdf`, 1000);
  for (let i = 0; i < 128; i++) await unggah(B, 'certificates', `${B}/k${i}.png`, 1000);
  await rejects(unggah(B, 'certificates', `${B}/lebih.png`, 1000), /row-level security/, 'berkas ke 131');
  await as(B, () => q(`insert into storage.objects (bucket_id, name, metadata) values ('cvs', $1, '{"size": 2000}')
    on conflict (bucket_id, name) do update set metadata = excluded.metadata`, [`${B}/cv.pdf`]));
});
await test('keahlian: 20 isian 40 huruf lolos, isian raksasa ditolak', async () => {
  const ubah = (kolom, v) => as(A, () => q(`update public.profiles set ${kolom} = $1 where id = $2`, [v, A]));
  await ubah('skills', Array.from({ length: 20 }, (_, i) => `Keahlian "${i}" `.padEnd(40, 'x')));
  await ubah('roles', Array.from({ length: 10 }, (_, i) => `Peran ${i} `.padEnd(40, 'x')));
  await rejects(ubah('skills', ['x'.repeat(3000)]), /profiles_keahlian_panjang/, 'keahlian raksasa');
  await rejects(ubah('roles', ['x'.repeat(3000)]), /profiles_keahlian_panjang/, 'peran raksasa');
});
await test('pengajuan mitra: topik raksasa ditolak, 8 topik biasa lolos, tamu tidak bisa membaca', async () => {
  const id = await as(null, () => val('select public.mulai_pengajuan()')); // tiket 0012, wajib sejak 0013
  const logo = `pengajuan/${id}-logo.webp`, ttd = `pengajuan/${id}-ttd.png`;
  await q(`insert into storage.objects (bucket_id, name) values ('cms', $1), ('kontrak', $2)`, [logo, ttd]);
  const aju = (topik) => as(null, () => q(`insert into public.cms_pengajuan (id, nama, kanal, logo, ttd, topik, pic_nama, pic_jabatan, pic_email, pic_wa, setuju)
    values ($1, 'Komunitas Uji', 'business', $2, $3, $4, 'Rina Putri', 'Ketua', 'rina@contoh.id', '081234567890', true)`,
    [id, 'https://abc.supabase.co/storage/v1/object/public/cms/' + logo, ttd, topik]));
  await rejects(aju(['x'.repeat(200000)]), /cms_pengajuan_panjang/, 'topik raksasa');
  await aju(Array.from({ length: 8 }, (_, i) => `Topik ${i} `.padEnd(40, 'x')));
  await rejects(as(null, () => q('select * from public.cms_pengajuan')), /permission denied/, 'tamu membaca');
});
await test('peringkat: hanya baris yang berubah yang ditulis ulang', async () => {
  for (let i = 0; i < 5; i++) await signup('Anggota ' + i);
  await db.exec(`update private.leaderboard_saya set diubah = '2020-01-01'`);
  const sebelum = await q('select user_id, ctid::text c from private.leaderboard_saya order by user_id');
  await signup('Paling Baru');
  const sesudah = new Map((await q('select user_id, ctid::text c from private.leaderboard_saya')).map((r) => [r.user_id, r.c]));
  eq(sebelum.filter((r) => sesudah.get(r.user_id) !== r.c).length, 0, 'baris lama yang ditulis ulang');
  eq(await val(`select count(*)::int from public.profiles p join private.lb_total() t on t.user_id = p.id
    left join private.leaderboard_saya s on s.user_id = p.id where s.peringkat_total is distinct from t.peringkat::integer`), 0, 'peringkat tidak cocok');
});
await test('leaderboard: poin sama tidak membuat daftar melewati batas, baris sendiri tetap ikut', async () => {
  const r = await as(A, () => q(`select * from public.leaderboard('total', 3)`));
  if (r.length > 4 || r.filter((x) => x.saya).length !== 1) throw new Error(JSON.stringify(r));
});
console.log(gagal ? `${gagal} gagal` : 'semua lolos');
process.exit(gagal ? 1 : 0);
