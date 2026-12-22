-- ============================================================
-- 0013: tutup jalur lama formulir Community Partner.
--
-- Jalankan sesudah situs yang memakai tiket (0012) dirilis dan cache halaman
-- lama habis (sekitar 10 menit). Sesudah ini unggahan dan pengajuan tanpa
-- tiket ditolak. Aman dijalankan ulang.
-- ============================================================
drop policy if exists "cms: tamu unggah pengajuan" on storage.objects;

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
  if not private.pakai_tiket(new.id, new.logo, new.sampul, new.ttd) then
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

notify pgrst, 'reload schema';
