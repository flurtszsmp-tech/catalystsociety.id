import type { Metadata } from 'next';
import { LeaderboardSection } from '@/components/passport/sections/LeaderboardSection';
import '@/styles/passport-sections.css';

export const metadata: Metadata = { title: 'Leaderboard' };

export default function LeaderboardPage() {
  return <LeaderboardSection />;
}
