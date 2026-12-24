'use client';

/* ===========================================================
   Leaderboard di Admin CMS: terbuka penuh untuk admin.
   Nama asli, email, poin CATA, EXP minggu ini, dan sejak kapan
   anggota menempati peringkatnya (public.admin_leaderboard, 0010).
   Anggota biasa melihat nama dan foto tanpa EXP orang lain.
   =========================================================== */
import { useEffect, useMemo, useState } from 'react';
import { Gelar } from '@/components/passport/leaderboard/Leaderboard';
import { Icon } from '@/components/ui/Icon';
import { getRepo } from '@/lib/repo';
import { STAGE_RULES } from '@/lib/repo/journey-rules';
import type { AdminBarisLeaderboard } from '@/lib/types';
import { Gagal, Muat } from './Cms';

const angka = (n: number) => new Intl.NumberFormat('id-ID').format(n || 0);
const tgl = (s: string | null) => (s ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(s)) : '—');
function lama(s: string | null): string {
  if (!s) return '';
  const hari = Math.floor((Date.now() - new Date(s).getTime()) / 86400000);
  return hari < 1 ? 'hari ini' : `${angka(hari)} hari`;
}

export function AdminLeaderboard({ onOpen }: { onOpen: (userId: string) => void }) {
  const repo = useMemo(() => getRepo(), []);
  const [rows, setRows] = useState<AdminBarisLeaderboard[] | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [urut, setUrut] = useState<'total' | 'minggu'>('total');

  const muat = () => {
    setGalat(null);
    repo.adminLeaderboard().then(setRows, (e: unknown) => setGalat(e instanceof Error ? e.message : 'Gagal memuat leaderboard.'));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(muat, [repo]);

  const tampil = useMemo(() => {
    const k = q.trim().toLowerCase();
    const r = (rows ?? []).filter((x) => !k || [x.nama, x.email ?? '', x.catalystId].some((v) => v.toLowerCase().includes(k)));
    return urut === 'minggu'
      ? r.filter((x) => x.peringkatMinggu != null).sort((a, b) => (a.peringkatMinggu ?? 0) - (b.peringkatMinggu ?? 0))
      : r;
  }, [rows, q, urut]);

  if (galat) return <Gagal pesan={galat} onMuat={muat} />;
  if (!rows) return <Muat />;

  const top50 = rows.filter((x) => x.peringkat <= 50).length;
  const gelarPublik = rows.filter((x) => x.peringkat <= 50 && x.gelarPublik).length;

  return (
    <>
      <div className="acms-ringkas">
        <div>
          <span className="acms-mono">Anggota diperingkat</span>
          <b>{angka(rows.length)}</b>
        </div>
        <div>
          <span className="acms-mono">Di 50 besar</span>
          <b>{angka(top50)}</b>
        </div>
        <div>
          <span className="acms-mono">Gelar public</span>
          <b>{angka(gelarPublik)}</b>
        </div>
        <div>
          <span className="acms-mono">Dapat EXP minggu ini</span>
          <b>{angka(rows.filter((x) => x.poinMinggu > 0).length)}</b>
        </div>
      </div>

      <section className="ps2-card adm-card acms-lb">
        <div className="adm-toolbar">
          <div className="ps2-search">
            <Icon name="search" />
            <input className="ui-input" type="search" placeholder="Cari nama, email, Catalyst ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari anggota" />
          </div>
          <select className="adm-select" value={urut} onChange={(e) => setUrut(e.target.value as typeof urut)} aria-label="Urutkan">
            <option value="total">Peringkat sepanjang masa</option>
            <option value="minggu">Peringkat minggu ini</option>
          </select>
        </div>
        <p className="ps2-sub">
          Anggota melihat nama dan foto di Passport, tanpa angka EXP orang lain. Nama dan foto profil privat disamarkan.
        </p>
        {!tampil.length ? (
          <div className="ui-empty">
            <b>{rows.length ? 'Tidak ada yang cocok' : 'Belum ada anggota yang punya poin'}</b>
          </div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>{urut === 'minggu' ? 'Minggu ini' : 'Peringkat'}</th>
                  <th>Anggota</th>
                  <th>Email</th>
                  <th className="num">Poin CATA</th>
                  <th className="num">EXP minggu ini</th>
                  <th>Di posisi ini sejak</th>
                  <th>Gelar</th>
                  <th>Tahap</th>
                </tr>
              </thead>
              <tbody>
                {tampil.map((r) => {
                  const n = urut === 'minggu' ? (r.peringkatMinggu ?? 0) : r.peringkat;
                  return (
                    <tr key={r.userId} onClick={() => onOpen(r.userId)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(r.userId)}>
                      <td>
                        <Gelar n={n} />
                      </td>
                      <td>
                        <span className="adm-who">
                          <span>
                            <b>
                              {r.nama}
                              {!r.profilPublik && <em className="adm-priv">privat</em>}
                            </b>
                            <small>{r.catalystId}</small>
                          </span>
                        </span>
                      </td>
                      <td className="adm-mail">{r.email ?? '—'}</td>
                      <td className="num">{angka(r.poin)}</td>
                      <td className="num">{r.poinMinggu ? `+${angka(r.poinMinggu)}` : '—'}</td>
                      <td>
                        {urut === 'minggu' ? (
                          '—'
                        ) : (
                          <>
                            {tgl(r.sejak)}
                            {r.sejak && <small className="acms-lb-lama">{lama(r.sejak)}</small>}
                          </>
                        )}
                      </td>
                      <td>{r.peringkat <= 50 ? (r.gelarPublik ? 'Public' : 'Private') : '—'}</td>
                      <td>{STAGE_RULES[r.tahap]?.name ?? r.tahap}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
