'use client';

/* ===========================================================
   Bagian Website di Admin CMS: Komunitas dan Konten Landing.
   Data lewat lib/cms.ts; setiap tulis diputuskan database (is_staff).
   =========================================================== */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ConfirmDialog, Modal } from '@/components/ui/Dialog';
import { FileButton, FormError, TagInput } from '@/components/ui/form';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import {
  ANGGOTA_CMS,
  BAHASA,
  KANAL_CMS,
  LABEL_KANAL,
  LOGO_MAKS,
  LOGO_TIPE,
  SLUG_CMS,
  TAUTAN_CMS,
  getCms,
  htmlKeTeks,
  jadiSlug,
  kecilkanFoto,
  logoSrc,
  rapikanTautan,
  sampulSrc,
  type Bahasa,
  type KanalCms,
  type KomunitasCms,
  type RiwayatCms,
  type Teks3,
} from '@/lib/cms';

export type Kamus = Record<Bahasa, Record<string, string>> | null;

/* ---------- potongan kecil ---------- */

export function Laci({
  judul,
  onClose,
  sibuk,
  kaki,
  children,
}: {
  judul: string;
  onClose: () => void;
  sibuk?: boolean;
  kaki: ReactNode;
  children: ReactNode;
}) {
  return (
    <Modal open onClose={onClose} title={judul} className="acms-laci" width={560} dismissible={!sibuk}>
      <div className="acms-laci-isi">{children}</div>
      <div className="acms-laci-kaki">{kaki}</div>
    </Modal>
  );
}

export function Bidang({ label, catatan, children, htmlFor }: { label: string; catatan?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="acms-bidang">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span className="acms-lbl">{label}</span>}
      {children}
      {catatan && <small>{catatan}</small>}
    </div>
  );
}

export function Sakelar({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} className={`ui-switch acms-sakelar${on ? ' on' : ''}`} onClick={onChange} disabled={disabled}>
      <span />
    </button>
  );
}

/** Bagian landing yang bisa disembunyikan. Angka mati secara bawaan (nyala = 'ya'), pita logo nyala secara bawaan (mati = 'tidak'). */
export const BAGIAN_LANDING = [
  { kunci: 'pm.tampil', judul: 'Logo Community Partners', ket: 'Pita logo komunitas yang bergerak', ikon: 'users', bawaan: true },
  { kunci: 'cp.tampil', judul: 'Logo Corporate Partners', ket: 'Pita logo mitra korporat yang bergerak', ikon: 'briefcase', bawaan: true },
  { kunci: 'rd.n5_tampil', judul: 'Angka pencapaian', ket: 'Deretan angka di bawah kalimat besar', ikon: 'chart', bawaan: false },
];

/** Sakelar tampil atau sembunyi per bagian landing. Langsung tersimpan dan tayang begitu ditekan. */
export function TampilanLanding({
  teks,
  kunci,
  tanpaKomunitas,
  onTersimpan,
}: {
  teks: Record<string, Teks3> | null;
  /** batasi ke kunci tertentu; kosong = semua */
  kunci?: string[];
  /** semua komunitas disembunyikan: pita Community Partners ikut hilang walau sakelarnya nyala */
  tanpaKomunitas: boolean;
  onTersimpan: (ubah: Record<string, Teks3 | null>) => void;
}) {
  const toast = useToast();
  const cms = useMemo(() => getCms(), []);
  const [sibuk, setSibuk] = useState<string | null>(null);
  return (
    <div className="acms-panel">
      {BAGIAN_LANDING.filter((b) => !kunci || kunci.includes(b.kunci)).map((b) => {
        const isi = teks?.[b.kunci]?.id;
        const on = b.bawaan ? isi !== 'tidak' : isi === 'ya';
        const ganti = async () => {
          const baru = !on === b.bawaan ? null : { id: b.bawaan ? 'tidak' : 'ya' };
          setSibuk(b.kunci);
          try {
            await cms.simpanTeks(b.kunci, baru);
            onTersimpan({ [b.kunci]: baru });
            toast(on ? `${b.judul} disembunyikan dari landing` : `${b.judul} tampil di landing`);
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Gagal menyimpan.', 'error');
          } finally {
            setSibuk(null);
          }
        };
        return (
          <div key={b.kunci} className={`acms-baris${on ? '' : ' redup'}`}>
            <span className="acms-ik">
              <Icon name={b.ikon} />
            </span>
            <span className="acms-isi">
              <b>{b.judul}</b>
              <span>{b.kunci === 'pm.tampil' && on && tanpaKomunitas ? 'Ikut hilang karena semua komunitas disembunyikan' : b.ket}</span>
            </span>
            <Sakelar on={on} label={`Tampilkan ${b.judul} di landing`} disabled={!teks || sibuk !== null} onChange={() => void ganti()} />
          </div>
        );
      })}
    </div>
  );
}

