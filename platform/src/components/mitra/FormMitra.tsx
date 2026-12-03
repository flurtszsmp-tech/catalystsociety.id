'use client';

/* ===========================================================
   Formulir publik Community Partner: catalystsociety.id/gabung-mitra/

   Siapa pun boleh mengirim. Isian masuk ke tabel cms_pengajuan
   (migrasi 0008), logo dan foto ke bucket cms folder pengajuan/.
   Tamu tidak bisa membaca balik; admin melihatnya di Admin CMS,
   menu Pengajuan Mitra, lalu mengunduh kontrak yang sudah terisi.
   =========================================================== */
import { useEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { FileButton, FormError, TagInput } from '@/components/ui/form';
import { BrandMark, Icon } from '@/components/ui/Icon';
import { ANGGOTA_CMS, KANAL_CMS, LOGO_TIPE, TAUTAN_CMS, TAUTAN_SAH, getCms, kecilkanFoto, rapikanTautan, type KanalCms, type TautanKey } from '@/lib/cms';

type Isian = Record<'nama' | 'kategori' | 'deskripsi' | 'pic_nama' | 'pic_jabatan' | 'pic_email' | 'pic_wa' | TautanKey, string>;
const AWAL: Isian = { nama: '', kategori: '', deskripsi: '', pic_nama: '', pic_jabatan: '', pic_email: '', pic_wa: '', wa: '', discord: '', web: '', ig: '', tiktok: '' };

// ringkasan dokumen Community Partnership 2027 (halaman 3)
const SYARAT = [
  ['Gratis dan independen', 'Tidak ada biaya, royalti, atau bagi hasil wajib. Bebas bekerja sama dengan organisasi lain.'],
  ['Identitas dan privasi', 'Penggunaan identitas di luar kemitraan dan penyebaran informasi nonpublik memerlukan izin.'],
  ['Masa berlaku', 'Satu tahun sejak ditandatangani, diperpanjang otomatis. Dapat dihentikan dengan pemberitahuan tertulis 14 hari sebelumnya.'],
  ['Perbedaan pendapat', 'Diselesaikan melalui diskusi dan musyawarah dengan itikad baik.'],
  ['Manfaat', '3 akun Premium dan 5 sampai 10 tiket Summit 2027, sesuai ketentuan yang berlaku.'],
];

function Bidang({ label, catatan, htmlFor, children }: { label: string; catatan?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="acms-bidang">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span className="acms-lbl">{label}</span>}
      {children}
      {catatan && <small>{catatan}</small>}
    </div>
  );
}

function Bagian({ judul, ket, children }: { judul: string; ket: string; children: ReactNode }) {
  return (
    <section className="gm-bagian">
      <header>
        <h2>{judul}</h2>
        <p>{ket}</p>
      </header>
      <div>{children}</div>
    </section>
  );
}

/** Kotak tanda tangan: digambar dengan trackpad, mouse, pena, atau jari. */
function KotakTtd({ kanvas, onUbah, disabled }: { kanvas: RefObject<HTMLCanvasElement | null>; onUbah: (ada: boolean) => void; disabled?: boolean }) {
  const jejak = useRef({ aktif: false, x: 0, y: 0, panjang: 0 });
  useEffect(() => {
    const c = kanvas.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
  }, [kanvas]);
  // posisi dihitung ulang dari ukuran tampil, jadi tetap tepat walau jendela berubah ukuran
  const titik = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height, skala: c.width / r.width };
  };
  function mulai(e: PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = titik(e);
    const ctx = e.currentTarget.getContext('2d')!;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.4 * p.skala;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.01, p.y);
    ctx.stroke();
    jejak.current = { ...jejak.current, aktif: true, x: p.x, y: p.y };
  }
  function gerak(e: PointerEvent<HTMLCanvasElement>) {
    const j = jejak.current;
    if (!j.aktif) return;
    const p = titik(e);
    const ctx = e.currentTarget.getContext('2d')!;
    ctx.beginPath();
    ctx.moveTo(j.x, j.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    j.panjang += Math.hypot(p.x - j.x, p.y - j.y) / p.skala;
    j.x = p.x;
    j.y = p.y;
  }
  function selesai() {
    if (!jejak.current.aktif) return;
    jejak.current.aktif = false;
    onUbah(jejak.current.panjang > 30);
  }
  function ulangi() {
    const c = kanvas.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    jejak.current.panjang = 0;
    onUbah(false);
  }
  return (
    <div className="gm-ttd">
      <canvas
        ref={kanvas}
        role="img"
        aria-label="Kotak tanda tangan PIC. Gambar tanda tangan dengan trackpad, mouse, atau jari."
        onPointerDown={mulai}
        onPointerMove={gerak}
        onPointerUp={selesai}
        onPointerCancel={selesai}
      />
      <div className="gm-ttd-kaki">
        <span>Gambar tanda tangan di dalam kotak</span>
        <button type="button" className="acms-tautan" onClick={ulangi} disabled={disabled}>
          Ulangi
        </button>
      </div>
    </div>
  );
}

