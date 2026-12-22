/* ===========================================================
   Kartu kolom utama: About, Journey, Communities, Projects.
   Presentasional murni: data masuk lewat props, tanpa repo, supaya
   dasbor (data browser) dan profil publik (data server) memakai
   komponen yang sama persis.
   =========================================================== */
import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { findCommunity } from '@/lib/data/communities';
import { STAGE_RULES } from '@/lib/repo/journey-rules';
import { STAGES, type JourneyEvent, type LinkKey, type Profile, type Project, type Stage } from '@/lib/types';
import { safeHref } from '@/lib/url';
import { useTr, type Tr } from '@/lib/i18n/pp';
import { useLang } from '@/lib/i18n/provider';
import type { Lang } from '@/lib/i18n/dict';
import { STAGE_DETAIL, bulanTahun, localAsset, stageIndex, stageName } from './format';
import { TeksRingkas } from './TeksRingkas';

/* ---------- About ---------- */

const SOSIAL: { key: LinkKey; label: string; icon: string }[] = [
  { key: 'linkedin', label: 'LinkedIn', icon: 'linkedin' },
  { key: 'instagram', label: 'Instagram', icon: 'instagram' },
  { key: 'twitter', label: 'Twitter / X', icon: 'x' },
  { key: 'youtube', label: 'YouTube', icon: 'youtube' },
  { key: 'tiktok', label: 'TikTok', icon: 'tiktok' },
  { key: 'github', label: 'GitHub', icon: 'gh' },
  { key: 'facebook', label: 'Facebook', icon: 'fb' },
  { key: 'telegram', label: 'Telegram', icon: 'tg' },
  { key: 'website', label: 'Website', icon: 'globe' },
  { key: 'portfolio', label: 'Portfolio', icon: 'globe' },
];

/**
 * Teks kecil di bawah nama kanal: @username untuk media sosial, nama
 * domain untuk situs. Hanya untuk tampilan; tautannya tetap href asli.
 */
function alamatSingkat(href: string, key: LinkKey): string {
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./, '');
    const bagian = u.pathname.split('/').filter(Boolean);
    const sosial: LinkKey[] = ['instagram', 'twitter', 'tiktok', 'github', 'telegram', 'youtube', 'facebook'];
    if (sosial.includes(key) && bagian.length) {
      const nama = decodeURIComponent(bagian[bagian.length - 1]).replace(/^@/, '');
      return `@${nama}`.slice(0, 32);
    }
    if (key === 'linkedin' && bagian.length >= 2) return `in/${decodeURIComponent(bagian[1])}`.slice(0, 32);
    return (host + (bagian.length ? `/${bagian.join('/')}` : '')).slice(0, 32);
  } catch {
    return '';
  }
}

/**
 * Tentang dan tautan sosial. Kanal yang belum diisi tidak ditampilkan sama
 * sekali, juga di dasbor pemilik; kartunya hilang bila keduanya kosong.
 */
