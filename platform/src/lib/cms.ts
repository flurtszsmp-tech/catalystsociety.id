'use client';

/* ===========================================================
   Data Admin CMS: isi landing catalystsociety.id.

   Tabel cms_komunitas, cms_teks, cms_riwayat, dan bucket cms dibuat
   migrasi supabase/migrations/0006_cms.sql. Landing membacanya lewat
   assets/cms.js. Hak tulis diputuskan database (public.is_staff).

   Tanpa Supabase (mode demo) data disimpan di localStorage browser ini,
   diawali isi komunitas/daftar.js.
   =========================================================== */
import { getBrowserSupabase } from '@/lib/supabase/client';

export const KANAL_CMS = [
  { key: 'investments', label: 'Investments' },
  { key: 'ai_technology', label: 'AI & Technology' },
  { key: 'business', label: 'Business' },
  { key: 'builders', label: 'Builder' },
  { key: 'social_impact', label: 'Social Impact' },
] as const;
export type KanalCms = (typeof KANAL_CMS)[number]['key'];
export const LABEL_KANAL: Record<string, string> = Object.fromEntries(KANAL_CMS.map((k) => [k.key, k.label]));

export const ANGGOTA_CMS = [
  { key: 'free', label: 'Gratis' },
  { key: 'premium', label: 'Premium' },
  { key: 'selective', label: 'Seleksi' },
] as const;

/** Urutan sama dengan tombol Gabung di landing: tautan pertama yang terisi dipakai. */
export const TAUTAN_CMS = [
  { key: 'wa', label: 'WhatsApp', ph: 'https://chat.whatsapp.com/...' },
  { key: 'discord', label: 'Discord', ph: 'https://discord.gg/...' },
  { key: 'web', label: 'Website', ph: 'https://' },
  { key: 'ig', label: 'Instagram', ph: 'https://instagram.com/...' },
  { key: 'tiktok', label: 'TikTok', ph: 'https://tiktok.com/@...' },
] as const;
export type TautanKey = (typeof TAUTAN_CMS)[number]['key'];

export type Bahasa = 'id' | 'en' | 'zh';
export const BAHASA: { key: Bahasa; label: string }[] = [
  { key: 'id', label: 'Indonesia' },
  { key: 'en', label: 'English' },
  { key: 'zh', label: '中文' },
];
export type Teks3 = Partial<Record<Bahasa, string>>;

export interface KomunitasCms {
  slug: string;
  nama: string;
  kanal: KanalCms;
  kategori: string | null;
  logo: string;
  /** Backdrop kartu. Kosong = bawaan (logo dikaburkan), terisi = foto unggahan. */
  sampul?: string | null;
  topik: string[];
  anggota: string[];
  web: string | null;
  wa: string | null;
  discord: string | null;
  ig: string | null;
  tiktok: string | null;
  deskripsi: Teks3;
  tampil: boolean;
  urutan: number;
  diubah?: string;
}

/** Pengajuan dari formulir publik /gabungmitra/ (tabel cms_pengajuan, migrasi 0008). */
export type StatusPengajuan = 'baru' | 'disetujui' | 'ditolak';
export interface PengajuanMitra {
  id: string;
  dibuat: string;
  status: StatusPengajuan;
  nama: string;
  kanal: KanalCms;
  kategori: string | null;
  topik: string[];
  anggota: string[];
  deskripsi: string | null;
  logo: string;
  sampul: string | null;
  /** tanda tangan PIC (PNG transparan): jalur di bucket privat kontrak, dibaca lewat ttdPic(). Pengajuan sebelum migrasi 0012 berupa alamat publik. */
  ttd: string;
  web: string | null;
  wa: string | null;
  discord: string | null;
  ig: string | null;
  tiktok: string | null;
  pic_nama: string;
  pic_jabatan: string;
  pic_email: string;
  pic_wa: string;
  /** slug kartu di cms_komunitas setelah disetujui */
  slug: string | null;
  /** waktu email konfirmasi dan email hasil (disetujui/ditolak) terkirim ke PIC (migrasi 0009) */
  email_masuk?: string | null;
  email_hasil?: string | null;
}
export type PengajuanBaru = Omit<PengajuanMitra, 'id' | 'dibuat' | 'status' | 'slug' | 'logo' | 'sampul' | 'ttd' | 'email_masuk' | 'email_hasil'>;
export type GambarPengajuan = { logo: Blob; sampul: Blob | null; ttd: Blob };

