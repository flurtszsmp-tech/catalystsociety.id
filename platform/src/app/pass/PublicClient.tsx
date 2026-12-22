'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CvViewer } from '@/components/passport/cv/CvViewer';
import { Icon } from '@/components/ui/Icon';
import { useTr } from '@/lib/i18n/pp';
import { getRepo } from '@/lib/repo';
import type { Profile } from '@/lib/types';

/**
 * Mencatat satu kunjungan. Sengaja di browser, bukan saat render server,
 * supaya bot pratinjau tautan (LinkedIn, WhatsApp) tidak ikut terhitung.
 */
export function ViewRecorder({ slug }: { slug: string }) {
  const sudah = useRef(false);
  useEffect(() => {
    // StrictMode memasang efek dua kali di pengembangan; cukup sekali.
    if (sudah.current) return;
    sudah.current = true;
    void getRepo().recordProfileView(slug);
  }, [slug]);
  return null;
}

/**
 * CV di profil publik, di kotak yang dulu berisi poin CATA (poin hanya terlihat
 * oleh pemiliknya). Tautan CV (misalnya Google Drive) atau PDF yang diunggah
 * dibuka sebagai pratinjau, tidak diunduh. RLS yang memutuskan apakah pengunjung
 * boleh membacanya; halaman hanya memasang kotak ini bila CV memang tersedia.
 */
export function CvStat({ profile }: { profile: Pick<Profile, 'id' | 'fullName' | 'cvFileName' | 'cvVisibility'> }) {
  const tr = useTr();
  const [buka, setBuka] = useState(false);
  const load = useCallback(() => getRepo().getCvUrl(profile), [profile]);
  return (
    <div className="pass-stat pass-stat-cv">
      <dt>CV</dt>
      <dd>
        <button type="button" className="pass-cv-btn" onClick={() => setBuka(true)}>
          <Icon name="doc" />
          {tr('Lihat CV')}
        </button>
        {buka && <CvViewer name={profile.fullName} load={load} onClose={() => setBuka(false)} />}
      </dd>
    </div>
  );
}

/** true bila profil punya CV yang boleh dilihat pengunjung (tautan CV, atau PDF publik). */
export function useAdaCv(profile: Pick<Profile, 'id' | 'cvFileName' | 'cvVisibility'> | undefined): boolean {
  const [link, setLink] = useState<string | null | undefined>(undefined);
  const id = profile?.id;
  useEffect(() => {
    if (!id) return;
    let hidup = true;
    getRepo()
      .getCvLink(id)
      .then((u) => hidup && setLink(u), () => hidup && setLink(null));
    return () => {
      hidup = false;
    };
  }, [id]);
  if (!profile || link === undefined) return false;
  return !!link || (!!profile.cvFileName && profile.cvVisibility === 'public');
}
