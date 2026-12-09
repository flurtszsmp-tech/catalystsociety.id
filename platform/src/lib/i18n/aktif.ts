/* Bahasa aktif untuk fungsi format murni (tanggal, angka, pesan validasi)
   yang dipanggil di luar komponen. Diisi LanguageProvider setiap render.
   ponytail: nilai global, cukup karena hanya ada satu bahasa per tab; komponen
   yang tidak membaca konteks bahasa baru ikut berganti saat dirender ulang. */
import type { Lang } from './dict';

let aktif: Lang = 'id';

export const bahasaAktif = (): Lang => aktif;

export function setBahasaAktif(l: Lang) {
  aktif = l;
}
