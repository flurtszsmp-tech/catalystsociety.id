import Link from 'next/link';
import { BrandMark, Icon } from '@/components/ui/Icon';
import { useTr } from '@/lib/i18n/pp';
import { useLang } from '@/lib/i18n/provider';
import { STAGES, type Profile } from '@/lib/types';
import { Avatar } from './Avatar';
import { CopyButton } from './CopyButton';
import { ShareButton } from './ShareButton';
import { StageSeal } from './StageSeal';
import { TeksRingkas } from './TeksRingkas';
import { Gelar } from '../leaderboard/Leaderboard';
import { angka, stageIndex, stageName } from './format';

interface Props {
  profile: Profile;
  communities: number;
  badges: number;
  /** true di dasbor pemilik: tampilkan Edit Profile dan tombol bagikan. */
  owner?: boolean;
  shareUrl?: string;
  /** true di profil publik: poin CATA hanya terlihat oleh pemiliknya. */
  publik?: boolean;
  /** Gelar #peringkat leaderboard, bila ada dan boleh tampil. */
  gelar?: number | null;
  /** Di profil publik: teks about pemilik, di bawah lokasi. */
  tentang?: string | null;
}

/** Kartu hitam Catalyst Passport di puncak dasbor dan profil publik. */
export function HeroCard({ profile: p, communities, badges, owner = false, shareUrl, publik = false, gelar = null, tentang }: Props) {
  const tr = useTr();
  const { lang } = useLang();
  const i = stageIndex(p.journeyStage);
  // Kemajuan diukur dari posisi tahap di antara enam tahap, bukan dari poin.
  const maju = (i / (STAGES.length - 1)) * 100;

  return (
    <section className={`pass-hero stg-${p.journeyStage}`} aria-label="Catalyst Passport">
      <div className="pass-hero-cap">Catalyst Passport</div>

      {owner && (
        <div className="pass-hero-act">
          <Link className="pass-edit" href="/passport/profile">
            <Icon name="pencil" />
            {tr('Edit profil')}
          </Link>
          {shareUrl && <ShareButton url={shareUrl} title={`${p.fullName} · Catalyst Society`} />}
        </div>
      )}

      <div className="pass-idbox">
        <div>
          <span className="cap">Catalyst ID</span>
          <b>{p.catalystId}</b>
        </div>
        <CopyButton text={p.catalystId} label="Salin Catalyst ID" done="Catalyst ID tersalin" />
      </div>

      <BrandMark className="mark pass-hero-mark" />

      <div className="pass-hero-top">
        <span className="pass-photo-wrap">
          <Avatar person={p} size={232} className="pass-photo" alt={p.fullName} />
          <StageSeal stage={p.journeyStage} className="pass-photo-seal" />
        </span>
        <div className="pass-hero-body">
          <h1>
            {p.fullName}
            {p.isVerified && (
              <span className="pass-verified-wrap" title={tr('Terverifikasi')}>
                <Icon name="verified" className="pass-verified" />
                <span className="sr-only">{tr('Terverifikasi')}</span>
              </span>
            )}
            {gelar ? <Gelar n={gelar} /> : null}
          </h1>
          {p.headline && <div className="pass-role">{p.headline}</div>}
          {p.location && (
            <div className="pass-loc">
              <Icon name="pin" />
              {p.location}
            </div>
          )}
          {tentang?.trim() && (
            <div className="pass-hero-about">
              <TeksRingkas>{tentang}</TeksRingkas>
            </div>
          )}
          {p.skills.length > 0 && (
            <ul className="pass-skills" aria-label={tr('Keahlian')}>
              {p.skills.map((s) => (
                <li key={s} className="pass-skill">
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <dl className={`pass-stats${publik ? ' tanpa-poin' : ''}`}>
        {!publik && (
          <div className="pass-stat">
            <dt>{tr('CATA Points')}</dt>
            <dd>
              <Icon name="bolt" />
              {angka(p.cataPoints, lang)}
            </dd>
          </div>
        )}
        <div className="pass-stat">
          <dt>{tr('Komunitas')}</dt>
          <dd>{communities}</dd>
        </div>
        <div className="pass-stat">
          <dt>{tr('Lencana')}</dt>
          <dd>{badges}</dd>
        </div>
        <div className="pass-stat">
          <dt>{tr('Tahap Journey')}</dt>
          <dd className={`pass-stage-dd stg-${p.journeyStage}`}>
            <StageSeal stage={p.journeyStage} label={false} />
            {stageName(p.journeyStage)}
          </dd>
        </div>
      </dl>

      <div className={`pass-prog stg-${p.journeyStage}`}>
        <div className="pass-prog-lbl">
          <span>{stageName(p.journeyStage)}</span>
          <span>{stageName(STAGES[STAGES.length - 1])}</span>
        </div>
        <div
          className="pass-prog-bar"
          role="progressbar"
          aria-label={tr('Kemajuan Journey')}
          aria-valuemin={1}
          aria-valuemax={STAGES.length}
          aria-valuenow={i + 1}
          aria-valuetext={tr('Tahap {a} dari {b}: {nama}', { a: i + 1, b: STAGES.length, nama: stageName(p.journeyStage) })}
        >
          <i style={{ width: `${maju.toFixed(1)}%` }} />
        </div>
      </div>
    </section>
  );
}
