-- ============================================================
-- 0008: pengajuan Community Partner dari formulir publik
--       (catalystsociety.id/gabung-mitra/).
--
-- Siapa pun boleh MENGIRIM pengajuan, tetapi tidak bisa membaca,
-- mengubah, atau menghapusnya. Hanya admin (public.is_staff) yang
-- melihat, menyetujui (jadi kartu di cms_komunitas), atau menolak.
-- Data PIC (nama, jabatan, email, WhatsApp) tidak pernah tampil publik.
--
-- Logo, foto backdrop, dan tanda tangan PIC diunggah tamu ke bucket cms, folder pengajuan/.
-- Tanda tangan Catalyst disimpan di bucket privat kontrak (hanya admin).
-- Aman dijalankan ulang.
-- ============================================================
create table if not exists public.cms_pengajuan (
  id           uuid primary key default gen_random_uuid(),
  dibuat       timestamptz not null default now(),
  status       text not null default 'baru' check (status in ('baru','disetujui','ditolak')),
  nama         text not null check (length(btrim(nama)) between 2 and 80),
  kanal        text not null
               check (kanal in ('investments','ai_technology','business','builders','social_impact')),
  kategori     text check (kategori is null or length(kategori) <= 40),
  topik        text[] not null default '{}' check (cardinality(topik) <= 8),
  anggota      text[] not null default '{}'
               check (anggota <@ array['free','premium','selective']::text[]),
  deskripsi    text check (deskripsi is null or length(deskripsi) <= 800),
  logo         text not null
               check (logo ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/cms/pengajuan/[A-Za-z0-9._-]+$'),
  sampul       text
               check (sampul is null or sampul ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/cms/pengajuan/[A-Za-z0-9._-]+$'),
  -- tanda tangan PIC (PNG) yang digambar di formulir; dipasang di kontrak halaman 3
  ttd          text not null
               check (ttd ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/cms/pengajuan/[A-Za-z0-9._-]+\.png$'),
  web          text check (web     is null or (length(web)     <= 300 and web     ~ '^https://[^[:space:]<>"''`]+$')),
  wa           text check (wa      is null or (length(wa)      <= 300 and wa      ~ '^https://[^[:space:]<>"''`]+$')),
  discord      text check (discord is null or (length(discord) <= 300 and discord ~ '^https://[^[:space:]<>"''`]+$')),
  ig           text check (ig      is null or (length(ig)      <= 300 and ig      ~ '^https://[^[:space:]<>"''`]+$')),
  tiktok       text check (tiktok  is null or (length(tiktok)  <= 300 and tiktok  ~ '^https://[^[:space:]<>"''`]+$')),
  pic_nama     text not null check (length(btrim(pic_nama)) between 2 and 80),
  pic_jabatan  text not null check (length(btrim(pic_jabatan)) between 2 and 60),
  pic_email    text not null check (length(pic_email) <= 120 and pic_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  pic_wa       text not null check (pic_wa ~ '^\+?[0-9][0-9 ()-]{7,19}$'),
  setuju       boolean not null check (setuju),
  slug         text check (slug is null or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  diubah       timestamptz not null default now(),
  diubah_oleh  uuid
);
create index if not exists cms_pengajuan_dibuat on public.cms_pengajuan (dibuat desc);

alter table public.cms_pengajuan enable row level security;
grant insert on table public.cms_pengajuan to anon, authenticated;
grant select, update, delete on table public.cms_pengajuan to authenticated;

-- tamu hanya bisa mengirim pengajuan baru yang bersih (tanpa status atau tautan ke kartu)
drop policy if exists "cms pengajuan: kirim" on public.cms_pengajuan;
create policy "cms pengajuan: kirim" on public.cms_pengajuan
  for insert to anon, authenticated
  with check (status = 'baru' and slug is null and diubah_oleh is null);
drop policy if exists "cms pengajuan: admin baca" on public.cms_pengajuan;
create policy "cms pengajuan: admin baca" on public.cms_pengajuan
  for select to authenticated using ((select public.is_staff()));
drop policy if exists "cms pengajuan: admin ubah" on public.cms_pengajuan;
create policy "cms pengajuan: admin ubah" on public.cms_pengajuan
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
drop policy if exists "cms pengajuan: admin hapus" on public.cms_pengajuan;
create policy "cms pengajuan: admin hapus" on public.cms_pengajuan
  for delete to authenticated using ((select public.is_staff()));

-- Waktu kirim ditentukan database, dan banjir kiriman dibatasi:
-- paling banyak 40 pengajuan per jam untuk seluruh formulir.
create or replace function private.cms_pengajuan_masuk()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.dibuat := now();
  new.diubah := now();
  if (select count(*) from public.cms_pengajuan where dibuat > now() - interval '1 hour') >= 40 then
    raise exception 'Terlalu banyak pengajuan dalam satu jam. Coba lagi nanti.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists cms_pengajuan_masuk on public.cms_pengajuan;
create trigger cms_pengajuan_masuk before insert on public.cms_pengajuan
  for each row execute function private.cms_pengajuan_masuk();

drop trigger if exists cms_pengajuan_cap on public.cms_pengajuan;
create trigger cms_pengajuan_cap before update on public.cms_pengajuan
  for each row execute function private.cms_cap();

-- Storage: tamu boleh mengunggah ke cms/pengajuan/ saja (bucket sudah membatasi 1 MB dan PNG/JPG/WebP).
drop policy if exists "cms: tamu unggah pengajuan" on storage.objects;
create policy "cms: tamu unggah pengajuan" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'cms' and name ~ '^pengajuan/[A-Za-z0-9._-]+$');

-- Tanda tangan Catalyst (Founder) untuk kontrak: bucket PRIVAT kontrak, hanya admin yang
-- membaca dan menggantinya. Dipasang di PDF hanya setelah pengajuan disetujui.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('kontrak', 'kontrak', false, 1048576, array['image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "kontrak: admin baca" on storage.objects;
create policy "kontrak: admin baca" on storage.objects
  for select to authenticated using (bucket_id = 'kontrak' and (select public.is_staff()));
drop policy if exists "kontrak: admin unggah" on storage.objects;
create policy "kontrak: admin unggah" on storage.objects
  for insert to authenticated with check (bucket_id = 'kontrak' and (select public.is_staff()));
drop policy if exists "kontrak: admin ubah" on storage.objects;
create policy "kontrak: admin ubah" on storage.objects
  for update to authenticated
  using (bucket_id = 'kontrak' and (select public.is_staff()))
  with check (bucket_id = 'kontrak' and (select public.is_staff()));
drop policy if exists "kontrak: admin hapus" on storage.objects;
create policy "kontrak: admin hapus" on storage.objects
  for delete to authenticated using (bucket_id = 'kontrak' and (select public.is_staff()));

notify pgrst, 'reload schema';
