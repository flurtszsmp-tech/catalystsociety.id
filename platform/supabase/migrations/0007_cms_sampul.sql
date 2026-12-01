-- ============================================================
-- 0007: backdrop (sampul) kartu komunitas dari Admin CMS.
--
-- sampul kosong = bawaan: logo komunitas dikaburkan di atas kartu.
-- sampul terisi = foto unggahan admin (bucket cms, folder sampul/)
-- atau nama berkas lama di komunitas/sampul/.
-- Hanya menambah kolom; data lama tidak diubah. Aman dijalankan ulang.
-- ============================================================
alter table public.cms_komunitas add column if not exists sampul text;

alter table public.cms_komunitas drop constraint if exists cms_komunitas_sampul_check;
alter table public.cms_komunitas add constraint cms_komunitas_sampul_check check (
  sampul is null
  or sampul ~ '^[A-Za-z0-9._-]+\.(webp|png|jpe?g)$'
  or sampul ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/cms/[A-Za-z0-9._/-]+$');

notify pgrst, 'reload schema';