export interface RiwayatCms {
  id: number;
  tabel: string;
  kunci: string;
  aksi: 'tambah' | 'ubah' | 'hapus';
  waktu: string;
  sebelum: Record<string, unknown> | null;
  sesudah: Record<string, unknown> | null;
}

export const SLUG_CMS = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const LOGO_MAKS = 1024 * 1024;
export const LOGO_TIPE = ['image/png', 'image/jpeg', 'image/webp'];

export const jadiSlug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/** Logo lama berupa nama berkas di komunitas/logo/, logo unggahan berupa alamat lengkap (data URL di mode demo). */
export const logoSrc = (logo: string) => (/^(https:\/\/|data:image\/)/.test(logo) ? logo : `/komunitas/logo/${logo}`);
/** Backdrop: alamat lengkap (unggahan, atau data URL di mode demo) atau nama berkas di komunitas/sampul/. */
export const sampulSrc = (s: string) => (/^(https:\/\/|data:image\/)/.test(s) ? s : `/komunitas/sampul/${s}`);

/** Tautan tanpa https:// dilengkapi otomatis; http:// dinaikkan ke https://. */
/** Kolom akun di formulir mitra: cukup nama akun, seperti isian sosial di Passport. [awalan tautan, host yang berarti isian sudah tautan] */
const AKUN: Partial<Record<TautanKey, [string, RegExp]>> = {
  ig: ['https://www.instagram.com/', /instagram\.com/i],
  tiktok: ['https://www.tiktok.com/@', /tiktok\.com/i],
  discord: ['https://discord.gg/', /discord(app)?\.(gg|com)/i],
};

/** Tambah https:// ke alamat tanpa skema. Dengan key: nama akun saja ("@nama" atau "nama.id") jadi tautan profil; tautan lengkap tidak diubah. */
export function rapikanTautan(v: string | null, key?: TautanKey): string | null {
  const t = (v ?? '').trim();
  if (!t) return null;
  const akun = key && AKUN[key];
  if (akun && !t.includes('/') && !akun[1].test(t) && /^@?[A-Za-z0-9._-]{1,60}$/.test(t)) return akun[0] + t.replace(/^@/, '');
  if (/^https:\/\//i.test(t)) return t;
  if (/^http:\/\//i.test(t)) return `https://${t.slice(7)}`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(t)) return `https://${t}`;
  return t;
}
export const TAUTAN_SAH = /^https:\/\/[^\s"'<>`]+$/;

const keDataUrl = (b: Blob) =>
  new Promise<string>((ok, gagal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => gagal(new Error('Gagal membaca foto.'));
    r.readAsDataURL(b);
  });
const ekstensi = (b: Blob) => (b.type === 'image/png' ? 'png' : b.type === 'image/webp' ? 'webp' : 'jpg');

/** Foto backdrop dikecilkan di browser (lebar maksimal 1600 px, WebP atau JPEG) supaya foto HP pun lolos batas 1 MB. */
export async function kecilkanFoto(berkas: File, lebar = 1600): Promise<Blob> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(berkas, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Foto tidak bisa dibaca. Pilih foto PNG, JPG, atau WebP lain.');
  }
  const skala = Math.min(1, lebar / bmp.width);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * skala);
  c.height = Math.round(bmp.height * skala);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const jadi = (tipe: string, q: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, tipe, q));
  for (const q of [0.82, 0.7, 0.55]) {
    let b = await jadi('image/webp', q);
    // browser yang tidak bisa membuat WebP mengembalikan PNG; pakai JPEG saja
    if (!b || b.type !== 'image/webp') b = await jadi('image/jpeg', q);
    if (b && b.size <= LOGO_MAKS) return b;
  }
  throw new Error('Foto terlalu besar. Pilih foto lain.');
}

/** Muat skrip landing (kamus bahasa, daftar komunitas) sekali saja. */
const dimuat = new Map<string, Promise<void>>();
export function muatSkrip(src: string): Promise<void> {
  if (!dimuat.has(src)) {
    dimuat.set(
      src,
      new Promise((ok, gagal) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;
        s.onload = () => ok();
        s.onerror = () => {
          dimuat.delete(src);
          gagal(new Error(`Gagal memuat ${src}`));
        };
        document.head.appendChild(s);
      }),
    );
  }
  return dimuat.get(src)!;
}

