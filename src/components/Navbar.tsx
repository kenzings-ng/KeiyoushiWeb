'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Compass, Layers, Library } from 'lucide-react';

export function Navbar() {
  const pathname = usePathname();
  const isReader = pathname.startsWith('/read');

  // Reader page renders its own full-screen auto-hiding HUD
  if (isReader) return null;

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      active
        ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40'
        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-500/30">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold tracking-tight text-zinc-100 group-hover:text-white">
              KeiyoushiWeb
            </span>
            <span className="hidden rounded bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-400 sm:inline-block">
              multisrc
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <Link href="/" className={navLinkClass(pathname === '/')}>
            <Compass className="h-4 w-4" />
            <span>Browse</span>
          </Link>
          <Link href="/?tab=library" className={navLinkClass(false)}>
            <Library className="h-4 w-4" />
            <span className="hidden sm:inline">Library</span>
          </Link>
          <Link href="/sources" className={navLinkClass(pathname.startsWith('/sources'))}>
            <Layers className="h-4 w-4" />
            <span>Sources &amp; Sync</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