/** Satu isian tiga bahasa: tombol bahasa di atas, satu kotak teks per bahasa. */
function TeksBahasa({
  label,
  nilai,
  onChange,
  catatan,
  baris = 4,
  bawaan,
}: {
  label: string;
  nilai: Teks3;
  onChange: (v: Teks3) => void;
  catatan?: ReactNode;
  baris?: number;
  bawaan?: Teks3;
}) {
  const [b, setB] = useState<Bahasa>('id');
  return (
    <Bidang label={label} catatan={catatan}>
      <div className="acms-segmen" role="tablist" aria-label={`Bahasa ${label}`}>
        {BAHASA.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={b === x.key} className={b === x.key ? 'on' : ''} onClick={() => setB(x.key)}>
            {x.label}
            {!(nilai[x.key] ?? '').trim() && <i className="acms-kosong" aria-label="kosong" />}
          </button>
        ))}
      </div>
      <textarea
        key={b}
        aria-label={`${label} (${BAHASA.find((x) => x.key === b)!.label})`}
        rows={baris}
        value={nilai[b] ?? ''}
        placeholder={bawaan?.[b] ?? ''}
        onChange={(e) => onChange({ ...nilai, [b]: e.target.value })}
      />
    </Bidang>
  );
}

export const waktuLalu = (s: string) => {
  const d = (Date.now() - new Date(s).getTime()) / 1000;
  if (d < 60) return 'Baru saja';
  if (d < 3600) return `${Math.floor(d / 60)} menit lalu`;
  if (d < 86400) return `${Math.floor(d / 3600)} jam lalu`;
  if (d < 172800) return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(s));
};

/* ===================== Komunitas ===================== */

const KOSONG: KomunitasCms = {
  slug: '',
  nama: '',
  kanal: 'business',
  kategori: '',
  logo: '',
  sampul: null,
  topik: [],
  anggota: ['free'],
  web: null,
  wa: null,
  discord: null,
  ig: null,
  tiktok: null,
  deskripsi: {},
  tampil: true,
  urutan: 0,
};