type Kamus = Record<Bahasa, Record<string, string>>;
/** Teks bawaan landing (assets/i18n.js + i18n-plus.js), dipakai sebagai isi awal dan tombol kembalikan. */
export async function teksBawaan(): Promise<Kamus | null> {
  try {
    await muatSkrip('/assets/i18n.js');
    await muatSkrip('/assets/i18n-plus.js');
  } catch {
    return null;
  }
  return ((window as unknown as { CATALYST_I18N?: Kamus }).CATALYST_I18N ?? null) as Kamus | null;
}

/** HTML kamus bahasa menjadi teks yang bisa disunting: <em>x</em> jadi *x*, <br> jadi baris baru. */
export function htmlKeTeks(html: string): string {
  return html
    .replace(/<br\s*\/?>\s*/gi, '\n')
    .replace(/<\/?(em|i)>/gi, '*')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

// ------------------------------------------------------------
// galat yang bisa dibaca orang awam
// ------------------------------------------------------------
type PgError = { code?: string; message?: string; details?: string } | null;
function pesan(e: PgError | Error, bawaan: string): Error {
  const kode = (e as { code?: string })?.code ?? '';
  const isi = `${(e as { message?: string })?.message ?? ''} ${(e as { details?: string })?.details ?? ''}`;
  if (kode === 'P0001' && (e as { message?: string })?.message) return new Error((e as { message: string }).message);
  if (kode === '23505') return new Error('Slug sudah dipakai komunitas lain. Ganti slug.');
  if (kode === '23514' || /check constraint/i.test(isi)) {
    if (/_pic_email_check/.test(isi)) return new Error('Email PIC tidak sah.');
    if (/_pic_wa_check/.test(isi)) return new Error('Nomor WhatsApp PIC tidak sah.');
    if (/_(web|wa|discord|ig|tiktok)_check/.test(isi)) return new Error('Tautan tidak sah. Tautan wajib diawali https://');
    if (/_slug_check/.test(isi)) return new Error('Slug hanya boleh huruf kecil, angka, dan tanda hubung.');
    if (/_logo_check/.test(isi)) return new Error('Logo tidak sah. Unggah ulang logonya.');
    if (/_sampul_check/.test(isi)) return new Error('Backdrop tidak sah. Unggah ulang fotonya.');
    return new Error('Ada isian yang tidak sah. Periksa lagi.');
  }
  if (kode === '42501' || /row-level security|permission denied/i.test(isi)) return new Error('Akun ini tidak punya hak admin.');
  if (/sampul/.test(isi) && (kode === 'PGRST204' || kode === '42703' || /does not exist|schema cache/i.test(isi)))
    return new Error('Kolom backdrop belum dipasang di Supabase. Jalankan migrasi 0007_cms_sampul.sql di SQL Editor.');
  if (/cms_pengajuan/.test(isi) && (kode === 'PGRST205' || kode === '42P01' || /does not exist|schema cache/i.test(isi)))
    return new Error('Tabel pengajuan mitra belum dipasang di Supabase. Jalankan migrasi 0008_pengajuan_mitra.sql di SQL Editor.');
  if (kode === 'PGRST205' || kode === '42P01' || /does not exist|schema cache/i.test(isi))
    return new Error('Tabel CMS belum dipasang di Supabase. Jalankan migrasi 0006_cms.sql di SQL Editor.');
  if (/Failed to fetch|NetworkError|Load failed/i.test(isi)) return new Error('Tidak bisa terhubung ke database. Periksa internet lalu coba lagi.');
  return new Error(`${bawaan}${isi.trim() ? ` (${isi.trim()})` : ''}`);
}

export interface CmsRepo {
  komunitas(): Promise<KomunitasCms[]>;
  /** Tambah (baru) atau simpan ulang satu komunitas utuh. */
  simpanKomunitas(k: KomunitasCms, baru: boolean): Promise<void>;
  ubahKomunitas(slug: string, patch: Partial<Pick<KomunitasCms, 'tampil' | 'urutan'>>): Promise<void>;
  hapusKomunitas(slug: string): Promise<void>;
  teks(): Promise<Record<string, Teks3>>;
  /** isi null = kembali ke teks bawaan web. */
  simpanTeks(kunci: string, isi: Teks3 | null): Promise<void>;
  /** Jumlah akun Passport untuk angka 5 di landing (migrasi 0011). null = belum bisa dihitung. */
  jumlahPengguna(): Promise<number | null>;
  riwayat(batas: number): Promise<RiwayatCms[]>;
  /** folder logo (asli) atau sampul (foto backdrop yang sudah dikecilkan). */
  unggahLogo(berkas: Blob, slug: string, folder?: 'logo' | 'sampul'): Promise<string>;
  /** Formulir publik: siapa pun boleh mengirim, hanya admin yang bisa membaca. */
  /** Mengembalikan id pengajuan (dibuat di browser, karena tamu tidak bisa membaca balik) untuk email konfirmasi. */
  kirimPengajuan(p: PengajuanBaru, g: GambarPengajuan): Promise<string>;
  pengajuan(): Promise<PengajuanMitra[]>;
  ubahPengajuan(id: string, patch: { status: StatusPengajuan; slug?: string | null }): Promise<void>;
  hapusPengajuan(id: string): Promise<void>;
  /** Gambar tanda tangan PIC. Privat, hanya admin (migrasi 0012). */
  ttdPic(ttd: string): Promise<Blob>;
  /** Tanda tangan founder Catalyst untuk kontrak yang sudah disetujui. Privat, hanya admin. null = belum diatur. */
  ttdCatalyst(): Promise<Blob | null>;
  simpanTtdCatalyst(b: Blob): Promise<void>;
}

/** Bucket privat 'kontrak' (migrasi 0008): tidak punya alamat publik, hanya admin yang bisa membaca. */
const TTD_CATALYST = 'ttd-catalyst.png';

/** Galat untuk pengunjung formulir publik: tanpa istilah admin atau database. */
function galatTamu(e: Error): Error {
  return /admin|Supabase|migrasi/i.test(e.message) ? new Error('Formulir belum bisa menerima pengajuan. Coba lagi nanti atau hubungi tim Catalyst.') : e;
}

const KOLOM = 'slug,nama,kanal,kategori,logo,sampul,topik,anggota,web,wa,discord,ig,tiktok,deskripsi,tampil,urutan,diubah';

function barisSimpan(k: KomunitasCms) {
  const kosong = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);
  return {
    slug: k.slug,
    nama: k.nama.trim(),
    kanal: k.kanal,
    kategori: kosong(k.kategori),
    logo: k.logo,
    sampul: k.sampul || null,
    topik: k.topik.map((t) => t.trim()).filter(Boolean),
    anggota: k.anggota,
    web: kosong(k.web),
    wa: kosong(k.wa),
    discord: kosong(k.discord),
    ig: kosong(k.ig),
    tiktok: kosong(k.tiktok),
    deskripsi: Object.fromEntries(Object.entries(k.deskripsi).filter(([, v]) => v && v.trim()).map(([b, v]) => [b, v!.trim()])),
    tampil: k.tampil,
    urutan: k.urutan,
  };
}

