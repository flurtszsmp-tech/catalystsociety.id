'use client';

/* Email sambutan untuk anggota baru. Dikirim Worker catalyst-cs (kunci Resend
   tidak pernah ke browser). Worker memeriksa sendiri token, umur akun, dan
   flag disambut; di sini cukup memanggil sekali lalu menandai akun supaya
   kunjungan berikutnya tidak memanggil lagi. Galat diabaikan: email sambutan
   bukan alasan Passport gagal dimuat. */
import { getBrowserSupabase } from '@/lib/supabase/client';
import { SUPABASE_ANON_KEY } from '@/lib/env';

const WORKER = 'https://catalyst-cs.catalystsociety.workers.dev/sambut';

export async function sambutSekali(bahasa: string): Promise<void> {
  const db = getBrowserSupabase();
  if (!db) return;
  try {
    const { data } = await db.auth.getSession();
    const s = data.session;
    if (!s || s.user.user_metadata?.disambut) return;
    const r = await fetch(WORKER, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}`, apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ bahasa }),
    });
    // 200 = terkirim atau memang tidak perlu (akun lama). Selain itu coba lagi di kunjungan berikutnya.
    if (r.ok) await db.auth.updateUser({ data: { disambut: true, bahasa: s.user.user_metadata?.bahasa ?? bahasa } });
  } catch {
    /* coba lagi di kunjungan berikutnya */
  }
}