export function KomunitasCmsView({
  data,
  setData,
  galat,
  onMuat,
  baru,
  onBaruSelesai,
  teks,
  onTeks,
}: {
  data: KomunitasCms[] | null;
  setData: (fn: (d: KomunitasCms[]) => KomunitasCms[]) => void;
  galat: string | null;
  onMuat: () => void;
  baru: boolean;
  onBaruSelesai: () => void;
  teks: Record<string, Teks3> | null;
  onTeks: (ubah: Record<string, Teks3 | null>) => void;
}) {
  const toast = useToast();
  const cms = useMemo(() => getCms(), []);
  const [kanal, setKanal] = useState<string>('');
  const [q, setQ] = useState('');
  const [ubah, setUbah] = useState<KomunitasCms | null>(null);
  const [sibuk, setSibuk] = useState<string | null>(null);

  const terbuka = baru ? KOSONG : ubah;
  const urut = useMemo(() => [...(data ?? [])].sort((a, b) => a.urutan - b.urutan || a.nama.localeCompare(b.nama)), [data]);
  const tersaring = !!(kanal || q.trim());
  const rows = urut.filter((k) => (!kanal || k.kanal === kanal) && (!q.trim() || `${k.nama} ${k.kategori ?? ''} ${k.topik.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())));

  if (galat) return <Gagal pesan={galat} onMuat={onMuat} />;
  if (!data) return <Muat />;

  async function sakelar(k: KomunitasCms) {
    const on = !k.tampil;
    setData((d) => d.map((x) => (x.slug === k.slug ? { ...x, tampil: on } : x)));
    try {
      await cms.ubahKomunitas(k.slug, { tampil: on });
      toast(on ? `${k.nama} tampil di website` : `${k.nama} disembunyikan dari website`);
    } catch (e) {
      setData((d) => d.map((x) => (x.slug === k.slug ? { ...x, tampil: !on } : x)));
      toast(e instanceof Error ? e.message : 'Gagal menyimpan.', 'error');
    }
  }

  async function geser(k: KomunitasCms, arah: -1 | 1) {
    const i = urut.findIndex((x) => x.slug === k.slug);
    const j = i + arah;
    if (j < 0 || j >= urut.length) return;
    const baruUrut = [...urut];
    [baruUrut[i], baruUrut[j]] = [baruUrut[j], baruUrut[i]];
    const nomor = new Map(baruUrut.map((x, n) => [x.slug, (n + 1) * 10]));
    const berubah = baruUrut.filter((x) => x.urutan !== nomor.get(x.slug));
    const lama = data;
    setData((d) => d.map((x) => ({ ...x, urutan: nomor.get(x.slug) ?? x.urutan })));
    setSibuk(k.slug);
    try {
      for (const x of berubah) await cms.ubahKomunitas(x.slug, { urutan: nomor.get(x.slug)! });
    } catch (e) {
      setData(() => lama ?? []);
      toast(e instanceof Error ? e.message : 'Gagal menggeser urutan.', 'error');
    } finally {
      setSibuk(null);
    }
  }

  const n = { '': urut.length } as Record<string, number>;
  urut.forEach((k) => (n[k.kanal] = (n[k.kanal] ?? 0) + 1));

  return (
    <>
      <div className="acms-pita">
        <TampilanLanding teks={teks} kunci={['pm.tampil', 'cp.tampil']} tanpaKomunitas={!data.some((k) => k.tampil)} onTersimpan={onTeks} />
      </div>
      <div className="acms-alat">
        <label className="acms-cari">
          <Icon name="search" />
          <input type="search" placeholder="Cari nama komunitas" aria-label="Cari komunitas" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <div className="acms-chips" role="group" aria-label="Saring kanal">
        <button type="button" className={`acms-chip${!kanal ? ' on' : ''}`} aria-pressed={!kanal} onClick={() => setKanal('')}>
          Semua<i>{n['']}</i>
        </button>
        {KANAL_CMS.filter((x) => n[x.key]).map((x) => (
          <button key={x.key} type="button" className={`acms-chip${kanal === x.key ? ' on' : ''}`} aria-pressed={kanal === x.key} onClick={() => setKanal(x.key)}>
            {x.label}
            <i>{n[x.key]}</i>
          </button>
        ))}
      </div>
      <div className="acms-panel">
        {rows.length ? (
          rows.map((k) => {
            const i = urut.indexOf(k);
            return (
              <div key={k.slug} className={`acms-baris${k.tampil ? '' : ' redup'}`}>
                <button type="button" className="acms-buka" onClick={() => setUbah(k)}>
                  <img className="acms-logo" src={logoSrc(k.logo)} alt="" loading="lazy" />
                  <span className="acms-isi">
                    <b>{k.nama}</b>
                    <span>
                      {LABEL_KANAL[k.kanal]}
                      {k.kategori ? `, ${k.kategori}` : ''}
                      {!k.tampil && ' · disembunyikan'}
                    </span>
                  </span>
                </button>
                {!tersaring && (
                  <span className="acms-geser">
                    <button type="button" aria-label={`Naikkan ${k.nama}`} title="Naikkan" disabled={i === 0 || sibuk !== null} onClick={() => void geser(k, -1)}>
                      <Icon name="up" />
                    </button>
                    <button type="button" aria-label={`Turunkan ${k.nama}`} title="Turunkan" disabled={i === urut.length - 1 || sibuk !== null} onClick={() => void geser(k, 1)}>
                      <Icon name="up" className="acms-bawah" />
                    </button>
                  </span>
                )}
                <Sakelar on={k.tampil} label={`Tampilkan ${k.nama} di website`} onChange={() => void sakelar(k)} />
              </div>
            );
          })
        ) : (
          <div className="acms-baris">
            <span className="acms-isi">
              <b>Tidak ada yang cocok</b>
              <span>Coba kata lain atau pilih Semua.</span>
            </span>
          </div>
        )}
      </div>
      <p className="acms-catatan">
        Sakelar mati berarti komunitas disembunyikan dari website tanpa dihapus. Kalau semuanya mati, bagian Komunitas di landing ikut hilang.{' '}
        {tersaring ? 'Hapus pencarian dan pilih Semua untuk menggeser urutan.' : 'Tombol panah menggeser urutan tampil di website.'}
      </p>

      {terbuka && (
        <FormKomunitas
          key={baru ? 'baru' : terbuka.slug}
          awal={terbuka}
          baru={baru}
          urutanBaru={(urut[urut.length - 1]?.urutan ?? 0) + 10}
          onClose={() => (baru ? onBaruSelesai() : setUbah(null))}
          onSimpan={(k) => {
            setData((d) => (baru ? [...d, k] : d.map((x) => (x.slug === k.slug ? k : x))));
            if (baru) onBaruSelesai();
            else setUbah(null);
          }}
          onHapus={(slug) => {
            setData((d) => d.filter((x) => x.slug !== slug));
            setUbah(null);
          }}
        />
      )}
    </>
  );
}

export function FormKomunitas({
  awal,
  baru,
  judul,
  urutanBaru,
  onClose,
  onSimpan,
  onHapus,
}: {
  awal: KomunitasCms;
  baru: boolean;
  judul?: string;
  urutanBaru: number;
  onClose: () => void;
  onSimpan: (k: KomunitasCms) => void;
  onHapus: (slug: string) => void;
}) {
  const toast = useToast();
  const cms = useMemo(() => getCms(), []);
  const [f, setF] = useState<KomunitasCms>(() => ({ ...awal, kategori: awal.kategori ?? '', deskripsi: { ...awal.deskripsi } }));
  const [slugManual, setSlugManual] = useState(!baru);
  const [galat, setGalat] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [unggah, setUnggah] = useState<'logo' | 'sampul' | null>(null);
  // foto backdrop terakhir, tetap diingat walau sempat pindah ke Bawaan
  const [foto, setFoto] = useState<string | null>(awal.sampul ?? null);
  const [hapus, setHapus] = useState(false);
  const set = <K extends keyof KomunitasCms>(k: K, v: KomunitasCms[K]) => setF((x) => ({ ...x, [k]: v }));

  async function pilihLogo(berkas: File) {
    if (!LOGO_TIPE.includes(berkas.type)) return setGalat('Logo harus PNG, JPG, atau WebP. SVG tidak diterima.');
    if (berkas.size > LOGO_MAKS) return setGalat('Logo maksimal 1 MB. Kecilkan dulu ukurannya.');
    setGalat(null);
    setUnggah('logo');
    try {
      set('logo', await cms.unggahLogo(berkas, f.slug || jadiSlug(f.nama)));
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal mengunggah logo.');
    } finally {
      setUnggah(null);
    }
  }

  async function pilihSampul(berkas: File) {
    if (!LOGO_TIPE.includes(berkas.type)) return setGalat('Foto backdrop harus PNG, JPG, atau WebP.');
    if (berkas.size > 25 * 1024 * 1024) return setGalat('Foto backdrop maksimal 25 MB.');
    setGalat(null);
    setUnggah('sampul');
    try {
      const url = await cms.unggahLogo(await kecilkanFoto(berkas), f.slug || jadiSlug(f.nama), 'sampul');
      setFoto(url);
      set('sampul', url);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal mengunggah foto backdrop.');
    } finally {
      setUnggah(null);
    }
  }

  async function simpan() {
    const k: KomunitasCms = { ...f, nama: f.nama.trim(), slug: (f.slug || jadiSlug(f.nama)).trim() };
    for (const t of TAUTAN_CMS) k[t.key] = rapikanTautan(k[t.key]);
    setF(k);
    if (!k.nama) return setGalat('Nama komunitas wajib diisi.');
    if (!k.logo) return setGalat('Pilih logo komunitas dulu.');
    if (!SLUG_CMS.test(k.slug)) return setGalat('Slug hanya boleh huruf kecil, angka, dan tanda hubung, misalnya komunitas-baru.');
    const salah = TAUTAN_CMS.find((t) => k[t.key] && !/^https:\/\/[^\s"'<>`]+$/.test(k[t.key]!));
    if (salah) return setGalat(`Tautan ${salah.label} tidak sah. Salin alamat lengkapnya, diawali https://`);
    if (!k.anggota.length) return setGalat('Pilih minimal satu jenis anggota.');
    if (baru) k.urutan = urutanBaru;
    setGalat(null);
    setSibuk(true);
    try {
      await cms.simpanKomunitas(k, baru);
      toast(baru ? `${k.nama} ditambahkan dan sudah tayang` : 'Perubahan disimpan dan sudah tayang');
      onSimpan({ ...k, diubah: new Date().toISOString() });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setSibuk(false);
    }
  }

  async function hapusSekarang() {
    setSibuk(true);
    try {
      await cms.hapusKomunitas(awal.slug);
      toast(`${awal.nama} dihapus dari website`);
      setHapus(false);
      onHapus(awal.slug);
    } catch (e) {
      setHapus(false);
      setGalat(e instanceof Error ? e.message : 'Gagal menghapus.');
    } finally {
      setSibuk(false);
    }
  }

  return (
    <Laci
      judul={judul ?? (baru ? 'Tambah komunitas' : awal.nama)}
      onClose={onClose}
      sibuk={sibuk || !!unggah}
      kaki={
        <>
          {!baru && (
            <button type="button" className="acms-tombol bahaya" onClick={() => setHapus(true)} disabled={sibuk}>
              Hapus
            </button>
          )}
          <button type="button" className="acms-tombol" onClick={onClose} disabled={sibuk || !!unggah}>
            Batal
          </button>
          <button type="button" className="acms-tombol utama" onClick={() => void simpan()} disabled={sibuk || !!unggah}>
            {sibuk ? 'Menyimpan…' : 'Simpan'}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void simpan();
        }}
      >
        <FormError message={galat} />
        <Bidang label="Logo" catatan="PNG, JPG, atau WebP, maksimal 1 MB. Bentuk persegi, minimal 160 x 160 piksel.">
          <div className="acms-logo-pilih">
            {f.logo ? (
              <img src={logoSrc(f.logo)} alt="" />
            ) : (
              <span className="acms-logo-kosong" aria-hidden>
                <Icon name="plus" />
              </span>
            )}
            <FileButton accept={LOGO_TIPE.join(',')} onFile={(b) => void pilihLogo(b)} disabled={!!unggah || sibuk} className="acms-tombol">
              {unggah === 'logo' ? 'Mengunggah…' : f.logo ? 'Ganti logo' : 'Pilih logo'}
            </FileButton>
          </div>
        </Bidang>
        <Bidang label="Backdrop kartu" catatan="Latar di bagian atas kartu dan halaman detail. Foto otomatis dikecilkan; foto mendatar paling pas.">
          <div className="acms-sampul" role="group" aria-label="Pilihan backdrop">
            <button type="button" className={`acms-sampul-opsi${!f.sampul ? ' on' : ''}`} aria-pressed={!f.sampul} onClick={() => set('sampul', null)} disabled={!!unggah || sibuk}>
              <span className="acms-sampul-gbr">{f.logo && <img className="kabur" src={logoSrc(f.logo)} alt="" />}</span>
              <span className="acms-sampul-nama">
                Bawaan<small>Logo dikaburkan</small>
              </span>
            </button>
            {foto ? (
              <button type="button" className={`acms-sampul-opsi${f.sampul ? ' on' : ''}`} aria-pressed={!!f.sampul} onClick={() => set('sampul', foto)} disabled={!!unggah || sibuk}>
                <span className="acms-sampul-gbr">
                  <img src={sampulSrc(foto)} alt="" />
                </span>
                <span className="acms-sampul-nama">
                  Foto sendiri<small>Foto unggahan</small>
                </span>
              </button>
            ) : (
              <FileButton accept={LOGO_TIPE.join(',')} onFile={(b) => void pilihSampul(b)} disabled={!!unggah || sibuk} className="acms-sampul-opsi">
                <span className="acms-sampul-gbr kosong">
                  <Icon name="plus" />
                </span>
                <span className="acms-sampul-nama">
                  Foto sendiri<small>{unggah === 'sampul' ? 'Mengunggah…' : 'Unggah foto'}</small>
                </span>
              </FileButton>
            )}
          </div>
          {foto && (
            <FileButton accept={LOGO_TIPE.join(',')} onFile={(b) => void pilihSampul(b)} disabled={!!unggah || sibuk} className="acms-tombol acms-sampul-ganti">
              {unggah === 'sampul' ? 'Mengunggah…' : 'Ganti foto'}
            </FileButton>
          )}
        </Bidang>
        <Bidang label="Nama komunitas" htmlFor="km-nama">
          <input
            id="km-nama"
            value={f.nama}
            maxLength={80}
            placeholder="Contoh: Komunitas Baru"
            data-autofocus
            onChange={(e) => {
              const nama = e.target.value;
              setF((x) => ({ ...x, nama, slug: slugManual ? x.slug : jadiSlug(nama) }));
            }}
          />
        </Bidang>
        <div className="acms-berdua">
          <Bidang label="Kanal" htmlFor="km-kanal">
            <select id="km-kanal" value={f.kanal} onChange={(e) => set('kanal', e.target.value as KanalCms)}>
              {KANAL_CMS.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </select>
          </Bidang>
          <Bidang label="Kategori" htmlFor="km-kat">
            <input id="km-kat" value={f.kategori ?? ''} maxLength={40} placeholder="Contoh: Trading" onChange={(e) => set('kategori', e.target.value)} />
          </Bidang>
        </div>
        <TagInput label="Topik" hint="Ketik lalu tekan Enter. Tampil di kartu komunitas." value={f.topik} onChange={(v) => set('topik', v)} max={8} placeholder="Contoh: Crypto" />
        <Bidang label="Jenis anggota">
          <div className="acms-cek">
            {ANGGOTA_CMS.map((a) => (
              <label key={a.key}>
                <input
                  type="checkbox"
                  checked={f.anggota.includes(a.key)}
                  onChange={(e) => set('anggota', e.target.checked ? [...f.anggota, a.key] : f.anggota.filter((x) => x !== a.key))}
                />
                {a.label}
              </label>
            ))}
          </div>
        </Bidang>
        <p className="acms-sub">Tautan. Tombol Gabung di website memakai tautan pertama yang terisi, dari atas ke bawah.</p>
        {TAUTAN_CMS.map((t) => (
          <Bidang key={t.key} label={t.label} htmlFor={`km-${t.key}`}>
            <input
              id={`km-${t.key}`}
              type="url"
              inputMode="url"
              value={f[t.key] ?? ''}
              placeholder={t.ph}
              onChange={(e) => set(t.key, e.target.value)}
              onBlur={(e) => set(t.key, rapikanTautan(e.target.value))}
            />
          </Bidang>
        ))}
        <TeksBahasa
          label="Deskripsi halaman detail"
          nilai={f.deskripsi}
          onChange={(v) => set('deskripsi', v)}
          catatan="Bahasa yang kosong memakai teks Inggris, lalu Indonesia."
        />
        <Bidang
          label="Alamat halaman (slug)"
          htmlFor="km-slug"
          catatan={baru ? `Halaman detail: catalystsociety.id/?k=${f.slug || 'nama-komunitas'}` : 'Slug tidak bisa diganti supaya tautan lama tetap jalan.'}
        >
          <input
            id="km-slug"
            value={f.slug}
            readOnly={!baru}
            maxLength={60}
            onChange={(e) => {
              setSlugManual(true);
              set('slug', e.target.value.toLowerCase());
            }}
          />
        </Bidang>
        <button type="submit" hidden />
      </form>
      <ConfirmDialog
        open={hapus}
        title={`Hapus ${awal.nama}?`}
        message="Komunitas ini hilang dari website dan tidak bisa dikembalikan dari admin. Kalau hanya ingin menyembunyikan sementara, matikan sakelarnya saja."
        confirmLabel="Ya, hapus"
        danger
        busy={sibuk}
        onConfirm={() => void hapusSekarang()}
        onCancel={() => setHapus(false)}
      />
    </Laci>
  );
}