class SupabaseCms implements CmsRepo {
  /** true selama migrasi 0007 (kolom sampul) belum dijalankan: admin tetap jalan, backdrop dianggap Bawaan. */
  private tanpaSampul = false;

  private get db() {
    const db = getBrowserSupabase();
    if (!db) throw new Error('Supabase belum diatur.');
    return db;
  }

  async komunitas() {
    const ambil = (kolom: string) => this.db.from('cms_komunitas').select(kolom).order('urutan').order('nama');
    let r = await ambil(KOLOM);
    if (r.error && /sampul/.test(r.error.message ?? '')) {
      this.tanpaSampul = true;
      r = await ambil(KOLOM.replace(',sampul', ''));
    }
    if (r.error) throw pesan(r.error, 'Gagal memuat komunitas.');
    return (r.data ?? []) as unknown as KomunitasCms[];
  }

  async simpanKomunitas(k: KomunitasCms, baru: boolean) {
    const { sampul, ...tanpa } = barisSimpan(k);
    if (this.tanpaSampul && sampul)
      throw new Error('Foto backdrop belum bisa disimpan karena kolom backdrop belum dipasang di Supabase (migrasi 0007_cms_sampul.sql). Pilih Bawaan dulu untuk menyimpan perubahan lain.');
    const baris = this.tanpaSampul ? tanpa : { ...tanpa, sampul };
    if (baru) {
      const { error } = await this.db.from('cms_komunitas').insert(baris);
      if (error) throw pesan(error, 'Gagal menambah komunitas.');
      return;
    }
    const { data, error } = await this.db.from('cms_komunitas').update(baris).eq('slug', k.slug).select('slug');
    if (error) throw pesan(error, 'Gagal menyimpan komunitas.');
    if (!data?.length) throw new Error('Tidak tersimpan. Komunitas ini sudah dihapus atau akun admin sudah keluar.');
  }

