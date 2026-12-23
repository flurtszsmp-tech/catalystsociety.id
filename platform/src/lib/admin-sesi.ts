'use client';

/* ===========================================================
   Kunci Admin CMS.

   Admin hanya terbuka sesaat setelah masuk di /logincms/. Muat ulang,
   tab baru, atau browser yang dibuka lagi selalu kembali ke halaman masuk.
   Caranya: halaman masuk menitipkan tiket sekali pakai (sessionStorage)
   yang langsung dihapus begitu admin terbuka.

   Sesi Supabase tidak diputus, jadi Passport di tab lain tidak ikut keluar.

   Supaya tidak mengetik ulang, kata sandi disimpan pengelola sandi browser
   (Credential Management API di Chrome, isi otomatis di browser lain),
   bukan oleh website. Website hanya mengingat email admin terakhir.
   =========================================================== */
const TIKET = 'acms-tiket';
const DIPAKAI = 'acms-masuk-dipakai';
const EMAIL = 'acms-email';
const LUPA = 'acms-lupa';
const GOOGLE = 'acms-google';
export const DIAM_MAKS = 30 * 60 * 1000;

function baca(jenis: 'session' | 'local', k: string): string | null {
  try {
    return (jenis === 'session' ? sessionStorage : localStorage).getItem(k);
  } catch {
    return null;
  }
}
function tulis(jenis: 'session' | 'local', k: string, v: string | null) {
  try {
    const s = jenis === 'session' ? sessionStorage : localStorage;
    if (v === null) s.removeItem(k);
    else s.setItem(k, v);
  } catch {}
}

/** Dipanggil hanya sesudah kata sandi benar dan akun terbukti admin. */
export function tandaiMasuk(email?: string) {
  tulis('session', TIKET, String(Date.now()));
  tulis('local', LUPA, null);
  if (email) tulis('local', EMAIL, email);
}

/** Tiket sekali pakai: dibaca lalu dihapus, jadi muat ulang berikutnya kembali ke halaman masuk.
    Hasilnya diingat selama halaman ini hidup (efek React bisa berjalan dua kali). */
let tiketTadi: boolean | null = null;
export function ambilTiket(): boolean {
  if (tiketTadi !== null) return tiketTadi;
  const t = Number(baca('session', TIKET));
  tulis('session', TIKET, null);
  return (tiketTadi = t > 0 && Date.now() - t < 60_000);
}

/** Dipanggil sebelum pindah ke Google. Login yang sudah ada dianggap terpakai, jadi membatalkan Google tidak membuka admin. */
export function mulaiGoogle(masukLama: string | null | undefined) {
  if (masukLama) tulis('local', DIPAKAI, masukLama);
  tulis('session', GOOGLE, String(Date.now()));
}

/** Masuk lewat Google atau halaman masuk utama: waktu masuk yang baru (2 menit) membuka admin sekali saja. */
export function pakaiMasukBaru(waktuMasuk: string | null | undefined): boolean {
  const t = Date.parse(waktuMasuk ?? '');
  const mulai = Number(baca('session', GOOGLE));
  tulis('session', GOOGLE, null);
  // Tombol Google ditekan di tab ini: jam laptop dibanding dirinya sendiri, jadi jam yang meleset tidak masalah.
  const baru = (mulai > 0 && Date.now() - mulai < 600_000) || Date.now() - t < 120_000;
  // selisih di bawah 1 detik = login yang sama (ketelitian waktu dari server berbeda antar permintaan)
  if (!t || !baru || Math.abs(Date.parse(baca('local', DIPAKAI) ?? '') - t) < 1000) return false;
  tulis('local', DIPAKAI, waktuMasuk!);
  return true;
}

export const emailTerakhir = () => baca('local', EMAIL);

type SandiCred = Credential & { password?: string };
type PembuatSandi = new (d: { id: string; password: string; name?: string }) => Credential;
const pembuat = () => (typeof window === 'undefined' ? undefined : (window as unknown as { PasswordCredential?: PembuatSandi }).PasswordCredential);

/** Simpan ke pengelola sandi browser (Chrome menawarkan "Simpan sandi?"). */
export async function simpanSandi(email: string, sandi: string) {
  const P = pembuat();
  if (!P || !navigator.credentials) return;
  try {
    await navigator.credentials.store(new P({ id: email, password: sandi, name: email }));
  } catch {}
}

/** Ambil sandi tersimpan tanpa jendela pilihan. null kalau belum ada atau browser tidak mendukung. */
export async function ambilSandi(): Promise<{ email: string; sandi: string } | null> {
  if (!pembuat() || !navigator.credentials || baca('local', LUPA)) return null;
  try {
    const c = (await navigator.credentials.get({ password: true, mediation: 'silent' } as CredentialRequestOptions)) as SandiCred | null;
    return c && c.type === 'password' && c.password ? { email: c.id, sandi: c.password } : null;
  } catch {
    return null;
  }
}

/** "Pakai akun lain": kotak masuk dikosongkan dan tidak diisi otomatis lagi sampai ada yang masuk berikutnya. */
export function lupakanAkun() {
  tulis('local', EMAIL, null);
  tulis('local', LUPA, '1');
}