/* ===================== Konten Landing ===================== */

type Isian = { kunci: string; label: string; jenis: 'teks' | 'angka' | 'sakelar'; baris?: number; catatan?: string };
export const BAGIAN: { id: string; judul: string; ringkas: string; ikon: string; isian: Isian[] }[] = [
  {
    id: 'hero',
    judul: 'Hero',
    ringkas: 'Judul, deskripsi, dan dua tombol di bagian paling atas',
    ikon: 'home',
    isian: [
      { kunci: 'hero.judul', label: 'Judul', jenis: 'teks', baris: 2, catatan: 'Tekan Enter untuk pindah baris (di HP baris digabung otomatis).' },
      { kunci: 'hero.desc', label: 'Deskripsi', jenis: 'teks', baris: 4 },
      { kunci: 'hero.buat', label: 'Tombol utama', jenis: 'teks', baris: 1 },
      { kunci: 'hero.jelajah', label: 'Tombol kedua', jenis: 'teks', baris: 1, catatan: '{jml} otomatis terisi jumlah komunitas yang tampil.' },
    ],
  },
  {
    id: 'angka',
    judul: 'Kalimat dan angka pencapaian',
    ringkas: 'Kalimat besar dan angka di bawahnya',
    ikon: 'chart',
    isian: [
      { kunci: 'rd.teks', label: 'Kalimat', jenis: 'teks', baris: 4, catatan: 'Kata yang diberi tanda bintang, misalnya *perusahaan*, jadi sorotan.' },
      { kunci: 'rd.n5_tampil', label: 'Angka tampil di landing', jenis: 'sakelar', catatan: 'Mati = semua angka di bawah kalimat disembunyikan. Nyalakan saat sudah siap ditampilkan.' },
      { kunci: 'rd.n1', label: 'Angka 1', jenis: 'angka' },
      { kunci: 'rd.akses', label: 'Label angka 1', jenis: 'teks', baris: 1 },
      { kunci: 'rd.n2', label: 'Angka 2', jenis: 'angka' },
      { kunci: 'rd.komunitas', label: 'Label angka 2', jenis: 'teks', baris: 1 },
      { kunci: 'rd.n3', label: 'Angka 3', jenis: 'angka' },
      { kunci: 'rd.ekosistem', label: 'Label angka 3', jenis: 'teks', baris: 1 },
      { kunci: 'rd.n4', label: 'Angka 4', jenis: 'angka' },
      { kunci: 'rd.proyek', label: 'Label angka 4', jenis: 'teks', baris: 1 },
      { kunci: 'rd.n5', label: 'Angka 5 (jumlah pengguna)', jenis: 'angka', catatan: 'Kosongkan supaya otomatis memakai jumlah akun Passport di database (angka abu abu di kotak).' },
      { kunci: 'rd.pengguna', label: 'Label angka 5', jenis: 'teks', baris: 1 },
    ],
  },
];
export const SEGERA = [
  { judul: 'Program', ringkas: 'Passport, Finder, Academy, Labs, Ventures', ikon: 'briefcase' },
  { judul: 'Mitra korporat', ringkas: 'Logo di pita mitra', ikon: 'globe' },
  { judul: 'Founders', ringkas: 'Foto dan nama', ikon: 'user' },
];

