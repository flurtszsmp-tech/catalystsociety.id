/* ===========================================================
   Terjemahan dasbor Passport.

   Teks di kode ditulis dalam bahasa Indonesia dan dibungkus tr(teks).
   Untuk bahasa en dan zh, teks itu dicari di PP (pp-kamus.ts); bila
   belum ada, teks Indonesia yang tampil. {nama} diganti nilai dari
   argumen kedua, misalnya { n: 5 } untuk {n}.

   tk(teks) tidak menerjemahkan apa pun; dipakai untuk teks di daftar
   statis supaya pemeriksa kamus tetap menemukannya, lalu ditampilkan
   lewat tr(nilai).
   =========================================================== */
import { useCallback } from 'react';
import type { Lang } from './dict';
import { useLang } from './provider';
import { PP } from './pp-kamus';

export type Vars = Record<string, string | number>;
export type Tr = (s: string, v?: Vars) => string;

export function terjemah(lang: Lang, s: string, v?: Vars): string {
  let r = s;
  if (lang !== 'id') {
    const e = PP[s];
    if (e) r = (lang === 'zh' ? e[1] : e[0]) || e[0];
  }
  if (v) r = r.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
  return r;
}

export const tk = (s: string) => s;

export function useTr(): Tr {
  const { lang } = useLang();
  return useCallback((s: string, v?: Vars) => terjemah(lang, s, v), [lang]);
}