  async ubahKomunitas(slug: string, patch: Partial<Pick<KomunitasCms, 'tampil' | 'urutan'>>) {
    const { data, error } = await this.db.from('cms_komunitas').update(patch).eq('slug', slug).select('slug');
    if (error) throw pesan(error, 'Gagal menyimpan.');
    if (!data?.length) throw new Error('Tidak tersimpan. Muat ulang halaman lalu coba lagi.');
  }

  async hapusKomunitas(slug: string) {
    const { data, error } = await this.db.from('cms_komunitas').delete().eq('slug', slug).select('slug');
    if (error) throw pesan(error, 'Gagal menghapus komunitas.');
    if (!data?.length) throw new Error('Tidak terhapus. Muat ulang halaman lalu coba lagi.');
  }

  async teks() {
    const { data, error } = await this.db.from('cms_teks').select('kunci,isi');
    if (error) throw pesan(error, 'Gagal memuat teks.');
    return Object.fromEntries(((data ?? []) as { kunci: string; isi: Teks3 }[]).map((r) => [r.kunci, r.isi ?? {}]));
  }

  async simpanTeks(kunci: string, isi: Teks3 | null) {
    if (!isi) {
      const { error } = await this.db.from('cms_teks').delete().eq('kunci', kunci);
      if (error) throw pesan(error, 'Gagal mengembalikan teks.');
      return;
    }
    const { error } = await this.db.from('cms_teks').upsert({ kunci, isi }, { onConflict: 'kunci' });
    if (error) throw pesan(error, 'Gagal menyimpan teks.');
  }

  async jumlahPengguna() {
    const { data, error } = await this.db.rpc('jumlah_pengguna');
    return !error && typeof data === 'number' ? data : null;
  }

  async riwayat(batas: number) {
    const { data, error } = await this.db.from('cms_riwayat').select('id,tabel,kunci,aksi,waktu,sebelum,sesudah').order('id', { ascending: false }).limit(batas);
    if (error) throw pesan(error, 'Gagal memuat riwayat.');
    return (data ?? []) as RiwayatCms[];
  }

  async unggahLogo(berkas: Blob, slug: string, folder: 'logo' | 'sampul' = 'logo') {
    const jalur = `${folder}/${slug || 'komunitas'}-${Date.now().toString(36)}.${ekstensi(berkas)}`;
    const { error } = await this.db.storage.from('cms').upload(jalur, berkas, { contentType: berkas.type, cacheControl: '31536000', upsert: false });
    if (error) throw pesan(error as PgError, folder === 'sampul' ? 'Gagal mengunggah foto backdrop.' : 'Gagal mengunggah logo.');
    return this.db.storage.from('cms').getPublicUrl(jalur).data.publicUrl;
  }

