import type { Metadata } from 'next';
import { IBM_Plex_Mono, Public_Sans } from 'next/font/google';
import { getPostSettings } from '@/lib/dal/post';
import { postTitle } from '@/lib/post';
import './globals.css';

// Interface reference v1: Public Sans (open government typeface, true tabular figures); Plex Mono for reference numbers
const publicSans = Public_Sans({ subsets: ['latin'], variable: '--font-public-sans', display: 'swap' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-plex-mono', display: 'swap' });

/** The browser tab carries the post's name (Settings → Post & currency). */
export async function generateMetadata(): Promise<Metadata> {
  // a page prerendered while the database cannot be reached still gets a title
  const post = postTitle(await getPostSettings().catch(() => ({ postName: '' })));
  return {
    title: `${post} — Finance`,
    description: `Regular Fund and VF Collection Fund books, authorities and liquidation reports of ${post}.`,
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${publicSans.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
