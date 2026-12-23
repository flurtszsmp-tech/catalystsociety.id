-- ============================================================
-- 0014_batas_pemakaian.sql: batas pemakaian supaya satu orang tidak bisa
-- memenuhi database dan penyimpanan (audit keamanan 23 Desember 2026).
--
--   1. Kunjungan profil oleh tamu: 200 per profil per hari, 3.000 total per
--      hari. Lewat dari itu tidak dicatat, tanpa galat.
--   2. Formulir kolaborasi: 10 per jaringan per jam, 40 per jam dan 150 per
--      hari untuk seluruh formulir (batas per email dari 0004 tetap ada).
--   3. Masukan: 10 per anggota per 24 jam.
--   4. Berkas anggota (avatars, certificates, cvs): 130 berkas dan 50 MB.
--   5. Keahlian dan peran: panjang total isian dibatasi.
--   6. Peringkat hanya ditulis ulang untuk anggota yang peringkatnya berubah,
--      dan leaderboard paling banyak mengirim p_batas baris (tambah baris
--      sendiri) walau ribuan anggota poinnya sama.
--   7. Pengajuan mitra: panjang topik dan alamat gambar dibatasi, dan tamu hanya
--      punya hak menambah baris.
--
-- Projek (50) dan sertifikat (100) sudah dibatasi 0002 dan 0003.
-- Tidak bergantung pada 0012 dan 0013. Aman dijalankan ulang.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Kunjungan profil oleh tamu
-- ------------------------------------------------------------
create index if not exists profile_views_tamu_idx on public.profile_views (viewed_on, profile_id) where viewer_id is null;

-- ponytail: hanya dibatasi jumlahnya, jadi satu tamu masih bisa menaikkan angka sampai 200 per hari;
-- pakai private.jejak_jaringan() per kunjungan kalau angka Analytics harus persis.
create or replace function private.batas_kunjungan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.viewer_id is null and (
       (select count(*) from public.profile_views v where v.viewer_id is null and v.viewed_on = new.viewed_on and v.profile_id = new.profile_id) >= 200
    or (select count(*) from public.profile_views v where v.viewer_id is null and v.viewed_on = new.viewed_on) >= 3000) then
    return null;
  end if;
  return new;
end;
$$;
drop trigger if exists profile_views_batas on public.profile_views;
create trigger profile_views_batas before insert on public.profile_views
  for each row execute function private.batas_kunjungan();

-- ------------------------------------------------------------
-- 2. Formulir kolaborasi
-- ------------------------------------------------------------
-- Salinan persis dari 0012, supaya berkas ini bisa dipasang lebih dulu atau sesudahnya.
create or replace function private.jejak_jaringan()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_header jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_ip     inet;
begin
  v_ip := btrim(coalesce(v_header->>'cf-connecting-ip', split_part(v_header->>'x-forwarded-for', ',', 1)))::inet;
  if family(v_ip) = 6 then
    v_ip := network(set_masklen(v_ip, 64));
  end if;
  return encode(sha256(convert_to(host(v_ip), 'UTF8')), 'hex');
exception when others then
  return null;  -- alamat tidak terbaca: hanya batas total yang berlaku
end;
$$;

-- Sidik jaringan disimpan terpisah dari datanya dan dihapus sesudah 2 hari.
create table if not exists private.jejak_kolaborasi (
  dibuat timestamptz not null default now(),
  jejak  text not null
);
create index if not exists jejak_kolaborasi_idx on private.jejak_kolaborasi (jejak, dibuat);
alter table private.jejak_kolaborasi enable row level security;
revoke all on table private.jejak_kolaborasi from public, anon, authenticated;
create index if not exists collaboration_requests_waktu_idx on public.collaboration_requests (created_at desc);

create or replace function private.batas_kolaborasi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jejak text := private.jejak_jaringan();
begin
  -- satu per satu, supaya kiriman bersamaan tidak lolos dari hitungan
  perform pg_advisory_xact_lock(hashtext('catalyst:kolaborasi'));
  delete from private.jejak_kolaborasi where dibuat < now() - interval '2 days';
  if (select count(*) from private.jejak_kolaborasi j where j.jejak = v_jejak and j.dibuat > now() - interval '1 hour') >= 10
  or (select count(*) from public.collaboration_requests r where r.created_at > now() - interval '1 hour') >= 40
  or (select count(*) from public.collaboration_requests r where r.created_at > now() - interval '1 day') >= 150 then
    raise exception 'Terlalu banyak kiriman. Coba lagi nanti.' using errcode = 'P0001';
  end if;
  if v_jejak is not null then
    insert into private.jejak_kolaborasi (jejak) values (v_jejak);
  end if;
  return new;
end;
$$;
drop trigger if exists collaboration_batas on public.collaboration_requests;
create trigger collaboration_batas before insert on public.collaboration_requests
  for each row execute function private.batas_kolaborasi();

-- ------------------------------------------------------------
-- 3. Masukan
-- ------------------------------------------------------------
create index if not exists feedback_pengirim_idx on public.feedback (user_id, created_at desc);

