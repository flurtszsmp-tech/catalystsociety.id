# -*- coding: utf-8 -*-
"""Gambar halaman kontrak polos untuk langkah "Baca ketentuan" di /gabungmitra/.

Sumber: assets/kontrak/partnership-2027.pdf (template tanpa data mitra dan
tanpa tanda tangan Catalyst, dibuat scripts/siapkan-kontrak.py).
Hasil: assets/kontrak/hal-1.webp sampai hal-3.webp.
Jalankan ulang setiap template berubah:
    python scripts/gambar-kontrak.py
"""
import io, os
import pymupdf
from PIL import Image

AKAR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SUMBER = os.path.join(AKAR, 'assets', 'kontrak', 'partnership-2027.pdf')

d = pymupdf.open(SUMBER)
for i, hal in enumerate(d, 1):
    pm = hal.get_pixmap(dpi=150)
    gambar = Image.open(io.BytesIO(pm.tobytes('png'))).convert('RGB')
    tujuan = os.path.join(AKAR, 'assets', 'kontrak', f'hal-{i}.webp')
    gambar.save(tujuan, 'WEBP', quality=82, method=6)
    print(tujuan, gambar.size, os.path.getsize(tujuan) // 1024, 'KB')
