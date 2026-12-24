'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Avatar } from '@/components/passport/cards/Avatar';
import { usePassport } from '@/components/passport/PassportProvider';
import { BATAS_GELAR, Gelar, useLeaderboard } from '@/components/passport/leaderboard/Leaderboard';
import { Toggle } from '@/components/ui/form';
import { Icon } from '@/components/ui/Icon';
import { useTr } from '@/lib/i18n/pp';
import { STAGE_RULES } from '@/lib/repo/journey-rules';
import type { BarisLeaderboard, PeriodeLeaderboard } from '@/lib/types';
import { Card, EmptyState, ErrorState, PageHead, SessionGate, Skeleton, fmtNumber, useLoad } from './common';
import { TabBar } from './Tabs';

const orang = (r: BarisLeaderboard) => ({ fullName: r.nama, avatarPath: r.avatarPath, avatarUrl: r.avatarUrl });

/** Piala untuk #1, medali bernomor untuk #2 sampai #5. Warnanya mengikuti gelar (leaderboard.css). */
function Lencana({ n }: { n: number }) {
  if (n > 5) return null;
  return (
    <svg className="lb-lencana" viewBox="0 0 24 24" aria-hidden>
      {n === 1 ? (
        <>
          <path className="lb-lencana-pita" d="M6 5H2.8v2.4A4 4 0 0 0 7 11.3M18 5h3.2v2.4A4 4 0 0 1 17 11.3" fill="none" strokeWidth="1.7" />
          <path d="M6 2.5h12V9a6 6 0 0 1-12 0zM10.7 14.5h2.6V18h-2.6zM7.5 18h9v3.5h-9z" />
        </>
      ) : (
        <>
          <path className="lb-lencana-pita" d="M6 1.5h4.2L12 6l1.8-4.5H18l-3.6 8.5H9.6z" />
          <circle cx="12" cy="15" r="7.2" />
        </>
      )}
      <text x="12" y={n === 1 ? 10.6 : 18.2} textAnchor="middle">
        {n}
      </text>
    </svg>
  );
}

/** Isi pil: EXP di baris sendiri, tahap Journey untuk orang lain (EXP mereka tidak dikirim database). */
function useNilai() {
  const tr = useTr();
  return (r: BarisLeaderboard) => (r.poin != null ? `${fmtNumber(r.poin)} EXP` : r.tahap ? STAGE_RULES[r.tahap].name : tr('Profil privat'));
}

