'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { usePassport } from '@/components/passport/PassportProvider';
import { BATAS_GELAR, Gelar, useLeaderboard } from '@/components/passport/leaderboard/Leaderboard';
import { Toggle } from '@/components/ui/form';
import { useTr } from '@/lib/i18n/pp';
import type { PeriodeLeaderboard } from '@/lib/types';
import { Card, EmptyState, ErrorState, PageHead, SessionGate, Skeleton, fmtNumber, useLoad } from './common';
import { TabBar } from './Tabs';

/**
 * Leaderboard anonim: peringkat anggota menurut EXP (poin CATA dari aktivitas).
 * Nama sudah disamarkan oleh database (inisial + xxx); tidak ada foto atau tautan profil.
 */
export function LeaderboardSection() {
  const { repo, user, loading, error, reload } = usePassport();
  const { saya, setGelarPublik } = useLeaderboard();
  const tr = useTr();
  const [periode, setPeriode] = useState<PeriodeLeaderboard>('total');
  const uid = user?.id ?? null;
  const muat = useMemo(() => (uid ? () => repo.leaderboard(periode) : null), [repo, uid, periode]);
  const papan = useLoad(muat);

  return (
    <div className="ps2">
      <PageHead
        title="Leaderboard"
        lead="Peringkat anggota Catalyst menurut EXP, yaitu poin CATA dari aktivitas: naik tahap Journey, sertifikat, dan bergabung dengan komunitas. Semua nama disamarkan, dan EXP hanya terlihat oleh pemiliknya."
      />
      <SessionGate loading={loading} error={error} onRetry={() => void reload()}>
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

        <Card id="lb-papan-title" title="Papan peringkat">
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
            {periode === 'minggu' && <p className="ps2-note">{tr('Dihitung dari EXP yang didapat sejak Senin pukul 00.00 WIB.')}</p>}
            {papan.error ? (
              <ErrorState message={papan.error} onRetry={papan.retry} />
            ) : !papan.data ? (
              <Skeleton rows={5} height={52} label="Memuat leaderboard…" />
            ) : papan.data.length === 0 ? (
              <EmptyState icon="bolt" title={periode === 'minggu' ? 'Belum ada EXP minggu ini' : 'Leaderboard masih kosong'}>
                {tr('Peringkat muncul begitu ada anggota yang mendapat EXP.')}
              </EmptyState>
            ) : (
              <ol className="lb-daftar">
                {papan.data.map((r, i) => {
                  const sela = i > 0 && r.saya && r.peringkat > papan.data![i - 1].peringkat + 1 && !papan.data![i - 1].saya;
                  return (
                    <li key={`${r.peringkat}-${i}`} className={`${r.saya ? 'saya' : ''}${sela ? ' sela' : ''}`}>
                      <Gelar n={r.peringkat} />
                      <span className="lb-nama">
                        {r.nama}
                        {r.saya && <em>{tr('Anda')}</em>}
                      </span>
                      {r.poin != null && (
                        <span className="lb-poin">
                          <b>{fmtNumber(r.poin)}</b> EXP
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {papan.data && papan.data.length > 0 && (
              <p className="ps2-note">{tr('Menampilkan {n} besar. Peringkat sama berarti EXP-nya sama.', { n: BATAS_GELAR })}</p>
            )}
          </div>
        </Card>
      </SessionGate>
    </div>
  );
}
