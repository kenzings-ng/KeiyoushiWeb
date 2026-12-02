'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ExternalLink,
  Play,
  Search,
} from 'lucide-react';
import {
  buildReadHref,
  getMangaHistory,
  isBookmarked,
  proxyImg,
  toggleBookmark,
  type HistoryEntry,
} from '@/lib/client-library';
import type { MangaDetails } from '@/types/manga';

function MangaDetailContent() {
  const sp = useSearchParams();
  const sourceId = sp.get('sourceId') || '';
  const url = sp.get('url') || '';

  const [manga, setManga] = useState<MangaDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bookmarked, setBookmarked] = useState(false);
  const [history, setHistory] = useState<HistoryEntry | undefined>(undefined);
  const [chapterQuery, setChapterQuery] = useState('');
  const [ascending, setAscending] = useState(false);

  useEffect(() => {
    if (!sourceId || !url) {
      setError('Missing sourceId or manga URL.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setBookmarked(isBookmarked(sourceId, url));
    setHistory(getMangaHistory(sourceId, url));

    const q = new URLSearchParams({ sourceId, url });
    fetch(`/api/manga?${q.toString()}`)
      .then(async (res) => {
        const json = (await res.json()) as { manga?: MangaDetails; error?: string };
        if (!res.ok || !json.manga) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        setManga(json.manga);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load manga details');
      })
      .finally(() => setLoading(false));
  }, [sourceId, url]);

  const displayedChapters = useMemo(() => {
    if (!manga) return [];
    let list = [...manga.chapters];
    if (ascending) list.reverse();
    if (chapterQuery.trim()) {
      const q = chapterQuery.trim().toLowerCase();
      list = list.filter((c) => c.name.toLowerCase().includes(q));
    }
    return list;
  }, [manga, ascending, chapterQuery]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex animate-pulse flex-col gap-6 sm:flex-row">
          <div className="aspect-[3/4] w-48 shrink-0 rounded-2xl bg-zinc-900" />
          <div className="flex-1 space-y-4">
            <div className="h-8 w-2/3 rounded bg-zinc-900" />
            <div className="h-4 w-1/3 rounded bg-zinc-900" />
            <div className="h-28 w-full rounded bg-zinc-900" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !manga) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-red-900/60 bg-red-950/30 p-6 text-sm text-red-200">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-red-400" />
            <div>
              <p className="font-semibold">Unable to load manga details</p>
              <p className="mt-1 text-red-300/90">{error}</p>
              <Link
                href={`/?sourceId=${encodeURIComponent(sourceId)}`}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Browse
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const coverSrc = proxyImg(manga.thumbnailUrl, manga.url.startsWith('http') ? manga.url : undefined);
  const firstChapter = manga.chapters.length > 0 ? manga.chapters[manga.chapters.length - 1] : undefined;
  const resumeHref = history
    ? buildReadHref(sourceId, url, history.chapterUrl)
    : firstChapter
      ? buildReadHref(sourceId, url, firstChapter.url)
      : null;

  const handleToggleBookmark = () => {
    const next = toggleBookmark({
      sourceId,
      url,
      title: manga.title,
      thumbnailUrl: manga.thumbnailUrl,
    });
    setBookmarked(next);
  };

  return (
    <div className="pb-16">
      {/* Blurred Banner Header */}
      <div className="relative overflow-hidden border-b border-zinc-800/80 bg-zinc-950">
        {coverSrc && (
          <div
            className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center opacity-20 blur-2xl"
            style={{ backgroundImage: `url("${coverSrc}")` }}
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-zinc-950/40 via-zinc-950/80 to-zinc-950" />

        <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <Link
            href={`/?sourceId=${encodeURIComponent(sourceId)}`}
            className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {sourceId}
          </Link>

          <div className="flex flex-col gap-6 sm:flex-row">
            <div className="mx-auto w-48 shrink-0 sm:mx-0 sm:w-56">
              <div className="aspect-[3/4] overflow-hidden rounded-2xl border border-zinc-700/60 bg-zinc-900 shadow-2xl">
                {coverSrc ? (
                  <img
                    src={coverSrc}
                    alt={manga.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-zinc-600">
                    <BookOpen className="h-10 w-10" />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between gap-4">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300 ring-1 ring-indigo-500/30">
                    {sourceId}
                  </span>
                  {manga.status && (
                    <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                      {manga.status}
                    </span>
                  )}
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {manga.title}
                </h1>
                {manga.altTitles && manga.altTitles.length > 0 && (
                  <p className="mt-1 line-clamp-1 text-xs text-zinc-400">
                    {manga.altTitles.join(' · ')}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-300">
                  {manga.author && (
                    <span>
                      <strong className="text-zinc-500">Author:</strong> {manga.author}
                    </span>
                  )}
                  {manga.artist && (
                    <span>
                      <strong className="text-zinc-500">Artist:</strong> {manga.artist}
                    </span>
                  )}
                </div>

                {manga.genres.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {manga.genres.slice(0, 12).map((g) => (
                      <span
                        key={g}
                        className="rounded-lg border border-zinc-800 bg-zinc-900/80 px-2 py-0.5 text-[11px] text-zinc-300"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                )}

                {manga.description && (
                  <p className="mt-4 line-clamp-5 text-sm leading-relaxed text-zinc-300">
                    {manga.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {resumeHref && (
                  <Link
                    href={resumeHref}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {history ? `Continue: ${history.chapterName}` : 'Start Chapter 1'}
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleToggleBookmark}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                    bookmarked
                      ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                  }`}
                >
                  {bookmarked ? (
                    <>
                      <BookmarkCheck className="h-4 w-4" />
                      Bookmarked
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" />
                      Bookmark
                    </>
                  )}
                </button>

                {manga.url.startsWith('http') && (
                  <a
                    href={manga.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
                  >
                    Origin
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Chapters Section */}
      <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-zinc-100 sm:text-lg">
            Chapters ({manga.chapters.length})
          </h2>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                placeholder="Filter chapter..."
                className="w-44 rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 pr-3 pl-8 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500 sm:w-56"
              />
            </div>
            <button
              type="button"
              onClick={() => setAscending((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              {ascending ? 'Oldest' : 'Newest'}
            </button>
          </div>
        </div>

        {displayedChapters.length === 0 ? (
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-8 text-center text-sm text-zinc-500">
            No chapters found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {displayedChapters.map((ch) => {
              const isLastRead = history?.chapterUrl === ch.url;
              return (
                <Link
                  key={ch.url}
                  href={buildReadHref(sourceId, url, ch.url)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                    isLastRead
                      ? 'border-indigo-500/50 bg-indigo-500/10 text-indigo-200'
                      : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900'
                  }`}
                >
                  <span className="truncate font-medium">{ch.name}</span>
                  <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                    {ch.dateUpload || ''}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function MangaPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-zinc-400 sm:px-6">
          Loading manga details...
        </div>
      }
    >
      <MangaDetailContent />
    </Suspense>
  );
}
