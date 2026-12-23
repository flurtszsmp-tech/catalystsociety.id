import type { Metadata } from 'next';
import { AdminApp } from '@/components/admin/AdminApp';
import { ToastProvider } from '@/components/ui/Toast';
import { dmSans } from '@/lib/fonts';
import '@/styles/ui.css';
import '@/styles/passport.css';
import '@/styles/passport-sections.css';
import '@/styles/admin.css';
import '@/styles/admin-cms.css';
import '@/styles/leaderboard.css';
import '@/styles/admin-halo.css';

export const metadata: Metadata = {
  title: { absolute: 'Admin CMS Catalyst' },
  robots: { index: false, follow: false },
};

export default function AdminCmsPage() {
  // Ekspor statis tidak punya server; akses diperiksa di browser lewat
  // public.is_staff, dan setiap baris data dijaga RLS di database.
  return (
    <div className={`pass ${dmSans.variable}`}>
      <ToastProvider>
        <AdminApp />
      </ToastProvider>
    </div>
  );
}