const bawaanDari = (kamus: Kamus, kunci: string): Teks3 =>
  Object.fromEntries(BAHASA.map((b) => [b.key, kamus?.[b.key]?.[kunci] != null ? htmlKeTeks(String(kamus[b.key][kunci])) : ''])) as Teks3;

export function KontenView({
  teks,
  kamus,
  galat,
  onMuat,
  buka,
  setBuka,
  onTersimpan,
}: {
  teks: Record<string, Teks3> | null;
  kamus: Kamus;
  galat: string | null;
  onMuat: () => void;
  buka: string | null;
  setBuka: (id: string | null) => void;
  onTersimpan: (ubah: Record<string, Teks3 | null>) => void;
}) {
  if (galat) return <Gagal pesan={galat} onMuat={onMuat} />;
  if (!teks) return <Muat />;
  const bagian = BAGIAN.find((b) => b.id === buka);
  const ringkas = (b: (typeof BAGIAN)[number]) => {
    const k = b.isian[0].kunci;
    const v = teks[k]?.id || bawaanDari(kamus, k).id || b.ringkas;
    return v.replace(/\*/g, '').replace(/\n/g, ' ');
  };
  return (
    <>
      <div className="acms-panel">
        {BAGIAN.map((b) => {
          const diubah = b.isian.some((i) => teks[i.kunci]);
          return (
            <button key={b.id} type="button" className="acms-baris" onClick={() => setBuka(b.id)}>
              <span className="acms-ik">
                <Icon name={b.ikon} />
              </span>
              <span className="acms-isi">
                <b>{b.judul}</b>
                <span>{ringkas(b)}</span>
              </span>
              {diubah && <span className="acms-lencana hijau">Diubah</span>}
              <Icon name="chevron" className="acms-panah" />
            </button>
          );
        })}
        {SEGERA.map((s) => (
          <div key={s.judul} className="acms-baris redup">
            <span className="acms-ik">
              <Icon name={s.ikon} />
            </span>
            <span className="acms-isi">
              <b>{s.judul}</b>
              <span>{s.ringkas}</span>
            </span>
            <span className="acms-lencana">Segera</span>
          </div>
        ))}
      </div>
      <p className="acms-catatan">Perubahan langsung tayang di catalystsociety.id. Bahasa yang dikosongkan memakai teks bawaan web.</p>
      {bagian && <FormKonten key={bagian.id} bagian={bagian} teks={teks} kamus={kamus} onClose={() => setBuka(null)} onTersimpan={onTersimpan} />}
    </>
  );
}

