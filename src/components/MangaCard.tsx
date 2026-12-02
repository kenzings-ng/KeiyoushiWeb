'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { buildMangaHref, proxyImg } from '@/lib/client-library';

interface MangaCardProps {
  sourceId: string;
  url: string;
  title: string;
  thumbnailUrl?: string;
  referer?: string;
  badge?: string;
  subtitle?: string;
}

export function MangaCard({
  sourceId,
  url,
  title,
  thumbnailUrl,
  referer,
  badge,
  subtitle,
}: MangaCardProps) {
  const [imgError, setImgError] = useState(false);
  const src = proxyImg(thumbnailUrl, referer);

  return (
    <Link
      href={buildMangaHref(sourceId, url)}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-900/60 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-500/50 hover:bg-zinc-900 hover:shadow-lg hover:shadow-indigo-950/30"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-900">
        {src && !imgError ? (
          <img
            src={src}
            alt={title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-zinc-900 text-zinc-600">
            <BookOpen className="h-8 w-8" />
            <span className="text-xs">No Cover</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-zinc-950/95 via-zinc-950/40 to-transparent" />

        {badge && (
          <span className="absolute top-2 left-2 rounded-md bg-zinc-950/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-300 ring-1 ring-white/10 backdrop-blur-sm">
            {badge}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-2.5">
        <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-zinc-100 group-hover:text-indigo-300 sm:text-sm">
          {title}
        </h3>
        {subtitle && (
          <p className="mt-1 truncate text-[11px] text-zinc-400">{subtitle}</p>
        )}
      </div>
    </Link>
  );
}
