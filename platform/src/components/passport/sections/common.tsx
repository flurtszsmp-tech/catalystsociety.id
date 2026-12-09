'use client';

/* ===========================================================
   Potongan bersama untuk enam halaman Passport: pemuatan data,
   keadaan memuat, galat, kosong, dan format tanggal.
   =========================================================== */
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ProfileSummary } from '@/lib/types';
import { avatarSrc, initials } from '@/lib/url';
import { bahasaAktif } from '@/lib/i18n/aktif';
import type { Lang } from '@/lib/i18n/dict';
import { terjemah, useTr } from '@/lib/i18n/pp';
import { StageSeal } from '../cards/StageSeal';

export function errMsg(e: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

interface LoadState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

/**
 * Memuat data sekali per `load`. `load` wajib stabil (useCallback),
 * karena setiap identitas baru berarti permintaan baru. null berarti
 * belum siap, misalnya sesi belum selesai dimuat.
 */
export function useLoad<T>(load: (() => Promise<T>) | null) {
  const [state, setState] = useState<LoadState<T>>({ data: null, error: null, loading: true });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!load) return;
    // Jawaban yang datang sesudah komponen dilepas atau sesudah
    // permintaan yang lebih baru dibuang, supaya tidak menimpa data baru.
    let alive = true;
    load().then(
      (data) => {
        if (alive) setState({ data, error: null, loading: false });
      },
      (e: unknown) => {
        if (alive) setState({ data: null, error: errMsg(e, 'Gagal memuat data.'), loading: false });
      },
    );
    return () => {
      alive = false;
    };
  }, [load, nonce]);

  const retry = useCallback(() => {
    setState((s) => ({ ...s, error: null, loading: true }));
    setNonce((n) => n + 1);
  }, []);

  const update = useCallback((fn: (d: T) => T) => {
    setState((s) => (s.data === null ? s : { ...s, data: fn(s.data) }));
  }, []);

  return { ...state, retry, update };
}

/**
 * Memindahkan fokus ke elemen ber-id sesudah render berikutnya. Efek
 * anak (penutupan <dialog>) berjalan lebih dulu, jadi fokus di sini
 * tidak direbut kembali oleh dialog yang baru ditutup.
 */
export function useFocusAfterRender() {
  const target = useRef<string | null>(null);
  useEffect(() => {
    const id = target.current;
    if (!id) return;
    target.current = null;
    document.getElementById(id)?.focus();
  });
  return useCallback((id: string) => {
    target.current = id;
  }, []);
}

/* ---------- tampilan ---------- */