/** Tanda tangan dipotong rapat ke goresannya lalu disimpan sebagai PNG transparan. */
function ambilTtd(c: HTMLCanvasElement): Promise<Blob> {
  const { width: w, height: h } = c;
  const d = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const gagal = new Error('Tanda tangan gagal dibaca. Tekan Ulangi lalu tanda tangan lagi.');
  if (x1 < 0) return Promise.reject(gagal);
  const tepi = 4;
  x0 = Math.max(0, x0 - tepi);
  y0 = Math.max(0, y0 - tepi);
  x1 = Math.min(w - 1, x1 + tepi);
  y1 = Math.min(h - 1, y1 + tepi);
  const hasil = document.createElement('canvas');
  hasil.width = x1 - x0 + 1;
  hasil.height = y1 - y0 + 1;
  hasil.getContext('2d')!.drawImage(c, x0, y0, hasil.width, hasil.height, 0, 0, hasil.width, hasil.height);
  return new Promise((ok, tolak) => hasil.toBlob((b) => (b ? ok(b) : tolak(gagal)), 'image/png'));
}

export function FormMitra() {
  const [f, setF] = useState<Isian>(AWAL);
  const [kanal, setKanal] = useState<KanalCms | ''>('');
  const [topik, setTopik] = useState<string[]>([]);
  const [anggota, setAnggota] = useState<string[]>([]);
  const [logo, setLogo] = useState<{ berkas: File; url: string } | null>(null);
  const [sampul, setSampul] = useState<{ berkas: File; url: string } | null>(null);
  const [setuju, setSetuju] = useState(false);
  const [adaTtd, setAdaTtd] = useState(false);
  const kanvas = useRef<HTMLCanvasElement>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [terkirim, setTerkirim] = useState<string | null>(null);
  const galatRef = useRef<HTMLDivElement>(null);
  const set = (k: keyof Isian) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  function pilihGambar(berkas: File, simpan: (v: { berkas: File; url: string }) => void, lama: { url: string } | null) {
    if (!LOGO_TIPE.includes(berkas.type)) return tampilGalat('Gambar harus PNG, JPG, atau WebP.');
    if (berkas.size > 25 * 1024 * 1024) return tampilGalat('Gambar maksimal 25 MB.');
    setGalat(null);
    if (lama) URL.revokeObjectURL(lama.url);
    simpan({ berkas, url: URL.createObjectURL(berkas) });
  }

  function tampilGalat(pesan: string) {
    setGalat(pesan);
    requestAnimationFrame(() => galatRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }

  function periksa(tautan: (string | null)[]): string | null {
    if (!logo) return 'Pilih logo komunitas dulu.';
    if (f.nama.trim().length < 2) return 'Nama komunitas wajib diisi.';
    if (!kanal) return 'Pilih kanal komunitas.';
    if (!anggota.length) return 'Pilih minimal satu jenis anggota.';
    if (f.deskripsi.trim().length < 20) return 'Deskripsi komunitas minimal 20 huruf.';
    if (!tautan.some(Boolean)) return 'Isi minimal satu tautan publik komunitas.';
    const salah = TAUTAN_CMS.find((t, i) => tautan[i] && !TAUTAN_SAH.test(tautan[i]!));
    if (salah) return `Tautan ${salah.label} tidak sah. Salin alamat lengkapnya, diawali https://`;
    if (f.pic_nama.trim().length < 2) return 'Nama PIC wajib diisi.';
    if (f.pic_jabatan.trim().length < 2) return 'Jabatan PIC wajib diisi.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.pic_email.trim())) return 'Email PIC tidak sah.';
    if (!/^\+?[0-9][0-9 ()-]{7,19}$/.test(f.pic_wa.trim())) return 'Nomor WhatsApp PIC tidak sah. Contoh: 0812 3456 7890';
    if (!adaTtd) return 'Tanda tangan PIC dulu di kotak tanda tangan.';
    if (!setuju) return 'Centang persetujuan di bagian Kesepakatan dulu.';
    return null;
  }

  async function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sibuk) return;
    // isian jebakan robot: manusia tidak melihatnya
    if (new FormData(e.currentTarget).get('perusahaan')) return setTerkirim(f.nama.trim());
    const tautan = TAUTAN_CMS.map((t) => rapikanTautan(f[t.key]));
    setF((x) => ({ ...x, ...Object.fromEntries(TAUTAN_CMS.map((t, i) => [t.key, tautan[i] ?? ''])) }));
    const salah = periksa(tautan);
    if (salah) return tampilGalat(salah);
    setGalat(null);
    setSibuk(true);
    try {
      const [logoKecil, sampulKecil, ttd] = await Promise.all([
        kecilkanFoto(logo!.berkas, 800),
        sampul ? kecilkanFoto(sampul.berkas, 1600) : null,
        ambilTtd(kanvas.current!),
      ]);
      const link = Object.fromEntries(TAUTAN_CMS.map((t, i) => [t.key, tautan[i]])) as Record<TautanKey, string | null>;
      await getCms().kirimPengajuan(
        {
          nama: f.nama.trim(),
          kanal: kanal as KanalCms,
          kategori: f.kategori.trim() || null,
          topik,
          anggota,
          deskripsi: f.deskripsi.trim(),
          ...link,
          pic_nama: f.pic_nama.trim(),
          pic_jabatan: f.pic_jabatan.trim(),
          pic_email: f.pic_email.trim().toLowerCase(),
          pic_wa: f.pic_wa.trim(),
        },
        { logo: logoKecil, sampul: sampulKecil, ttd },
      );
      setTerkirim(f.nama.trim());
      window.scrollTo(0, 0);
    } catch (err) {
      tampilGalat(err instanceof Error ? err.message : 'Pengajuan gagal terkirim. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  }

  const kepala = (
    <div className="gm-kepala">
      <a className="gm-merek" href="/">
        <BrandMark />
        Catalyst Society
      </a>
      <a className="gm-kembali" href="/">
        Kembali ke website
      </a>
    </div>
  );

  if (terkirim)
    return (
      <main className="gm">
        {kepala}
        <div className="gm-isi gm-selesai" role="status">
          <h1>Pengajuan terkirim</h1>
          <p>
            Terima kasih. Tim Catalyst meninjau profil {terkirim} dan menghubungi PIC lewat email atau WhatsApp untuk langkah berikutnya.
          </p>
          <a className="acms-tombol utama" href="/">
            Kembali ke website
          </a>
        </div>
      </main>
    );

  return (
    <main className="gm">
      {kepala}
      <div className="gm-isi">
        <div className="gm-buka">
          <h1>Formulir Community Partner</h1>
          <p>
            Kemitraan khusus untuk komunitas Anda, tanpa biaya dan tanpa ikatan eksklusif. Isi profil komunitas di bawah. Tim Catalyst meninjau pengajuan, lalu
            profil komunitas tampil di catalystsociety.id.
          </p>
        </div>

        <form onSubmit={(e) => void kirim(e)} noValidate>
          <Bagian judul="Profil komunitas" ket="Tampil di kartu dan halaman komunitas di website Catalyst.">
            <Bidang label="Logo" catatan="PNG, JPG, atau WebP. Bentuk persegi paling pas.">
              <div className="acms-logo-pilih">
                {logo ? (
                  <img src={logo.url} alt="Pratinjau logo" />
                ) : (
                  <span className="acms-logo-kosong" aria-hidden>
                    <Icon name="plus" />
                  </span>
                )}
                <FileButton accept={LOGO_TIPE.join(',')} onFile={(b) => pilihGambar(b, setLogo, logo)} disabled={sibuk} className="acms-tombol">
                  {logo ? 'Ganti logo' : 'Pilih logo'}
                </FileButton>
              </div>
            </Bidang>
            <Bidang label="Nama komunitas" htmlFor="gm-nama">
              <input id="gm-nama" value={f.nama} onChange={set('nama')} maxLength={80} autoComplete="organization" />
            </Bidang>
            <div className="acms-berdua">
              <Bidang label="Kanal" htmlFor="gm-kanal">
                <select id="gm-kanal" value={kanal} onChange={(e) => setKanal(e.target.value as KanalCms)}>
                  <option value="" disabled>
                    Pilih kanal
                  </option>
                  {KANAL_CMS.map((k) => (
                    <option key={k.key} value={k.key}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </Bidang>
              <Bidang label="Kategori (opsional)" htmlFor="gm-kat">
                <input id="gm-kat" value={f.kategori} onChange={set('kategori')} maxLength={40} placeholder="Contoh: Trading" />
              </Bidang>
            </div>
            <TagInput label="Topik (opsional)" hint="Ketik lalu tekan Enter, maksimal 8." value={topik} onChange={setTopik} max={8} placeholder="Contoh: Crypto" />
            <Bidang label="Jenis anggota">
              <div className="acms-cek">
                {ANGGOTA_CMS.map((a) => (
                  <label key={a.key}>
                    <input
                      type="checkbox"
                      checked={anggota.includes(a.key)}
                      onChange={(e) => setAnggota((x) => (e.target.checked ? [...x, a.key] : x.filter((y) => y !== a.key)))}
                    />
                    {a.label}
                  </label>
                ))}
              </div>
            </Bidang>
            <Bidang label="Deskripsi" htmlFor="gm-desk" catatan={`Ceritakan komunitas Anda dalam 2 sampai 4 kalimat. ${f.deskripsi.length}/800`}>
              <textarea id="gm-desk" rows={5} value={f.deskripsi} onChange={set('deskripsi')} maxLength={800} />
            </Bidang>
            <Bidang label="Foto backdrop (opsional)" catatan="Foto kegiatan untuk latar kartu komunitas. Foto mendatar paling pas. Kalau kosong, latar memakai logo.">
              {sampul && <img className="gm-sampul" src={sampul.url} alt="Pratinjau foto backdrop" />}
              <FileButton accept={LOGO_TIPE.join(',')} onFile={(b) => pilihGambar(b, setSampul, sampul)} disabled={sibuk} className="acms-tombol">
                {sampul ? 'Ganti foto' : 'Pilih foto'}
              </FileButton>
            </Bidang>
          </Bagian>

          <Bagian judul="Tautan publik" ket="Isi minimal satu. Tombol Gabung di website memakai tautan pertama yang terisi, dari atas ke bawah.">
            {TAUTAN_CMS.map((t) => (
              <Bidang key={t.key} label={t.label} htmlFor={`gm-${t.key}`}>
                <input
                  id={`gm-${t.key}`}
                  type="url"
                  inputMode="url"
                  value={f[t.key]}
                  placeholder={t.ph}
                  maxLength={300}
                  onChange={set(t.key)}
                  onBlur={(e) => setF((x) => ({ ...x, [t.key]: rapikanTautan(e.target.value) ?? '' }))}
                />
              </Bidang>
            ))}
          </Bagian>

          <Bagian judul="Perwakilan komunitas (PIC)" ket="Dipakai untuk administrasi dan komunikasi. Dijaga kerahasiaannya dan tidak dipublikasikan.">
            <div className="acms-berdua">
              <Bidang label="Nama lengkap" htmlFor="gm-pic">
                <input id="gm-pic" value={f.pic_nama} onChange={set('pic_nama')} maxLength={80} autoComplete="name" />
              </Bidang>
              <Bidang label="Jabatan di komunitas" htmlFor="gm-jab">
                <input id="gm-jab" value={f.pic_jabatan} onChange={set('pic_jabatan')} maxLength={60} placeholder="Contoh: Founder" autoComplete="organization-title" />
              </Bidang>
            </div>
            <div className="acms-berdua">
              <Bidang label="Email" htmlFor="gm-email">
                <input id="gm-email" type="email" inputMode="email" value={f.pic_email} onChange={set('pic_email')} maxLength={120} autoComplete="email" />
              </Bidang>
              <Bidang label="WhatsApp" htmlFor="gm-picwa">
                <input id="gm-picwa" type="tel" inputMode="tel" value={f.pic_wa} onChange={set('pic_wa')} maxLength={20} placeholder="0812 3456 7890" autoComplete="tel" />
              </Bidang>
            </div>
          </Bagian>

          <Bagian judul="Kesepakatan" ket="Ringkasan dokumen Community Partnership 2027. Tanda tangan PIC dipasang di kolom Community Partner pada dokumen kemitraan.">
            <dl className="gm-syarat">
              {SYARAT.map(([j, isi]) => (
                <div key={j}>
                  <dt>{j}</dt>
                  <dd>{isi}</dd>
                </div>
              ))}
            </dl>
            <Bidang label="Tanda tangan PIC">
              <KotakTtd kanvas={kanvas} onUbah={setAdaTtd} disabled={sibuk} />
            </Bidang>
            <label className="gm-setuju">
              <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} />
              <span>
                Saya perwakilan berwenang komunitas ini dan menyetujui kesepakatan di atas. Komunitas mengizinkan publikasi nama, logo, deskripsi, foto, dan tautan
                publik di website Catalyst, serta memiliki hak atas materi tersebut.
              </span>
            </label>
            <div className="gm-hp" aria-hidden>
              <label htmlFor="gm-perusahaan">Perusahaan</label>
              <input id="gm-perusahaan" name="perusahaan" tabIndex={-1} autoComplete="off" />
            </div>
            <div className="gm-kirim" ref={galatRef}>
              <FormError message={galat} />
              <button type="submit" className="acms-tombol utama" disabled={sibuk}>
                {sibuk ? 'Mengirim…' : 'Kirim pengajuan'}
              </button>
            </div>
          </Bagian>
        </form>
      </div>
    </main>
  );
}
