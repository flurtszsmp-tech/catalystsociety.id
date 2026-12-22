'use client';

/* ===========================================================
   Formulir publik Community Partner: catalystsociety.id/gabungmitra/

   Siapa pun boleh mengirim. Isian masuk ke tabel cms_pengajuan
   (migrasi 0008), logo dan foto ke bucket cms folder pengajuan/, tanda tangan
   PIC ke bucket privat kontrak. Semuanya lewat tiket sekali pakai (migrasi 0012).
   Tamu tidak bisa membaca balik; admin melihatnya di Admin CMS,
   menu Pengajuan Mitra, lalu mengunduh kontrak yang sudah terisi.
   Langkah pertama: calon mitra membaca dokumen Community Partnership 2027
   versi polos (tanpa data dan tanpa tanda tangan Catalyst; gambar halaman
   dari scripts/gambar-kontrak.py), baru bisa mengisi formulir. Sesudah kirim,
   PIC menerima email konfirmasi; kalau disetujui, admin mengirim kontrak
   bertanda tangan Catalyst lewat email (lib/emailMitra.ts).
   =========================================================== */
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { FileButton, FormError, TagInput } from '@/components/ui/form';
import { BrandMark, Icon } from '@/components/ui/Icon';
import { KotakTtd, ambilTtd } from '@/components/ui/KotakTtd';
import { ANGGOTA_CMS, KANAL_CMS, LOGO_TIPE, TAUTAN_CMS, TAUTAN_SAH, getCms, kecilkanFoto, rapikanTautan, type KanalCms, type TautanKey } from '@/lib/cms';
import { kabariPengajuanMasuk } from '@/lib/emailMitra';

type Isian = Record<'nama' | 'kategori' | 'deskripsi' | 'pic_nama' | 'pic_jabatan' | 'pic_email' | 'pic_wa' | TautanKey, string>;
const AWAL: Isian = { nama: '', kategori: '', deskripsi: '', pic_nama: '', pic_jabatan: '', pic_email: '', pic_wa: '', wa: '', discord: '', web: '', ig: '', tiktok: '' };

