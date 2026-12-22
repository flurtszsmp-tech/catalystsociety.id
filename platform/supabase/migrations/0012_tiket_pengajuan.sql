-- ============================================================
-- 0012: jalur aman formulir Community Partner (audit T2, T3, T6).
--
-- T2  Unggahan tamu wajib memakai tiket dari public.mulai_pengajuan().
--     Tiket dibatasi per jaringan (10 per jam, 20 per hari) dan total
--     (60 per jam, 120 per hari), berlaku 30 menit, sekali pakai. Nama
--     berkas terikat ke tiket (<tiket>-logo, -sampul, -ttd), jadi satu tiket
--     paling banyak menghasilkan beberapa berkas walau diserbu bersamaan.
--     Tiket tidak dikeluarkan lagi kalau folder pengajuan/ sudah 500 MB.
-- T3  Email konfirmasi dibatasi database: 10 per jam, 30 per hari, dan
--     2 per alamat per hari. Kuota diklaim sebelum email dikirim.
-- T6  Tanda tangan PIC disimpan di bucket privat kontrak (hanya admin).
--
-- Jalur lama (unggah tanpa tiket) masih diterima supaya halaman yang
-- tersimpan di cache tidak putus. Penutupnya 0013, dijalankan sesudah
-- situs dirilis. Aman dijalankan ulang.
-- ============================================================
create table if not exists private.tiket_pengajuan (
  id      uuid primary key default gen_random_uuid(),
  dibuat  timestamptz not null default now(),
  jejak   text,                    -- sidik jaringan (hash), dihapus sesudah 2 hari
  dipakai boolean not null default false
);
create index if not exists tiket_pengajuan_dibuat on private.tiket_pengajuan (dibuat desc);
alter table private.tiket_pengajuan enable row level security;
revoke all on table private.tiket_pengajuan from public, anon, authenticated;

-- Alamat pengirim dari Cloudflare. IPv6 dihitung per /64, karena satu rumah punya jutaan alamat.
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

create or replace function public.mulai_pengajuan()
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_jejak text := private.jejak_jaringan();
  v_id    uuid;
begin
  -- satu per satu, supaya permintaan bersamaan tidak lolos dari hitungan
  perform pg_advisory_xact_lock(hashtext('catalyst:mulai_pengajuan'));
  delete from private.tiket_pengajuan where dibuat < now() - interval '2 days';

  if v_jejak is not null and (
       (select count(*) from private.tiket_pengajuan t where t.jejak = v_jejak and t.dibuat > now() - interval '1 hour') >= 10
    or (select count(*) from private.tiket_pengajuan t where t.jejak = v_jejak and t.dibuat > now() - interval '1 day') >= 20) then
    raise exception 'Terlalu banyak percobaan dari jaringan ini. Coba lagi nanti.' using errcode = 'P0001';
  end if;
  if (select count(*) from private.tiket_pengajuan t where t.dibuat > now() - interval '1 hour') >= 60
  or (select count(*) from private.tiket_pengajuan t where t.dibuat > now() - interval '1 day') >= 120 then
    raise exception 'Formulir sedang ramai. Coba lagi nanti.' using errcode = 'P0001';
  end if;
  if (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o
       where o.bucket_id in ('cms', 'kontrak') and o.name like 'pengajuan/%') >= 500::bigint * 1024 * 1024 then
    raise exception 'Formulir belum bisa menerima pengajuan baru. Hubungi info@catalystsociety.id.' using errcode = 'P0001';
  end if;

  insert into private.tiket_pengajuan (jejak) values (v_jejak) returning id into v_id;
  return v_id;
end;
$$;

-- true kalau nama berkas memakai tiket yang masih berlaku dan belum dipakai
create or replace function private.tiket_berlaku(p_nama text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.tiket_pengajuan t
     where t.id::text = substring(p_nama from '^pengajuan/([0-9a-f-]{36})-')
       and not t.dipakai and t.dibuat > now() - interval '30 minutes');
$$;

drop policy if exists "cms: tamu unggah bertiket" on storage.objects;
create policy "cms: tamu unggah bertiket" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'cms'
    and name ~ '^pengajuan/[0-9a-f-]{36}-(logo|sampul)\.(png|jpg|webp)$'
    and private.tiket_berlaku(name));
drop policy if exists "kontrak: tamu unggah ttd bertiket" on storage.objects;
create policy "kontrak: tamu unggah ttd bertiket" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'kontrak'
    and name ~ '^pengajuan/[0-9a-f-]{36}-ttd\.png$'
    and private.tiket_berlaku(name));

