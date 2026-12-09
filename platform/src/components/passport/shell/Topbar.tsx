'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useTr } from '@/lib/i18n/pp';
import type { Profile } from '@/lib/types';
import { Avatar } from '../cards/Avatar';
import { StageSeal } from '../cards/StageSeal';

interface Props {
  profile: Profile | null;
  demo: boolean;
  menuOpen: boolean;
  onMenu: () => void;
}

export function Topbar({ profile, demo, menuOpen, onMenu }: Props) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const tr = useTr();

  return (
    <header className="pass-top">
      <button
        type="button"
        className="pass-burger"
        aria-label={tr('Buka menu')}
        aria-controls="pass-side"
        aria-expanded={menuOpen}
        onClick={onMenu}
      >
        <Icon name="menu" />
      </button>

      {/* Pencarian orang diarahkan ke Connections, tempat hasil dan tombol ikuti berada. */}
      <form
        className="pass-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const v = q.trim();
          router.push(v ? `/passport/connections?q=${encodeURIComponent(v)}` : '/passport/connections');
        }}
      >
        <Icon name="search" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tr('Cari orang, keahlian, komunitas, atau proyek…')}
          aria-label={tr('Cari orang')}
          maxLength={60}
        />
      </form>

      <div className="pass-top-right">
        {demo && (
          <span className="pass-demo" title={tr('Supabase belum dikonfigurasi. Data disimpan di browser ini saja.')}>
            {tr('Mode demo')}
          </span>
        )}
        {/* Belum ada sumber notifikasi dan pesan; tombolnya ada tanpa angka palsu. */}
        <button type="button" className="pass-icobtn" aria-label={tr('Notifikasi (belum ada)')} disabled>
          <Icon name="bell" />
        </button>
        <button type="button" className="pass-icobtn" aria-label={tr('Pesan (segera hadir)')} disabled>
          <Icon name="chat" />
        </button>
        <span className="pass-sep" aria-hidden />
        {profile && (
          <Link href="/passport/profile" className="pass-me" aria-label={tr('Profil {nama}', { nama: profile.fullName })}>
            <span className="pass-me-ava">
              <Avatar person={profile} size={72} />
              <StageSeal stage={profile.journeyStage} className="pass-me-seal" />
            </span>
            <span className="pass-me-txt">
              <b>{profile.fullName}</b>
              <span>{profile.catalystId}</span>
            </span>
            <Icon name="chevron" className="chev" />
          </Link>
        )}
      </div>
    </header>
  );
}