export function AboutCard({
  profile: p,
  ringkas = false,
  hanyaSosial = false,
}: {
  profile: Profile;
  owner?: boolean;
  /** Dipotong tiga baris dengan Selengkapnya (Home). */
  ringkas?: boolean;
  /** Profil publik: about sudah tampil di kartu Passport, kotak ini hanya berisi tautan sosial. */
  hanyaSosial?: boolean;
}) {
  const tr = useTr();
  const tautan = SOSIAL.flatMap((s) => {
    const href = safeHref(p.links[s.key]);
    return href ? [{ ...s, href, sub: alamatSingkat(href, s.key) }] : [];
  });

  const about = hanyaSosial ? '' : p.about?.trim();
  if (!about && tautan.length === 0) return null;

  return (
    <section className="pass-card pass-about" aria-labelledby="pass-about-h">
      <h2 id="pass-about-h">{tr(hanyaSosial ? 'Sosial Media' : 'Tentang Saya')}</h2>
      {about && (ringkas ? <TeksRingkas>{about}</TeksRingkas> : <p>{about}</p>)}
      {tautan.length > 0 && (
        <ul className="pass-links">
          {tautan.map((t) => (
            <li key={t.key}>
              <a className={`pass-link is-${t.key}`} href={t.href} target="_blank" rel="noopener noreferrer me">
                <span className="pass-link-ico">
                  <Icon name={t.icon} />
                </span>
                <span className="pass-link-txt">
                  <b>{tr(t.label)}</b>
                  {t.sub && <small>{t.sub}</small>}
                </span>
                <Icon name="external" className="pass-link-go" />
                <span className="sr-only"> {tr('(membuka tab baru)')}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------- Journey ---------- */

const JOURNEY_ICON: Record<string, string> = {
  explorer: 'j-explorer',
  connector: 'j-connector',
  builder: 'j-builder',
  challenger: 'j-challenger',
  contributor: 'j-contributor',
  innovator: 'j-innovator',
  founder: 'j-founder',
};

export function JourneyCard({
  profile,
  journey,
  owner = false,
  onOpenStage,
}: {
  profile: Profile;
  journey: JourneyEvent[];
  owner?: boolean;
  /** Pemilik bisa membuka lagi kartu ucapan untuk tahap yang sudah dilewati. */
  onOpenStage?: (s: Stage) => void;
}) {
  const tr = useTr();
  const { lang } = useLang();
  const kini = stageIndex(profile.journeyStage);
  const peta = new Map(journey.map((j) => [j.stage, j]));
  // Tujuan berikutnya satu tahap di depan; di tahap terakhir, tahap itu sendiri.
  const tujuan = Math.min(kini + 1, STAGES.length - 1);
  const n = STAGES.length;
  const [aktif, setAktif] = useState(kini);
  // Naik tahap membawa kartu depan ke tahap yang baru.
  const [kiniLama, setKiniLama] = useState(kini);
  if (kiniLama !== kini) {
    setKiniLama(kini);
    setAktif(kini);
  }
  const awal = useRef<number | null>(null);
  const diseret = useRef(false);
  const geser = (d: number) => setAktif((a) => (a + d + n) % n);

  return (
    <section className="pass-card" aria-labelledby="pass-journey-h">
      <div className="pass-head jk-head">
        <h2 id="pass-journey-h">{tr('Journey')}</h2>
        {owner && (
          <Link className="pass-all" href="/passport/journey">
            {tr('Lihat detail')}
          </Link>
        )}
      </div>
      {/* Satu kartu di depan, tetangganya mengintip; urutannya melingkar. */}
      <div
        className={`jk stg-${STAGES[aktif]}`}
        role="group"
        aria-roledescription="carousel"
        aria-labelledby="pass-journey-h"
        onKeyDown={(e) => {
          diseret.current = false;
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          geser(e.key === 'ArrowLeft' ? -1 : 1);
        }}
      >
        <ol
          className="jk-panggung"
          onPointerDown={(e) => {
            awal.current = e.clientX;
            diseret.current = false;
          }}
          onPointerUp={(e) => {
            const x = awal.current;
            awal.current = null;
            if (x === null || Math.abs(e.clientX - x) <= 40) return;
            diseret.current = true;
            geser(e.clientX < x ? 1 : -1);
          }}
          onPointerCancel={() => {
            awal.current = null;
          }}
          // Melepas sesudah menyeret bukan klik.
          onClickCapture={(e) => {
            if (!diseret.current) return;
            diseret.current = false;
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          {STAGES.map((s, i) => {
            const j = peta.get(s);
            const lewat = i <= kini;
            const next = i === tujuan && i > kini;
            let p = (i - aktif + n) % n;
            if (p > n / 2) p -= n;
            return (
              <li
                key={s}
                className={`jk-kartu stg-${s}`}
                data-pos={Math.abs(p) <= 1 ? p : 'jauh'}
                aria-current={i === kini ? 'step' : undefined}
                onClick={p === 0 ? undefined : () => setAktif(i)}
              >
                <Icon name={JOURNEY_ICON[s]} className="ico" />
                <b>{tr(j?.title ?? stageName(s))}</b>
                <span>{tr(j?.detail ?? STAGE_DETAIL[s])}</span>
                {next ? (
                  <em className="goal">{tr('Target berikutnya')}</em>
                ) : (
                  <em>
                    {i === kini
                      ? tr('Tahap Anda sekarang')
                      : lewat
                        ? j && bulanTahun(j.occurredAt, lang)
                        : tr(s === 'founder' ? 'Eksklusif' : 'Belum')}
                  </em>
                )}
                {p === 0 && owner && lewat && onOpenStage && (
                  <button type="button" className="jk-buka" onClick={() => onOpenStage(s)}>
                    {tr('Buka kartu {nama}', { nama: stageName(s) })}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
        <div className="jk-kendali">
          <button type="button" className="jk-panah" onClick={() => geser(-1)} aria-label={tr('Tahap sebelumnya')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
          </button>
          <span className="jk-hitung" aria-live="polite">
            {tr('Tahap {a} dari {b}', { a: aktif + 1, b: n })}
          </span>
          <button type="button" className="jk-panah" onClick={() => geser(1)} aria-label={tr('Tahap berikutnya')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}

/* ---------- posisi Journey (profil publik) ---------- */

/**
 * Untuk pengunjung profil publik: tahap yang sedang ditempati, posisinya di
 * antara tujuh tahap, dan arti tahap itu dalam bahasa orang ketiga.
 */
export function JourneyPositionCard({ profile, journey }: { profile: Profile; journey: JourneyEvent[] }) {
  const tr = useTr();
  const { lang } = useLang();
  const s = profile.journeyStage;
  const kini = stageIndex(s);
  const r = STAGE_RULES[s];
  const ev = journey.find((j) => j.stage === s);
  return (
    <section className={`pass-card jpos stg-${s}`} aria-labelledby="pass-jpos-h">
      <div className="pass-head">
        <h2 id="pass-jpos-h">{tr('Journey')}</h2>
        <span className="pass-all">{tr('Tahap {a} dari {b}', { a: kini + 1, b: STAGES.length })}</span>
      </div>
      <div className="jpos-top">
        <span className="jpos-ico" aria-hidden>
          <Icon name={JOURNEY_ICON[s]} />
        </span>
        <div className="jpos-name">
          <b>{r.name}</b>
          <span>
            {tr(r.summary)}
            {ev && ` · ${tr('sejak {t}', { t: bulanTahun(ev.occurredAt, lang) })}`}
          </span>
        </div>
      </div>
      <ol className="jpos-track" aria-label={tr('Posisi {nama} di antara {n} tahap', { nama: r.name, n: STAGES.length })}>
        {STAGES.map((x, i) => (
          <li key={x} className={`stg-${x}${i < kini ? ' done' : i === kini ? ' now' : ''}`} aria-current={i === kini ? 'step' : undefined}>
            <span className="bar" />
            <em>{stageName(x)}</em>
          </li>
        ))}
      </ol>
      <p className="jpos-about">{tr(r.publicAbout)}</p>
      <ul className="jpos-signals">
        {r.signals.map((t) => (
          <li key={t}>
            <Icon name="check" />
            {tr(t)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Communities ---------- */

export function CommunitiesCard({ slugs, owner = false }: { slugs: string[]; owner?: boolean }) {
  const tr = useTr();
  if (!owner && slugs.length === 0) return null;
  const items = slugs.map((s) => ({ slug: s, c: findCommunity(s) }));

  return (
    <section className="pass-card" aria-labelledby="pass-coms-h">
      <div className="pass-head">
        <h2 id="pass-coms-h">{tr('Komunitas')}</h2>
        {/* Semua komunitas sudah tampil di kartu ini; tamu hanya melihat
            jumlahnya, pemilik mendapat tautan ke halaman kelolanya. */}
        {owner ? (
          <Link className="pass-all" href="/passport/communities">
            {tr('Lihat semua ({n})', { n: slugs.length })}
          </Link>
        ) : (
          <span className="pass-all">{slugs.length}</span>
        )}
      </div>
      <ul className="pass-coms">
        {items.map(({ slug, c }) => {
          const logo = localAsset(c?.logo);
          const nama = c?.name ?? slug;
          return (
            <li key={slug}>
              <Link className="pass-com" href={`/communities/${encodeURIComponent(slug)}`}>
                {logo ? (
                  <Image src={logo} alt="" width={52} height={52} />
                ) : (
                  <span className="pass-ini pass-com-ini" aria-hidden>
                    {nama.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span>{nama}</span>
              </Link>
            </li>
          );
        })}
        {owner && (
          <li>
            <Link className="pass-com add" href="/passport/communities">
              <Icon name="plus" />
              {tr('Gabung komunitas lain')}
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

/* ---------- Projects ---------- */

function rentang(p: Project, tr: Tr, lang: Lang): string {
  const a = bulanTahun(p.startedOn, lang);
  const b = p.endedOn ? bulanTahun(p.endedOn, lang) : tr('Sekarang');
  return a ? tr('{a} sampai {b}', { a, b }) : p.endedOn ? tr('Selesai {b}', { b }) : '';
}

export function ProjectsCard({ projects, owner = false }: { projects: Project[]; owner?: boolean }) {
  const tr = useTr();
  const { lang } = useLang();
  if (!owner && projects.length === 0) return null;

  return (
    <section className="pass-card" aria-labelledby="pass-proj-h">
      <div className="pass-head">
        <h2 id="pass-proj-h">{tr('Proyek')}</h2>
        {owner && (
          <Link className="pass-all" href="/passport/projects">
            {projects.length ? tr('Lihat semua ({n})', { n: projects.length }) : tr('Tambah proyek')}
          </Link>
        )}
      </div>
      {projects.length === 0 ? (
        <p className="pass-muted">
          {tr('Belum ada proyek. Proyek atau komunitas yang pernah Anda bangun adalah syarat tahap Innovator.')}
        </p>
      ) : (
        <ul className="pass-proj-list">
          {projects.slice(0, 3).map((p) => {
            const href = safeHref(p.url);
            const waktu = rentang(p, tr, lang);
            return (
              <li key={p.id} className="pass-proj">
                <div className="pass-proj-body">
                  <h3>{p.title}</h3>
                  {p.description && <p>{p.description}</p>}
                  <div className="pass-proj-meta">
                    {p.role && <span className="pass-tag">{p.role}</span>}
                    {waktu && <time>{waktu}</time>}
                  </div>
                </div>
                <div className="pass-proj-side">
                  {p.collaborators > 0 && (
                    <span className="pass-faces" title={tr('{n} kolaborator', { n: p.collaborators })}>
                      <span className="more">+{p.collaborators}</span>
                    </span>
                  )}
                  {href ? (
                    <a className="pass-outline" href={href} target="_blank" rel="noopener noreferrer">
                      {tr('Lihat proyek')}
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