function FormKonten({
  bagian,
  teks,
  kamus,
  onClose,
  onTersimpan,
}: {
  bagian: (typeof BAGIAN)[number];
  teks: Record<string, Teks3>;
  kamus: Kamus;
  onClose: () => void;
  onTersimpan: (ubah: Record<string, Teks3 | null>) => void;
}) {
  const toast = useToast();
  const cms = useMemo(() => getCms(), []);
  const bawaan = useMemo(() => Object.fromEntries(bagian.isian.map((i) => [i.kunci, bawaanDari(kamus, i.kunci)])), [bagian, kamus]);
  // Isian dimulai dari teks CMS; bahasa yang belum diubah memakai teks bawaan.
  const [f, setF] = useState<Record<string, Teks3>>(() =>
    Object.fromEntries(bagian.isian.map((i) => [i.kunci, Object.fromEntries(BAHASA.map((b) => [b.key, teks[i.kunci]?.[b.key] ?? bawaan[i.kunci][b.key] ?? '']))])),
  );
  const [galat, setGalat] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [kembali, setKembali] = useState(false);
  // Jumlah akun sekarang, untuk angka 5 yang dikosongkan (otomatis).
  const [jumlah, setJumlah] = useState<number | null>(null);
  useEffect(() => {
    if (bagian.isian.some((i) => i.kunci === 'rd.n5')) void cms.jumlahPengguna().then(setJumlah);
  }, [bagian, cms]);

  async function tulis(ubah: Record<string, Teks3 | null>, pesanOk: string) {
    setSibuk(true);
    setGalat(null);
    try {
      for (const [kunci, isi] of Object.entries(ubah)) await cms.simpanTeks(kunci, isi);
      onTersimpan(ubah);
      toast(pesanOk);
      onClose();
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setSibuk(false);
    }
  }

  function simpan() {
    const ubah: Record<string, Teks3 | null> = {};
    for (const i of bagian.isian) {
      const isi: Teks3 = {};
      for (const b of BAHASA) {
        const v = (f[i.kunci][b.key] ?? '').trim();
        // hanya yang beda dari bawaan yang disimpan; sisanya ikut teks bawaan web
        if (v && v !== (bawaan[i.kunci][b.key] ?? '').trim()) isi[b.key] = v;
      }
      const ada = Object.keys(isi).length > 0;
      if (ada || teks[i.kunci]) ubah[i.kunci] = ada ? isi : null;
    }
    if (!Object.keys(ubah).length) {
      onClose();
      return;
    }
    void tulis(ubah, 'Tersimpan dan sudah tayang di catalystsociety.id');
  }

  const pratinjau = bagian.id === 'hero';
  const judulP = (f['hero.judul']?.id ?? '').split('\n');
  return (
    <Laci
      judul={bagian.judul}
      onClose={onClose}
      sibuk={sibuk}
      kaki={
        <>
          {bagian.isian.some((i) => teks[i.kunci]) && (
            <button type="button" className="acms-tombol bahaya" onClick={() => setKembali(true)} disabled={sibuk}>
              Kembalikan bawaan
            </button>
          )}
          <button type="button" className="acms-tombol" onClick={onClose} disabled={sibuk}>
            Batal
          </button>
          <button type="button" className="acms-tombol utama" onClick={simpan} disabled={sibuk}>
            {sibuk ? 'Menyimpan…' : 'Simpan'}
          </button>
        </>
      }
    >
      <FormError message={galat} />
      {pratinjau && (
        <div className="acms-pratinjau" aria-hidden>
          <span className="acms-mono">Pratinjau</span>
          <h3>
            {judulP.map((x, n) => (
              <span key={n}>
                {x}
                {n < judulP.length - 1 && <br />}
              </span>
            ))}
          </h3>
          <p>{(f['hero.desc']?.id ?? '').replace(/\*/g, '')}</p>
        </div>
      )}
      {bagian.isian.map((i) =>
        i.jenis === 'sakelar' ? (
          <Bidang key={i.kunci} label={i.label} catatan={i.catatan}>
            <div className="acms-sakelar-baris">
              <Sakelar
                on={f[i.kunci].id === 'ya'}
                label={i.label}
                disabled={sibuk}
                onChange={() => setF((x) => ({ ...x, [i.kunci]: { id: x[i.kunci].id === 'ya' ? '' : 'ya' } }))}
              />
              <span>{f[i.kunci].id === 'ya' ? 'Tampil' : 'Disembunyikan'}</span>
            </div>
          </Bidang>
        ) : i.jenis === 'angka' ? (
          <Bidang key={i.kunci} label={i.label} htmlFor={`kt-${i.kunci}`} catatan={i.catatan}>
            <input
              id={`kt-${i.kunci}`}
              value={f[i.kunci].id ?? ''}
              maxLength={20}
              placeholder={i.kunci === 'rd.n5' ? (jumlah != null ? jumlah.toLocaleString('id-ID') : 'Otomatis') : bawaan[i.kunci].id}
              onChange={(e) => {
                const v = e.target.value;
                setF((x) => ({ ...x, [i.kunci]: { id: v, en: v, zh: v } }));
              }}
            />
          </Bidang>
        ) : (
          <TeksBahasa
            key={i.kunci}
            label={i.label}
            baris={i.baris}
            catatan={i.catatan}
            nilai={f[i.kunci]}
            bawaan={bawaan[i.kunci]}
            onChange={(v) => setF((x) => ({ ...x, [i.kunci]: v }))}
          />
        ),
      )}
      <ConfirmDialog
        open={kembali}
        title="Kembalikan teks bawaan?"
        message={`Semua perubahan di bagian ${bagian.judul} dihapus dan website kembali memakai teks bawaan.`}
        confirmLabel="Ya, kembalikan"
        danger
        busy={sibuk}
        onConfirm={() => {
          setKembali(false);
          void tulis(Object.fromEntries(bagian.isian.filter((i) => teks[i.kunci]).map((i) => [i.kunci, null])), 'Teks bawaan dipakai lagi');
        }}
        onCancel={() => setKembali(false)}
      />
    </Laci>
  );
}

