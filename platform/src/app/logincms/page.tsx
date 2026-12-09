import type { Metadata } from 'next';
import { LoginCms } from '@/components/admin/LoginCms';
import '@/styles/ui.css';
import '@/styles/admin.css';
import '@/styles/admin-cms.css';

export const metadata: Metadata = {
  title: { absolute: 'Masuk Admin CMS Catalyst' },
  robots: { index: false, follow: false },
};

export default function LoginCmsPage() {
  return <LoginCms />;
}
