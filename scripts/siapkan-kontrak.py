"""Jalankan: python scripts/siapkan-kontrak.py <PDF asli dari desainer> assets/kontrak/partnership-2027.pdf <folder pratinjau> [ttd-founder.png]
Template kontrak untuk generator: hapus garis isian (____), tautan forms.gle, dan QR lama.
Latar kartu (gambar) dan teks lain tidak disentuh."""
import pymupdf, sys
sumber, hasil = sys.argv[1], sys.argv[2]
d = pymupdf.open(sumber)
def garis(p, teks_awal, ukuran=None):
    for b in p.get_text("rawdict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                cs = s["chars"]; t = "".join(c["c"] for c in cs)
                if t.replace("\xa0", " ").startswith(teks_awal) and (ukuran is None or round(s["size"]) == ukuran):
                    us = [c for c in cs if c["c"] == "_"]
                    return pymupdf.Rect(us[0]["bbox"][0] + .3, s["bbox"][1], us[-1]["bbox"][2] + .5, s["bbox"][3] + 1)
    raise SystemExit("tidak ketemu: " + teks_awal)
p1, p3 = d[0], d[2]
for t, u in (("Nama komunitas:", 10), ("Perwakilan & jabatan:", 10), ("Nama komunitas:", 9)): p1.add_redact_annot(garis(p1, t, u), fill=False)
# halaman 1, kotak kiri The Mutual Growth Model: judul "Community Partner" dan label "Nama komunitas:" dihapus.
# Generator menulis nama komunitas besar dengan label Community Partner kecil di bawahnya, seperti kotak Catalyst Society.
kotak = pymupdf.Rect(51, 238, 225, 287)
for t in ("Community Partner", "Nama komunitas:"):
    rs = p1.search_for(t, clip=kotak)
    assert len(rs) == 1, (t, rs)
    p1.add_redact_annot(rs[0], fill=False)
for t in ("Tanggal:", "Nama & jabatan:"): p3.add_redact_annot(garis(p3, t), fill=False)
link = p3.search_for("forms.gle/48R7t6zhEfJZWVEs5")[0]
p3.add_redact_annot(link + (-1, -1, 1, 1), fill=False)
qr = pymupdf.Rect()
for dr in p3.get_drawings():
    r = dr["rect"]
    if r.x0 > 470 and 300 < r.y0 < 380: qr |= r
print("qr", qr)
p3.add_redact_annot(qr + (-1, -1, 1, 1), fill=False)
for p in (p1, p3):
    p.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED, text=pymupdf.PDF_REDACT_TEXT_REMOVE)
# Tanda tangan Founder (gambar di atas garis kolom Catalyst Society) TIDAK ikut template publik.
# Disimpan terpisah (argumen ke-4) untuk diunggah lewat Admin CMS ke bucket privat kontrak;
# generator memasangnya hanya setelah pengajuan disetujui.
ttd = [(x, r) for x in p3.get_images(full=True) for r in p3.get_image_rects(x[0]) if r.x0 < 120 and 750 < r.y0 < 790]
assert len(ttd) == 1, ttd
xref, rect = ttd[0][0][0], ttd[0][1]
if len(sys.argv) > 4:
    pm = pymupdf.Pixmap(d, xref)
    smask = ttd[0][0][1]
    if smask: pm = pymupdf.Pixmap(pm, pymupdf.Pixmap(d, smask))
    if pm.n - pm.alpha > 3: pm = pymupdf.Pixmap(pymupdf.csRGB, pm)
    pm.save(sys.argv[4])
    print("ttd disimpan", sys.argv[4], pm.width, "x", pm.height, "di", rect)
p3.add_redact_annot(rect + (-.5, -.5, .5, .5), fill=False)
p3.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE, text=pymupdf.PDF_REDACT_TEXT_NONE)
# tautan baru ke formulir Catalyst (teks dan QR digambar generator di admin: platform/src/lib/kontrak.ts)
FORM = "https://catalystsociety.id/gabungmitra/"
for r in (pymupdf.Rect(50, 362, 220, 378), qr): p3.insert_link({"kind": pymupdf.LINK_URI, "from": r, "uri": FORM})
d.set_metadata({"title": "Catalyst Community Partnership 2027", "author": "Catalyst Society"})
d.save(hasil, garbage=3, deflate=True)
c = pymupdf.open(hasil)
print("sisa gambar ttd", sum(1 for x in c[2].get_images(full=True) for r in c[2].get_image_rects(x[0]) if r.x0 < 120 and 750 < r.y0 < 790), "sisa forms", len(c[2].search_for("forms.gle")), "underscore", sum(p.get_text().count("_") for p in c), "qr sisa", sum(1 for dr in c[2].get_drawings() if dr["rect"].x0 > 470 and 300 < dr["rect"].y0 < 380))
for i in (0, 2): c[i].get_pixmap(dpi=110).save(sys.argv[3] + f"/kosong{i+1}.png")
