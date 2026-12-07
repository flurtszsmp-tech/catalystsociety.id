import type { Metadata } from 'next';
import { FormMitra } from '@/components/mitra/FormMitra';
import '@/styles/ui.css';
import '@/styles/admin-cms.css';
import '@/styles/mitra.css';

export const metadata: Metadata = {
  title: { absolute: 'Formulir Community Partner Catalyst' },
  description: 'Daftarkan komunitas Anda sebagai Community Partner Catalyst Society. Tanpa biaya dan tanpa ikatan eksklusif.',
  openGraph: {
    title: 'Formulir Community Partner Catalyst Society',
    description: 'Daftarkan komunitas Anda sebagai Community Partner Catalyst Society. Tanpa biaya dan tanpa ikatan eksklusif.',
    url: 'https://catalystsociety.id/gabung-mitra/',
    images: [{ url: 'https://catalystsociety.id/assets/img/og.jpg', width: 1200, height: 630 }],
  },
};

export default function GabungMitraPage() {
  return <FormMitra />;
}