create or replace function private.batas_masukan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.feedback f where f.user_id = new.user_id and f.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Batas 10 masukan per hari tercapai. Coba lagi besok.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists feedback_batas on public.feedback;
create trigger feedback_batas before insert on public.feedback
  for each row execute function private.batas_masukan();

-- ------------------------------------------------------------
-- 4. Berkas anggota
-- ------------------------------------------------------------
-- Mengganti berkas yang sudah ada (CV) selalu boleh.
-- ponytail: unggahan yang berjalan bersamaan bisa sedikit melewati batas; cukup untuk mencegah penyimpanan dipenuhi.
create or replace function private.boleh_unggah(p_bucket text, p_nama text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from storage.objects o where o.bucket_id = p_bucket and o.name = p_nama)
      or (select count(*) < 130 and coalesce(sum((o.metadata->>'size')::bigint), 0) < 50 * 1024 * 1024
            from storage.objects o
           where o.bucket_id in ('avatars','certificates','cvs')
             and o.name like (select auth.uid())::text || '/%');
$$;

drop policy if exists "unggah ke folder sendiri" on storage.objects;
create policy "unggah ke folder sendiri" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('avatars','certificates','cvs')
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and private.boleh_unggah(bucket_id, name)
  );

-- ------------------------------------------------------------
-- 5. Keahlian dan peran
-- ------------------------------------------------------------
-- Jumlah isian sudah dibatasi 0001 (20 dan 10), panjangnya belum.
-- NOT VALID: baris lama tidak diperiksa, perubahan berikutnya diperiksa.
alter table public.profiles drop constraint if exists profiles_keahlian_panjang;
alter table public.profiles add constraint profiles_keahlian_panjang
  check (char_length(skills::text) <= 2400 and char_length(roles::text) <= 1200) not valid;

-- ------------------------------------------------------------
-- 6. Peringkat
-- ------------------------------------------------------------
-- Sebelumnya setiap perubahan poin menulis ulang baris semua anggota.
create or replace function private.lb_sinkron()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into private.leaderboard_saya as s (user_id, peringkat_total, peringkat_sejak)
  select t.user_id, t.peringkat::integer, now()
    from private.lb_total() t
    left join private.leaderboard_saya l on l.user_id = t.user_id
   where l.peringkat_total is distinct from t.peringkat::integer or l.peringkat_sejak is null
  on conflict (user_id) do update
    set peringkat_sejak = case when s.peringkat_total is distinct from excluded.peringkat_total
                               then now() else coalesce(s.peringkat_sejak, now()) end,
        peringkat_total = excluded.peringkat_total;
  update private.leaderboard_saya s
     set peringkat_total = null, peringkat_sejak = null
   where s.peringkat_total is not null
     and not exists (select 1 from public.profiles p where p.id = s.user_id and p.cata_points > 0);
end;
$$;

create or replace function public.leaderboard(p_periode text default 'total', p_batas integer default 50)
returns table (peringkat integer, nama text, poin integer, saya boolean, peserta integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Masuk dulu untuk melihat leaderboard.' using errcode = '42501';
  end if;
  return query
    -- EXP orang lain tidak dikirim: hanya baris sendiri yang membawa angka poin.
    select r.peringkat::integer, private.samar(p.full_name), case when r.user_id = v_uid then r.poin end, r.user_id = v_uid, r.peserta::integer
      from (
        select u.*, row_number() over (order by u.peringkat, u.sejak, u.user_id) as urut
          from (
            select * from private.lb_total() where coalesce(p_periode, 'total') <> 'minggu'
            union all
            select * from private.lb_minggu() where p_periode = 'minggu'
          ) u
      ) r
      join public.profiles p on p.id = r.user_id
     where r.urut <= least(greatest(coalesce(p_batas, 50), 1), 100) or r.user_id = v_uid
     order by r.urut;
end;
$$;
revoke all on function public.leaderboard(text, integer) from public, anon;
grant execute on function public.leaderboard(text, integer) to authenticated;

-- ------------------------------------------------------------
-- 7. Pengajuan mitra
-- ------------------------------------------------------------
-- Tanpa batas panjang, tamu bisa menyimpan topik berukuran megabyte. RLS sudah menahan baca,
-- ubah, dan hapus oleh tamu; hak tabelnya ikut dicabut sebagai lapis kedua.
revoke select, update, delete, truncate, references, trigger on table public.cms_pengajuan from anon;
alter table public.cms_pengajuan drop constraint if exists cms_pengajuan_panjang;
alter table public.cms_pengajuan add constraint cms_pengajuan_panjang
  check (char_length(topik::text) <= 600 and char_length(logo) <= 500 and char_length(coalesce(sampul, '')) <= 500) not valid;

revoke all on function private.jejak_jaringan() from public;
revoke all on function private.batas_kunjungan() from public;
revoke all on function private.batas_kolaborasi() from public;
revoke all on function private.batas_masukan() from public;
revoke all on function private.boleh_unggah(text, text) from public;
revoke all on function private.lb_sinkron() from public;
-- dipakai policy storage di atas, dijalankan atas nama pengunggah
grant execute on function private.boleh_unggah(text, text) to authenticated;

notify pgrst, 'reload schema';
