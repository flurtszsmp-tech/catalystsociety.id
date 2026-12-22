'use client';

/* ===========================================================
   Leaderboard Passport: gelar #peringkat, lonceng notifikasi, dan
   ucapan "Anda masuk leaderboard".

   Data dari supabase/migrations/0010_leaderboard.sql. Peringkat dicek
   setiap Passport dibuka dan setiap poin berubah; database yang membuat
   notifikasi saat pengguna baru masuk 50 besar sepanjang masa.
   =========================================================== */
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePassport } from '@/components/passport/PassportProvider';
import { Modal } from '@/components/ui/Dialog';
import { Toggle } from '@/components/ui/form';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useTr } from '@/lib/i18n/pp';
import type { LeaderboardSaya, Notifikasi } from '@/lib/types';

/** Batas masuk leaderboard, sama dengan 0010_leaderboard.sql. */
export const BATAS_GELAR = 50;

const WARNA = ['', 'ungu', 'emas', 'hijau', 'perak', 'perunggu'];

/** Gelar peringkat: #1 ungu, #2 emas, #3 hijau, #4 perak, #5 perunggu, sisanya netral. */
export function Gelar({ n, besar = false }: { n: number; besar?: boolean }) {
  const tr = useTr();
  return (
    <span className={`gelar gelar-${WARNA[n] ?? 'biasa'}${besar ? ' gelar-besar' : ''}`} title={tr('Peringkat #{n} leaderboard Catalyst', { n })}>
      #{n}
    </span>
  );
}

interface Ctx {
  saya: LeaderboardSaya | null;
  notif: Notifikasi[];
  buka: (n: Notifikasi) => void;
  setGelarPublik: (publik: boolean) => Promise<void>;
}

const LeaderboardContext = createContext<Ctx>({ saya: null, notif: [], buka: () => {}, setGelarPublik: async () => {} });

export function useLeaderboard(): Ctx {
  return useContext(LeaderboardContext);
}

export function LeaderboardProvider({ children }: { children: ReactNode }) {
  const { repo, profile } = usePassport();
  const toast = useToast();
  const tr = useTr();
  const [saya, setSaya] = useState<LeaderboardSaya | null>(null);
  const [notif, setNotif] = useState<Notifikasi[]>([]);
  const [popup, setPopup] = useState<Notifikasi | null>(null);
  const sudahMuncul = useRef(new Set<number>());
  const ada = !!profile;
  const poin = profile?.cataPoints;

  const segarkan = useCallback(async () => {
    if (!ada) return;
    try {
      setSaya(await repo.cekLeaderboard());
      const daftar = await repo.notifikasi();
      setNotif(daftar);
      // Ucapan muncul sendiri sekali untuk notifikasi masuk leaderboard yang belum dibaca.
      const baru = daftar.find((x) => x.kind === 'leaderboard_masuk' && !x.readAt && !sudahMuncul.current.has(x.id));
      if (baru) {
        sudahMuncul.current.add(baru.id);
        setPopup(baru);
      }
    } catch {
      // Fitur pelengkap: Passport tetap jalan walau leaderboard gagal dimuat.
    }
  }, [repo, ada]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void segarkan();
  }, [segarkan, poin]);

  const tutup = useCallback(async () => {
    const n = popup;
    setPopup(null);
    if (!n || n.readAt) return;
    const kini = new Date().toISOString();
    setNotif((l) => l.map((x) => (x.id === n.id ? { ...x, readAt: kini } : x)));
    await repo.tandaiNotifikasiDibaca([n.id]).catch(() => {});
  }, [popup, repo]);

  const setGelarPublik = useCallback(
    async (publik: boolean) => {
      const lama = saya;
      setSaya((s) => (s ? { ...s, gelarPublik: publik } : s));
      try {
        await repo.setGelarPublik(publik);
        toast(tr(publik ? 'Gelar tampil di profil publik' : 'Gelar disembunyikan dari profil publik'));
      } catch (e) {
        setSaya(lama);
        toast(e instanceof Error ? e.message : tr('Gagal menyimpan pilihan gelar.'), 'error');
      }
    },
    [repo, saya, toast, tr],
  );

  return (
    <LeaderboardContext.Provider value={{ saya, notif, buka: setPopup, setGelarPublik }}>
      {children}
      {popup && <UcapanMasuk notif={popup} saya={saya} onClose={() => void tutup()} onGelar={setGelarPublik} />}
    </LeaderboardContext.Provider>
  );
}

