'use client';

/* Email resmi ke PIC pengajuan Community Partner, dikirim Worker catalyst-cs
   (POST /mitra). Kunci Resend tidak pernah ke browser.
   Konfirmasi: Worker sendiri memastikan lewat database (migrasi 0009) bahwa
   pengajuan itu baru masuk dan belum pernah diberi konfirmasi.
   Hasil: Worker hanya melayani admin (token dicek lewat RLS) dan membaca
   status serta alamat PIC dari database, bukan dari browser. */
import { getBrowserSupabase } from '@/lib/supabase/client';
import { SUPABASE_ANON_KEY } from '@/lib/env';
import type { PengajuanMitra } from '@/lib/cms';

const WORKER = 'https://catalyst-cs.catalystsociety.workers.dev/mitra';

async function panggil(isi: object, token = SUPABASE_ANON_KEY) {
  const r = await fetch(WORKER, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify(isi),
  }).catch(() => null);
  if (!r) throw new Error('Tidak bisa terhubung ke layanan email. Periksa internet lalu coba lagi.');
  const d = (await r.json().catch(() => ({}))) as { kirim?: boolean; waktu?: string; error?: string };
  if (!r.ok) throw new Error(d.error || 'Email gagal dikirim.');
  return d;
}

/** Email konfirmasi sesudah formulir dikirim. true kalau terkirim; galat ditelan karena pengajuan tetap sah. */
export async function kabariPengajuanMasuk(id: string): Promise<boolean> {
  if (!getBrowserSupabase()) return false; // mode demo
  try {
    return !!(await panggil({ jenis: 'masuk', id })).kirim;
  } catch {
    return false;
  }
}

const keBase64 = (b: Blob) =>
  new Promise<string>((ok, gagal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => gagal(new Error('Kontrak gagal dibaca.'));
    r.readAsDataURL(b);
  });

/**
 * Email hasil ke PIC: disetujui (kontrak bertanda tangan Catalyst terlampir, dibuat di browser admin)
 * atau ditolak. Mengembalikan waktu terkirim, null kalau sudah pernah terkirim, undefined di mode demo.
 */
export async function kirimHasilPengajuan(p: PengajuanMitra, ttdCatalyst: Blob | null): Promise<string | null | undefined> {
  const db = getBrowserSupabase();
  if (!db) return undefined;
  const token = (await db.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error('Sesi admin habis. Masuk lagi lalu kirim ulang.');
  let pdf: string | undefined;
  if (p.status === 'disetujui') {
    const { buatKontrak } = await import('@/lib/kontrak');
    pdf = await keBase64(await buatKontrak(p, ttdCatalyst));
  }
  const d = await panggil({ jenis: 'hasil', id: p.id, pdf }, token);
  return d.kirim ? (d.waktu ?? new Date().toISOString()) : null;
}
