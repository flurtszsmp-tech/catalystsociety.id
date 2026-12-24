-- ============================================================
-- 0015_leaderboard_podium.sql: leaderboard dengan nama, foto, dan satu orang
-- per posisi (permintaan 24 Desember 2026).
--
--   1. Tidak ada peringkat seri. Kalau EXP sama, yang lebih dulu mencapai EXP
--      itu berada di atas; sisanya menurut waktu daftar.
--   2. Leaderboard mengirim nama, foto, alamat profil, dan tahap Journey.
--      Anggota yang profilnya privat tetap disamarkan tanpa foto.
--   3. EXP orang lain tetap tidak dikirim (aturan 0010).
--
-- Butuh 0010 dan 0014. Aman dijalankan ulang. Sesudah ini 0010 dan 0014
-- jangan dijalankan ulang, karena bentuk public.leaderboard sudah berubah.
-- ============================================================
create index if not exists point_events_waktu_idx on public.point_events (user_id, created_at desc);

create or replace function private.lb_total()
returns table (user_id uuid, peringkat bigint, poin integer, peserta bigint, sejak timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         row_number() over (order by p.cata_points desc, coalesce(t.terakhir, p.created_at), p.created_at, p.id),
         p.cata_points, count(*) over (), coalesce(t.terakhir, p.created_at)
    from public.profiles p
    left join (select e.user_id, max(e.created_at) as terakhir from public.point_events e group by e.user_id) t on t.user_id = p.id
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
    select e.user_id, sum(e.delta)::integer as poin, max(e.created_at) as terakhir
      from public.point_events e, awal
     where e.created_at >= awal.t
     group by e.user_id
    having sum(e.delta) > 0
  )
  select s.user_id, row_number() over (order by s.poin desc, s.terakhir, p.created_at, p.id), s.poin, count(*) over (), s.terakhir
    from s join public.profiles p on p.id = s.user_id;
$$;

-- Kolom hasil bertambah, jadi fungsinya harus dibuat ulang.
drop function if exists public.leaderboard(text, integer);
create function public.leaderboard(p_periode text default 'total', p_batas integer default 50)
returns table (peringkat integer, nama text, poin integer, saya boolean, peserta integer,
               foto_path text, foto_url text, slug text, tahap text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Masuk dulu untuk melihat leaderboard.' using errcode = '42501';
  end if;
  return query
    select r.peringkat::integer,
           case when b.boleh then p.full_name else private.samar(p.full_name) end,
           case when r.user_id = v_uid then r.poin end,  -- EXP orang lain tidak dikirim
           r.user_id = v_uid,
           r.peserta::integer,
           case when b.boleh then p.avatar_path end,
           case when b.boleh then p.avatar_url end,
           case when b.boleh then p.slug end,
           case when b.boleh then p.journey_stage::text end
      from (
        select * from private.lb_total() where coalesce(p_periode, 'total') <> 'minggu'
        union all
        select * from private.lb_minggu() where p_periode = 'minggu'
      ) r
      join public.profiles p on p.id = r.user_id
      cross join lateral (select p.is_public or r.user_id = v_uid as boleh) b
     where r.peringkat <= least(greatest(coalesce(p_batas, 50), 1), 100) or r.user_id = v_uid
     order by r.peringkat;
end;
$$;
revoke all on function public.leaderboard(text, integer) from public, anon;
grant execute on function public.leaderboard(text, integer) to authenticated;

select private.lb_sinkron();

notify pgrst, 'reload schema';
