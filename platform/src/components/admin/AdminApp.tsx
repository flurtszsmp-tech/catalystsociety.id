'use client';

/* ===========================================================
   Dashboard admin Catalyst.

   Admin CMS (catalystsociety.id/admincms/): isi website (komunitas, teks
   landing) dan data Passport dalam satu aplikasi.
   Hanya untuk akun info@catalystsociety.id. Halaman ini sekadar tampilan:
   setiap baris yang terbaca dan setiap pemeriksaan diputuskan database
   (public.is_staff, RLS, dan fungsi admin_* / staff_review_claim), jadi
   membuka alamat ini tanpa hak tidak memberi data apa pun.
   =========================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Dialog';
import { FormError, TextArea } from '@/components/ui/form';
import { BrandMark, Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { PersonAvatar } from '@/components/passport/sections/common';
import { Collaborations } from './Collaborations';
import { CHANNELS, findCommunity } from '@/lib/data/communities';
import { getRepo } from '@/lib/repo';
import { CLAIM_INFO, STAGE_RULES } from '@/lib/repo/journey-rules';
import {
  STAGES,
  type AdminAccount,
  type AdminActivity,
  type AdminUserDetail,
  type Collaboration,
  type Feedback,
  type FeedbackStatus,
  type Profile,
  type ReviewQueue,
  type Stage,
} from '@/lib/types';
import { safeHref } from '@/lib/url';
import { getCms, teksBawaan, type KomunitasCms, type PengajuanMitra, type RiwayatCms, type Teks3 } from '@/lib/cms';
import { DIAM_MAKS, ambilTiket, pakaiMasukBaru } from '@/lib/admin-sesi';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { Gagal, KomunitasCmsView, KontenView, Muat, RiwayatList, TampilanLanding, type Kamus } from './Cms';
import { MitraView } from './Mitra';
import { AdminLeaderboard } from './Leaderboard';

type Tab = 'beranda' | 'komunitas' | 'mitra' | 'konten' | 'pengguna' | 'statistik' | 'leaderboard' | 'aktivitas' | 'verifikasi' | 'kolaborasi' | 'masukan' | 'lainnya';
const SEMUA_TAB: Tab[] = ['beranda', 'komunitas', 'mitra', 'konten', 'pengguna', 'statistik', 'leaderboard', 'aktivitas', 'verifikasi', 'kolaborasi', 'masukan', 'lainnya'];
const JUDUL: Record<Tab, string> = {
  beranda: 'Beranda',
  komunitas: 'Komunitas',
  mitra: 'Pengajuan Mitra',
  konten: 'Konten Landing',
  pengguna: 'Pengguna',
  statistik: 'Statistik',
  leaderboard: 'Leaderboard',
  aktivitas: 'Aktivitas',
  verifikasi: 'Verifikasi Journey',
  kolaborasi: 'Kolaborasi',
  masukan: 'Masukan',
  lainnya: 'Lainnya',
};
const dariHash = (): Tab => {
  const h = typeof location === 'undefined' ? '' : location.hash.slice(1);
  return (SEMUA_TAB as string[]).includes(h) ? (h as Tab) : 'beranda';
};

interface Data {
  accounts: AdminAccount[];
  profiles: Profile[];
  activity: AdminActivity[];
  queue: ReviewQueue;
  feedback: Feedback[];
  collabs: Collaboration[];
}

const CHANNEL_LABEL = new Map<string, string>(CHANNELS.map((c) => [c.key, c.label.id]));
const angka = (n: number) => new Intl.NumberFormat('id-ID').format(n || 0);
const rp = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);
const tgl = (s: string | null | undefined) =>
  s ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(s)) : '—';
const waktu = (s: string | null | undefined) =>
  s ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(s)) : '—';
const hariLalu = (n: number) => Date.now() - n * 86400000;

const KIND_ICON: Record<string, string> = {
  daftar: 'user-plus',
  journey: 'journey',
  poin: 'bolt',
  proyek: 'cube',
  sertifikat: 'award',
  komunitas: 'users',
  koneksi: 'network',
  pengajuan: 'shield-check',
  feedback: 'chat',
};
const KIND_LABEL: Record<string, string> = {
  daftar: 'Pendaftaran',
  journey: 'Journey',
  poin: 'Poin',
  proyek: 'Proyek',
  sertifikat: 'Sertifikat',
  komunitas: 'Komunitas',
  koneksi: 'Koneksi',
  pengajuan: 'Pengajuan',
  feedback: 'Masukan',
};

export function AdminApp() {
  const toast = useToast();
  const repo = useMemo(() => getRepo(), []);
  const cms = useMemo(() => getCms(), []);
  const [akses, setAkses] = useState<'muat' | 'tamu' | 'bukan' | 'ok'>('muat');
  const [email, setEmail] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [tab, setTabState] = useState<Tab>('beranda');
  const [detail, setDetail] = useState<string | null>(null);
  // isi website
  const [kom, setKom] = useState<KomunitasCms[] | null>(null);
  const [teks, setTeks] = useState<Record<string, Teks3> | null>(null);
  const [riwayat, setRiwayat] = useState<RiwayatCms[] | null>(null);
  const [kamus, setKamus] = useState<Kamus>(null);
  const [cmsGalat, setCmsGalat] = useState<string | null>(null);
  const [aju, setAju] = useState<PengajuanMitra[] | null>(null);
  const [ajuGalat, setAjuGalat] = useState<string | null>(null);
  const [tambahKom, setTambahKom] = useState(false);
  const [bukaKonten, setBukaKonten] = useState<string | null>(null);

  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    if (location.hash.slice(1) !== t) history.pushState(null, '', `#${t}`);
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    setTabState(dariHash());
    const ikut = () => setTabState(dariHash());
    addEventListener('popstate', ikut);
    return () => removeEventListener('popstate', ikut);
  }, []);

  const muat = useCallback(async () => {
    setGalat(null);
    try {
      const [accounts, profiles, activity, queue, feedback, collabs] = await Promise.all([
        repo.adminAccounts(),
        repo.adminProfiles(),
        repo.adminActivity(500),
        repo.getReviewQueue(),
        repo.adminFeedback(),
        repo.adminCollaborations(),
      ]);
      setData({ accounts, profiles, activity, queue, feedback, collabs });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal memuat data admin.');
    }
  }, [repo]);

  const segarRiwayat = useCallback(() => {
    cms.riwayat(10).then(setRiwayat, () => {});
  }, [cms]);

  // terpisah dari muatCms: kalau tabel pengajuan (migrasi 0008) belum ada, menu lain tetap jalan
  const muatAju = useCallback(async () => {
    setAjuGalat(null);
    try {
      setAju(await cms.pengajuan());
    } catch (e) {
      setAjuGalat(e instanceof Error ? e.message : 'Gagal memuat pengajuan mitra.');
    }
  }, [cms]);

  const muatCms = useCallback(async () => {
    setCmsGalat(null);
    try {
      const [k, t, r] = await Promise.all([cms.komunitas(), cms.teks(), cms.riwayat(10)]);
      setKom(k);
      setTeks(t);
      setRiwayat(r);
    } catch (e) {
      setCmsGalat(e instanceof Error ? e.message : 'Gagal memuat isi website.');
    }
  }, [cms]);

  useEffect(() => {
    (async () => {
      // Admin hanya terbuka tepat sesudah masuk. Muat ulang, tab baru, atau browser
      // yang dibuka lagi kembali ke /logincms/ (kotak masuk terisi otomatis di perangkat ini).
      let boleh = ambilTiket();
      if (!boleh) {
        // masuk lewat Google atau halaman masuk utama: waktu masuk yang baru membuka admin sekali
        const r = await getBrowserSupabase()?.auth.getUser().catch(() => null);
        boleh = pakaiMasukBaru(r?.data.user?.last_sign_in_at);
      }
      if (!boleh) {
        setAkses('tamu');
        location.replace('/logincms/');
        return;
      }
      const user = await repo.getSessionUser().catch(() => null);
      if (!user) {
        setAkses('tamu');
        location.replace('/logincms/');
        return;
      }
      setEmail(user.email);
      const staff = await repo.isStaff().catch(() => false);
      setAkses(staff ? 'ok' : 'bukan');
      if (staff) {
        void muat();
        void muatCms();
        void muatAju();
        void teksBawaan().then(setKamus);
      }
    })();
  }, [repo, muat, muatCms, muatAju]);

  // keluar otomatis kalau 30 menit tidak ada aktivitas di tab ini (laptop tidur juga terhitung)
  useEffect(() => {
    if (akses !== 'ok') return;
    let terakhir = Date.now();
    const aktif = () => {
      terakhir = Date.now();
    };
    let pergi = false;
    const periksa = () => {
      if (pergi || Date.now() - terakhir < DIAM_MAKS) return;
      pergi = true; // cukup sekali; panggilan kedua membatalkan perpindahan yang pertama
      location.replace('/logincms/?keluar=diam');
    };
    const saatTampil = () => {
      if (document.visibilityState === 'visible') periksa();
    };
    const jenis = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'];
    jenis.forEach((e) => addEventListener(e, aktif, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', saatTampil);
    const jam = setInterval(periksa, 30000);
    return () => {
      jenis.forEach((e) => removeEventListener(e, aktif, { capture: true }));
      document.removeEventListener('visibilitychange', saatTampil);
      clearInterval(jam);
    };
  }, [akses]);

  const byId = useMemo(() => new Map((data?.profiles ?? []).map((p) => [p.id, p])), [data]);
  const akun = useMemo(() => new Map((data?.accounts ?? []).map((a) => [a.id, a])), [data]);

  async function keluar() {
    await repo.signOut().catch(() => {});
    location.href = '/logincms/';
  }

  if (akses !== 'ok') {
    return (
      <div className="adm-gate">
        <BrandMark className="adm-gate-mark" />
        {akses === 'muat' || akses === 'tamu' ? (
          <p>Memeriksa akses…</p>
        ) : (
          <>
            <h1>Khusus admin Catalyst</h1>
            <p>
              Admin CMS hanya untuk akun admin Catalyst dengan email yang sudah terkonfirmasi.
              {email ? ` Anda masuk sebagai ${email}.` : ''}
            </p>
            <div className="adm-gate-act">
              <button type="button" className="ui-btn ui-btn-primary" onClick={() => void keluar()}>
                Masuk dengan akun lain
              </button>
              <a className="ui-btn ui-btn-ghost" href="/passport/">
                Buka Passport
              </a>
            </div>
          </>
        )}
      </div>
    );
  }

  const menunggu = data?.queue.claims.length ?? 0;
  const masukanBaru = data?.feedback.filter((f) => f.status === 'baru').length ?? 0;
  const kolaborasiBaru = data?.collabs.filter((c) => c.status === 'baru').length ?? 0;
  const ajuBaru = aju?.filter((p) => p.status === 'baru').length ?? 0;
  const ubahKom = (fn: (d: KomunitasCms[]) => KomunitasCms[]) => {
    setKom((d) => fn(d ?? []));
    setTimeout(segarRiwayat, 1500);
  };
  const mulaiTambah = () => {
    setTab('komunitas');
    setTambahKom(true);
  };
  const ubahKonten = (id: string) => {
    setTab('konten');
    setBukaKonten(id);
  };
  const teksTersimpan = (ubah: Record<string, Teks3 | null>) => {
    setTeks((t) => {
      const n = { ...(t ?? {}) };
      for (const [k, v] of Object.entries(ubah)) {
        if (v) n[k] = v;
        else delete n[k];
      }
      return n;
    });
    setTimeout(segarRiwayat, 800);
  };
  // yang menunggu keputusan admin, urut dari yang paling dulu dibuka lewat lonceng
  const perlu: [Tab, number][] = [
    ['mitra', ajuBaru],
    ['verifikasi', menunggu],
    ['kolaborasi', kolaborasiBaru],
    ['masukan', masukanBaru],
  ];
  const jmlPerlu = perlu.reduce((n, [, x]) => n + x, 0);

  type Item = { key: Tab; label: string; icon: string; n?: number };
  const WEB: Item[] = [
    { key: 'komunitas', label: 'Komunitas', icon: 'users', n: kom?.length },
    { key: 'mitra', label: 'Pengajuan Mitra', icon: 'user-plus', n: ajuBaru || undefined },
    { key: 'konten', label: 'Konten Landing', icon: 'globe' },
  ];
  const PLATFORM: Item[] = [
    { key: 'pengguna', label: 'Pengguna', icon: 'user', n: data?.profiles.length },
    { key: 'statistik', label: 'Statistik', icon: 'chart' },
    { key: 'leaderboard', label: 'Leaderboard', icon: 'bolt' },
    { key: 'aktivitas', label: 'Aktivitas', icon: 'journey' },
    { key: 'verifikasi', label: 'Verifikasi Journey', icon: 'shield', n: menunggu || undefined },
    { key: 'kolaborasi', label: 'Kolaborasi', icon: 'briefcase', n: kolaborasiBaru || undefined },
    { key: 'masukan', label: 'Masukan', icon: 'chat', n: masukanBaru || undefined },
  ];
  const HP: Item[] = [
    { key: 'beranda', label: 'Beranda', icon: 'home' },
    { key: 'komunitas', label: 'Komunitas', icon: 'users' },
    { key: 'konten', label: 'Konten', icon: 'globe' },
    { key: 'pengguna', label: 'Pengguna', icon: 'user' },
    { key: 'lainnya', label: 'Lainnya', icon: 'menu', n: jmlPerlu || undefined },
  ];
  const hpAktif = HP.some((h) => h.key === tab) ? tab : 'lainnya';
  const tombolMenu = (t: Item) => (
    <button key={t.key} type="button" className={`acms-menu${tab === t.key ? ' on' : ''}`} aria-current={tab === t.key ? 'page' : undefined} onClick={() => setTab(t.key)}>
      <span className="acms-menu-ik">
        <Icon name={t.icon} />
        {perlu.some(([k, n]) => k === t.key && n > 0) && <i />}
      </span>
      <span className="acms-menu-isi">{t.label}</span>
      {t.n !== undefined && <span className="acms-n">{angka(t.n)}</span>}
    </button>
  );

  const butuhPlatform = !['beranda', 'komunitas', 'mitra', 'konten', 'lainnya'].includes(tab);
  const jml =
    tab === 'komunitas' && kom
      ? `${kom.filter((k) => k.tampil).length} tampil dari ${kom.length}`
      : tab === 'mitra' && aju
        ? `${ajuBaru} baru dari ${aju.length}`
        : tab === 'pengguna' && data
          ? `${angka(data.profiles.length)}`
          : null;

  return (
    <div className="acms">
      <header className="acms-atas">
        <a className="acms-merek" href="/" target="_blank" rel="noopener noreferrer" title="Buka website">
          <BrandMark />
          <span>
            Admin CMS<small>Catalyst Society</small>
          </span>
        </a>
        <div className="acms-atas-kanan">
          <a className="acms-bulat" href={tab === 'komunitas' ? '/#community' : '/'} target="_blank" rel="noopener noreferrer" aria-label="Lihat website" title="Lihat website">
            <Icon name="globe" />
          </a>
          <button
            type="button"
            className="acms-bulat"
            aria-label={jmlPerlu ? `${jmlPerlu} menunggu dicek` : 'Tidak ada yang menunggu'}
            title={jmlPerlu ? `${jmlPerlu} menunggu dicek` : 'Tidak ada yang menunggu'}
            onClick={() => setTab(perlu.find(([, n]) => n > 0)?.[0] ?? 'beranda')}
          >
            <Icon name="bell" />
            {jmlPerlu > 0 && <i />}
          </button>
          <span className="acms-av" title={email ?? undefined} aria-hidden>
            {(email ?? 'A').slice(0, 1).toUpperCase()}
          </span>
        </div>
      </header>

      <aside className="acms-samping">
        <nav className="acms-rel" aria-label="Menu admin">
          {tombolMenu({ key: 'beranda', label: 'Beranda', icon: 'home' })}
          <hr />
          {WEB.map(tombolMenu)}
          <hr />
          {PLATFORM.map(tombolMenu)}
          <button type="button" className="acms-menu acms-menu-keluar" onClick={() => void keluar()}>
            <span className="acms-menu-ik">
              <Icon name="door" />
            </span>
            <span className="acms-menu-isi">Keluar</span>
          </button>
        </nav>
      </aside>

      <main className="acms-utama">
        <div className="acms-kepala">
          <h1>{JUDUL[tab]}</h1>
          {jml && <span className="acms-jml">{jml}</span>}
          <div className="acms-kanan">
            {tab === 'komunitas' && (
              <button type="button" className="acms-tombol utama acms-tambah" onClick={mulaiTambah}>
                <Icon name="plus" />
                Tambah komunitas
              </button>
            )}
            {tab === 'mitra' && (
              <a className="acms-tombol" href="/gabungmitra/" target="_blank" rel="noopener noreferrer">
                <Icon name="doc" />
                Buka formulir
              </a>
            )}
          </div>
        </div>

        {tab === 'beranda' ? (
          <Beranda
            data={data}
            kom={kom}
            aju={aju}
            riwayat={riwayat}
            teks={teks}
            onTeks={teksTersimpan}
            onOpen={setDetail}
            cmsGalat={cmsGalat}
            onTab={setTab}
            onTambah={mulaiTambah}
            onKonten={ubahKonten}
          />
        ) : tab === 'komunitas' ? (
          <KomunitasCmsView data={kom} setData={ubahKom} galat={cmsGalat} onMuat={() => void muatCms()} baru={tambahKom} onBaruSelesai={() => setTambahKom(false)} teks={teks} onTeks={teksTersimpan} />
        ) : tab === 'mitra' ? (
          <MitraView
            data={aju}
            setData={(fn) => setAju((d) => fn(d ?? []))}
            galat={ajuGalat}
            onMuat={() => void muatAju()}
            kom={kom}
            onKartu={(k) => ubahKom((d) => [...d, k])}
          />
        ) : tab === 'konten' ? (
          <KontenView
            teks={teks}
            kamus={kamus}
            galat={cmsGalat}
            onMuat={() => void muatCms()}
            buka={bukaKonten}
            setBuka={setBukaKonten}
            onTersimpan={teksTersimpan}
          />
        ) : tab === 'lainnya' ? (
          <div className="acms-panel">
            {[...WEB.filter((w) => w.key === 'mitra'), ...PLATFORM.filter((p) => p.key !== 'pengguna')].map((p) => (
              <button key={p.key} type="button" className="acms-baris" onClick={() => setTab(p.key)}>
                <span className="acms-ik">
                  <Icon name={p.icon} />
                </span>
                <span className="acms-isi">
                  <b>{p.label}</b>
                </span>
                {p.n !== undefined && <span className="acms-lencana kuning">{angka(p.n)}</span>}
                <Icon name="chevron" className="acms-panah" />
              </button>
            ))}
            <button type="button" className="acms-baris" onClick={() => void keluar()}>
              <span className="acms-ik">
                <Icon name="door" />
              </span>
              <span className="acms-isi">
                <b>Keluar</b>
                <span>{email}</span>
              </span>
            </button>
          </div>
        ) : tab === 'leaderboard' ? (
          <AdminLeaderboard onOpen={setDetail} />
        ) : butuhPlatform && galat ? (
          <Gagal pesan={galat} onMuat={() => void muat()} />
        ) : !data ? (
          <Muat />
        ) : tab === 'statistik' ? (
          <Ringkasan data={data} byId={byId} onOpen={setDetail} onTab={setTab} />
        ) : tab === 'pengguna' ? (
          <Pengguna data={data} akun={akun} onOpen={setDetail} />
        ) : tab === 'aktivitas' ? (
          <Aktivitas data={data} byId={byId} onOpen={setDetail} />
        ) : tab === 'verifikasi' ? (
          <Verifikasi
            data={data}
            onOpen={setDetail}
            onDone={(id) => setData((d) => (d ? { ...d, queue: { claims: d.queue.claims.filter((c) => c.claim.id !== id) } } : d))}
          />
        ) : tab === 'kolaborasi' ? (
          <Collaborations
            items={data.collabs}
            onUpdate={async (id, patch) => {
              try {
                await repo.adminUpdateCollaboration(id, patch);
                setData((d) =>
                  d
                    ? {
                        ...d,
                        collabs: d.collabs.map((c) =>
                          c.id === id ? { ...c, ...(patch.status ? { status: patch.status } : {}), ...(patch.adminNote !== undefined ? { adminNote: patch.adminNote?.trim() || null } : {}) } : c,
                        ),
                      }
                    : d,
                );
                toast('Tersimpan', 'ok');
                return true;
              } catch (e) {
                toast(e instanceof Error ? e.message : 'Gagal menyimpan.', 'error');
                return false;
              }
            }}
          />
        ) : (
          <Masukan
            data={data}
            byId={byId}
            onOpen={setDetail}
            onStatus={async (id, status) => {
              try {
                await repo.adminSetFeedbackStatus(id, status);
                setData((d) => (d ? { ...d, feedback: d.feedback.map((f) => (f.id === id ? { ...f, status } : f)) } : d));
              } catch (e) {
                toast(e instanceof Error ? e.message : 'Gagal menyimpan.', 'error');
              }
            }}
          />
        )}
      </main>

      {tab === 'komunitas' && kom && (
        <button type="button" className="acms-fab" aria-label="Tambah komunitas" onClick={mulaiTambah}>
          <Icon name="plus" />
        </button>
      )}

      <nav className="acms-tab-hp" aria-label="Menu admin">
        {HP.map((h) => (
          <button key={h.key} type="button" className={hpAktif === h.key ? 'on' : ''} aria-current={hpAktif === h.key ? 'page' : undefined} onClick={() => setTab(h.key)}>
            <span className="acms-tab-ik">
              <Icon name={h.icon} />
              {h.n ? <i>{h.n > 9 ? '9+' : h.n}</i> : null}
            </span>
            {h.label}
          </button>
        ))}
      </nav>

      {detail && <UserDetail id={detail} account={akun.get(detail) ?? null} onClose={() => setDetail(null)} />}
    </div>
  );
}

/* ---------- beranda ---------- */