/* ===================== Riwayat ===================== */

const NAMA_KUNCI: Record<string, string> = Object.fromEntries([
  ...BAGIAN.flatMap((b) => b.isian.map((i) => [i.kunci, `${b.judul}: ${i.label}`])),
  ...BAGIAN_LANDING.map((b) => [b.kunci, b.judul]),
]);

export function RiwayatList({ items }: { items: RiwayatCms[] | null }) {
  if (!items) return <Muat baris={2} />;
  if (!items.length)
    return (
      <div className="acms-panel">
        <div className="acms-baris">
          <span className="acms-isi">
            <b>Belum ada perubahan</b>
            <span>Perubahan komunitas dan teks dari admin muncul di sini.</span>
          </span>
        </div>
      </div>
    );
  return (
    <div className="acms-panel">
      {items.map((r) => {
        const kom = r.tabel === 'cms_komunitas';
        const nama = kom ? String((r.sesudah ?? r.sebelum)?.nama ?? r.kunci) : (NAMA_KUNCI[r.kunci] ?? r.kunci);
        let ket = { tambah: 'Ditambahkan', ubah: 'Diubah', hapus: 'Dihapus' }[r.aksi];
        if (kom && r.aksi === 'ubah' && r.sebelum && r.sesudah) {
          if (r.sebelum.tampil !== r.sesudah.tampil) ket = r.sesudah.tampil ? 'Ditampilkan di website' : 'Disembunyikan dari website';
          else if (r.sebelum.urutan !== r.sesudah.urutan && JSON.stringify({ ...r.sebelum, urutan: 0, diubah: 0 }) === JSON.stringify({ ...r.sesudah, urutan: 0, diubah: 0 }))
            ket = 'Urutan digeser';
        }
        if (!kom && r.aksi === 'hapus') ket = 'Kembali ke teks bawaan';
        const sakelar = kom ? undefined : BAGIAN_LANDING.find((b) => b.kunci === r.kunci);
        if (sakelar) ket = (r.aksi === 'hapus') === sakelar.bawaan ? 'Ditampilkan di landing' : 'Disembunyikan dari landing';
        return (
          <div key={r.id} className="acms-baris">
            <span className="acms-ik">
              <Icon name={kom ? 'users' : 'globe'} />
            </span>
            <span className="acms-isi">
              <b>
                {kom ? 'Komunitas' : 'Konten'}: {nama}
              </b>
              <span>{ket}</span>
            </span>
            <span className="acms-mono">{waktuLalu(r.waktu)}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- keadaan muat dan gagal ---------- */

export function Muat({ baris = 6 }: { baris?: number }) {
  return (
    <div className="adm-skel">
      {Array.from({ length: baris }, (_, i) => (
        <div key={i} className="ui-skeleton" />
      ))}
    </div>
  );
}

export function Gagal({ pesan, onMuat }: { pesan: string; onMuat: () => void }) {
  return (
    <div className="ui-empty" role="alert">
      <b>Data tidak bisa dimuat</b>
      <p>{pesan}</p>
      <button type="button" className="ui-btn ui-btn-primary" onClick={onMuat}>
        Coba lagi
      </button>
    </div>
  );
}