  async kirimPengajuan(p: PengajuanBaru, g: GambarPengajuan) {
    // tiket sekali pakai (migrasi 0012): tanpa ini unggahan dan pengajuan ditolak, dan jumlahnya dibatasi per jaringan
    const { data: tiket, error: galatTiket } = await this.db.rpc('mulai_pengajuan');
    if (galatTiket || !tiket) throw galatTamu(pesan(galatTiket, 'Pengajuan gagal dimulai.'));
    const id = tiket as string;
    const unggah = async (bucket: 'cms' | 'kontrak', bagian: 'logo' | 'sampul' | 'ttd', b: Blob) => {
      const jalur = `pengajuan/${id}-${bagian}.${ekstensi(b)}`;
      const { error } = await this.db.storage.from(bucket).upload(jalur, b, { contentType: b.type, cacheControl: bucket === 'cms' ? '31536000' : '0', upsert: false });
      if (error) throw galatTamu(pesan(error as PgError, 'Gambar gagal diunggah.'));
      return jalur;
    };
    const publik = async (bagian: 'logo' | 'sampul', b: Blob) => this.db.storage.from('cms').getPublicUrl(await unggah('cms', bagian, b)).data.publicUrl;
    const baris = {
      ...p,
      id,
      logo: await publik('logo', g.logo),
      sampul: g.sampul ? await publik('sampul', g.sampul) : null,
      ttd: await unggah('kontrak', 'ttd', g.ttd),
      setuju: true,
    };
    // tanpa .select(): tamu memang tidak boleh membaca kembali isi tabel ini
    const { error } = await this.db.from('cms_pengajuan').insert(baris);
    if (error) throw galatTamu(pesan(error, 'Pengajuan gagal terkirim.'));
    return id;
  }

  async pengajuan() {
    const { data, error } = await this.db.from('cms_pengajuan').select('*').order('dibuat', { ascending: false });
    if (error) throw pesan(error, 'Gagal memuat pengajuan mitra.');
    return Promise.all(((data ?? []) as PengajuanMitra[]).map((p) => this.privatkanTtd(p)));
  }

  /**
   * Pengajuan lama menyimpan tanda tangan di bucket publik. Saat admin membuka daftar, berkasnya disalin ke
   * bucket privat, barisnya diarahkan ke sana, baru salinan publik dihapus. Gagal di tengah tidak menghilangkan apa pun.
   * ponytail: bisa dihapus setelah tidak ada lagi cms_pengajuan.ttd berawalan https.
   */
  private async privatkanTtd(p: PengajuanMitra): Promise<PengajuanMitra> {
    const lama = /\/object\/public\/cms\/(pengajuan\/.+)$/.exec(p.ttd)?.[1];
    if (!lama) return p;
    try {
      const baru = `pengajuan/${p.id}-ttd.png`;
      const { error } = await this.db.storage.from('kontrak').upload(baru, await this.ttdPic(p.ttd), { contentType: 'image/png', cacheControl: '0', upsert: true });
      if (error) return p;
      const { data } = await this.db.from('cms_pengajuan').update({ ttd: baru }).eq('id', p.id).select('id');
      if (!data?.length) return p;
      await this.db.storage.from('cms').remove([lama]);
      return { ...p, ttd: baru };
    } catch {
      return p;
    }
  }

  async ttdPic(ttd: string) {
    if (/^https:/.test(ttd)) {
      const r = await fetch(ttd).catch(() => null);
      if (!r?.ok) throw new Error('Tanda tangan PIC gagal dimuat. Coba lagi.');
      return r.blob();
    }
    const { data, error } = await this.db.storage.from('kontrak').download(ttd);
    if (error || !data) throw new Error('Tanda tangan PIC gagal dimuat. Coba lagi.');
    return data;
  }

  async ubahPengajuan(id: string, patch: { status: StatusPengajuan; slug?: string | null }) {
    const { data, error } = await this.db.from('cms_pengajuan').update(patch).eq('id', id).select('id');
    if (error) throw pesan(error, 'Gagal menyimpan pengajuan.');
    if (!data?.length) throw new Error('Tidak tersimpan. Muat ulang halaman lalu coba lagi.');
  }