const ALASAN: Record<string, string> = {
  journey: 'Naik tahap Journey',
  sertifikat: 'Sertifikat terverifikasi',
  komunitas: 'Bergabung dengan komunitas',
  lainnya: 'Aktivitas lain di Passport',
};

function UcapanMasuk({
  notif,
  saya,
  onClose,
  onGelar,
}: {
  notif: Notifikasi;
  saya: LeaderboardSaya | null;
  onClose: () => void;
  onGelar: (publik: boolean) => Promise<void>;
}) {
  const tr = useTr();
  // Gelar mengikuti peringkat saat ini; isi notifikasi menyimpan peringkat saat masuk.
  const n = saya?.masuk && saya.peringkat ? saya.peringkat : (notif.data.peringkat ?? 0);
  const peserta = saya?.peserta || notif.data.peserta || 0;
  const poin = saya?.poin || notif.data.poin || 0;
  const rincian = Object.entries(notif.data.rincian ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <Modal open onClose={onClose} title={tr('Anda masuk leaderboard!')} width={460} className="lb-ucapan">
      <div className="lb-ucapan-isi">
        {n > 0 && <Gelar n={n} besar />}
        <p className="lb-ucapan-sapa">
          {tr('Selamat! Anda berada di peringkat #{n} dari {total} anggota Catalyst yang aktif, dengan {poin} EXP.', { n, total: peserta, poin })}
        </p>
        {rincian.length > 0 && (
          <div className="lb-ucapan-alasan">
            <b>{tr('Kenapa Anda masuk')}</b>
            <ul>
              {rincian.map(([k, v]) => (
                <li key={k}>
                  <span>{tr(ALASAN[k] ?? ALASAN.lainnya)}</span>
                  <b>+{v} EXP</b>
                </li>
              ))}
            </ul>
          </div>
        )}
        {saya?.masuk && (
          <div className="lb-ucapan-gelar">
            <Toggle
              label={tr('Tampilkan gelar #{n} di profil publik', { n })}
              hint={tr('Gelar ikut peringkat Anda saat ini dan hilang kalau keluar dari 50 besar.')}
              checked={saya.gelarPublik}
              onChange={(v) => void onGelar(v)}
            />
          </div>
        )}
        <div className="ui-actions">
          <button type="button" className="ui-btn ui-btn-ghost" onClick={onClose}>
            {tr('Tutup')}
          </button>
          <Link className="ui-btn ui-btn-primary" href="/passport/leaderboard" onClick={onClose}>
            {tr('Lihat leaderboard')}
          </Link>
        </div>
      </div>
    </Modal>
  );
}

/** Lonceng di bilah atas: jumlah notifikasi belum dibaca dan daftarnya. */
export function Lonceng() {
  const tr = useTr();
  const { notif, buka } = useLeaderboard();
  const [open, setOpen] = useState(false);
  const wadah = useRef<HTMLDivElement>(null);
  const belum = notif.filter((n) => !n.readAt).length;

  useEffect(() => {
    if (!open) return;
    const luar = (e: PointerEvent) => wadah.current && !wadah.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', luar);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', luar);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="lb-lonceng" ref={wadah}>
      <button
        type="button"
        className="pass-icobtn"
        aria-label={belum ? tr('Notifikasi, {n} belum dibaca', { n: belum }) : tr('Notifikasi')}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="bell" />
        {belum > 0 && <span className="lb-lonceng-n">{belum > 9 ? '9+' : belum}</span>}
      </button>
      {open && (
        <div className="lb-lonceng-panel" role="dialog" aria-label={tr('Notifikasi')}>
          <b className="lb-lonceng-judul">{tr('Notifikasi')}</b>
          {notif.length === 0 ? (
            <p className="lb-lonceng-kosong">{tr('Belum ada notifikasi.')}</p>
          ) : (
            <ul>
              {notif.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={n.readAt ? '' : 'baru'}
                    onClick={() => {
                      setOpen(false);
                      buka(n);
                    }}
                  >
                    {n.data.peringkat ? <Gelar n={n.data.peringkat} /> : <Icon name="bolt" />}
                    <span>
                      <b>{tr('Anda masuk leaderboard!')}</b>
                      <small>{new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(n.createdAt))}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
