'use client';

/* ===========================================================
   Pengajuan Community Partner dari formulir publik /gabung-mitra/.
   Admin membaca, mengunduh kontrak terisi (lib/kontrak.ts), lalu
   menyetujui (jadi kartu komunitas di website) atau menolak.
   =========================================================== */
import { useMemo, useState, type ReactNode } from 'react';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { FormError } from '@/components/ui/form';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import {
  ANGGOTA_CMS,
  LABEL_KANAL,
  TAUTAN_CMS,
  getCms,
  jadiSlug,
  logoSrc,
  sampulSrc,
  type KomunitasCms,
  type PengajuanMitra,
  type StatusPengajuan,
} from '@/lib/cms';
import { safeHref } from '@/lib/url';
import { FormKomunitas, Gagal, Laci, Muat, waktuLalu } from './Cms';

export const ALAMAT_FORM = 'catalystsociety.id/gabung-mitra';

const STATUS: Record<StatusPengajuan, { label: string; warna: string }> = {
  baru: { label: 'Baru', warna: ' kuning' },
  disetujui: { label: 'Disetujui', warna: ' hijau' },
  ditolak: { label: 'Ditolak', warna: '' },
};
const LABEL_ANGGOTA: Record<string, string> = Object.fromEntries(ANGGOTA_CMS.map((a) => [a.key, a.label]));
const nomorWa = (s: string) => {
  const d = s.replace(/\D/g, '');
  return d.startsWith('0') ? `62${d.slice(1)}` : d;
};
const tanggal = (s: string) =>
  new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(s));

export function MitraView({
  data,
  setData,
  galat,
  onMuat,
  kom,
  onKartu,
}: {
  data: PengajuanMitra[] | null;
  setData: (fn: (d: PengajuanMitra[]) => PengajuanMitra[]) => void;
  galat: string | null;
  onMuat: () => void;
  kom: KomunitasCms[] | null;
  onKartu: (k: KomunitasCms) => void;
}) {
  const toast = useToast();
  const cms = useMemo(() => getCms(), []);
  const [saring, setSaring] = useState<StatusPengajuan | ''>('baru');
  const [bukaId, setBukaId] = useState<string | null>(null);
  const [kartu, setKartu] = useState<{ p: PengajuanMitra; awal: KomunitasCms } | null>(null);

  if (galat) return <Gagal pesan={galat} onMuat={onMuat} />;
  if (!data) return <Muat />;

  const n: Record<string, number> = { '': data.length, baru: 0, disetujui: 0, ditolak: 0 };
  data.forEach((p) => n[p.status]++);
  const rows = data.filter((p) => !saring || p.status === saring);
  const buka = data.find((p) => p.id === bukaId) ?? null;
  const ganti = (p: PengajuanMitra) => setData((d) => d.map((x) => (x.id === p.id ? p : x)));

  function setujui(p: PengajuanMitra) {
    const dasar = jadiSlug(p.nama) || 'komunitas';
    let slug = dasar;
    for (let i = 2; kom?.some((k) => k.slug === slug); i++) slug = `${dasar}-${i}`;
    setBukaId(null);
    setKartu({
      p,
      awal: {
        slug,
        nama: p.nama,
        kanal: p.kanal,
        kategori: p.kategori ?? '',
        logo: p.logo,
        sampul: p.sampul,
        topik: p.topik,
        anggota: p.anggota.length ? p.anggota : ['free'],
        web: p.web,
        wa: p.wa,
        discord: p.discord,
        ig: p.ig,
        tiktok: p.tiktok,
        deskripsi: p.deskripsi ? { id: p.deskripsi } : {},
        tampil: true,
        urutan: 0,
      },
    });
  }

  async function salinTautan() {
    try {
      await navigator.clipboard.writeText(`https://${ALAMAT_FORM}/`);
      toast('Tautan formulir disalin');
    } catch {
      toast(`Salin manual: https://${ALAMAT_FORM}/`, 'error');
    }
  }

  return (
    <>
      <div className="acms-chips" role="group" aria-label="Saring status">
        {(['baru', 'disetujui', 'ditolak', ''] as const).map((s) => (
          <button key={s || 'semua'} type="button" className={`acms-chip${saring === s ? ' on' : ''}`} aria-pressed={saring === s} onClick={() => setSaring(s)}>
            {s ? STATUS[s].label : 'Semua'}
            <i>{n[s]}</i>
          </button>
        ))}
      </div>
      <div className="acms-panel">
        {rows.length ? (
          rows.map((p) => (
            <button key={p.id} type="button" className="acms-baris" onClick={() => setBukaId(p.id)}>
              <img className="acms-logo" src={logoSrc(p.logo)} alt="" loading="lazy" />
              <span className="acms-isi">
                <b>{p.nama}</b>
                <span>
                  {LABEL_KANAL[p.kanal]} · PIC {p.pic_nama} · {waktuLalu(p.dibuat)}
                </span>
              </span>
              <span className={`acms-lencana${STATUS[p.status].warna}`}>{STATUS[p.status].label}</span>
              <Icon name="chevron" className="acms-panah" />
            </button>
          ))
        ) : (
          <div className="acms-baris">
            <span className="acms-isi">
              <b>{data.length ? 'Tidak ada pengajuan di sini' : 'Belum ada pengajuan'}</b>
              <span>Bagikan tautan formulir ke komunitas calon mitra.</span>
            </span>
          </div>
        )}
      </div>
      <p className="acms-catatan">
        Formulir publik: <b>{ALAMAT_FORM}</b>.{' '}
        <button type="button" className="acms-tautan" onClick={() => void salinTautan()}>
          Salin tautan
        </button>
        . Pengajuan yang disetujui menjadi kartu komunitas dan langsung tayang di website.
      </p>

      {buka && (
        <DetailPengajuan
          key={buka.id}
          p={buka}
          onClose={() => setBukaId(null)}
          onUbah={ganti}
          onSetujui={() => setujui(buka)}
          onHapus={() => {
            setData((d) => d.filter((x) => x.id !== buka.id));
            setBukaId(null);
          }}
        />
      )}

      {kartu && (
        <FormKomunitas
          key={kartu.p.id}
          awal={kartu.awal}
          baru
          judul="Buat kartu komunitas"
          urutanBaru={Math.max(0, ...(kom ?? []).map((k) => k.urutan)) + 10}
          onClose={() => setKartu(null)}
          onHapus={() => setKartu(null)}
          onSimpan={(k) => {
            const p = kartu.p;
            setKartu(null);
            onKartu(k);
            cms.ubahPengajuan(p.id, { status: 'disetujui', slug: k.slug }).then(
              () => ganti({ ...p, status: 'disetujui', slug: k.slug }),
              (e) => toast(`Kartu sudah dibuat, tapi status pengajuan gagal diperbarui. ${e instanceof Error ? e.message : ''}`, 'error'),
            );
          }}
        />
      )}
    </>
  );
}

