'use client';

/* ===========================================================
   Kontrak Community Partnership 2027 yang terisi data pengajuan.

   Template: /assets/kontrak/partnership-2027.pdf, dibuat dari PDF desainer
   lewat scripts/siapkan-kontrak.py (garis isian, tautan forms.gle, QR lama,
   dan tanda tangan Catalyst sudah dihapus). Tanda tangan Catalyst disimpan
   privat (bucket kontrak) dan baru dipasang setelah pengajuan disetujui.
   Posisi dalam poin PDF, diukur dari ATAS halaman (sama dengan PyMuPDF).
   Kalau desain PDF berubah, ukur ulang posisi di bawah.
   pdf-lib dimuat hanya saat tombol unduh ditekan.
   =========================================================== */
import qrcode from 'qrcode-generator';
import type { PDFFont, PDFPage } from 'pdf-lib';
import type { PengajuanMitra } from '@/lib/cms';

export const FORM_MITRA = 'https://catalystsociety.id/gabung-mitra/';

async function ambil(url: string, galat = 'Template kontrak tidak ditemukan. Muat ulang halaman lalu coba lagi.') {
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) throw new Error(galat);
  return r.arrayBuffer();
}

export const tanggalPanjang = (s: string) =>
  new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(s));

/** Sebelum disetujui hasilnya draf tanpa tanda tangan Catalyst; ttdCatalyst hanya dipakai kalau status disetujui. */
export async function buatKontrak(
  p: Pick<PengajuanMitra, 'nama' | 'pic_nama' | 'pic_jabatan' | 'dibuat' | 'ttd' | 'status'>,
  ttdCatalyst: Blob | null = null,
): Promise<Blob> {
  const sah = p.status === 'disetujui';
  if (sah && !ttdCatalyst) throw new Error('Tanda tangan Catalyst belum diatur. Atur dulu lewat Tanda tangan Catalyst di tab Pengajuan Mitra.');
  const [{ PDFDocument, rgb }, { default: fontkit }, template, tebal] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
    ambil('/assets/kontrak/partnership-2027.pdf'),
    ambil('/assets/kontrak/lato-bold.ttf'),
  ]);
  const doc = await PDFDocument.load(template);
  doc.registerFontkit(fontkit);
  const font: PDFFont = await doc.embedFont(tebal, { subset: true });
  const huruf = new Set(font.getCharacterSet());
  // huruf yang tidak ada di Lato (emoji, aksara lain) dibuang supaya tidak jadi kotak kosong
  const bersih = (s: string) => [...s.replace(/\s+/g, ' ').trim()].filter((c) => huruf.has(c.codePointAt(0)!)).join('');
  const [hal1, , hal3] = doc.getPages();
  const tinggi = hal1.getHeight();
  const warna = (hex: number) => rgb(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);

  /** Teks panjang dikecilkan sampai 75%, lalu dipotong dengan elipsis kalau masih kepanjangan. */
  function tulis(hal: PDFPage, teks: string, x: number, garisDasar: number, ukuran: number, hex: number, lebarMaks: number) {
    let t = bersih(teks);
    let u = ukuran;
    while (u > ukuran * 0.75 && font.widthOfTextAtSize(t, u) > lebarMaks) u -= 0.25;
    if (font.widthOfTextAtSize(t, u) > lebarMaks) {
      while (t.length > 1 && font.widthOfTextAtSize(`${t}…`, u) > lebarMaks) t = t.slice(0, -1);
      t = `${t.trimEnd()}…`;
    }
    hal.drawText(t, { x, y: tinggi - garisDasar, size: u, font, color: warna(hex) });
  }

  const wakil = `${p.pic_nama.trim()} / ${p.pic_jabatan.trim()}`;
  // halaman 1: kotak Community Partner (kecil) dan kartu Your Community. Our Partner.
  tulis(hal1, p.nama, 144.6, 272, 9, 0x555963, 76);
  tulis(hal1, p.nama, 133.8, 472, 10.5, 0x111214, 218);
  tulis(hal1, wakil, 153.4, 497, 10.5, 0x111214, 198);
  // halaman 3: tanggal (tanggal formulir dikirim) dan nama & jabatan di kolom tanda tangan
  tulis(hal3, tanggalPanjang(p.dibuat), 70.3, 747, 9, 0x101114, 150);
  tulis(hal3, wakil, 371.6, 802, 9, 0x101114, 186);
  // tanda tangan PIC di atas garis kolom Community Partner (garis di 790), setinggi tanda tangan Catalyst
  if (p.ttd) {
    const ttd = await doc.embedPng(await ambil(p.ttd, 'Tanda tangan PIC gagal dimuat. Coba lagi.'));
    const s = Math.min(130 / ttd.width, 22 / ttd.height);
    hal3.drawImage(ttd, { x: 308, y: tinggi - 789, width: ttd.width * s, height: ttd.height * s });
  }
  // tanda tangan Catalyst di atas garis kolom kiri, di tempat aslinya pada PDF desainer
  if (sah && ttdCatalyst) {
    const ttd = await doc.embedPng(await ttdCatalyst.arrayBuffer()).catch(() => {
      throw new Error('Tanda tangan Catalyst tidak terbaca. Atur ulang dengan berkas PNG.');
    });
    const s = Math.min(110 / ttd.width, 23 / ttd.height);
    hal3.drawImage(ttd, { x: 45, y: tinggi - 789, width: ttd.width * s, height: ttd.height * s });
  }

  // halaman 3: tautan dan QR formulir Catalyst (tautan yang bisa diklik sudah ada di template)
  hal3.drawText('catalystsociety.id/gabung-mitra', { x: 50, y: tinggi - 373, size: 10, font, color: warna(0x101114) });
  const q = qrcode(0, 'M');
  q.addData(FORM_MITRA);
  q.make();
  const n = q.getModuleCount();
  const kiri = 486.92;
  const atas = 315.92;
  const sel = 50.16 / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; ) {
      if (!q.isDark(r, c)) {
        c++;
        continue;
      }
      const mulai = c;
      while (c < n && q.isDark(r, c)) c++;
      // sedikit lebih tinggi dari satu sel supaya tidak ada garis tipis di antara baris
      hal3.drawRectangle({ x: kiri + mulai * sel, y: tinggi - atas - (r + 1) * sel, width: (c - mulai) * sel, height: sel + 0.04, color: warna(0x101114) });
    }
  }

  doc.setTitle(`Community Partnership 2027 ${bersih(p.nama)}`);
  doc.setAuthor('Catalyst Society');
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

/** Simpan berkas ke perangkat lewat tautan sementara. */
export function simpanBerkas(b: Blob, nama: string) {
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export const namaBerkasKontrak = (nama: string, draf = false) => `${draf ? 'Draf ' : ''}Kontrak Community Partner ${nama.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}.pdf`;
