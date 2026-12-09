import { Icon } from '@/components/ui/Icon';
import { useTr } from '@/lib/i18n/pp';

/**
 * Penanda status di pojok kiri bawah gambar sertifikat. Biru dengan centang bila
 * ada ID kredensial atau tautan bukti, kuning bila belum. Induknya wajib
 * `position: relative`.
 */
export function CertStatus({ verified }: { verified: boolean }) {
  const tr = useTr();
  return verified ? (
    <span className="cert-chip ok">
      <Icon name="verified" />
      {tr('Terverifikasi')}
    </span>
  ) : (
    <span className="cert-chip wait">{tr('Belum terverifikasi')}</span>
  );
}