function DetailPengajuan({
  p,
  onClose,
  onUbah,
  onSetujui,
  onHapus,
}: {
  p: PengajuanMitra;
  onClose: () => void;
  onUbah: (p: PengajuanMitra) => void;
  onSetujui: () => void;
  onHapus: () => void;
}) {
  const toast = useToast();
  const cms = useMemo(() => getCms(), []);
  const [sibuk, setSibuk] = useState<'kontrak' | 'tolak' | 'hapus' | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [hapus, setHapus] = useState(false);
  const s = STATUS[p.status];

  async function unduh() {
    setGalat(null);
    setSibuk('kontrak');
    try {
      const { buatKontrak, simpanBerkas, namaBerkasKontrak } = await import('@/lib/kontrak');
      simpanBerkas(await buatKontrak(p), namaBerkasKontrak(p.nama));
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Kontrak gagal dibuat.');
    } finally {
      setSibuk(null);
    }
  }

  async function tolak() {
    setGalat(null);
    setSibuk('tolak');
    try {
      await cms.ubahPengajuan(p.id, { status: 'ditolak' });
      onUbah({ ...p, status: 'ditolak' });
      toast(`Pengajuan ${p.nama} ditolak`);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setSibuk(null);
    }
  }

  async function hapusSekarang() {
    setSibuk('hapus');
    try {
      await cms.hapusPengajuan(p.id);
      toast(`Pengajuan ${p.nama} dihapus`);
      setHapus(false);
      onHapus();
    } catch (e) {
      setHapus(false);
      setGalat(e instanceof Error ? e.message : 'Gagal menghapus.');
    } finally {
      setSibuk(null);
    }
  }

  const baris = (label: string, isi: ReactNode) => (
    <div>
      <dt>{label}</dt>
      <dd>{isi}</dd>
    </div>
  );
  const tautan = TAUTAN_CMS.filter((t) => p[t.key]);

  return (
    <Laci
      judul="Pengajuan mitra"
      onClose={onClose}
      sibuk={!!sibuk}
      kaki={
        <>
          <button type="button" className="acms-tombol bahaya" onClick={() => setHapus(true)} disabled={!!sibuk}>
            Hapus
          </button>
          {p.status === 'baru' && (
            <button type="button" className="acms-tombol" onClick={() => void tolak()} disabled={!!sibuk}>
              {sibuk === 'tolak' ? 'Menyimpan…' : 'Tolak'}
            </button>
          )}
          {p.status === 'disetujui' ? (
            <button type="button" className="acms-tombol utama" onClick={onClose}>
              Tutup
            </button>
          ) : (
            <button type="button" className="acms-tombol utama" onClick={onSetujui} disabled={!!sibuk}>
              Setujui
            </button>
          )}
        </>
      }
    >
      <FormError message={galat} />
      <div className="acms-aju-kepala">
        <img className="acms-logo" src={logoSrc(p.logo)} alt="" />
        <div>
          <b>{p.nama}</b>
          <span>
            {LABEL_KANAL[p.kanal]}
            {p.kategori ? `, ${p.kategori}` : ''}
          </span>
          <span>Masuk {tanggal(p.dibuat)}</span>
        </div>
        <span className={`acms-lencana${s.warna}`}>{s.label}</span>
      </div>
      {p.status === 'disetujui' && p.slug && (
        <p className="acms-aju-info">
          Sudah jadi kartu komunitas.{' '}
          <a href={`/?k=${encodeURIComponent(p.slug)}`} target="_blank" rel="noopener noreferrer">
            Lihat di website
          </a>
        </p>
      )}
      {p.status !== 'disetujui' && (
        <p className="acms-aju-catatan">Setujui membuka form kartu komunitas yang sudah terisi data ini. Periksa dulu, lalu simpan supaya tayang di website.</p>
      )}
      <button type="button" className="acms-tombol acms-penuh" onClick={() => void unduh()} disabled={!!sibuk}>
        <Icon name="download" />
        {sibuk === 'kontrak' ? 'Menyiapkan kontrak…' : 'Unduh kontrak PDF'}
      </button>
      <p className="acms-aju-catatan">Kontrak Community Partnership 2027, terisi nama komunitas, PIC, dan tanggal pengajuan.</p>

      {p.sampul && <img className="acms-aju-sampul" src={sampulSrc(p.sampul)} alt="Foto backdrop dari komunitas" />}
      <dl className="acms-aju-data">
        {baris('Deskripsi', p.deskripsi || 'Tidak diisi')}
        {baris('Topik', p.topik.length ? p.topik.join(', ') : 'Tidak diisi')}
        {baris('Jenis anggota', p.anggota.map((a) => LABEL_ANGGOTA[a] ?? a).join(', ') || 'Tidak diisi')}
        {tautan.map((t) =>
          baris(
            t.label,
            <a href={safeHref(p[t.key]) ?? undefined} target="_blank" rel="noopener noreferrer">
              {p[t.key]}
            </a>,
          ),
        )}
      </dl>
      <p className="acms-sub">Perwakilan (PIC). Tidak tampil di website.</p>
      <dl className="acms-aju-data">
        {baris('Nama', p.pic_nama)}
        {baris('Jabatan', p.pic_jabatan)}
        {baris('Email', <a href={`mailto:${p.pic_email}`}>{p.pic_email}</a>)}
        {baris(
          'WhatsApp',
          <a href={`https://wa.me/${nomorWa(p.pic_wa)}`} target="_blank" rel="noopener noreferrer">
            {p.pic_wa}
          </a>,
        )}
        {baris('Tanda tangan', p.ttd ? <img className="acms-aju-ttd" src={p.ttd} alt={`Tanda tangan ${p.pic_nama}`} /> : 'Tidak ada')}
      </dl>
      <ConfirmDialog
        open={hapus}
        title={`Hapus pengajuan ${p.nama}?`}
        message="Data pengajuan dan PIC hilang dari admin. Kartu komunitas yang sudah dibuat dari pengajuan ini tidak ikut terhapus."
        confirmLabel="Ya, hapus"
        danger
        busy={sibuk === 'hapus'}
        onConfirm={() => void hapusSekarang()}
        onCancel={() => setHapus(false)}
      />
    </Laci>
  );
}
