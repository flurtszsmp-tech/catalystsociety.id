'use client';

/* ===========================================================
   Halaman masuk Admin CMS (catalystsociety.id/login-cms/).
   Hanya akun admin (public.is_staff) yang diteruskan ke /admin-cms/.
   Akun lain langsung dikeluarkan lagi dengan pesan yang jelas.
   =========================================================== */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AuthError } from '@supabase/supabase-js';
import { terjemah } from '@/components/auth/AuthForm';
import { BrandMark, GoogleLogo } from '@/components/ui/Icon';
import { getRepo } from '@/lib/repo';
import { getBrowserSupabase } from '@/lib/supabase/client';

export function LoginCms() {
  const repo = useMemo(() => getRepo(), []);
  const [cek, setCek] = useState(true);
  const [email, setEmail] = useState('');
  const [sandi, setSandi] = useState('');
  const [sibuk, setSibuk] = useState<'form' | 'google' | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const demo = !getBrowserSupabase();

  useEffect(() => {
    (async () => {
      const user = await repo.getSessionUser().catch(() => null);
      if (user && !demo && (await repo.isStaff().catch(() => false))) {
        location.replace('/admin-cms/');
        return;
      }
      setCek(false);
    })();
  }, [repo, demo]);

  async function masuk(ev: FormEvent) {
    ev.preventDefault();
    const sb = getBrowserSupabase();
    if (!sb) {
      location.href = '/admin-cms/';
      return;
    }
    const em = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return setPesan('Masukkan alamat email yang valid.');
    if (!sandi) return setPesan('Masukkan kata sandi.');
    setSibuk('form');
    setPesan(null);
    try {
      const { error } = await sb.auth.signInWithPassword({ email: em, password: sandi });
      if (error) throw error;
      if (await repo.isStaff()) {
        location.replace('/admin-cms/');
        return;
      }
      await sb.auth.signOut();
      setPesan('Akun ini bukan admin Catalyst. Admin CMS hanya untuk akun admin yang emailnya sudah terkonfirmasi.');
    } catch (e) {
      setPesan(e && typeof e === 'object' && 'code' in e ? terjemah(e as AuthError) : /fetch/i.test(String(e)) ? 'Tidak bisa terhubung ke server. Periksa internet lalu coba lagi.' : 'Gagal masuk. Coba lagi.');
    }
    setSibuk(null);
  }

  async function google() {
    const sb = getBrowserSupabase();
    if (!sb) return;
    setSibuk('google');
    setPesan(null);
    // Halaman masuk utama menyelesaikan login Google, lalu akun admin diarahkan ke /admin-cms/.
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/login.html?mode=masuk-link` } });
    if (error) {
      setPesan(terjemah(error));
      setSibuk(null);
    }
  }

  return (
    <main className="acms-masuk">
      <div className="acms-masuk-kartu">
        <a className="acms-masuk-merek" href="/">
          <BrandMark />
          <span>
            Admin Catalyst<small>catalystsociety.id</small>
          </span>
        </a>
        <h1>Masuk ke Admin CMS</h1>
        <p className="acms-masuk-sub">Kelola komunitas, teks website, dan data Passport.</p>
        {cek ? (
          <p className="acms-masuk-sub">Memeriksa sesi…</p>
        ) : (
          <>
            {demo && <p className="acms-masuk-demo">Mode demo: Supabase belum diatur, jadi data hanya tersimpan di browser ini.</p>}
            <form onSubmit={(e) => void masuk(e)} noValidate>
              {pesan && (
                <div className="ui-form-error" role="alert">
                  <span>{pesan}</span>
                </div>
              )}
              {!demo && (
                <>
                  <div className="acms-bidang">
                    <label htmlFor="lc-email">Email admin</label>
                    <input id="lc-email" type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
                  </div>
                  <div className="acms-bidang">
                    <label htmlFor="lc-sandi">Kata sandi</label>
                    <input id="lc-sandi" type="password" autoComplete="current-password" value={sandi} onChange={(e) => setSandi(e.target.value)} />
                  </div>
                </>
              )}
              <button type="submit" className="acms-tombol utama acms-penuh" disabled={sibuk !== null}>
                {sibuk === 'form' ? 'Memeriksa…' : demo ? 'Buka admin demo' : 'Masuk'}
              </button>
            </form>
            {!demo && (
              <>
                <div className="acms-atau">
                  <span>atau</span>
                </div>
                <button type="button" className="acms-tombol acms-penuh" onClick={() => void google()} disabled={sibuk !== null}>
                  <GoogleLogo />
                  {sibuk === 'google' ? 'Membuka Google…' : 'Masuk dengan Google'}
                </button>
                <p className="acms-masuk-kaki">
                  <a href="/login.html?mode=lupa">Lupa kata sandi?</a>
                  <a href="/">Kembali ke website</a>
                </p>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
