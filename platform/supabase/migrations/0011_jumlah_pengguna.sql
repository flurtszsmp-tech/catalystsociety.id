-- ============================================================
-- 0011_jumlah_pengguna.sql: angka ke 5 di landing (jumlah pengguna Passport)
--
--   Setelan disimpan di cms_teks lewat Admin CMS (Konten Landing,
--   Kalimat dan angka pencapaian):
--     rd.n5_tampil  isi {"id":"ya"} = seluruh deretan angka tampil di landing;
--                   tidak ada = semua angka sembunyi
--     rd.n5         angka custom; tidak ada = jumlah akun dari database
--     rd.pengguna   label angka 5
--   public.jumlah_pengguna() hanya memberi jumlah akun (agregat, tanpa data
--   pribadi) bila deretan angka sedang tampil, atau bila yang bertanya admin.
--   Aman dijalankan ulang.
-- ============================================================
create or replace function public.jumlah_pengguna()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select public.is_staff())
      or exists (select 1 from public.cms_teks t where t.kunci = 'rd.n5_tampil' and t.isi ->> 'id' = 'ya')
    then (select count(*) from public.profiles)
  end;
$$;

revoke all on function public.jumlah_pengguna() from public;
grant execute on function public.jumlah_pengguna() to anon, authenticated;
