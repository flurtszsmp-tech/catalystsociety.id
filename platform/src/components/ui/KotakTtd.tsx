'use client';

/* Kotak tanda tangan (formulir mitra dan tanda tangan Catalyst di Admin CMS).
   Gaya: .gm-ttd di styles/mitra.css. */
import { useEffect, useRef, type PointerEvent, type RefObject } from 'react';

/** Kotak tanda tangan: digambar dengan trackpad, mouse, pena, atau jari. */
export function KotakTtd({
  kanvas,
  onUbah,
  disabled,
  label = 'Kotak tanda tangan. Gambar tanda tangan dengan trackpad, mouse, atau jari.',
}: {
  kanvas: RefObject<HTMLCanvasElement | null>;
  onUbah: (ada: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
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
        aria-label={label}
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
export function ambilTtd(c: HTMLCanvasElement): Promise<Blob> {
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
