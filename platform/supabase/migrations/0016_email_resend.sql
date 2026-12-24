-- ============================================================
-- 0016: semua email untuk pengguna dikirim lewat Resend.
--
-- Alur: baris baru di private.email_antrean -> pg_net memanggil Worker
-- catalyst-cs (/notif) dengan nomor baris saja -> Worker mengambil isinya
-- sekali lewat public.email_ambil -> Resend -> public.email_terkirim.
-- Nomor baris adalah tiket acak sekali pakai, jadi tidak ada kunci rahasia
-- yang disimpan di database. pg_cron mengulang yang gagal tiap 2 menit.
--
-- 1. Email akun (konfirmasi daftar, atur ulang kata sandi, dan sejenisnya)
--    masuk lewat Send Email Hook: Authentication > Auth Hooks > Send Email,
--    pilih Postgres, schema private, fungsi kirim_email_auth. Selama hook
--    aktif, SMTP di dashboard tidak dipakai.
-- 2. Email aktivitas masuk lewat trigger di bawah. Kuotanya 60 per hari,
--    supaya jatah harian Resend selalu tersisa untuk email akun.
--
-- Aman dijalankan ulang.
-- ============================================================
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists private.email_antrean (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid,                    -- tanpa foreign key: email "akun dihapus" harus tetap terkirim
  ke       text not null,
  jenis    text not null,
  bahasa   text not null default 'id' check (bahasa in ('id','en','zh')),
  data     jsonb not null default '{}',
  kunci    text unique,             -- pencegah email ganda
  akun     boolean not null default false,   -- email akun: tanpa kuota, kedaluwarsa 1 jam
  dibuat   timestamptz not null default now(),
  klaim    timestamptz,
  coba     integer not null default 0,
  terkirim timestamptz
);
create index if not exists email_antrean_tunggu on private.email_antrean (dibuat) where terkirim is null;
create index if not exists email_antrean_dibuat on private.email_antrean (dibuat);
alter table private.email_antrean enable row level security;
revoke all on table private.email_antrean from public, anon, authenticated;

-- Anggota yang mematikan email aktivitas di Pengaturan.
create table if not exists private.email_berhenti (
  user_id uuid primary key references auth.users on delete cascade,
  sejak   timestamptz not null default now()
);
alter table private.email_berhenti enable row level security;
revoke all on table private.email_berhenti from public, anon, authenticated;

