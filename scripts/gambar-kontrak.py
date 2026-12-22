# -*- coding: utf-8 -*-
"""Gambar halaman kontrak polos untuk langkah "Baca ketentuan" di /gabungmitra/.

Sumber: assets/kontrak/partnership-2027.pdf (template tanpa data mitra dan
tanpa tanda tangan Catalyst, dibuat scripts/siapkan-kontrak.py).
Bagian yang nanti diisi data pengajuan diberi contoh isian (Nama Komunitasmu dan
seterusnya) di posisi yang sama dengan platform/src/lib/kontrak.ts, supaya tidak
ada kotak kosong. Tautan dan QR formulir digambar seperti di kontrak asli.
Hasil: assets/kontrak/hal-1.webp sampai hal-3.webp.
Jalankan ulang setiap template atau posisi di kontrak.ts berubah:
    python scripts/gambar-kontrak.py
Butuh node dan platform/node_modules (qrcode-generator, sama dengan kontrak.ts);
NODE_PATH bisa diarahkan ke node_modules lain bila platform belum di-install.
"""
import io, json, os, subprocess
import pymupdf
from PIL import Image

AKAR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KONTRAK = os.path.join(AKAR, 'assets', 'kontrak')
SUMBER = os.path.join(KONTRAK, 'partnership-2027.pdf')
FORM_MITRA = 'https://catalystsociety.id/gabungmitra/'
FONT = {k: os.path.join(KONTRAK, f'lato-{k}.ttf') for k in ('bold', 'heavy', 'regular')}
UKUR = {k: pymupdf.Font(fontfile=v) for k, v in FONT.items()}
CONTOH = 0x8B9099  # abu abu: tanda bahwa ini contoh isian, bukan data


def warna(hex_):
    return ((hex_ >> 16) & 255) / 255, ((hex_ >> 8) & 255) / 255, (hex_ & 255) / 255


def tulis(hal, teks, x, garis_dasar, ukuran, hex_, f='bold', tengah=False):
    """Sama dengan tulis() di kontrak.ts: garis_dasar diukur dari atas halaman."""
    kiri = x - UKUR[f].text_length(teks, ukuran) / 2 if tengah else x
    hal.insert_text((kiri, garis_dasar), teks, fontsize=ukuran, fontname=f'lato{f}', fontfile=FONT[f], color=warna(hex_))


def modul_qr(data):
    """Matriks QR dari qrcode-generator (tipe otomatis, koreksi M), persis seperti kontrak.ts."""
    js = ("const q=require('qrcode-generator')(0,'M');q.addData(process.argv[1]);q.make();"
          "const n=q.getModuleCount();console.log(JSON.stringify([...Array(n)].map((_,r)=>[...Array(n)].map((_,c)=>q.isDark(r,c)?1:0))))")
    keluar = subprocess.run(['node', '-e', js, data], cwd=os.path.join(AKAR, 'platform'), capture_output=True, text=True, check=True)
    return json.loads(keluar.stdout)


d = pymupdf.open(SUMBER)
hal1, hal3 = d[0], d[2]

# halaman 1: kotak kiri The Mutual Growth Model, gaya sama dengan kotak Catalyst Society di kanan
tulis(hal1, 'Nama Komunitasmu', 138, 258, 13, 0x17191D, 'heavy', tengah=True)
tulis(hal1, 'Community Partner', 138, 272, 9, 0x555963, 'regular', tengah=True)
# kartu Your Community. Our Partner.
tulis(hal1, 'Nama Komunitasmu', 133.8, 472, 10.5, CONTOH)
tulis(hal1, 'Nama PIC / Jabatan', 153.4, 497, 10.5, CONTOH)

# halaman 3: tanggal, nama dan jabatan, serta tempat tanda tangan
tulis(hal3, 'Tanggal pengajuan', 70.3, 747, 9, CONTOH)
tulis(hal3, 'Nama PIC / Jabatan', 371.6, 802, 9, CONTOH)
tulis(hal3, 'Ditandatangani setelah pengajuan disetujui', 35, 784, 8.5, CONTOH, 'regular')
tulis(hal3, 'Tanda tangan PIC', 303, 784, 8.5, CONTOH, 'regular')
# tautan dan QR formulir, sama dengan kontrak asli
tulis(hal3, 'catalystsociety.id/gabungmitra', 50, 373, 10, 0x101114)
m = modul_qr(FORM_MITRA)
sel = 50.16 / len(m)
bentuk = hal3.new_shape()
for r, baris in enumerate(m):
    c = 0
    while c < len(baris):
        if not baris[c]:
            c += 1
            continue
        mulai = c
        while c < len(baris) and baris[c]:
            c += 1
        x0, y0 = 486.92 + mulai * sel, 315.92 + r * sel
        bentuk.draw_rect(pymupdf.Rect(x0, y0, 486.92 + c * sel, y0 + sel + 0.04))
bentuk.finish(color=None, fill=warna(0x101114), width=0)
bentuk.commit()

for i, hal in enumerate(d, 1):
    pm = hal.get_pixmap(dpi=150)
    gambar = Image.open(io.BytesIO(pm.tobytes('png'))).convert('RGB')
    tujuan = os.path.join(KONTRAK, f'hal-{i}.webp')
    gambar.save(tujuan, 'WEBP', quality=82, method=6)
    print(tujuan, gambar.size, os.path.getsize(tujuan) // 1024, 'KB')
