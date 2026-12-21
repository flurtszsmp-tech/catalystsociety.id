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

export const FORM_MITRA = 'https://catalystsociety.id/gabungmitra/';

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
  // Lato yang sama dengan PDF desainer: Bold untuk isian, Heavy dan Regular untuk kotak Community Partner halaman 1
  const [{ PDFDocument, rgb }, { default: fontkit }, template, tebal, sangatTebal, biasa] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
    ambil('/assets/kontrak/partnership-2027.pdf'),
    ambil('/assets/kontrak/lato-bold.ttf'),
    ambil('/assets/kontrak/lato-heavy.ttf'),
    ambil('/assets/kontrak/lato-regular.ttf'),
  ]);
  const doc = await PDFDocument.load(template);
  doc.registerFontkit(fontkit);
  const [font, heavy, regular]: PDFFont[] = await Promise.all([tebal, sangatTebal, biasa].map((b) => doc.embedFont(b, { subset: true })));
  const huruf = new Set(font.getCharacterSet());
  // huruf yang tidak ada di Lato (emoji, aksara lain) dibuang supaya tidak jadi kotak kosong
  const bersih = (s: string) => [...s.replace(/\s+/g, ' ').trim()].filter((c) => huruf.has(c.codePointAt(0)!)).join('');
  const [hal1, , hal3] = doc.getPages();
  const tinggi = hal1.getHeight();
  const warna = (hex: number) => rgb(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);

  /** Teks panjang dikecilkan sampai 75%, lalu dipotong dengan elipsis kalau masih kepanjangan. tengah: x adalah titik tengah teks. */
  function tulis(hal: PDFPage, teks: string, x: number, garisDasar: number, ukuran: number, hex: number, lebarMaks: number, f: PDFFont = font, tengah = false) {
    let t = bersih(teks);
    let u = ukuran;
    while (u > ukuran * 0.75 && f.widthOfTextAtSize(t, u) > lebarMaks) u -= 0.25;
    if (f.widthOfTextAtSize(t, u) > lebarMaks) {
      while (t.length > 1 && f.widthOfTextAtSize(`${t}…`, u) > lebarMaks) t = t.slice(0, -1);
      t = `${t.trimEnd()}…`;
    }
    const kiri = tengah ? x - f.widthOfTextAtSize(t, u) / 2 : x;
    hal.drawText(t, { x: kiri, y: tinggi - garisDasar, size: u, font: f, color: warna(hex) });
  }

  const wakil = `${p.pic_nama.trim()} / ${p.pic_jabatan.trim()}`;
  // halaman 1, kotak kiri The Mutual Growth Model: nama komunitas besar, label Community Partner kecil di bawahnya,
  // ukuran dan warna sama dengan kotak Catalyst Society / Platform & ekosistem di kanan (template: judul lama dihapus)
  tulis(hal1, p.nama, 138, 258, 13, 0x17191d, 160, heavy, true);
  tulis(hal1, 'Community Partner', 138, 272, 9, 0x555963, 160, regular, true);
  // kartu Your Community. Our Partner.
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
  hal3.drawText('catalystsociety.id/gabungmitra', { x: 50, y: tinggi - 373, size: 10, font, color: warna(0x101114) });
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

/**
 * Tab kosong yang dibuka langsung saat tombol ditekan (sesudah await, browser memblokir jendela baru).
 * null kalau browser tidak bisa menampilkan PDF (misalnya Chrome Android): berkas langsung diunduh dengan nama yang benar.
 */
export function bukaTabPratinjau(): Window | null {
  if (navigator.pdfViewerEnabled === false) return null;
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = 'Preview kontrak';
    tab.document.body.style.font = '15px system-ui, sans-serif';
    tab.document.body.textContent = 'Menyiapkan preview kontrak…';
  }
  return tab;
}

/** Tampilkan PDF di tab pratinjau; kalau tab diblokir, berkas diunduh. */
export function tampilkanBerkas(b: Blob, nama: string, tab: Window | null) {
  if (!tab || tab.closed) return simpanBerkas(b, nama);
  const url = URL.createObjectURL(b);
  tab.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60000);
}

export const namaBerkasKontrak = (nama: string, draf = false) => `${draf ? 'Draf ' : ''}Kontrak Community Partner ${nama.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}.pdf`;
