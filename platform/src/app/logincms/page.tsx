import type { Metadata } from 'next';
import { LoginCms } from '@/components/admin/LoginCms';
import { dmSans } from '@/lib/fonts';
import '@/styles/ui.css';
import '@/styles/admin.css';
import '@/styles/admin-cms.css';
import '@/styles/admin-halo.css';

export const metadata: Metadata = {
  title: { absolute: 'Masuk Admin CMS Catalyst' },
  robots: { index: false, follow: false },
};

export default function LoginCmsPage() {
  return (
    <div className={dmSans.variable}>
      <LoginCms />
    </div>
  );
}