function Beranda({
  data,
  kom,
  aju,
  riwayat,
  teks,
  onTeks,
  onOpen,
  cmsGalat,
  onTab,
  onTambah,
  onKonten,
}: {
  data: Data | null;
  kom: KomunitasCms[] | null;
  aju: PengajuanMitra[] | null;
  riwayat: RiwayatCms[] | null;
  teks: Record<string, Teks3> | null;
  onTeks: (ubah: Record<string, Teks3 | null>) => void;
  onOpen: (id: string) => void;
  cmsGalat: string | null;
  onTab: (t: Tab) => void;
  onTambah: () => void;
  onKonten: (id: string) => void;
}) {
  const p = data?.profiles ?? [];
  const sejak = (n: number) => p.filter((x) => new Date(x.createdAt).getTime() >= hariLalu(n)).length;
  const nilai = (n: number | undefined) => (n === undefined ? '…' : angka(n));
  const komTampil = kom?.filter((k) => k.tampil).length;
  const mitra = aju?.filter((x) => x.status === 'baru').length ?? 0;
  const cek = [
    { tab: 'mitra' as Tab, ikon: 'user-plus', judul: 'Pengajuan mitra', ket: 'Dari formulir Community Partner', n: mitra, siap: !!aju },
    { tab: 'verifikasi' as Tab, ikon: 'shield', judul: 'Verifikasi Journey', ket: 'Naik tahap menunggu keputusan', n: data?.queue.claims.length ?? 0, siap: !!data },
    { tab: 'kolaborasi' as Tab, ikon: 'briefcase', judul: 'Kolaborasi baru', ket: 'Dari form kerja sama di landing', n: data?.collabs.filter((c) => c.status === 'baru').length ?? 0, siap: !!data },
    { tab: 'masukan' as Tab, ikon: 'chat', judul: 'Masukan pengguna', ket: 'Dikirim dari Passport', n: data?.feedback.filter((f) => f.status === 'baru').length ?? 0, siap: !!data },
  ];
  const menunggu = cek.reduce((n, c) => n + c.n, 0);
  // pendaftaran per hari, tujuh hari terakhir (hari ini paling kanan), menurut jam perangkat admin
  const hari = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    return { d, n: p.filter((x) => new Date(x.createdAt).toDateString() === d.toDateString()).length };
  });
  const maks = Math.max(1, ...hari.map((h) => h.n));
  const terbaru = [...p].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const cepat = [
    { ikon: 'plus', label: 'Komunitas', aksi: onTambah },
    { ikon: 'pencil', label: 'Teks hero', aksi: () => onKonten('hero') },
    { ikon: 'chart', label: 'Angka', aksi: () => onKonten('angka') },
    { ikon: 'award', label: 'Peringkat', aksi: () => onTab('leaderboard') },
  ];

  return (
    <>
      {cmsGalat && (
        <div className="ui-form-error acms-peringatan" role="alert">
          <span>{cmsGalat}</span>
        </div>
      )}
      <div className="acms-papan">
        <div className="acms-kolom">
          <section className="acms-kartu hitam">
            <div className="acms-kartu-atas">
              <h2>Pengguna Passport</h2>
              <button type="button" className="acms-bulat kecil" onClick={() => onTab('pengguna')} aria-label="Buka daftar pengguna" title="Buka daftar pengguna">
                <Icon name="arrow" />
              </button>
            </div>
            <b className="acms-besar">{nilai(data ? p.length : undefined)}</b>
            <span className="acms-pil">{data ? `${angka(sejak(30))} daftar dalam 30 hari` : 'Memuat…'}</span>
            <h3>Ubah cepat</h3>
            <div className="acms-cepat">
              {cepat.map((c) => (
                <button key={c.label} type="button" onClick={c.aksi}>
                  <span className="acms-bulat">
                    <Icon name={c.ikon} />
                  </span>
                  {c.label}
                </button>
              ))}
            </div>
          </section>
          <section className="acms-kartu">
            <div className="acms-kartu-atas">
              <h2>Pengguna terbaru</h2>
              <button type="button" className="acms-semua" onClick={() => onTab('pengguna')}>
                Lihat semua
              </button>
            </div>
            <ul className="acms-daftar">
              {terbaru.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => onOpen(x.id)}>
                    <PersonAvatar person={x} size={42} />
                    <span className="acms-isi">
                      <b>{x.fullName}</b>
                      <span>{x.catalystId}</span>
                    </span>
                    <time>{tgl(x.createdAt)}</time>
                  </button>
                </li>
              ))}
              {data && !terbaru.length && <li className="acms-sepi">Belum ada pengguna.</li>}
              {!data && <li className="acms-sepi">Memuat…</li>}
            </ul>
          </section>
        </div>

        <div className="acms-kolom">
          <div className="acms-berdua">
            <section className="acms-kartu acms-stat">
              <h2>Komunitas tampil</h2>
              <p>
                <b>{nilai(komTampil)}</b>
                {kom && <span className={`acms-lencana${komTampil ? ' hijau' : ' merah'}`}>{komTampil ? `dari ${kom.length}` : 'Sembunyi'}</span>}
              </p>
            </section>
            <section className="acms-kartu acms-stat">
              <h2>Menunggu dicek</h2>
              <p>
                <b>{nilai(data && aju ? menunggu : undefined)}</b>
                {data && aju && <span className={`acms-lencana${menunggu ? ' kuning' : ' hijau'}`}>{menunggu ? 'Perlu dicek' : 'Beres'}</span>}
              </p>
            </section>
          </div>
          <section className="acms-kartu acms-tujuh">
            <div>
              <h2>Daftar 7 hari</h2>
              <b className="acms-sedang">{nilai(data ? hari.reduce((n, h) => n + h.n, 0) : undefined)}</b>
            </div>
            <ol aria-label="Pendaftaran per hari">
              {hari.map((h, i) => (
                <li key={h.d.getTime()} className={i === 6 ? 'kini' : ''} title={`${tgl(h.d.toISOString())}: ${h.n}`}>
                  <em>{h.n || ''}</em>
                  <i style={{ height: `${10 + (h.n / maks) * 62}px` }} />
                  <span>{new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(h.d)}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="acms-kartu">
            <div className="acms-kartu-atas">
              <h2>Perlu dicek</h2>
            </div>
            <div className="acms-panel">
              {cek.map((c) => (
                <button key={c.tab} type="button" className="acms-baris" onClick={() => onTab(c.tab)}>
                  <span className="acms-ik">
                    <Icon name={c.ikon} />
                  </span>
                  <span className="acms-isi">
                    <b>{c.judul}</b>
                    <span>{c.ket}</span>
                  </span>
                  <span className={`acms-lencana${c.n ? ' kuning' : ''}`}>{c.siap ? angka(c.n) : '…'}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="acms-kolom">
          <section className="acms-kartu">
            <div className="acms-kartu-atas">
              <h2>Tampilan landing</h2>
            </div>
            <TampilanLanding teks={teks} tanpaKomunitas={komTampil === 0} onTersimpan={onTeks} />
            <a className="acms-tombol utama acms-penuh" href="/" target="_blank" rel="noopener noreferrer">
              Lihat landing
            </a>
          </section>
          <section className="acms-kartu">
            <div className="acms-kartu-atas">
              <h2>Terakhir diubah</h2>
            </div>
            <RiwayatList items={cmsGalat ? [] : (riwayat?.slice(0, 5) ?? null)} />
          </section>
        </div>
      </div>
    </>
  );
}

/* ---------- ringkasan ---------- */

function Ringkasan({
  data,
  byId,
  onOpen,
  onTab,
}: {
  data: Data;
  byId: Map<string, Profile>;
  onOpen: (id: string) => void;
  onTab: (t: Tab) => void;
}) {
  const p = data.profiles;
  const baru7 = p.filter((x) => new Date(x.createdAt).getTime() >= hariLalu(7)).length;
  const baru30 = p.filter((x) => new Date(x.createdAt).getTime() >= hariLalu(30)).length;
  const aktif7 = data.accounts.filter((a) => a.lastSignInAt && new Date(a.lastSignInAt).getTime() >= hariLalu(7)).length;
  const rata = p.length ? Math.round(p.reduce((s, x) => s + x.cataPoints, 0) / p.length) : 0;
  const lengkap = p.filter((x) => (x.avatarPath || x.avatarUrl) && x.headline && x.about && x.skills.length >= 3).length;

  const perTahap = STAGES.map((s) => ({ key: s, label: STAGE_RULES[s].name, n: p.filter((x) => x.journeyStage === s).length }));
  const perKanal = [
    ...CHANNELS.map((c) => ({ key: c.key, label: c.label.id, n: p.filter((x) => x.channel === c.key).length })),
    { key: 'none', label: 'Belum memilih', n: p.filter((x) => !x.channel).length },
  ];

  // Pendaftaran per hari, 30 hari terakhir.
  const hari = Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (29 - i));
    const k = d.toISOString().slice(0, 10);
    return { k, n: p.filter((x) => x.createdAt.slice(0, 10) === k).length, label: d };
  });
  const maksHari = Math.max(1, ...hari.map((h) => h.n));

  return (
    <div className="adm-stack">
      <ul className="adm-kpi">
        <Kpi icon="users" label="Total anggota" value={angka(p.length)} sub={`${angka(baru30)} dalam 30 hari`} />
        <Kpi icon="user-plus" label="Anggota baru 7 hari" value={angka(baru7)} />
        <Kpi icon="eye" label="Aktif 7 hari" value={angka(aktif7)} sub="Masuk dalam 7 hari terakhir" />
        <Kpi icon="bolt" label="Rata-rata poin CATA" value={angka(rata)} />
        <Kpi icon="user-check" label="Profil lengkap" value={`${p.length ? Math.round((lengkap / p.length) * 100) : 0}%`} sub={`${angka(lengkap)} anggota`} />
        <Kpi
          icon="shield-check"
          label="Pengajuan menunggu"
          value={angka(data.queue.claims.length)}
          action={data.queue.claims.length ? { label: 'Periksa', onClick: () => onTab('verifikasi') } : undefined}
        />
      </ul>

      <div className="adm-grid-2">
        <section className="ps2-card adm-card">
          <h2>Pendaftaran 30 hari terakhir</h2>
          <div className="adm-bars-v" role="img" aria-label={`Pendaftaran per hari: ${hari.map((h) => h.n).join(', ')}`}>
            {hari.map((h) => (
              <span key={h.k} title={`${tgl(h.k)}: ${h.n}`} style={{ height: `${(h.n / maksHari) * 100}%` }} className={h.n ? '' : 'nol'} />
            ))}
          </div>
          <div className="adm-bars-axis">
            <span>{tgl(hari[0].k)}</span>
            <span>Hari ini</span>
          </div>
        </section>
        <section className="ps2-card adm-card">
          <h2>Anggota per tahap Journey</h2>
          <Bars rows={perTahap} total={p.length} />
        </section>
      </div>

      <div className="adm-grid-2">
        <section className="ps2-card adm-card">
          <h2>Anggota per industri</h2>
          <Bars rows={perKanal} total={p.length} />
        </section>
        <section className="ps2-card adm-card">
          <div className="adm-card-head">
            <h2>Aktivitas terbaru</h2>
            <button type="button" className="ps2-link" onClick={() => onTab('aktivitas')}>
              Lihat semua
            </button>
          </div>
          <ActivityList items={data.activity.slice(0, 8)} byId={byId} onOpen={onOpen} />
        </section>
      </div>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  sub,
  action,
}: {
  icon: string;
  label: string;
  value: string;
  sub?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <li className="adm-kpi-item">
      <span className="adm-kpi-ico" aria-hidden>
        <Icon name={icon} />
      </span>
      <span className="adm-kpi-txt">
        <small>{label}</small>
        <b>{value}</b>
        {sub && <em>{sub}</em>}
      </span>
      {action && (
        <button type="button" className="ui-btn ui-btn-primary ps2-btn-sm" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </li>
  );
}

function Bars({ rows, total }: { rows: { key: string; label: string; n: number }[]; total: number }) {
  const maks = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="adm-bars">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="adm-bars-lbl">{r.label}</span>
          <span className="adm-bars-track">
            <i style={{ width: `${(r.n / maks) * 100}%` }} />
          </span>
          <span className="adm-bars-n">
            {angka(r.n)}
            <small>{total ? Math.round((r.n / total) * 100) : 0}%</small>
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- pengguna ---------- */

function Pengguna({ data, akun, onOpen }: { data: Data; akun: Map<string, AdminAccount>; onOpen: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [stage, setStage] = useState<Stage | ''>('');
  const [urut, setUrut] = useState<'baru' | 'poin' | 'aktif' | 'nama'>('baru');

  const rows = useMemo(() => {
    const k = q.trim().toLowerCase();
    let r = data.profiles.filter((p) => {
      if (stage && p.journeyStage !== stage) return false;
      if (!k) return true;
      const e = akun.get(p.id)?.email ?? '';
      return [p.fullName, p.catalystId, p.slug, p.headline ?? '', e].some((v) => v.toLowerCase().includes(k));
    });
    r = [...r].sort((a, b) => {
      if (urut === 'poin') return b.cataPoints - a.cataPoints;
      if (urut === 'nama') return a.fullName.localeCompare(b.fullName, 'id');
      if (urut === 'aktif') return (akun.get(b.id)?.lastSignInAt ?? '').localeCompare(akun.get(a.id)?.lastSignInAt ?? '');
      return b.createdAt.localeCompare(a.createdAt);
    });
    return r;
  }, [data.profiles, akun, q, stage, urut]);

  function ekspor() {
    const kolom = ['Catalyst ID', 'Nama', 'Email', 'Tahap', 'Poin', 'Industri', 'Headline', 'Lokasi', 'Publik', 'Daftar', 'Terakhir masuk'];
    const sel = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const isi = rows.map((p) => {
      const a = akun.get(p.id);
      return [
        p.catalystId,
        p.fullName,
        a?.email ?? '',
        STAGE_RULES[p.journeyStage].name,
        p.cataPoints,
        p.channel ? (CHANNEL_LABEL.get(p.channel) ?? p.channel) : '',
        p.headline ?? '',
        p.location ?? '',
        p.isPublic ? 'Ya' : 'Tidak',
        p.createdAt,
        a?.lastSignInAt ?? '',
      ]
        .map(sel)
        .join(',');
    });
    const blob = new Blob([`﻿${[kolom.map(sel).join(','), ...isi].join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a');
    el.href = url;
    el.download = `anggota-catalyst-${new Date().toISOString().slice(0, 10)}.csv`;
    el.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return (
    <section className="ps2-card adm-card">
      <div className="adm-toolbar">
        <div className="ps2-search">
          <Icon name="search" />
          <input className="ui-input" type="search" placeholder="Cari nama, email, Catalyst ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari pengguna" />
        </div>
        <select className="adm-select" value={stage} onChange={(e) => setStage(e.target.value as Stage | '')} aria-label="Saring tahap">
          <option value="">Semua tahap</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_RULES[s].name}
            </option>
          ))}
        </select>
        <select className="adm-select" value={urut} onChange={(e) => setUrut(e.target.value as typeof urut)} aria-label="Urutkan">
          <option value="baru">Terbaru daftar</option>
          <option value="aktif">Terakhir aktif</option>
          <option value="poin">Poin tertinggi</option>
          <option value="nama">Nama A ke Z</option>
        </select>
        <button type="button" className="ui-btn ui-btn-ghost ps2-btn-sm" onClick={ekspor}>
          <Icon name="download" />
          Ekspor CSV
        </button>
      </div>
      <p className="ps2-sub">{angka(rows.length)} anggota</p>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Anggota</th>
              <th>Email</th>
              <th>Tahap</th>
              <th className="num">Poin</th>
              <th>Industri</th>
              <th>Daftar</th>
              <th>Terakhir masuk</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const a = akun.get(p.id);
              return (
                <tr key={p.id} onClick={() => onOpen(p.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(p.id)}>
                  <td>
                    <span className="adm-who">
                      <PersonAvatar person={{ ...p, journeyStage: p.journeyStage }} size={32} />
                      <span>
                        <b>
                          {p.fullName}
                          {!p.isPublic && <em className="adm-priv">privat</em>}
                        </b>
                        <small>{p.catalystId}</small>
                      </span>
                    </span>
                  </td>
                  <td className="adm-mail">
                    {a?.email ?? '—'}
                    {a && !a.emailConfirmed && <em className="adm-priv">belum konfirmasi</em>}
                  </td>
                  <td>{STAGE_RULES[p.journeyStage].name}</td>
                  <td className="num">{angka(p.cataPoints)}</td>
                  <td>{p.channel ? (CHANNEL_LABEL.get(p.channel) ?? p.channel) : '—'}</td>
                  <td>{tgl(p.createdAt)}</td>
                  <td>{waktu(a?.lastSignInAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------- aktivitas ---------- */

function ActivityList({ items, byId, onOpen }: { items: AdminActivity[]; byId: Map<string, Profile>; onOpen: (id: string) => void }) {
  if (!items.length) return <p className="ps2-sub">Belum ada aktivitas.</p>;
  return (
    <ul className="adm-acts">
      {items.map((a, i) => {
        const p = a.userId ? byId.get(a.userId) : undefined;
        return (
          <li key={`${a.at}-${i}`}>
            <span className={`adm-act-ico k-${a.kind}`} aria-hidden>
              <Icon name={KIND_ICON[a.kind] ?? 'spark'} />
            </span>
            <span className="adm-act-txt">
              {p ? (
                <button type="button" className="adm-link" onClick={() => onOpen(p.id)}>
                  {p.fullName}
                </button>
              ) : (
                <b>Anggota terhapus</b>
              )}{' '}
              {a.detail}
              <small>
                {KIND_LABEL[a.kind] ?? a.kind} · {waktu(a.at)}
              </small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Aktivitas({ data, byId, onOpen }: { data: Data; byId: Map<string, Profile>; onOpen: (id: string) => void }) {
  const [jenis, setJenis] = useState<string>('semua');
  const [q, setQ] = useState('');
  const kinds = Object.keys(KIND_LABEL);
  const items = data.activity.filter((a) => {
    if (jenis !== 'semua' && a.kind !== jenis) return false;
    const k = q.trim().toLowerCase();
    if (!k) return true;
    const nama = a.userId ? (byId.get(a.userId)?.fullName ?? '') : '';
    return `${nama} ${a.detail}`.toLowerCase().includes(k);
  });
  return (
    <section className="ps2-card adm-card">
      <div className="adm-toolbar">
        <div className="ps2-search">
          <Icon name="search" />
          <input className="ui-input" type="search" placeholder="Cari nama atau aktivitas" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari aktivitas" />
        </div>
      </div>
      <div className="ps2-filters" role="group" aria-label="Jenis aktivitas">
        <button type="button" className="ps2-chip" aria-pressed={jenis === 'semua'} onClick={() => setJenis('semua')}>
          Semua
        </button>
        {kinds.map((k) => (
          <button key={k} type="button" className="ps2-chip" aria-pressed={jenis === k} onClick={() => setJenis(k)}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <p className="ps2-sub">{angka(items.length)} aktivitas, 500 terbaru</p>
      <ActivityList items={items} byId={byId} onOpen={onOpen} />
    </section>
  );
}

/* ---------- verifikasi journey ---------- */

function Verifikasi({ data, onOpen, onDone }: { data: Data; onOpen: (id: string) => void; onDone: (id: string) => void }) {
  const repo = useMemo(() => getRepo(), []);
  const toast = useToast();
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [tolak, setTolak] = useState<{ id: string; judul: string } | null>(null);

  async function putuskan(id: string, judul: string, setuju: boolean, catatan?: string) {
    setSibuk(id);
    try {
      await repo.reviewClaim(id, setuju, catatan);
      toast(`${judul}: ${setuju ? 'diterima' : 'ditolak'}.`);
      setTolak(null);
      onDone(id);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal menyimpan pemeriksaan.', 'error');
    } finally {
      setSibuk(null);
    }
  }

  if (!data.queue.claims.length) {
    return (
      <section className="ps2-card adm-card">
        <div className="ui-empty">
          <b>Antrean kosong</b>
          <p>Tidak ada pengajuan tahap yang menunggu. Pengajuan Founder, bootcamp, Catalyst Finder, dan Catalyst Labs muncul di sini.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="ps2-card adm-card">
      <h2>Pengajuan tahap Journey</h2>
      <ul className="adm-claims">
        {data.queue.claims.map(({ person, claim: c }) => {
          const href = safeHref(c.url);
          const judul = `${CLAIM_INFO[c.kind].title} ${person.fullName}`;
          return (
            <li key={c.id} className={c.kind === 'founder' ? 'is-founder' : undefined}>
              <button type="button" className="adm-who adm-who-btn" onClick={() => onOpen(person.id)}>
                <PersonAvatar person={person} size={40} />
                <span>
                  <b>{person.fullName}</b>
                  <small>Tahap kini: {STAGE_RULES[person.journeyStage]?.name}</small>
                </span>
              </button>
              <div className="adm-claim-body">
                <b>
                  {CLAIM_INFO[c.kind].title}
                  <span className="ps2-pill">untuk tahap {STAGE_RULES[CLAIM_INFO[c.kind].stage].name}</span>
                </b>
                <p>{c.detail}</p>
                {c.valuation ? <p className="adm-val">Valuasi: {rp(c.valuation)}</p> : null}
                <span className="adm-claim-meta">
                  Diajukan {waktu(c.createdAt)}
                  {href && (
                    <a className="ps2-link" href={href} target="_blank" rel="noopener noreferrer nofollow">
                      Buka bukti <Icon name="external" />
                    </a>
                  )}
                </span>
              </div>
              <div className="adm-claim-act">
                <button type="button" className="ui-btn ui-btn-primary ps2-btn-sm" disabled={sibuk !== null} onClick={() => void putuskan(c.id, judul, true)}>
                  <Icon name="check" />
                  {sibuk === c.id ? 'Menyimpan…' : 'Terima'}
                </button>
                <button type="button" className="ui-btn ui-btn-ghost ps2-btn-sm" disabled={sibuk !== null} onClick={() => setTolak({ id: c.id, judul })}>
                  Tolak
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {tolak && (
        <RejectDialog judul={tolak.judul} busy={sibuk !== null} onClose={() => setTolak(null)} onConfirm={(n) => void putuskan(tolak.id, tolak.judul, false, n)} />
      )}
    </section>
  );
}

function RejectDialog({ judul, busy, onClose, onConfirm }: { judul: string; busy: boolean; onClose: () => void; onConfirm: (c: string) => void }) {
  const [catatan, setCatatan] = useState('');
  const [galat, setGalat] = useState<string | null>(null);
  return (
    <Modal open onClose={onClose} title={`Tolak: ${judul}`} width={480} dismissible={!busy}>
      <form
        className="ui-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (catatan.trim().length < 5) return setGalat('Tulis alasan singkat supaya anggota tahu apa yang perlu diperbaiki.');
          onConfirm(catatan.trim());
        }}
      >
        <TextArea
          label="Alasan penolakan"
          hint="Tampil di Passport anggota. Contoh: bukti valuasi belum disertakan."
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          maxLength={300}
          counter
          rows={3}
          data-autofocus
        />
        <FormError message={galat} />
        <div className="ui-actions">
          <button type="button" className="ui-btn ui-btn-ghost" onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button type="submit" className="ui-btn ui-btn-danger" disabled={busy}>
            {busy ? 'Menyimpan…' : 'Tolak'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- masukan ---------- */

const FB_KIND: Record<string, string> = { saran: 'Saran', masalah: 'Masalah', pertanyaan: 'Pertanyaan', lainnya: 'Lainnya' };

function Masukan({
  data,
  byId,
  onOpen,
  onStatus,
}: {
  data: Data;
  byId: Map<string, Profile>;
  onOpen: (id: string) => void;
  onStatus: (id: number, s: FeedbackStatus) => Promise<void>;
}) {
  const [saring, setSaring] = useState<FeedbackStatus | 'semua'>('semua');
  const items = data.feedback.filter((f) => saring === 'semua' || f.status === saring);
  return (
    <section className="ps2-card adm-card">
      <div className="ps2-filters" role="group" aria-label="Status masukan">
        {(['semua', 'baru', 'dibaca', 'selesai'] as const).map((s) => (
          <button key={s} type="button" className="ps2-chip" aria-pressed={saring === s} onClick={() => setSaring(s)}>
            {s === 'semua' ? 'Semua' : s[0].toUpperCase() + s.slice(1)} ({angka(s === 'semua' ? data.feedback.length : data.feedback.filter((f) => f.status === s).length)})
          </button>
        ))}
      </div>
      {!items.length ? (
        <div className="ui-empty">
          <b>Belum ada masukan</b>
          <p>Anggota mengirim masukan lewat menu Kirim masukan di Passport.</p>
        </div>
      ) : (
        <ul className="adm-fb">
          {items.map((f) => {
            const p = f.userId ? byId.get(f.userId) : undefined;
            return (
              <li key={f.id} className={`is-${f.status}`}>
                <div className="adm-fb-head">
                  <span className={`adm-fb-kind k-${f.kind}`}>{FB_KIND[f.kind] ?? f.kind}</span>
                  {p ? (
                    <button type="button" className="adm-link" onClick={() => onOpen(p.id)}>
                      {p.fullName}
                    </button>
                  ) : (
                    <b>Anggota terhapus</b>
                  )}
                  <small>
                    {waktu(f.createdAt)}
                    {f.page ? ` · ${f.page}` : ''}
                  </small>
                  <select className="adm-select" value={f.status} onChange={(e) => void onStatus(f.id, e.target.value as FeedbackStatus)} aria-label="Status masukan">
                    <option value="baru">Baru</option>
                    <option value="dibaca">Dibaca</option>
                    <option value="selesai">Selesai</option>
                  </select>
                </div>
                <p>{f.message}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ---------- detail pengguna ---------- */

function UserDetail({ id, account, onClose }: { id: string; account: AdminAccount | null; onClose: () => void }) {
  const repo = useMemo(() => getRepo(), []);
  const [d, setD] = useState<AdminUserDetail | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    let hidup = true;
    repo.adminUserDetail(id).then(
      (x) => hidup && setD(x),
      (e: unknown) => hidup && setGalat(e instanceof Error ? e.message : 'Gagal memuat detail.'),
    );
    return () => {
      hidup = false;
    };
  }, [repo, id]);

  const p = d?.bundle.profile;
  return (
    <Modal open onClose={onClose} title={p?.fullName ?? 'Detail anggota'} width={820}>
      {galat ? (
        <p className="ui-error">{galat}</p>
      ) : !d || !p ? (
        <div className="adm-skel">
          <div className="ui-skeleton" />
          <div className="ui-skeleton" />
        </div>
      ) : (
        <div className="adm-detail">
          <div className="adm-detail-top">
            <PersonAvatar person={{ ...p }} size={64} />
            <div>
              <b>
                {p.fullName} <span className="ps2-pill">{p.catalystId}</span>
                {!p.isPublic && <em className="adm-priv">profil privat</em>}
              </b>
              <p>{p.headline || 'Belum ada headline'}</p>
              <small>
                {account?.email ?? '—'} · masuk lewat {account?.provider ?? 'email'} · daftar {tgl(p.createdAt)} · terakhir masuk{' '}
                {waktu(account?.lastSignInAt)}
              </small>
            </div>
            <a className="ui-btn ui-btn-ghost ps2-btn-sm" href={`/pass/${encodeURIComponent(p.slug)}`} target="_blank" rel="noopener noreferrer">
              Profil publik <Icon name="external" />
            </a>
          </div>

          <ul className="adm-mini">
            <li>
              <small>Tahap</small>
              <b>{STAGE_RULES[p.journeyStage].name}</b>
            </li>
            <li>
              <small>Poin CATA</small>
              <b>{angka(p.cataPoints)}</b>
            </li>
            <li>
              <small>Pengikut</small>
              <b>{angka(d.bundle.followers)}</b>
            </li>
            <li>
              <small>Mengikuti</small>
              <b>{angka(d.bundle.following)}</b>
            </li>
            <li>
              <small>Kunjungan 30 hari</small>
              <b>{angka(d.views30d)}</b>
            </li>
            <li>
              <small>Lencana</small>
              <b>{angka(d.bundle.badges.length)}</b>
            </li>
          </ul>

          <div className="adm-grid-2">
            <section>
              <h3>Profil</h3>
              <dl className="adm-dl">
                <dt>Industri</dt>
                <dd>{p.channel ? (CHANNEL_LABEL.get(p.channel) ?? p.channel) : '—'}</dd>
                <dt>Lokasi</dt>
                <dd>{p.location || '—'}</dd>
                <dt>Skills</dt>
                <dd>{p.skills.join(', ') || '—'}</dd>
                <dt>Roles</dt>
                <dd>{p.roles.join(', ') || '—'}</dd>
                <dt>CV</dt>
                <dd>
                  {d.cvLink ? (
                    <a className="ps2-link" href={safeHref(d.cvLink) ?? '#'} target="_blank" rel="noopener noreferrer">
                      Tautan CV
                    </a>
                  ) : p.cvFileName ? (
                    `${p.cvFileName} (${p.cvVisibility === 'public' ? 'publik' : 'privat'})`
                  ) : (
                    '—'
                  )}
                </dd>
              </dl>
              {p.about && <p className="adm-about">{p.about}</p>}
            </section>
            <section>
              <h3>Journey</h3>
              <ol className="adm-journey">
                {d.bundle.journey.map((j) => (
                  <li key={j.stage}>
                    <b>{j.title}</b> <small>{tgl(j.occurredAt)}</small>
                  </li>
                ))}
              </ol>
              {d.claims.length > 0 && (
                <>
                  <h3>Pengajuan</h3>
                  <ul className="adm-plain">
                    {d.claims.map((c) => (
                      <li key={c.id}>
                        {CLAIM_INFO[c.kind].title} · <em>{c.status}</em> · {tgl(c.createdAt)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          <div className="adm-grid-2">
            <section>
              <h3>Komunitas ({d.bundle.communities.length})</h3>
              <p className="adm-chips">
                {d.bundle.communities.length
                  ? d.bundle.communities.map((s) => <span key={s}>{findCommunity(s)?.name ?? s}</span>)
                  : '—'}
              </p>
              <h3>Proyek ({d.bundle.projects.length})</h3>
              <ul className="adm-plain">
                {d.bundle.projects.map((x) => (
                  <li key={x.id}>
                    {x.title}
                    {x.role ? ` · ${x.role}` : ''}
                  </li>
                ))}
                {!d.bundle.projects.length && <li>—</li>}
              </ul>
              <h3>Sertifikat ({d.bundle.certificates.length})</h3>
              <ul className="adm-plain">
                {d.bundle.certificates.map((c) => (
                  <li key={c.id}>
                    {c.title} · {c.issuer} {c.isVerified ? <em className="adm-ok">terverifikasi</em> : <em>belum terverifikasi</em>}
                  </li>
                ))}
                {!d.bundle.certificates.length && <li>—</li>}
              </ul>
            </section>
            <section>
              <h3>Riwayat poin</h3>
              <ul className="adm-plain">
                {[...d.points].reverse().map((x, i) => (
                  <li key={`${x.reason}-${i}`}>
                    {x.reason} <b>{x.delta >= 0 ? `+${x.delta}` : x.delta}</b> <small>{tgl(x.createdAt)}</small>
                  </li>
                ))}
                {!d.points.length && <li>—</li>}
              </ul>
              {d.feedback.length > 0 && (
                <>
                  <h3>Masukan</h3>
                  <ul className="adm-plain">
                    {d.feedback.map((f) => (
                      <li key={f.id}>
                        {f.message} <small>{tgl(f.createdAt)}</small>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>
        </div>
      )}
    </Modal>
  );
}