export function PageHead({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  const tr = useTr();
  return (
    <header className="ps2-head">
      <div>
        <p className="ps2-kicker">Catalyst Passport</p>
        <h1>{tr(title)}</h1>
        {lead && <p className="ps2-lead">{typeof lead === 'string' ? tr(lead) : lead}</p>}
      </div>
      {children && <div className="ps2-head-act">{children}</div>}
    </header>
  );
}

export function Card({
  id,
  title,
  aside,
  children,
  className,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const tr = useTr();
  return (
    <section className={`ps2-card${className ? ` ${className}` : ''}`} aria-labelledby={id}>
      <div className="ps2-card-head">
        {/* tabIndex -1 supaya fokus bisa dipindah ke judul sesudah item terakhir dihapus. */}
        <h2 id={id} tabIndex={-1}>
          {tr(title)}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Skeleton({ rows = 3, height = 64, label = 'Memuat…' }: { rows?: number; height?: number; label?: string }) {
  const tr = useTr();
  return (
    <div className="ps2-skel" role="status">
      <span className="sr-only">{tr(label)}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ui-skeleton" style={{ height }} aria-hidden />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const tr = useTr();
  return (
    <div className="ps2-err" role="alert">
      <p>{tr(message)}</p>
      <button type="button" className="ui-btn ui-btn-ghost" onClick={onRetry}>
        {tr('Coba lagi')}
      </button>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: string;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const tr = useTr();
  return (
    <div className="ui-empty">
      <Icon name={icon} />
      <b>{tr(title)}</b>
      <p>{typeof children === 'string' ? tr(children) : children}</p>
      {action}
    </div>
  );
}

/**
 * Kerangka halaman sebelum sesi siap. Galat PassportProvider ditampilkan
 * di sini karena tanpa pengguna tidak ada yang bisa dimuat halaman ini.
 */
export function SessionGate({
  loading,
  error,
  onRetry,
  children,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading) return <Skeleton rows={3} height={96} label="Memuat Passport…" />;
  return <>{children}</>;
}

/**
 * Foto profil orang lain, atau inisial bila tidak ada, dengan lencana tahap
 * Journey di pojok kanan bawah.
 */
export function PersonAvatar({ person, size = 40 }: { person: ProfileSummary; size?: number }) {
  const src = avatarSrc(person);
  const foto = !src ? (
    <span className="ps2-ava ps2-ava-ini" style={{ width: size, height: size }} aria-hidden>
      {initials(person.fullName)}
    </span>
  ) : (
    // unoptimized: foto berasal dari data URL demo, bucket Supabase, atau
    // penyedia login, jadi tidak semuanya terdaftar di images.remotePatterns.
    <Image className="ps2-ava" src={src} alt="" width={size} height={size} unoptimized />
  );
  return (
    <span className="ps2-ava-wrap">
      {foto}
      <StageSeal stage={person.journeyStage} size={Math.max(14, Math.round(size * 0.38))} className="ps2-ava-seal" />
    </span>
  );
}

/* ---------- format ---------- */

const BULAN: Record<Lang, string[]> = {
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  zh: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
};

/**
 * Tanggal YYYY-MM-DD dibaca sebagai tanggal lokal. new Date('2026-01-05')
 * membacanya sebagai tengah malam UTC, yang di zona barat jatuh ke hari
 * sebelumnya.
 */
export function parseDay(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtMonthYear(s: string | null | undefined): string {
  const d = parseDay(s);
  if (!d) return '';
  const l = bahasaAktif();
  return l === 'zh' ? `${d.getFullYear()}年${d.getMonth() + 1}月` : `${BULAN[l][d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtDate(s: string | null | undefined): string {
  const d = parseDay(s);
  if (!d) return '';
  const l = bahasaAktif();
  if (l === 'zh') return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  return l === 'en' ? `${BULAN.en[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : `${d.getDate()} ${BULAN.id[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtDayMonth(d: Date): string {
  const l = bahasaAktif();
  if (l === 'zh') return `${d.getMonth() + 1}月${d.getDate()}日`;
  return l === 'en' ? `${BULAN.en[d.getMonth()]} ${d.getDate()}` : `${d.getDate()} ${BULAN.id[d.getMonth()]}`;
}

/** "Jan 2026 sampai sekarang". Kosong bila kedua tanggal tidak diisi. */
export function fmtRange(start: string | null, end: string | null): string {
  const l = bahasaAktif();
  if (start && end) return terjemah(l, '{a} sampai {b}', { a: fmtMonthYear(start), b: fmtMonthYear(end) });
  if (start) return terjemah(l, '{a} sampai sekarang', { a: fmtMonthYear(start) });
  if (end) return terjemah(l, 'Selesai {b}', { b: fmtMonthYear(end) });
  return '';
}

const ANGKA: Record<Lang, Intl.NumberFormat> = {
  id: new Intl.NumberFormat('id-ID'),
  en: new Intl.NumberFormat('en-US'),
  zh: new Intl.NumberFormat('zh-CN'),
};
export function fmtNumber(n: number): string {
  return ANGKA[bahasaAktif()].format(n);
}

export function fmtPoints(delta: number): string {
  return `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${fmtNumber(Math.abs(delta))}`;
}
