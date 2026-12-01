-- ============================================================
-- 0006_cms.sql: isi landing catalystsociety.id yang diubah dari Admin CMS
--
--   1. cms_komunitas : daftar komunitas mitra (pengganti komunitas/daftar.js).
--                      Tamu hanya membaca yang tampil.
--   2. cms_teks      : teks landing per kunci bahasa, isi {id, en, zh}.
--                      Kunci yang tidak ada memakai teks bawaan web.
--   3. cms_riwayat   : siapa mengubah apa dan kapan, diisi trigger.
--   4. bucket cms    : logo yang diunggah dari admin (PNG, JPG, WebP, 1 MB).
--
-- Hanya public.is_staff() yang boleh menulis. Aman dijalankan ulang.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Tabel
-- ------------------------------------------------------------
create table if not exists public.cms_komunitas (
  slug        text primary key
              check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  nama        text not null check (length(btrim(nama)) between 1 and 80),
  kanal       text not null
              check (kanal in ('investments','ai_technology','business','builders','social_impact')),
  kategori    text check (kategori is null or length(kategori) <= 40),
  -- nama berkas lama di komunitas/logo/ atau alamat lengkap dari bucket cms
  logo        text not null check (
                logo ~ '^[A-Za-z0-9._-]+\.(webp|png|jpe?g|svg)$'
                or logo ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/cms/[A-Za-z0-9._/-]+$'),
  topik       text[] not null default '{}' check (cardinality(topik) <= 8),
  anggota     text[] not null default '{}'
              check (anggota <@ array['free','premium','selective']::text[]),
  -- tautan wajib https://, jadi javascript: dan data: ditolak database
  web         text check (web     is null or (length(web)     <= 300 and web     ~ '^https://[^[:space:]<>"''`]+$')),
  wa          text check (wa      is null or (length(wa)      <= 300 and wa      ~ '^https://[^[:space:]<>"''`]+$')),
  discord     text check (discord is null or (length(discord) <= 300 and discord ~ '^https://[^[:space:]<>"''`]+$')),
  ig          text check (ig      is null or (length(ig)      <= 300 and ig      ~ '^https://[^[:space:]<>"''`]+$')),
  tiktok      text check (tiktok  is null or (length(tiktok)  <= 300 and tiktok  ~ '^https://[^[:space:]<>"''`]+$')),
  deskripsi   jsonb not null default '{}'
              check (jsonb_typeof(deskripsi) = 'object' and length(deskripsi::text) <= 6000),
  tampil      boolean not null default true,
  urutan      integer not null default 0,
  diubah      timestamptz not null default now(),
  diubah_oleh uuid default auth.uid()
);

create table if not exists public.cms_teks (
  kunci       text primary key
              check (kunci ~ '^[a-z0-9]+([._][a-z0-9]+)*$' and length(kunci) <= 60),
  isi         jsonb not null default '{}'
              check (jsonb_typeof(isi) = 'object' and length(isi::text) <= 4000),
  diubah      timestamptz not null default now(),
  diubah_oleh uuid default auth.uid()
);

create table if not exists public.cms_riwayat (
  id       bigint generated always as identity primary key,
  tabel    text not null,
  kunci    text not null,
  aksi     text not null check (aksi in ('tambah','ubah','hapus')),
  oleh     uuid,
  waktu    timestamptz not null default now(),
  sebelum  jsonb,
  sesudah  jsonb
);
create index if not exists cms_riwayat_waktu on public.cms_riwayat (waktu desc);

-- ------------------------------------------------------------
-- 2. Hak akses
-- ------------------------------------------------------------
alter table public.cms_komunitas enable row level security;
alter table public.cms_teks      enable row level security;
alter table public.cms_riwayat   enable row level security;

revoke all on table public.cms_komunitas, public.cms_teks, public.cms_riwayat from anon, authenticated;
grant select on table public.cms_komunitas, public.cms_teks to anon, authenticated;
grant insert, update, delete on table public.cms_komunitas, public.cms_teks to authenticated;
grant select on table public.cms_riwayat to authenticated;

drop policy if exists "cms komunitas: baca" on public.cms_komunitas;
create policy "cms komunitas: baca" on public.cms_komunitas
  for select to anon, authenticated using (tampil or (select public.is_staff()));
drop policy if exists "cms komunitas: admin tambah" on public.cms_komunitas;
create policy "cms komunitas: admin tambah" on public.cms_komunitas
  for insert to authenticated with check ((select public.is_staff()));
drop policy if exists "cms komunitas: admin ubah" on public.cms_komunitas;
create policy "cms komunitas: admin ubah" on public.cms_komunitas
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
drop policy if exists "cms komunitas: admin hapus" on public.cms_komunitas;
create policy "cms komunitas: admin hapus" on public.cms_komunitas
  for delete to authenticated using ((select public.is_staff()));

drop policy if exists "cms teks: baca" on public.cms_teks;
create policy "cms teks: baca" on public.cms_teks
  for select to anon, authenticated using (true);
drop policy if exists "cms teks: admin tambah" on public.cms_teks;
create policy "cms teks: admin tambah" on public.cms_teks
  for insert to authenticated with check ((select public.is_staff()));
drop policy if exists "cms teks: admin ubah" on public.cms_teks;
create policy "cms teks: admin ubah" on public.cms_teks
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
drop policy if exists "cms teks: admin hapus" on public.cms_teks;
create policy "cms teks: admin hapus" on public.cms_teks
  for delete to authenticated using ((select public.is_staff()));

drop policy if exists "cms riwayat: admin baca" on public.cms_riwayat;
create policy "cms riwayat: admin baca" on public.cms_riwayat
  for select to authenticated using ((select public.is_staff()));

-- ------------------------------------------------------------
-- 3. Isi awal: 19 komunitas dari komunitas/daftar.js (30 Nov 2026)
--    Dipasang sebelum trigger riwayat supaya riwayat tidak penuh isi awal.
-- ------------------------------------------------------------
insert into public.cms_komunitas
  (slug, nama, kanal, kategori, logo, topik, anggota, web, wa, discord, ig, tiktok, deskripsi, urutan)
values
  ('blockplay', 'Blockplay', 'investments', 'Trading', 'blockplay.webp', array['Crypto','Trading','Community']::text[], array['free']::text[], 'https://blockplay.id', 'https://chat.whatsapp.com/Ftmc9hqbB3v8GIjmwv5P4V', null, 'https://www.instagram.com/blockplay.id', null, '{"id":"Blockplay adalah komunitas yang bergerak di ranah crypto, forex, dan trading. Keanggotaannya gratis, tanpa biaya untuk bergabung.","en":"Blockplay is a community built around crypto, forex, and trading. Membership is free, with no cost to join.","zh":"Blockplay 是一个围绕加密货币、外汇与交易的社区。会员免费，加入无需付费。"}'::jsonb, 10),
  ('isp', 'Investor Saham Pemula', 'investments', 'Investment', 'isp.webp', array['Saham','News','Community']::text[], array['free']::text[], 'https://investorsahampemula.com/', 'https://www.whatsapp.com/channel/0029Vb6RaXHGJP8RGpsOSQ36', null, null, null, '{"id":"Investor Saham Pemula (ISP) adalah komunitas seputar saham dan berita yang menyertainya. Keanggotaannya gratis.","en":"Investor Saham Pemula (ISP) is a community about stocks and the news that follows them. Membership is free.","zh":"Investor Saham Pemula（ISP）是一个关注股票及相关资讯的社区。会员免费。"}'::jsonb, 20),
  ('web3-enthusiast', 'Web3 Enthusiast', 'investments', 'Crypto', 'web3-entusiast.webp', array['Event Crypto','Saham','Community']::text[], array['free']::text[], null, 'https://chat.whatsapp.com/F5XMp6EtHnnLgp7skf2fQQ', null, 'https://www.instagram.com/theweb3enthusiast', null, '{"id":"Web3 Enthusiast adalah komunitas seputar crypto dan saham. Event crypto menjadi bagian dari kegiatannya. Keanggotaannya gratis.","en":"Web3 Enthusiast is a community around crypto and stocks. Crypto events are part of what it runs. Membership is free.","zh":"Web3 Enthusiast 是一个围绕加密货币与股票的社区，加密货币活动是其中的一部分。会员免费。"}'::jsonb, 30),
  ('kompaschain', 'Kompaschain', 'investments', 'Crypto', 'kompaschain.webp', array['Crypto','Trading','Community']::text[], array['free']::text[], 'https://lynk.id/kompaschain', 'https://chat.whatsapp.com/EgtMhGp5zMb9gfLERrOJDa', 'https://discord.gg/BqeSY2w5F', 'https://www.instagram.com/kompaschain.community', null, '{"id":"Kompaschain adalah komunitas crypto yang perhatiannya tertuju pada trading. Keanggotaannya gratis.","en":"Kompaschain is a crypto community whose attention sits on trading. Membership is free.","zh":"Kompaschain 是一个以交易为关注点的加密货币社区。会员免费。"}'::jsonb, 40),
  ('crypto-legal', 'Crypto Legal Community', 'investments', 'Crypto', 'crypto-legal.webp', array['Crypto','Hukum','News','Community']::text[], array['free']::text[], 'https://cryptolegalcommunity1.netlify.app', 'https://chat.whatsapp.com/BQOBBC4E5z72r7iv0vzYik', null, 'https://www.instagram.com/cryptolegalcommunity_', 'https://www.tiktok.com/@cryptolegalcommunity_', '{"id":"Crypto Legal Community adalah komunitas yang membahas crypto dari sisi hukum. Berita menjadi bagian dari perbincangannya. Keanggotaannya gratis.","en":"Crypto Legal Community is a community that looks at crypto from the legal side. News is part of the conversation. Membership is free.","zh":"Crypto Legal Community 是一个从法律角度讨论加密货币的社区，资讯也是其中的一部分。会员免费。"}'::jsonb, 50),
  ('tradix', 'Tradix Community', 'investments', 'Trading', 'tradix.webp', array['Crypto','Trading','Community']::text[], array['free']::text[], null, 'https://chat.whatsapp.com/CGpNtgEn2gi8q2oRtxJFFy', 'https://discord.gg/g3m9syTHA', 'https://www.instagram.com/tradixcommunity', 'https://www.tiktok.com/@tradixcommunityid', '{"id":"Tradix Community adalah komunitas yang berkutat di crypto dan trading. Keanggotaannya gratis.","en":"Tradix Community is a community centred on crypto and trading. Membership is free.","zh":"Tradix Community 是一个围绕加密货币与交易的社区。会员免费。"}'::jsonb, 60),
  ('aico', 'AI Community (AICO)', 'ai_technology', 'Artificial Intelligence', 'aico.webp', array['AI Generative','News','Event','Community']::text[], array['free']::text[], 'https://aicocommunity.myr.id/', null, 'https://discord.gg/aico', 'https://www.instagram.com/aicocommunity/', 'https://www.tiktok.com/@aicocommunity', '{"id":"AICO adalah komunitas yang berfokus pada AI generatif. Di dalamnya ada kabar terbaru seputar AI dan acara komunitas. Keanggotaan bersifat gratis.","en":"AICO is a community focused on generative AI. It covers AI news and holds community events. Membership is free.","zh":"AICO 是一个专注于生成式 AI 的社区。社区分享 AI 相关资讯，并举办活动。会员免费。"}'::jsonb, 70),
  ('bisa-ai', 'Bisa.AI', 'ai_technology', 'Artificial Intelligence', 'bisa.ai.webp', array['AI Academy','Bootcamp','Community']::text[], array['free']::text[], null, null, null, null, null, '{"id":"Bisa.AI adalah komunitas AI dengan format akademi dan bootcamp. Keanggotaan bersifat gratis.","en":"Bisa.AI is an AI community built around an academy and bootcamp format. Membership is free.","zh":"Bisa.AI 是一个以学院与训练营形式运作的 AI 社区。会员免费。"}'::jsonb, 80),
  ('indonesia-ai', 'Indonesia AI', 'ai_technology', 'Artificial Intelligence', 'indonesia-ai.webp', array['AI Generative','Prompting','Bootcamp','News']::text[], array['free']::text[], null, null, null, null, null, '{"id":"Indonesia AI adalah komunitas yang bergerak di AI generatif dan prompting. Kegiatannya mencakup bootcamp dan kabar terbaru seputar AI. Keanggotaan bersifat gratis.","en":"Indonesia AI is a community working on generative AI and prompting. It runs bootcamps and shares AI news. Membership is free.","zh":"Indonesia AI 是一个围绕生成式 AI 与提示词的社区。社区举办训练营，并分享 AI 相关资讯。会员免费。"}'::jsonb, 90),
  ('dicoding', 'Dicoding', 'ai_technology', 'Artificial Intelligence', 'dicoding.webp', array['AI Academy','Workshop','Bootcamp']::text[], array['free','premium']::text[], null, null, null, null, null, '{"id":"Dicoding menyediakan akademi AI, workshop, dan bootcamp. Keanggotaannya tersedia dalam dua jenis, gratis dan premium.","en":"Dicoding offers an AI academy, workshops, and bootcamps. Two membership types are available, free and premium.","zh":"Dicoding 提供 AI 学院、工作坊与训练营。会员分为免费和高级两种类型。"}'::jsonb, 100),
  ('bbka', 'Belajar Bareng Ko Andrew', 'business', 'Business', 'bbka.webp', array['Education','Sharing Session','Community']::text[], array['selective']::text[], null, null, null, null, null, '{"id":"BBKA adalah komunitas belajar yang berjalan lewat edukasi dan sesi berbagi. Keanggotaannya selektif.","en":"BBKA is a learning community that runs on education and sharing sessions. Membership is selective.","zh":"BBKA 是一个以教育和分享会为形式的学习社区。会员采取选择性加入。"}'::jsonb, 110),
  ('mekari', 'Mekari Community', 'business', 'Business', 'mekari.webp', array['Academy','Consultant','Event']::text[], array['premium']::text[], null, null, null, null, null, '{"id":"Mekari Community berjalan lewat tiga hal: academy, konsultan, dan event. Keanggotaannya premium, jadi aksesnya lewat membership berbayar.","en":"Mekari Community runs on three things: an academy, consultants, and events. It is a premium membership, so access comes through a paid membership.","zh":"Mekari Community 围绕 academy、顾问与活动展开。它采用 premium 会员制，通过付费会员获得访问权限。"}'::jsonb, 120),
  ('bisnis-muda', 'Bisnis Muda', 'business', 'Business', 'bisnis-muda.webp', array['Sharing Session','Meet Up','Community']::text[], array['free']::text[], null, null, null, null, null, '{"id":"Bisnis Muda menjalankan sesi berbagi dan meet up sebagai kegiatan utamanya. Keanggotaannya gratis.","en":"Bisnis Muda runs sharing sessions and meet ups as its main activities. Membership is free.","zh":"Bisnis Muda 以分享会和线下聚会为主要活动。会员免费。"}'::jsonb, 130),
  ('build-club', 'Build Club', 'builders', 'Programming', 'build-club.webp', array['Developer','Sharing Session','Meet Up','Event']::text[], array['free']::text[], null, null, null, null, null, '{"id":"Build Club adalah komunitas untuk developer. Kegiatannya berupa sharing session, meet up, dan event. Keanggotaannya gratis.","en":"Build Club is a community for developers. Its activities are sharing sessions, meet ups, and events. Membership is free.","zh":"Build Club 是一个面向开发者的社区。社区会举办分享会、聚会和活动。会员免费。"}'::jsonb, 140),
  ('python', 'Python Indonesia', 'builders', 'Programming', 'pyhton.webp', array['Developer','Python','Meet Up','Event']::text[], array['free']::text[], null, null, null, null, null, '{"id":"Python Indonesia adalah komunitas developer yang berfokus pada Python. Kegiatannya berupa sharing session Python, meet up, dan event. Keanggotaannya gratis.","en":"Python Indonesia is a developer community centred on Python. Its activities are Python sharing sessions, meet ups, and events. Membership is free.","zh":"Python Indonesia 是一个围绕 Python 的开发者社区。社区会举办 Python 分享会、聚会和活动。会员免费。"}'::jsonb, 150),
  ('gensmart', 'GenSmart', 'social_impact', 'Others', 'gensmart.webp', array['Event','Volunteer','Community']::text[], array['free','selective']::text[], null, null, null, null, null, '{"id":"GenSmart adalah komunitas yang bergerak lewat event dan kegiatan volunteer. Sebagian keanggotaannya gratis, sebagian lain melalui seleksi.","en":"GenSmart is a community built around events and volunteer work. Part of its membership is free, part of it is selective.","zh":"GenSmart 是一个围绕活动和志愿服务运作的社区。其会员资格一部分免费，一部分需要经过筛选。"}'::jsonb, 160),
  ('aiesec', 'AIESEC', 'social_impact', 'Others', 'aiesec.webp', array['Event','Program','Volunteer','Community']::text[], array['selective']::text[], null, null, null, null, null, '{"id":"AIESEC menjalankan kegiatannya lewat event, program, dan kerja volunteer. Keanggotaannya selektif, jadi ada proses seleksi sebelum seseorang bergabung.","en":"AIESEC runs through events, programs, and volunteer work. Membership is selective, so joining means going through a selection process.","zh":"AIESEC 以活动、项目和志愿服务展开。会员资格为筛选制，加入前需要经过选拔。"}'::jsonb, 170),
  ('yot', 'Young On Top', 'social_impact', 'Others', 'yot.webp', array['Education','Event','Program','Community']::text[], array['free']::text[], null, null, null, null, null, '{"id":"Young On Top (YOT) bergerak lewat edukasi, event, dan program. Keanggotaannya gratis, jadi tidak ada biaya untuk ikut. Mulai saja dari event atau program yang sedang dibuka.","en":"Young On Top (YOT) works through education, events, and programs. Membership is free, so there is no cost to take part. Start from whichever event or program is currently open.","zh":"Young On Top（YOT）以教育、活动和项目展开。会员免费，参与不需要费用。可以从当前开放的活动或项目开始。"}'::jsonb, 180),
  ('yli', 'Young Leaders Indonesia', 'social_impact', 'Others', 'yli.webp', array['Education','Event','Program','Community']::text[], array['free']::text[], null, null, null, null, null, '{"id":"Young Leaders Indonesia (YLI) menjalankan kegiatan edukasi, event, dan program. Keanggotaannya gratis dan terbuka untuk diikuti. Bentuk keterlibatannya mengikuti agenda yang sedang berjalan.","en":"Young Leaders Indonesia (YLI) runs education, events, and programs. Membership is free and open to join. How you take part follows whatever is currently running.","zh":"Young Leaders Indonesia（YLI）开展教育、活动和项目。会员免费且开放加入。参与方式取决于当前正在进行的安排。"}'::jsonb, 190)
on conflict (slug) do nothing;

-- ------------------------------------------------------------
-- 4. Cap waktu dan riwayat
-- ------------------------------------------------------------
create or replace function private.cms_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.diubah := now();
  new.diubah_oleh := auth.uid();
  return new;
end;
$$;

create or replace function private.cms_catat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_baris jsonb;
begin
  -- slug atau kunci dibaca lewat jsonb: kolom yang tidak ada di tabel ini tidak boleh disebut langsung
  v_baris := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.cms_riwayat (tabel, kunci, aksi, oleh, sebelum, sesudah)
  values (
    tg_table_name, coalesce(v_baris->>'slug', v_baris->>'kunci', '?'),
    case tg_op when 'INSERT' then 'tambah' when 'UPDATE' then 'ubah' else 'hapus' end,
    auth.uid(),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end);
  return null;
end;
$$;
revoke all on function private.cms_cap() from public;
revoke all on function private.cms_catat() from public;

drop trigger if exists cms_komunitas_cap on public.cms_komunitas;
create trigger cms_komunitas_cap before insert or update on public.cms_komunitas
  for each row execute function private.cms_cap();
drop trigger if exists cms_teks_cap on public.cms_teks;
create trigger cms_teks_cap before insert or update on public.cms_teks
  for each row execute function private.cms_cap();
drop trigger if exists cms_komunitas_catat on public.cms_komunitas;
create trigger cms_komunitas_catat after insert or update or delete on public.cms_komunitas
  for each row execute function private.cms_catat();
drop trigger if exists cms_teks_catat on public.cms_teks;
create trigger cms_teks_catat after insert or update or delete on public.cms_teks
  for each row execute function private.cms_catat();

-- ------------------------------------------------------------
-- 5. Storage: logo dari admin. Publik dibaca, hanya admin menulis. SVG ditolak.
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('cms', 'cms', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "cms: admin unggah" on storage.objects;
create policy "cms: admin unggah" on storage.objects
  for insert to authenticated with check (bucket_id = 'cms' and (select public.is_staff()));
drop policy if exists "cms: admin lihat" on storage.objects;
create policy "cms: admin lihat" on storage.objects
  for select to authenticated using (bucket_id = 'cms' and (select public.is_staff()));
drop policy if exists "cms: admin ubah" on storage.objects;
create policy "cms: admin ubah" on storage.objects
  for update to authenticated
  using (bucket_id = 'cms' and (select public.is_staff()))
  with check (bucket_id = 'cms' and (select public.is_staff()));
drop policy if exists "cms: admin hapus" on storage.objects;
create policy "cms: admin hapus" on storage.objects
  for delete to authenticated using (bucket_id = 'cms' and (select public.is_staff()));

notify pgrst, 'reload schema';
