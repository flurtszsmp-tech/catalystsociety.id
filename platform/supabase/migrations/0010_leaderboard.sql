-- ============================================================
-- 0010_leaderboard.sql: leaderboard anonim, gelar peringkat, notifikasi
--
--   1. EXP = poin CATA dari aktivitas (naik tahap Journey, sertifikat,
--      komunitas). Hanya anggota dengan poin di atas nol yang diperingkat.
--   2. public.leaderboard(periode): 'total' (sepanjang masa) atau 'minggu'
--      (mulai Senin 00.00 WIB). Semua nama disamarkan (inisial + xxx),
--      tanpa foto dan tanpa tautan profil. Hanya anggota yang masuk.
--   3. public.cek_leaderboard(): dipanggil Passport saat dibuka. Kalau
--      pemilik akun baru masuk 50 besar sepanjang masa, satu notifikasi dibuat.
--   4. Gelar = nomor peringkat sepanjang masa (#1 sampai #50). Pemilik
--      memilih tampil di profil publik atau tidak (set_gelar_publik).
--   5. Poin CATA hanya terlihat oleh pemiliknya (poin_saya) dan admin
--      (admin_poin, admin_leaderboard). Kolom profiles.cata_points tidak
--      lagi bisa dibaca anon maupun authenticated lewat API.
--   6. Sejak kapan seseorang menempati peringkatnya dicatat otomatis
--      setiap poin berubah (private.lb_sinkron), untuk Admin CMS.
--
-- Aman dijalankan ulang.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Penyimpanan
-- ------------------------------------------------------------
create table if not exists private.leaderboard_saya (
  user_id      uuid primary key references auth.users on delete cascade,
  dalam        boolean not null default false,  -- sedang di 50 besar saat terakhir dicek
  peringkat    integer,
  gelar_publik boolean not null default false,
  diubah       timestamptz not null default now(),
  peringkat_total integer,      -- peringkat sepanjang masa terkini (lb_sinkron)
  peringkat_sejak timestamptz   -- sejak kapan peringkat itu ditempati
);
alter table private.leaderboard_saya add column if not exists peringkat_total integer;
alter table private.leaderboard_saya add column if not exists peringkat_sejak timestamptz;

create table if not exists public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users on delete cascade,
  kind       text not null check (kind in ('leaderboard_masuk')),
  data       jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;

drop policy if exists "notifikasi: baca milik sendiri" on public.notifications;
create policy "notifikasi: baca milik sendiri" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "notifikasi: tandai dibaca" on public.notifications;
create policy "notifikasi: tandai dibaca" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ------------------------------------------------------------
-- 2. Peringkat
-- ------------------------------------------------------------
-- Nama disamarkan: tiap kata (maksimal dua) menjadi huruf pertama + xxx.
create or replace function private.samar(p_nama text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(string_agg(upper(left(t.w, 1)) || 'xxx', ' ' order by t.i), 'Axxx')
    from unnest(regexp_split_to_array(btrim(coalesce(p_nama, '')), '\s+')) with ordinality as t(w, i)
   where t.i <= 2 and t.w <> '';
$$;

create or replace function private.lb_total()
returns table (user_id uuid, peringkat bigint, poin integer, peserta bigint, sejak timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, rank() over (order by p.cata_points desc), p.cata_points, count(*) over (), p.created_at
    from public.profiles p
   where p.cata_points > 0;
$$;

create or replace function private.lb_minggu()
returns table (user_id uuid, peringkat bigint, poin integer, peserta bigint, sejak timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with awal as (
    select (date_trunc('week', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta') as t
  ), s as (
    select e.user_id, sum(e.delta)::integer as poin
      from public.point_events e, awal
     where e.created_at >= awal.t
     group by e.user_id
    having sum(e.delta) > 0
  )
  select s.user_id, rank() over (order by s.poin desc), s.poin, count(*) over (), p.created_at
    from s join public.profiles p on p.id = s.user_id;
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
        select * from private.lb_total() where coalesce(p_periode, 'total') <> 'minggu'
        union all
        select * from private.lb_minggu() where p_periode = 'minggu'
      ) r
      join public.profiles p on p.id = r.user_id
     where r.peringkat <= least(greatest(coalesce(p_batas, 50), 1), 100) or r.user_id = v_uid
     order by r.peringkat, r.sejak;
end;
$$;

-- ------------------------------------------------------------
-- 3. Cek peringkat saya + notifikasi masuk 50 besar
-- ------------------------------------------------------------
create or replace function public.cek_leaderboard()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_rank    bigint;
  v_peserta bigint;
  v_poin    integer;
  v_dalam   boolean;
  v_publik  boolean;
  v_masuk   boolean;
  v_rincian jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  select t.peringkat, t.peserta, t.poin into v_rank, v_peserta, v_poin
    from private.lb_total() t where t.user_id = v_uid;
  select s.dalam, s.gelar_publik into v_dalam, v_publik
    from private.leaderboard_saya s where s.user_id = v_uid;

  v_masuk := v_rank is not null and v_rank <= 50;

  -- Baru masuk 50 besar (pertama kali, atau masuk lagi sesudah sempat keluar).
  if v_masuk and not coalesce(v_dalam, false) then
    select coalesce(jsonb_object_agg(x.k, x.n), '{}'::jsonb) into v_rincian
      from (
        select case
                 when e.reason like 'stage:%'     then 'journey'
                 when e.reason like 'cert:%'      then 'sertifikat'
                 when e.reason like 'community:%' then 'komunitas'
                 else 'lainnya'
               end as k,
               sum(e.delta)::integer as n
          from public.point_events e
         where e.user_id = v_uid
         group by 1
        having sum(e.delta) > 0
      ) x;
    insert into public.notifications (user_id, kind, data)
    values (v_uid, 'leaderboard_masuk',
            jsonb_build_object('peringkat', v_rank, 'peserta', v_peserta, 'poin', v_poin, 'rincian', v_rincian));
  end if;

  insert into private.leaderboard_saya (user_id, dalam, peringkat)
  values (v_uid, v_masuk, v_rank)
  on conflict (user_id) do update
    set dalam = excluded.dalam, peringkat = excluded.peringkat, diubah = now();

  return jsonb_build_object(
    'peringkat', v_rank,
    'peserta', coalesce(v_peserta, 0),
    'poin', coalesce(v_poin, 0),
    'masuk', v_masuk,
    'gelar_publik', coalesce(v_publik, false));
end;
$$;

create or replace function public.set_gelar_publik(p_publik boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Masuk dulu.' using errcode = '42501';
  end if;
  insert into private.leaderboard_saya (user_id, gelar_publik)
  values (v_uid, coalesce(p_publik, false))
  on conflict (user_id) do update set gelar_publik = excluded.gelar_publik, diubah = now();
end;
$$;

-- Gelar di profil publik: peringkat sepanjang masa saat ini, hanya kalau
-- profilnya publik, pemiliknya memilih tampil, dan masih di 50 besar.
create or replace function public.gelar_profil(p_slug text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select t.peringkat::integer
    from public.profiles p
    join private.leaderboard_saya s on s.user_id = p.id and s.gelar_publik
    join private.lb_total() t on t.user_id = p.id
   where p.slug = p_slug and p.is_public and t.peringkat <= 50;
$$;

-- ------------------------------------------------------------
-- 4. Sejak kapan di peringkat ini
-- ------------------------------------------------------------
-- Dihitung ulang setiap poin siapa pun berubah, karena satu kenaikan poin
-- bisa menggeser peringkat banyak orang.
-- ponytail: hitung ulang semua anggota per perubahan poin, cukup sampai ribuan anggota;
-- kalau melambat, pindahkan ke pekerjaan terjadwal.
create or replace function private.lb_sinkron()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into private.leaderboard_saya as s (user_id, peringkat_total, peringkat_sejak)
  select t.user_id, t.peringkat::integer, now() from private.lb_total() t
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

create or replace function private.lb_sinkron_trg()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lb_sinkron();
  return null;
end;
$$;

drop trigger if exists profiles_lb_sinkron on public.profiles;
create trigger profiles_lb_sinkron after update of cata_points or delete on public.profiles
  for each statement execute function private.lb_sinkron_trg();

select private.lb_sinkron();

-- ------------------------------------------------------------
-- 5. Poin hanya untuk pemilik dan admin
-- ------------------------------------------------------------
create or replace function public.poin_saya()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select p.cata_points from public.profiles p where p.id = (select auth.uid());
$$;

create or replace function public.admin_poin()
returns table (id uuid, cata_points integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'Hanya tim Catalyst yang bisa membuka data ini.' using errcode = '42501';
  end if;
  return query select p.id, p.cata_points from public.profiles p;
end;
$$;

-- Leaderboard lengkap untuk Admin CMS: nama asli, email, poin, dan sejak kapan.
create or replace function public.admin_leaderboard()
returns table (
  user_id uuid, peringkat integer, peserta integer, nama text, email text, catalyst_id text, slug text,
  poin integer, poin_minggu integer, peringkat_minggu integer, sejak timestamptz,
  gelar_publik boolean, tahap text, profil_publik boolean, terdaftar timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'Hanya tim Catalyst yang bisa membuka data ini.' using errcode = '42501';
  end if;
  return query
    select t.user_id, t.peringkat::integer, t.peserta::integer, p.full_name, u.email::text, p.catalyst_id, p.slug,
           t.poin, coalesce(w.poin, 0), w.peringkat::integer, s.peringkat_sejak,
           coalesce(s.gelar_publik, false), p.journey_stage::text, p.is_public, p.created_at
      from private.lb_total() t
      join public.profiles p on p.id = t.user_id
      join auth.users u on u.id = t.user_id
      left join private.lb_minggu() w on w.user_id = t.user_id
      left join private.leaderboard_saya s on s.user_id = t.user_id
     order by t.peringkat, t.sejak;
end;
$$;

-- Kolom cata_points ditutup dari API untuk tamu dan anggota. Kolom lain tetap
-- terbaca (RLS profil tetap berlaku). Kolom profil baru di migrasi berikutnya
-- wajib diberi grant select sendiri.
do $$
declare
  v_kolom text;
begin
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into v_kolom
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'profiles' and c.column_name <> 'cata_points';
  execute 'revoke select on table public.profiles from anon, authenticated';
  execute format('grant select (%s) on table public.profiles to anon, authenticated', v_kolom);
end;
$$;

-- ------------------------------------------------------------
-- 6. Hak jalan fungsi
-- ------------------------------------------------------------
revoke all on function private.samar(text) from public;
revoke all on function private.lb_total() from public;
revoke all on function private.lb_minggu() from public;
revoke all on function public.leaderboard(text, integer) from public, anon;
revoke all on function public.cek_leaderboard() from public, anon;
revoke all on function public.set_gelar_publik(boolean) from public, anon;
revoke all on function public.gelar_profil(text) from public;
revoke all on function private.lb_sinkron() from public;
revoke all on function private.lb_sinkron_trg() from public;
revoke all on function public.poin_saya() from public, anon;
revoke all on function public.admin_poin() from public, anon;
revoke all on function public.admin_leaderboard() from public, anon;
grant execute on function public.poin_saya() to authenticated;
grant execute on function public.admin_poin() to authenticated;
grant execute on function public.admin_leaderboard() to authenticated;
grant execute on function public.leaderboard(text, integer) to authenticated;
grant execute on function public.cek_leaderboard() to authenticated;
grant execute on function public.set_gelar_publik(boolean) to authenticated;
grant execute on function public.gelar_profil(text) to anon, authenticated;

notify pgrst, 'reload schema';
