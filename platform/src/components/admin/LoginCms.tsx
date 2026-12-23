'use client';

/* ===========================================================
   Halaman masuk Admin CMS (catalystsociety.id/logincms/).
   Hanya akun admin (public.is_staff) yang diteruskan ke /admincms/.
   Akun lain langsung dikeluarkan lagi dengan pesan yang jelas.
   =========================================================== */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { AuthError } from '@supabase/supabase-js';
import { terjemah } from '@/components/auth/AuthForm';
import { BrandMark, GoogleLogo } from '@/components/ui/Icon';
import { getRepo } from '@/lib/repo';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { ambilSandi, emailTerakhir, lupakanAkun, mulaiGoogle, simpanSandi, tandaiMasuk } from '@/lib/admin-sesi';

export function LoginCms() {
  const repo = useMemo(() => getRepo(), []);
  const emailRef = useRef<HTMLInputElement>(null);
  const sandiRef = useRef<HTMLInputElement>(null);
  const tombolRef = useRef<HTMLButtonElement>(null);
  const [terisi, setTerisi] = useState(false);
  const [sibuk, setSibuk] = useState<'form' | 'google' | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const demo = !getBrowserSupabase();

  // Setiap buka atau muat ulang selalu lewat sini. Akun admin terakhir di perangkat ini
  // diisikan otomatis (sandi dari pengelola sandi browser), jadi tinggal Enter.
  useEffect(() => {
    if (new URLSearchParams(location.search).get('keluar') === 'diam')
      setInfo('Kamu keluar otomatis karena 30 menit tidak ada aktivitas. Masuk lagi untuk melanjutkan.');
    if (demo) return;
    const ingat = emailTerakhir();
    if (ingat && emailRef.current && !emailRef.current.value) emailRef.current.value = ingat;
    void ambilSandi().then((c) => {
      if (!c || !emailRef.current || !sandiRef.current) return;
      emailRef.current.value = c.email;
      sandiRef.current.value = c.sandi;
      setTerisi(true);
      tombolRef.current?.focus();
    });
    if (ingat) setTerisi(true);
  }, [demo]);

  function akunLain() {
    lupakanAkun();
    if (emailRef.current) emailRef.current.value = '';
    if (sandiRef.current) sandiRef.current.value = '';
    setTerisi(false);
    setPesan(null);
    emailRef.current?.focus();
  }

  async function masuk(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const sb = getBrowserSupabase();
    if (!sb) {
      tandaiMasuk();
      location.href = '/admincms/';
      return;
    }
    // dibaca dari formulir, bukan state, supaya isian otomatis browser ikut terbaca
    const fd = new FormData(ev.currentTarget);
    const em = String(fd.get('email') ?? '').trim();
    const sandi = String(fd.get('password') ?? '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return setPesan('Masukkan alamat email yang valid.');
    if (!sandi) return setPesan('Masukkan kata sandi.');
    setSibuk('form');
    setPesan(null);
    try {
      const { error } = await sb.auth.signInWithPassword({ email: em, password: sandi });
      if (error) throw error;
      if (await repo.isStaff()) {
        tandaiMasuk(em);
        await simpanSandi(em, sandi);
        location.replace('/admincms/');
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
    const lama = await sb.auth.getSession().catch(() => null);
    mulaiGoogle(lama?.data.session?.user.last_sign_in_at);
    // Halaman masuk utama menyelesaikan login Google lalu kembali ke /admincms/ (login yang baru saja terjadi dianggap sah).
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/login.html?mode=masuk-link&next=/admincms/` } });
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
        <>
            {info && (
              <p className="acms-masuk-demo" role="status">
                {info}
              </p>
            )}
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
                    <input ref={emailRef} id="lc-email" name="email" type="email" autoComplete="username" inputMode="email" autoFocus />
                  </div>
                  <div className="acms-bidang">
                    <label htmlFor="lc-sandi">Kata sandi</label>
                    <input ref={sandiRef} id="lc-sandi" name="password" type="password" autoComplete="current-password" />
                  </div>
                </>
              )}
              <button ref={tombolRef} type="submit" className="acms-tombol utama acms-penuh" disabled={sibuk !== null}>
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
                  {terisi ? (
                    <button type="button" className="acms-tautan" onClick={akunLain}>
                      Pakai akun lain
                    </button>
                  ) : (
                    <a href="/login.html?mode=lupa">Lupa kata sandi?</a>
                  )}
                  <a href="/">Kembali ke website</a>
                </p>
              </>
            )}
        </>
      </div>
    </main>
  );
}
