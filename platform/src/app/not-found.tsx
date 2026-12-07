import type { Metadata } from 'next';

/* Halaman 404 untuk semua alamat yang tidak ada (dipakai GitHub Pages sebagai 404.html).
   Komponen server tanpa kamus bahasa: teks Indonesia ditambah satu baris Inggris. */
export const metadata: Metadata = {
  title: 'Halaman tidak ditemukan',
  robots: { index: false },
};

export default function NotFound() {
  return (
    <main className="nf">
      <a href="/" className="nf-logo" aria-label="Catalyst Society">
        <svg viewBox="-108 -118 244 236" aria-hidden="true">
          <path d="M 79.86 -60.18 A 100 100 0 1 0 79.86 60.18 L 49.52 37.31 A 62 62 0 1 1 49.52 -37.31 Z" />
          <path d="M 126.5 -87.7 Q 108.05 -84.22 104.8 -64.5 Q 101.55 -84.22 83.1 -87.7 Q 101.55 -91.18 104.8 -110.9 Q 108.05 -91.18 126.5 -87.7 Z" />
        </svg>
      </a>
      <p className="nf-kode">404</p>
      <h1>Halaman tidak ditemukan</h1>
      <p className="nf-teks">Alamat ini tidak ada atau sudah dipindahkan. Periksa lagi tautannya, atau kembali ke beranda.</p>
      <p className="nf-en" lang="en">This page could not be found.</p>
      <div className="nf-aksi">
        <a href="/" className="nf-tombol">Kembali ke beranda</a>
        <a href="/passport/" className="nf-tombol nf-garis">Buka Passport</a>
      </div>
    </main>
  );
}