create or replace function private.bahasa_email(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p in ('id','en','zh') then p else 'id' end;
$$;

-- ponytail: 60 per hari cukup untuk paket gratis Resend (100 per hari); naikkan kalau paketnya naik
create or replace function private.kuota_aktivitas()
returns boolean
language sql
stable
set search_path = ''
as $$
  select count(*) < 60 from private.email_antrean where not akun and terkirim > now() - interval '1 day';
$$;

create or replace function private.colek_email(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://catalyst-cs.catalystsociety.workers.dev/notif',
    body := jsonb_build_object('id', p_id),
    headers := '{"Content-Type":"application/json","Origin":"https://catalystsociety.id"}'::jsonb,
    timeout_milliseconds := 15000);
exception when others then
  raise warning 'colek_email: %', sqlerrm;   -- baris tetap di antrean, diulang pg_cron
end;
$$;

create or replace function private.on_email_antre()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.colek_email(new.id);
  return null;
end;
$$;
drop trigger if exists email_antre on private.email_antrean;
create trigger email_antre after insert on private.email_antrean
  for each row execute function private.on_email_antre();

-- ------------------------------------------------------------
-- Dipanggil Worker
-- ------------------------------------------------------------
create or replace function public.email_ambil(p_id uuid)
returns table (ke text, jenis text, bahasa text, data jsonb)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
    update private.email_antrean a set klaim = now(), coba = a.coba + 1
     where a.id = p_id and a.terkirim is null and a.coba < 6
       and (a.klaim is null or a.klaim < now() - interval '2 minutes')
       and a.dibuat > now() - case when a.akun then interval '1 hour' else interval '2 days' end
       and (a.akun or private.kuota_aktivitas())
    returning a.ke, a.jenis, a.bahasa, a.data;
end;
$$;

-- Isi dikosongkan begitu terkirim, supaya tautan masuk tidak tersimpan.
create or replace function public.email_terkirim(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.email_antrean set terkirim = now(), data = '{}'
   where id = p_id and klaim is not null and terkirim is null;
$$;

-- Dijalankan pg_cron: mengulang yang belum terkirim dan membersihkan sisa.
create or replace function private.email_ulang()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update private.email_antrean set data = '{}' where akun and data <> '{}' and dibuat < now() - interval '1 hour';
  delete from private.email_antrean where dibuat < now() - case when akun then interval '2 days' else interval '60 days' end;
  for v_id in
    select a.id from private.email_antrean a
     where a.terkirim is null and a.coba < 6
       and coalesce(a.klaim, a.dibuat) < now() - interval '2 minutes'
       and a.dibuat > now() - case when a.akun then interval '1 hour' else interval '2 days' end
       and (a.akun or private.kuota_aktivitas())
     order by a.akun desc, a.dibuat
     limit 10
  loop
    perform private.colek_email(v_id);
  end loop;
  begin
    delete from cron.job_run_details where end_time < now() - interval '2 days';
  exception when others then
    null;  -- catatan pg_cron tidak penting
  end;
end;
$$;

-- ------------------------------------------------------------
-- 1. Email akun (Send Email Hook Supabase)
-- ------------------------------------------------------------
create or replace function private.kirim_email_auth(event jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  u        jsonb := event->'user';
  e        jsonb := event->'email_data';
  v_aksi   text  := e->>'email_action_type';
  v_uid    uuid  := (u->>'id')::uuid;
  v_lama   text  := nullif(u->>'email', '');
  v_baru   text  := nullif(u->>'new_email', '');
  v_hash   text  := nullif(e->>'token_hash', '');
  v_hash2  text  := nullif(e->>'token_hash_new', '');
  v_bahasa text  := private.bahasa_email(u->'user_metadata'->>'bahasa');
  v_dasar  jsonb := jsonb_build_object('aksi', v_aksi, 'tujuan', e->>'redirect_to');
  v_jenis  text;
begin
  -- Pemberitahuan keamanan: tidak memuat tautan dan tidak pernah dibatasi.
  if v_aksi like '%\_notification' then
    v_jenis := case v_aksi
      when 'password_changed_notification'   then 'sandi_diganti'
      when 'email_changed_notification'      then 'email_diganti'
      when 'identity_linked_notification'    then 'masuk_ditautkan'
      when 'identity_unlinked_notification'  then 'masuk_dilepas'
      else 'keamanan' end;
    insert into private.email_antrean (user_id, ke, jenis, bahasa, akun, data)
    values (v_uid,
            case when v_jenis = 'email_diganti' then coalesce(nullif(e->>'old_email', ''), v_lama) else v_lama end,
            v_jenis, v_bahasa, true,
            jsonb_strip_nulls(jsonb_build_object('email', v_lama, 'penyedia', nullif(e->>'provider', ''))));
    return '{}'::jsonb;
  end if;

  -- Batas yang sama dengan Rate Limits Supabase sebelumnya: 30 email akun per jam.
  if (select count(*) from private.email_antrean where akun and dibuat > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('error', jsonb_build_object('http_code', 429, 'message', 'email rate limit exceeded'));
  end if;

  if v_aksi = 'email_change' then
    -- Nama kolom Supabase terbalik: token_hash_new untuk alamat lama, token_hash untuk alamat baru.
    if v_hash2 is not null and v_hash is not null and v_lama is not null then
      insert into private.email_antrean (user_id, ke, jenis, bahasa, akun, data)
      values (v_uid, v_lama, 'ganti_email', v_bahasa, true,
              v_dasar || jsonb_build_object('hash', v_hash2, 'email_lama', v_lama, 'email_baru', v_baru));
    end if;
    insert into private.email_antrean (user_id, ke, jenis, bahasa, akun, data)
    values (v_uid, coalesce(v_baru, v_lama), 'ganti_email', v_bahasa, true,
            v_dasar || jsonb_build_object('hash', coalesce(v_hash, v_hash2), 'email_lama', v_lama, 'email_baru', v_baru));
    return '{}'::jsonb;
  end if;

  v_jenis := case v_aksi
    when 'signup'           then 'daftar'
    when 'recovery'         then 'lupa_sandi'
    when 'magiclink'        then 'tautan_masuk'
    when 'email'            then 'tautan_masuk'
    when 'invite'           then 'undangan'
    when 'reauthentication' then 'kode' end;
  if v_jenis is null then
    return jsonb_build_object('error', jsonb_build_object('http_code', 500, 'message', 'Jenis email tidak dikenal: ' || coalesce(v_aksi, '?')));
  end if;
  insert into private.email_antrean (user_id, ke, jenis, bahasa, akun, data)
  values (v_uid, v_lama, v_jenis, v_bahasa, true,
          case when v_jenis = 'kode' then jsonb_build_object('kode', e->>'token')
               else v_dasar || jsonb_build_object('hash', v_hash) end);
  return '{}'::jsonb;
end;
$$;

-- ------------------------------------------------------------
-- 2. Email aktivitas anggota
-- ------------------------------------------------------------
-- p_wajib: jawaban atas permintaan anggota sendiri, tetap dikirim walau email aktivitas dimatikan.
-- Galat di sini tidak pernah menggagalkan aktivitasnya.
create or replace function private.antre_email(
  p_user uuid, p_jenis text, p_data jsonb default '{}', p_kunci text default null, p_wajib boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.email_antrean (user_id, ke, jenis, bahasa, data, kunci)
  select x.id, x.email, p_jenis, private.bahasa_email(x.raw_user_meta_data->>'bahasa'), jsonb_strip_nulls(p_data), p_kunci
    from auth.users x
   where x.id = p_user and x.email is not null and x.email_confirmed_at is not null
     and (p_wajib or not exists (select 1 from private.email_berhenti b where b.user_id = p_user))
  on conflict (kunci) do nothing;
exception when others then
  raise warning 'antre_email: %', sqlerrm;
end;
$$;

-- Pengajuan tahap Journey: diterima, disetujui, atau perlu diperbaiki
create or replace function private.email_klaim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.antre_email(new.user_id,
    case new.status when 'approved' then 'klaim_disetujui' when 'rejected' then 'klaim_ditolak' else 'klaim_diterima' end,
    jsonb_build_object('klaim', new.kind, 'catatan', new.review_note),
    'klaim:' || new.id || ':' || new.status, true);
  return null;
end;
$$;
drop trigger if exists email_klaim_masuk on public.journey_claims;
create trigger email_klaim_masuk after insert on public.journey_claims
  for each row when (new.status = 'pending') execute function private.email_klaim();
drop trigger if exists email_klaim_hasil on public.journey_claims;
create trigger email_klaim_hasil after update of status on public.journey_claims
  for each row when (new.status is distinct from old.status and new.status in ('approved','rejected'))
  execute function private.email_klaim();

-- Naik tahap: satu email untuk tahap tertinggi, walau naik beberapa tahap sekaligus
create or replace function private.email_tahap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.stage_rank(new.journey_stage) > private.stage_rank(old.journey_stage) then
    perform private.antre_email(new.id, 'tahap', jsonb_build_object('tahap', new.journey_stage),
      'tahap:' || new.id || ':' || new.journey_stage);
  end if;
  return null;
end;
$$;
drop trigger if exists email_tahap on public.profiles;
create trigger email_tahap after update of journey_stage on public.profiles
  for each row when (new.journey_stage is distinct from old.journey_stage) execute function private.email_tahap();

-- Masuk 50 besar leaderboard: paling banyak sekali seminggu
create or replace function private.email_notifikasi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'leaderboard_masuk' then
    perform private.antre_email(new.user_id, 'leaderboard', jsonb_build_object('peringkat', new.data->'peringkat'),
      'leaderboard:' || new.user_id || ':' || to_char(now() at time zone 'Asia/Jakarta', 'IYYY-IW'));
  end if;
  return null;
end;
$$;
drop trigger if exists email_notifikasi on public.notifications;
create trigger email_notifikasi after insert on public.notifications
  for each row execute function private.email_notifikasi();

-- Koneksi baru: paling banyak satu email per hari. Profil privat tidak disebut namanya.
create or replace function private.email_koneksi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nama text;
  v_slug text;
begin
  select p.full_name, p.slug into v_nama, v_slug from public.profiles p where p.id = new.follower_id and p.is_public;
  perform private.antre_email(new.following_id, 'koneksi', jsonb_build_object('nama', v_nama, 'slug', v_slug),
    'koneksi:' || new.following_id || ':' || to_char(now() at time zone 'Asia/Jakarta', 'YYYY-MM-DD'));
  return null;
end;
$$;
drop trigger if exists email_koneksi on public.connections;
create trigger email_koneksi after insert on public.connections
  for each row execute function private.email_koneksi();

-- Masukan yang sudah ditangani tim
create or replace function private.email_masukan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.antre_email(new.user_id, 'masukan_selesai', '{}', 'masukan:' || new.id);
  return null;
end;
$$;
drop trigger if exists email_masukan on public.feedback;
create trigger email_masukan after update of status on public.feedback
  for each row when (new.status = 'selesai' and old.status is distinct from new.status and new.user_id is not null)
  execute function private.email_masukan();

-- Formulir kolaborasi di landing. Pengirimnya tamu dan alamatnya belum terbukti,
-- jadi dibatasi 2 per alamat per hari dan 20 per hari total.
create or replace function private.email_kolaborasi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from private.email_antrean where jenis = 'kolaborasi' and dibuat > now() - interval '1 day') < 20
  and (select count(*) from private.email_antrean where jenis = 'kolaborasi' and ke = new.email and dibuat > now() - interval '1 day') < 2 then
    insert into private.email_antrean (user_id, ke, jenis, bahasa, data)
    values (new.user_id, new.email, 'kolaborasi',
            private.bahasa_email((select x.raw_user_meta_data->>'bahasa' from auth.users x where x.id = new.user_id)),
            jsonb_build_object('nama', new.full_name, 'ref', new.ref_no));
  end if;
  return null;
exception when others then
  raise warning 'email_kolaborasi: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists email_kolaborasi on public.collaboration_requests;
create trigger email_kolaborasi after insert on public.collaboration_requests
  for each row execute function private.email_kolaborasi();

-- Hapus akun: antrean lama milik akun itu dibuang, lalu satu email penutup.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Belum masuk' using errcode = 'insufficient_privilege';
  end if;
  delete from private.email_antrean where user_id = v_uid;
  insert into private.email_antrean (ke, jenis, bahasa, akun)
  select x.email, 'akun_dihapus', private.bahasa_email(x.raw_user_meta_data->>'bahasa'), true
    from auth.users x where x.id = v_uid and x.email is not null and x.email_confirmed_at is not null;
  delete from auth.users where id = v_uid;
end;
$$;

-- Sakelar di Pengaturan. Tanpa argumen: membaca. Dengan argumen: menyimpan.
create or replace function public.email_aktivitas(p_aktif boolean default null)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Belum masuk' using errcode = 'insufficient_privilege';
  end if;
  if p_aktif then
    delete from private.email_berhenti where user_id = v_uid;
  elsif not p_aktif then
    insert into private.email_berhenti (user_id) values (v_uid) on conflict do nothing;
  end if;
  return not exists (select 1 from private.email_berhenti where user_id = v_uid);
end;
$$;

-- ------------------------------------------------------------
-- Hak akses
-- ------------------------------------------------------------
revoke all on function private.bahasa_email(text) from public;
revoke all on function private.kuota_aktivitas() from public;
revoke all on function private.colek_email(uuid) from public;
revoke all on function private.on_email_antre() from public;
revoke all on function private.email_ulang() from public;
revoke all on function private.kirim_email_auth(jsonb) from public;
revoke all on function private.antre_email(uuid, text, jsonb, text, boolean) from public;
revoke all on function private.email_klaim() from public;
revoke all on function private.email_tahap() from public;
revoke all on function private.email_notifikasi() from public;
revoke all on function private.email_koneksi() from public;
revoke all on function private.email_masukan() from public;
revoke all on function private.email_kolaborasi() from public;
revoke all on function public.email_ambil(uuid) from public;
revoke all on function public.email_terkirim(uuid) from public;
revoke all on function public.email_aktivitas(boolean) from public, anon;
grant execute on function public.email_ambil(uuid) to anon, authenticated;
grant execute on function public.email_terkirim(uuid) to anon, authenticated;
grant execute on function public.email_aktivitas(boolean) to authenticated;
-- hook dijalankan layanan Auth
grant usage on schema private to supabase_auth_admin;
grant execute on function private.kirim_email_auth(jsonb) to supabase_auth_admin;

select cron.schedule('email-ulang', '*/2 * * * *', 'select private.email_ulang()');

notify pgrst, 'reload schema';
