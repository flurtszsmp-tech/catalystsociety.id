-- ============================================================
-- 0009: email resmi ke PIC pengajuan Community Partner.
--
-- Email dikirim Worker catalyst-cs (POST /mitra, kunci Resend hanya di Worker):
--   konfirmasi  sesudah formulir /gabungmitra/ dikirim (tanpa login),
--   hasil       sesudah admin menyetujui (kontrak PDF bertanda tangan Catalyst
--               terlampir) atau menolak.
-- email_masuk dan email_hasil mencatat kapan email itu terkirim, supaya tidak
-- terkirim dua kali dan admin bisa melihat atau mengirim ulang.
--
-- Formulir publik tidak bisa membaca tabel ini, jadi Worker mengambil data
-- konfirmasi lewat dua fungsi di bawah. Keduanya hanya melayani pengajuan
-- yang masih baru, berumur paling lama 30 menit, dan belum diberi konfirmasi:
-- Worker tidak bisa dipakai mengirim email ke alamat di luar pengajuan sah.
-- Aman dijalankan ulang.
-- ============================================================
alter table public.cms_pengajuan
  add column if not exists email_masuk timestamptz,
  add column if not exists email_hasil timestamptz;

-- Waktu kirim ditentukan database, kolom email selalu kosong saat tamu mengirim,
-- dan banjir kiriman dibatasi: 40 pengajuan per jam untuk seluruh formulir,
-- 3 pengajuan per hari untuk satu email PIC (email konfirmasi tidak bisa dipakai menyepam).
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

-- Keputusan berubah (misalnya ditolak lalu disetujui): email hasil yang baru boleh dikirim lagi.
create or replace function private.cms_pengajuan_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- kecuali email_hasil ikut diisi di perubahan yang sama
  if new.status is distinct from old.status and new.email_hasil is not distinct from old.email_hasil then
    new.email_hasil := null;
  end if;
  return new;
end;
$$;
revoke all on function private.cms_pengajuan_status() from public;
drop trigger if exists cms_pengajuan_status on public.cms_pengajuan;
create trigger cms_pengajuan_status before update on public.cms_pengajuan
  for each row execute function private.cms_pengajuan_status();

create or replace function public.pengajuan_konfirmasi(p_id uuid)
returns table (nama text, pic_nama text, pic_email text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.nama, p.pic_nama, p.pic_email
  from public.cms_pengajuan p
  where p.id = p_id and p.status = 'baru' and p.email_masuk is null and p.dibuat > now() - interval '30 minutes';
$$;

create or replace function public.pengajuan_konfirmasi_terkirim(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.cms_pengajuan
  set email_masuk = now()
  where id = p_id and status = 'baru' and email_masuk is null and dibuat > now() - interval '30 minutes';
$$;

revoke all on function public.pengajuan_konfirmasi(uuid) from public;
revoke all on function public.pengajuan_konfirmasi_terkirim(uuid) from public;
grant execute on function public.pengajuan_konfirmasi(uuid) to anon, authenticated;
grant execute on function public.pengajuan_konfirmasi_terkirim(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