function Podium({ baris }: { baris: BarisLeaderboard[] }) {
  const tr = useTr();
  const nilai = useNilai();
  return (
    <ol className="lb-podium">
      {[1, 2, 3].map((n) => {
        const r = baris.find((x) => x.peringkat === n);
        return (
          <li key={n} className={`lb-juara lb-warna-${n}${r?.saya ? ' saya' : ''}${r ? '' : ' kosong'}`}>
            <span className="lb-foto">
              {r ? <Avatar person={orang(r)} size={112} /> : <span className="pass-ini" aria-hidden />}
              {r && <Lencana n={n} />}
            </span>
            <span className="lb-juara-nama">{r ? r.nama : tr('Belum terisi')}</span>
            {r && <span className="lb-pil">{nilai(r)}</span>}
            <span className="lb-tangga" aria-hidden>
              {n}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Leaderboard: tiga besar di podium, sisanya daftar. Peringkat menurut EXP (poin CATA
 * dari aktivitas), satu orang per posisi. Anggota berprofil privat disamarkan oleh database.
 */
export function LeaderboardSection() {
  const { repo, user, loading, error, reload } = usePassport();
  const { saya, setGelarPublik } = useLeaderboard();
  const tr = useTr();
  const nilai = useNilai();
  const [periode, setPeriode] = useState<PeriodeLeaderboard>('total');
  const uid = user?.id ?? null;
  const muat = useMemo(() => (uid ? () => repo.leaderboard(periode) : null), [repo, uid, periode]);
  const papan = useLoad(muat);

  return (
    <div className="ps2">
      <PageHead
        title="Leaderboard"
        lead="Peringkat anggota Catalyst menurut EXP, yaitu poin CATA dari aktivitas: naik tahap Journey, sertifikat, dan bergabung dengan komunitas. EXP hanya terlihat oleh pemiliknya. Kalau profil Anda privat, nama dan foto Anda disamarkan."
      />
      <SessionGate loading={loading} error={error} onRetry={() => void reload()}>
        <section className="ps2-card lb-papan" aria-label={tr('Papan peringkat')}>
          <TabBar
            items={[
              { id: 'total', label: 'Sepanjang masa' },
              { id: 'minggu', label: 'Minggu ini' },
            ]}
            value={periode}
            onChange={(id) => setPeriode(id as PeriodeLeaderboard)}
            label="Periode leaderboard"
            idPrefix="lb"
            panelId="lb-panel"
          />
          <div id="lb-panel" role="tabpanel" aria-labelledby={`lb-t-${periode}`}>
            {papan.error ? (
              <ErrorState message={papan.error} onRetry={papan.retry} />
            ) : !papan.data ? (
              <Skeleton rows={5} height={64} label="Memuat leaderboard…" />
            ) : papan.data.length === 0 ? (
              <EmptyState icon="trophy" title={periode === 'minggu' ? 'Belum ada EXP minggu ini' : 'Leaderboard masih kosong'}>
                {tr('Peringkat muncul begitu ada anggota yang mendapat EXP.')}
              </EmptyState>
            ) : (
              <>
                <Podium baris={papan.data} />
                <ol className="lb-daftar" start={4}>
                  {papan.data
                    .filter((r) => r.peringkat > 3)
                    .map((r) => (
                      <li key={r.peringkat} className={`lb-warna-${r.peringkat}${r.saya ? ' saya' : ''}${r.peringkat > BATAS_GELAR ? ' sela' : ''}`}>
                        <span className="lb-no">
                          <Icon name="trophy" />
                          {r.peringkat}
                        </span>
                        <span className="lb-foto">
                          <Avatar person={orang(r)} size={64} />
                          <Lencana n={r.peringkat} />
                        </span>
                        <span className="lb-nama">
                          <b>
                            {r.nama}
                            {r.saya && <em>{tr('Anda')}</em>}
                          </b>
                          {r.slug && <small>@{r.slug}</small>}
                        </span>
                        <span className={`lb-nilai${r.poin != null ? ' exp' : ''}`}>{nilai(r)}</span>
                      </li>
                    ))}
                </ol>
                <p className="lb-kaki">
                  {periode === 'minggu' && <>{tr('Dihitung dari EXP yang didapat sejak Senin pukul 00.00 WIB.')} </>}
                  {tr('Menampilkan {n} besar. Kalau EXP sama, yang lebih dulu mencapainya berada di atas.', { n: BATAS_GELAR })}
                </p>
              </>
            )}
          </div>
        </section>

        <Card id="lb-saya-title" title="Peringkat Anda">
          {!saya ? (
            <Skeleton rows={1} height={72} label="Memuat peringkat…" />
          ) : saya.peringkat ? (
            <div className="lb-saya">
              <Gelar n={saya.peringkat} besar />
              <div className="lb-saya-txt">
                <b>{tr('Peringkat #{n} dari {total} anggota', { n: saya.peringkat, total: fmtNumber(saya.peserta) })}</b>
                <span>{tr('{n} EXP sepanjang masa', { n: fmtNumber(saya.poin) })}</span>
              </div>
            </div>
          ) : (
            <EmptyState icon="bolt" title="Belum masuk peringkat">
              {tr('Kumpulkan EXP pertama Anda lewat Journey, sertifikat, atau komunitas.')}{' '}
              <Link className="ps2-link" href="/passport/journey">
                {tr('Buka Journey')}
              </Link>
            </EmptyState>
          )}
          {saya?.peringkat ? (
            saya.masuk ? (
              <Toggle
                label={tr('Tampilkan gelar #{n} di profil publik', { n: saya.peringkat })}
                hint={tr('Gelar ikut peringkat Anda saat ini dan hilang kalau keluar dari 50 besar.')}
                checked={saya.gelarPublik}
                onChange={(v) => void setGelarPublik(v)}
              />
            ) : (
              <p className="ps2-note">{tr('Masuk {n} besar untuk mendapat gelar peringkat.', { n: BATAS_GELAR })}</p>
            )
          ) : null}
        </Card>
      </SessionGate>
    </div>
  );
}