-- ttd: jalur di bucket privat kontrak (baru) atau alamat publik (pengajuan lama, dipindah dari Admin CMS)
alter table public.cms_pengajuan drop constraint if exists cms_pengajuan_ttd_check;
alter table public.cms_pengajuan add constraint cms_pengajuan_ttd_check check (
  ttd ~ '^pengajuan/[0-9a-f-]{36}-ttd\.png$'
  or ttd ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/cms/pengajuan/[A-Za-z0-9._-]+\.png$');

-- kapan kuota email konfirmasi diklaim (email_masuk tetap mencatat email yang benar benar terkirim)
alter table public.cms_pengajuan add column if not exists email_klaim timestamptz;

-- Pengajuan bertiket: berkasnya harus benar benar terunggah, lalu tiketnya hangus.
create or replace function private.pakai_tiket(p_id uuid, p_logo text, p_sampul text, p_ttd text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_awal text := 'pengajuan/' || p_id::text;
begin
  update private.tiket_pengajuan t set dipakai = true
   where t.id = p_id and not t.dipakai and t.dibuat > now() - interval '30 minutes';
  if not found then
    return false;
  end if;
  if p_ttd <> v_awal || '-ttd.png'
     or p_logo !~ ('/object/public/cms/' || v_awal || '-logo\.(png|jpg|webp)$')
     or p_sampul !~ ('/object/public/cms/' || v_awal || '-sampul\.(png|jpg|webp)$')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'kontrak' and o.name = p_ttd)
     or not exists (select 1 from storage.objects o where o.bucket_id = 'cms' and o.name = substring(p_logo from 'pengajuan/.*$'))
     or (p_sampul is not null and not exists (select 1 from storage.objects o where o.bucket_id = 'cms' and o.name = substring(p_sampul from 'pengajuan/.*$'))) then
    raise exception 'Gambar pengajuan tidak lengkap. Muat ulang halaman lalu kirim lagi.' using errcode = 'P0001';
  end if;
  return true;
end;
$$;

create or replace function private.cms_pengajuan_masuk()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.dibuat := now();
  new.diubah := now();
  new.email_masuk := null;
  new.email_hasil := null;
  new.email_klaim := null;
  -- jalur lama tanpa tiket masih diterima sampai 0013; tanda tangan privat hanya lewat tiket
  if not private.pakai_tiket(new.id, new.logo, new.sampul, new.ttd) and new.ttd not like 'https://%' then
    raise exception 'Waktu pengisian habis. Muat ulang halaman lalu kirim lagi.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.cms_pengajuan where dibuat > now() - interval '1 hour') >= 40 then
    raise exception 'Terlalu banyak pengajuan dalam satu jam. Coba lagi nanti.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.cms_pengajuan
      where lower(pic_email) = lower(new.pic_email) and dibuat > now() - interval '1 day') >= 3 then
    raise exception 'Email ini sudah dipakai untuk 3 pengajuan hari ini. Coba lagi besok atau hubungi tim Catalyst.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Dipanggil Worker sebelum mengirim email konfirmasi. Baris hanya keluar sekali, dan hanya selama kuota ada.
create or replace function public.pengajuan_konfirmasi(p_id uuid)
returns table (nama text, pic_nama text, pic_email text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('catalyst:pengajuan_konfirmasi'));
  if (select count(*) from public.cms_pengajuan x where x.email_klaim > now() - interval '1 hour') >= 10
  or (select count(*) from public.cms_pengajuan x where x.email_klaim > now() - interval '1 day') >= 30 then
    return;
  end if;
  return query
    update public.cms_pengajuan p set email_klaim = now()
     where p.id = p_id and p.status = 'baru' and p.email_klaim is null and p.email_masuk is null
       and p.dibuat > now() - interval '30 minutes'
       and (select count(*) from public.cms_pengajuan x
             where lower(x.pic_email) = lower(p.pic_email) and x.email_klaim > now() - interval '1 day') < 2
    returning p.nama, p.pic_nama, p.pic_email;
end;
$$;

-- Hanya pengajuan yang kuotanya sudah diklaim yang bisa ditandai terkirim.
create or replace function public.pengajuan_konfirmasi_terkirim(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.cms_pengajuan
  set email_masuk = now()
  where id = p_id and status = 'baru' and email_klaim is not null and email_masuk is null and dibuat > now() - interval '30 minutes';
$$;

revoke all on function private.jejak_jaringan() from public;
revoke all on function private.tiket_berlaku(text) from public;
revoke all on function private.pakai_tiket(uuid, text, text, text) from public;
revoke all on function public.mulai_pengajuan() from public;
revoke all on function public.pengajuan_konfirmasi(uuid) from public;
revoke all on function public.pengajuan_konfirmasi_terkirim(uuid) from public;
-- dipakai policy storage di atas, dijalankan atas nama pengunggah
grant execute on function private.tiket_berlaku(text) to anon, authenticated;
grant execute on function public.mulai_pengajuan() to anon, authenticated;
grant execute on function public.pengajuan_konfirmasi(uuid) to anon, authenticated;
grant execute on function public.pengajuan_konfirmasi_terkirim(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