// Instagram, TikTok, dan Discord cukup nama akun atau kode undangan; WhatsApp wajib tautan yang disalin dari WhatsApp
const TAUTAN_FORM: Record<TautanKey, { ph: string; galat: string }> = {
  wa: { ph: 'Tempel tautan grup, https://chat.whatsapp.com/...', galat: 'Salin tautan undangan grup atau saluran dari WhatsApp, lalu tempel utuh di sini.' },
  discord: { ph: 'Kode undangan atau tautan discord.gg/...', galat: 'Isi kode undangan server atau salin tautan undangannya.' },
  web: { ph: 'komunitasanda.id', galat: 'Isi alamat situs, contoh komunitasanda.id.' },
  ig: { ph: '@namakomunitas', galat: 'Isi nama akun, contoh @namakomunitas, atau salin tautan profilnya.' },
  tiktok: { ph: '@namakomunitas', galat: 'Isi nama akun, contoh @namakomunitas, atau salin tautan profilnya.' },
};
const TAUTAN_WA = /^https:\/\/(chat\.whatsapp\.com\/|(www\.)?whatsapp\.com\/channel\/|wa\.me\/)[^\s]+$/i;
const tautanSah = (key: TautanKey, v: string) => TAUTAN_SAH.test(v) && (key !== 'wa' || TAUTAN_WA.test(v)) && (key !== 'web' || new URL(v).hostname.includes('.'));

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
  const [terkirim, setTerkirim] = useState<{ nama: string; email: string; konfirmasi: boolean } | null>(null);
  // langkah pertama: baca ketentuan dulu, baru formulir terbuka
  const [sudahBaca, setSudahBaca] = useState(false);
  const [centangBaca, setCentangBaca] = useState(false);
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
    const salah = TAUTAN_CMS.find((t, i) => tautan[i] && !tautanSah(t.key, tautan[i]!));
    if (salah) return `Tautan ${salah.label} tidak sah. ${TAUTAN_FORM[salah.key].galat}`;
    if (f.pic_nama.trim().length < 2) return 'Nama PIC wajib diisi.';
    if (f.pic_jabatan.trim().length < 2) return 'Jabatan PIC wajib diisi.';
    if (!f.pic_email.trim()) return 'Email PIC wajib diisi. Konfirmasi, hasil peninjauan, dan kontrak dikirim ke email ini.';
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
    if (new FormData(e.currentTarget).get('perusahaan')) return setTerkirim({ nama: f.nama.trim(), email: f.pic_email.trim(), konfirmasi: false });
    const tautan = TAUTAN_CMS.map((t) => rapikanTautan(f[t.key], t.key));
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
      const email = f.pic_email.trim().toLowerCase();
      const id = await getCms().kirimPengajuan(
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
          pic_email: email,
          pic_wa: f.pic_wa.trim(),
        },
        { logo: logoKecil, sampul: sampulKecil, ttd },
      );
      const konfirmasi = await kabariPengajuanMasuk(id);
      setTerkirim({ nama: f.nama.trim(), email, konfirmasi });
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
          <h1>Menunggu persetujuan</h1>
          <p>
            Terima kasih telah mengajukan {terkirim.nama} sebagai Community Partner Catalyst Society. Pengajuan Anda sudah kami terima dan sedang ditinjau
            oleh tim Catalyst.
          </p>
          <p>
            Hasilnya, disetujui maupun tidak, kami kirim ke <b>{terkirim.email}</b>. Jika disetujui, kontrak Community Partnership 2027 yang sudah
            ditandatangani Catalyst Society ikut terlampir dalam format PDF.
            {terkirim.konfirmasi ? ' Email konfirmasi pengajuan sudah kami kirim ke alamat tersebut.' : ''}
          </p>
          <a className="acms-tombol utama" href="/">
            Kembali ke website
          </a>
        </div>
      </main>
    );

  if (!sudahBaca)
    return (
      <main className="gm">
        {kepala}
        <div className="gm-isi">
          <div className="gm-buka">
            <h1>Ketentuan Community Partner</h1>
            <p>
              Baca dulu dokumen Community Partnership 2027 di bawah. Setelah itu Anda bisa mengisi formulir pengajuan. Tanda tangan Catalyst Society
              ditambahkan setelah pengajuan disetujui, lalu kontrak lengkap dikirim ke email PIC.
            </p>
          </div>
          <div className="gm-dokumen">
            {[1, 2, 3].map((n) => (
              <img
                key={n}
                src={`/assets/kontrak/hal-${n}.webp`}
                alt={`Halaman ${n} dari 3, dokumen Community Partnership 2027`}
                width={1241}
                height={1754}
                loading={n === 1 ? 'eager' : 'lazy'}
                decoding="async"
              />
            ))}
          </div>
          <p className="gm-dokumen-ket">
            Lebih nyaman membaca dalam PDF?{' '}
            <a href="/assets/kontrak/partnership-2027.pdf" target="_blank" rel="noopener noreferrer">
              Buka dokumen PDF
            </a>
          </p>
          <div className="gm-lanjut">
            <label className="gm-setuju">
              <input type="checkbox" checked={centangBaca} onChange={(e) => setCentangBaca(e.target.checked)} />
              <span>Saya sudah membaca ketentuan Community Partnership 2027.</span>
            </label>
            <button
              type="button"
              className="acms-tombol utama"
              disabled={!centangBaca}
              onClick={() => {
                setSudahBaca(true);
                window.scrollTo(0, 0);
              }}
            >
              Lanjut isi formulir
            </button>
          </div>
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
            {TAUTAN_CMS.map((t) => {
              const ketik = f[t.key].trim();
              const jadi = rapikanTautan(ketik, t.key);
              return (
                <Bidang
                  key={t.key}
                  label={t.label}
                  htmlFor={`gm-${t.key}`}
                  catatan={
                    jadi && jadi !== ketik && tautanSah(t.key, jadi) ? (
                      <>
                        Tersimpan sebagai <span className="gm-tautan-jadi">{jadi}</span>
                      </>
                    ) : t.key === 'wa' ? (
                      'Salin tautan undangan dari WhatsApp, lalu tempel di sini.'
                    ) : undefined
                  }
                >
                  <input
                    id={`gm-${t.key}`}
                    type="text"
                    inputMode="url"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    value={f[t.key]}
                    placeholder={TAUTAN_FORM[t.key].ph}
                    maxLength={300}
                    onChange={set(t.key)}
                    onBlur={(e) => setF((x) => ({ ...x, [t.key]: rapikanTautan(e.target.value, t.key) ?? '' }))}
                  />
                </Bidang>
              );
            })}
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
              <Bidang label="Email (wajib)" htmlFor="gm-email" catatan="Konfirmasi, hasil peninjauan, dan kontrak PDF dikirim ke email ini.">
                <input id="gm-email" type="email" inputMode="email" value={f.pic_email} onChange={set('pic_email')} maxLength={120} autoComplete="email" required aria-required />
              </Bidang>
              <Bidang label="WhatsApp" htmlFor="gm-picwa">
                <input id="gm-picwa" type="tel" inputMode="tel" value={f.pic_wa} onChange={set('pic_wa')} maxLength={20} placeholder="0812 3456 7890" autoComplete="tel" />
              </Bidang>
            </div>
          </Bagian>

          <Bagian judul="Kesepakatan" ket="Ringkasan dokumen Community Partnership 2027 yang sudah Anda baca. Tanda tangan PIC dipasang di kolom Community Partner pada dokumen kemitraan.">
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
            <button
              type="button"
              className="gm-baca-lagi"
              onClick={() => {
                setSudahBaca(false);
                window.scrollTo(0, 0);
              }}
            >
              <Icon name="doc" />
              Baca lagi ketentuan lengkap
            </button>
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