  async hapusPengajuan(id: string) {
    const { data, error } = await this.db.from('cms_pengajuan').delete().eq('id', id).select('ttd');
    if (error) throw pesan(error, 'Gagal menghapus pengajuan.');
    if (!data?.length) throw new Error('Tidak terhapus. Muat ulang halaman lalu coba lagi.');
    // tanda tangan adalah data pribadi, jadi ikut dihapus bersama pengajuannya
    if (/^pengajuan\//.test(data[0].ttd)) await this.db.storage.from('kontrak').remove([data[0].ttd]);
  }

  async ttdCatalyst() {
    // cacheNonce: selalu ambil versi terbaru setelah tanda tangan diganti
    const { data, error } = await this.db.storage.from('kontrak').download(TTD_CATALYST, { cacheNonce: String(Date.now()) });
    if (!error) return data;
    if (/bucket/i.test(error.message)) throw new Error('Penyimpanan tanda tangan belum dipasang di Supabase (migrasi 0008_pengajuan_mitra.sql).');
    if (/not.?found/i.test(error.message)) return null;
    throw pesan(error as PgError, 'Gagal memuat tanda tangan Catalyst.');
  }

  async simpanTtdCatalyst(b: Blob) {
    const { error } = await this.db.storage.from('kontrak').upload(TTD_CATALYST, b, { contentType: 'image/png', cacheControl: '0', upsert: true });
    if (error) throw pesan(error as PgError, 'Gagal menyimpan tanda tangan Catalyst.');
  }
}

// ------------------------------------------------------------
// mode demo: localStorage
// ------------------------------------------------------------
const DEMO_KUNCI = 'catalyst-demo-cms';
interface DemoIsi {
  komunitas: KomunitasCms[];
  teks: Record<string, Teks3>;
  riwayat: RiwayatCms[];
  pengajuan?: PengajuanMitra[];
  ttdCatalyst?: string;
}

class DemoCms implements CmsRepo {
  private async isi(): Promise<DemoIsi> {
    try {
      const s = JSON.parse(localStorage.getItem(DEMO_KUNCI) || 'null') as DemoIsi | null;
      if (s) return s;
    } catch {}
    await muatSkrip('/komunitas/daftar.js').catch(() => {});
    const asal = ((window as unknown as { CATALYST_DAFTAR_KOMUNITAS?: Record<string, unknown>[] }).CATALYST_DAFTAR_KOMUNITAS ?? []) as Record<string, unknown>[];
    const komunitas = asal.map((k, i) => ({
      slug: String(k.slug),
      nama: String(k.nama),
      kanal: k.kanal as KanalCms,
      kategori: (k.kategori as string) ?? null,
      logo: String(k.logo),
      sampul: (k.sampul as string) ?? null,
      topik: (k.topik as string[]) ?? [],
      anggota: (k.anggota as string[]) ?? [],
      web: (k.web as string) ?? null,
      wa: (k.wa as string) ?? null,
      discord: (k.discord as string) ?? null,
      ig: (k.ig as string) ?? null,
      tiktok: (k.tiktok as string) ?? null,
      deskripsi: (k.deskripsi as Teks3) ?? {},
      tampil: true,
      urutan: (i + 1) * 10,
    }));
    const s = { komunitas, teks: {}, riwayat: [] };
    this.tulis(s);
    return s;
  }
  private tulis(s: DemoIsi) {
    localStorage.setItem(DEMO_KUNCI, JSON.stringify(s));
  }
  private catat(s: DemoIsi, tabel: string, kunci: string, aksi: RiwayatCms['aksi'], sebelum: unknown, sesudah: unknown) {
    s.riwayat.unshift({
      id: (s.riwayat[0]?.id ?? 0) + 1,
      tabel,
      kunci,
      aksi,
      waktu: new Date().toISOString(),
      sebelum: (sebelum ?? null) as Record<string, unknown> | null,
      sesudah: (sesudah ?? null) as Record<string, unknown> | null,
    });
    s.riwayat = s.riwayat.slice(0, 200);
  }
  private periksa(k: KomunitasCms) {
    if (!SLUG_CMS.test(k.slug)) throw new Error('Slug hanya boleh huruf kecil, angka, dan tanda hubung.');
    for (const t of TAUTAN_CMS) {
      const v = k[t.key];
      if (v && !/^https:\/\/[^\s"'<>`]+$/.test(v.trim())) throw new Error('Tautan tidak sah. Tautan wajib diawali https://');
    }
  }

  async komunitas() {
    return [...(await this.isi()).komunitas].sort((a, b) => a.urutan - b.urutan || a.nama.localeCompare(b.nama));
  }
  async simpanKomunitas(k: KomunitasCms, baru: boolean) {
    this.periksa(k);
    const s = await this.isi();
    const i = s.komunitas.findIndex((x) => x.slug === k.slug);
    const b = { ...barisSimpan(k), diubah: new Date().toISOString() } as KomunitasCms;
    if (baru) {
      if (i >= 0) throw new Error('Slug sudah dipakai komunitas lain. Ganti slug.');
      s.komunitas.push(b);
      this.catat(s, 'cms_komunitas', k.slug, 'tambah', null, b);
    } else {
      if (i < 0) throw new Error('Tidak tersimpan. Komunitas ini sudah dihapus.');
      this.catat(s, 'cms_komunitas', k.slug, 'ubah', s.komunitas[i], b);
      s.komunitas[i] = b;
    }
    this.tulis(s);
  }
  async ubahKomunitas(slug: string, patch: Partial<Pick<KomunitasCms, 'tampil' | 'urutan'>>) {
    const s = await this.isi();
    const k = s.komunitas.find((x) => x.slug === slug);
    if (!k) throw new Error('Tidak tersimpan. Muat ulang halaman lalu coba lagi.');
    const lama = { ...k };
    Object.assign(k, patch, { diubah: new Date().toISOString() });
    this.catat(s, 'cms_komunitas', slug, 'ubah', lama, k);
    this.tulis(s);
  }
  async hapusKomunitas(slug: string) {
    const s = await this.isi();
    const k = s.komunitas.find((x) => x.slug === slug);
    s.komunitas = s.komunitas.filter((x) => x.slug !== slug);
    this.catat(s, 'cms_komunitas', slug, 'hapus', k, null);
    this.tulis(s);
  }
  async teks() {
    return (await this.isi()).teks;
  }
  async simpanTeks(kunci: string, isi: Teks3 | null) {
    const s = await this.isi();
    const lama = s.teks[kunci] ?? null;
    if (isi) s.teks[kunci] = isi;
    else delete s.teks[kunci];
    this.catat(s, 'cms_teks', kunci, isi ? (lama ? 'ubah' : 'tambah') : 'hapus', lama && { kunci, isi: lama }, isi && { kunci, isi });
    this.tulis(s);
  }
  async jumlahPengguna() {
    return null;
  }
  async riwayat(batas: number) {
    return (await this.isi()).riwayat.slice(0, batas);
  }
  async unggahLogo(berkas: Blob, _slug: string, folder: 'logo' | 'sampul' = 'logo') {
    // Demo: logo memakai logo contoh; backdrop disimpan sebagai data URL di browser ini.
    if (folder === 'logo') return 'blockplay.webp';
    return keDataUrl(berkas);
  }
  async kirimPengajuan(p: PengajuanBaru, g: GambarPengajuan) {
    const s = await this.isi();
    const id = crypto.randomUUID?.() ?? `${Date.now().toString(16)}-demo`;
    const baru: PengajuanMitra = {
      ...p,
      id,
      dibuat: new Date().toISOString(),
      status: 'baru',
      slug: null,
      logo: await keDataUrl(g.logo),
      sampul: g.sampul ? await keDataUrl(g.sampul) : null,
      ttd: await keDataUrl(g.ttd),
    };
    s.pengajuan = [baru, ...(s.pengajuan ?? [])];
    try {
      this.tulis(s);
    } catch {
      throw new Error('Penyimpanan browser penuh (mode demo). Pakai foto yang lebih kecil.');
    }
    return id;
  }
  async pengajuan() {
    return [...((await this.isi()).pengajuan ?? [])].sort((a, b) => b.dibuat.localeCompare(a.dibuat));
  }
  async ubahPengajuan(id: string, patch: { status: StatusPengajuan; slug?: string | null }) {
    const s = await this.isi();
    const p = s.pengajuan?.find((x) => x.id === id);
    if (!p) throw new Error('Tidak tersimpan. Muat ulang halaman lalu coba lagi.');
    Object.assign(p, patch);
    this.tulis(s);
  }
  async hapusPengajuan(id: string) {
    const s = await this.isi();
    s.pengajuan = (s.pengajuan ?? []).filter((x) => x.id !== id);
    this.tulis(s);
  }
  async ttdPic(ttd: string) {
    return (await fetch(ttd)).blob();
  }
  async ttdCatalyst() {
    const t = (await this.isi()).ttdCatalyst;
    return t ? (await fetch(t)).blob() : null;
  }
  async simpanTtdCatalyst(b: Blob) {
    const s = await this.isi();
    s.ttdCatalyst = await keDataUrl(b);
    try {
      this.tulis(s);
    } catch {
      throw new Error('Penyimpanan browser penuh (mode demo).');
    }
  }
}

let cms: CmsRepo | null = null;
export function getCms(): CmsRepo {
  if (!cms) cms = getBrowserSupabase() ? new SupabaseCms() : new DemoCms();
  return cms;
}
