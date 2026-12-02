'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  History,
  Loader2,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { MangaCard } from '@/components/MangaCard';
import {
  buildReadHref,
  getBookmarks,
  getHistory,
  proxyImg,
  type BookmarkEntry,
  type HistoryEntry,
} from '@/lib/client-library';
import type { BrowseResult, SourceDef } from '@/types/manga';

function BrowseContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialTab = searchParams.get('tab') === 'library' ? 'library' : 'discover';
  const initialSource = searchParams.get('sourceId') || 'all';

  const [tab, setTab] = useState<'discover' | 'library'>(initialTab);
  const [sources, setSources] = useState<SourceDef[]>([]);
  const [allSources, setAllSources] = useState<SourceDef[]>([]);
  const [langFilter, setLangFilter] = useState<string>('all');
  const [selectedSourceId, setSelectedSourceId] = useState<string>(initialSource);
  const [mode, setMode] = useState<'latest' | 'popular' | 'search'>('latest');
  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [page, setPage] = useState(1);

  const [browseData, setBrowseData] = useState<
    (BrowseResult & { activeCount?: number; totalCount?: number }) | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    setTab(searchParams.get('tab') === 'library' ? 'library' : 'discover');
    const spSource = searchParams.get('sourceId');
    setSelectedSourceId(spSource || 'all');
  }, [searchParams]);

  useEffect(() => {
    fetch('/api/sources')
      .then((r) => r.json())
      .then((d: { sources?: SourceDef[] }) => {
        const all = d.sources ?? [];
        const enabled = all.filter((s) => s.enabled);
        setAllSources(all);
        setSources(enabled);
        if (
          selectedSourceId !== 'all' &&
          enabled.length > 0 &&
          !enabled.some((s) => s.id === selectedSourceId)
        ) {
          setSelectedSourceId('all');
        }
      })
      .catch(() => {});
  }, [selectedSourceId]);

  const loadBrowse = useCallback(async () => {
    if (tab !== 'discover' || !selectedSourceId) return;
    setLoading(true);
    setError('');
    try {
      const sp = new URLSearchParams({
        sourceId: selectedSourceId,
        mode,
        page: String(page),
      });
      if (selectedSourceId === 'all') {
        sp.set('lang', langFilter);
      }
      if (mode === 'search' && activeQuery) {
        sp.set('q', activeQuery);
      }
      const res = await fetch(`/api/browse?${sp.toString()}`);
      const json = (await res.json()) as BrowseResult & {
        activeCount?: number;
        totalCount?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setBrowseData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catalog');
      setBrowseData(null);
    } finally {
      setLoading(false);
    }
  }, [tab, selectedSourceId, langFilter, mode, page, activeQuery]);

  useEffect(() => {
    loadBrowse();
  }, [loadBrowse]);

  useEffect(() => {
    if (tab === 'library') {
      setBookmarks(getBookmarks());
      setHistory(getHistory());
    }
  }, [tab]);

  const handleSelectSource = (id: string) => {
    const nextId = id !== 'all' && selectedSourceId === id ? 'all' : id;
    setSelectedSourceId(nextId);
    setPage(1);
    setTab('discover');
    router.replace(nextId === 'all' ? '/' : `/?sourceId=${encodeURIComponent(nextId)}`, {
      scroll: false,
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = queryInput.trim();
    if (!q) {
      setMode('latest');
      setActiveQuery('');
      setPage(1);
      return;
    }
    setActiveQuery(q);
    setMode('search');
    setPage(1);
    setTab('discover');
  };

  const selectedSource = sources.find((s) => s.id === selectedSourceId);
  const availableLangs = ['all', ...Array.from(new Set(sources.map((s) => s.lang)))];
  const visibleSources =
    langFilter === 'all' ? sources : sources.filter((s) => s.lang === langFilter);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Top Tabs & Search */}
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('discover')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === 'discover'
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Discover
          </button>
          <button
            type="button"
            onClick={() => setTab('library')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === 'library'
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
            }`}
          >
            <Bookmark className="h-4 w-4" />
            Bookmarks &amp; History
          </button>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex w-full max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={
                selectedSourceId === 'all'
                  ? `Search across ${visibleSources.length} ${langFilter === 'all' ? '' : langFilter.toUpperCase() + ' '}sources...`
                  : `Search in ${selectedSource?.name ?? 'source'}...`
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 py-2 pr-3 pl-9 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-700"
          >
            Search
          </button>
        </form>
      </div>

      {tab === 'discover' ? (
        <>
          {/* Source Pill Bar */}
          <div className="mb-4 space-y-2 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-2.5">
            {availableLangs.length > 2 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-800/70 pb-2">
                <span className="px-1 text-[11px] font-medium text-zinc-500">
                  Language:
                </span>
                {availableLangs.map((lg) => (
                  <button
                    key={lg}
                    type="button"
                    onClick={() => {
                      setLangFilter(lg);
                      setPage(1);
                      if (
                        selectedSourceId !== 'all' &&
                        lg !== 'all' &&
                        selectedSource?.lang !== lg
                      ) {
                        handleSelectSource('all');
                      }
                    }}
                    className={`rounded-lg px-2 py-0.5 font-mono text-[11px] uppercase transition ${
                      langFilter === lg
                        ? 'bg-zinc-700 text-white'
                        : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {lg === 'all' ? `ALL (${sources.length})` : `${lg} (${sources.filter((s) => s.lang === lg).length})`}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {visibleSources.map((src) => {
                const active = src.id === selectedSourceId;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => handleSelectSource(src.id)}
                    title={active ? 'Click to deselect (show all)' : `Filter to ${src.name}`}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                      active
                        ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/60'
                        : 'bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                    }`}
                  >
                    <span className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                      {src.lang}
                    </span>
                    <span>{src.name}</span>
                  </button>
                );
              })}
              <Link
                href="/sources"
                className="inline-flex items-center gap-1 rounded-xl border border-dashed border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:border-indigo-500 hover:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Sync Keiyoushi
              </Link>
            </div>
          </div>

          {/* Sort Bar */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('latest');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  mode === 'latest'
                    ? 'bg-zinc-800 text-zinc-100 ring-1 ring-zinc-700'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                Latest Updates
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('popular');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  mode === 'popular'
                    ? 'bg-zinc-800 text-zinc-100 ring-1 ring-zinc-700'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                Popular
              </button>
              {mode === 'search' && activeQuery && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-300">
                  Query: &ldquo;{activeQuery}&rdquo;
                </span>
              )}
            </div>

            {selectedSourceId === 'all' ? (
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="font-mono">
                  mode: aggregated ({browseData?.activeCount ?? visibleSources.length}/
                  {browseData?.totalCount ?? visibleSources.length} sources)
                </span>
              </div>
            ) : (
              selectedSource && (
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <span className="font-mono">engine: {selectedSource.engine}</span>
                  {selectedSource.requiresNote && (
                    <span className="hidden rounded bg-amber-500/10 px-2 py-0.5 text-amber-300 lg:inline">
                      {selectedSource.requiresNote}
                    </span>
                  )}
                </div>
              )
            )}
          </div>

          {/* Content State */}
          {loading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[3/4] animate-pulse rounded-xl border border-zinc-800/80 bg-zinc-900/70"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-900/60 bg-red-950/30 p-6 text-sm text-red-200">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                <div>
                  <p className="font-semibold">
                    Failed to load {selectedSourceId === 'all' ? 'All Sources' : selectedSource?.name}
                  </p>
                  <p className="mt-1 text-red-300/90">{error}</p>
                  <button
                    type="button"
                    onClick={loadBrowse}
                    className="mt-3 rounded-lg bg-red-900/60 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800/80"
                  >
                    Retry
                  </button>
                </div>
              </div>
            </div>
          ) : !browseData || browseData.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800/80 bg-zinc-900/30 py-16 text-center">
              <Loader2 className="mb-3 h-6 w-6 text-zinc-600" />
              <p className="text-sm font-medium text-zinc-300">No titles found</p>
              <p className="mt-1 text-xs text-zinc-500">
                Try another keyword, sort mode, or switch extension source above.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {browseData.items.map((item) => (
                  <MangaCard
                    key={`${item.sourceId}:${item.url}`}
                    sourceId={item.sourceId}
                    url={item.url}
                    title={item.title}
                    thumbnailUrl={item.thumbnailUrl}
                    referer={item.thumbnailReferer || selectedSource?.baseUrl}
                    badge={item.latestChapter}
                    subtitle={selectedSourceId === 'all' ? item.sourceName || item.sourceId : undefined}
                  />
                ))}
              </div>

              {/* Pagination */}
              <div className="mt-8 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <span className="font-mono text-xs text-zinc-400">Page {page}</span>
                <button
                  type="button"
                  disabled={!browseData.hasNextPage}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </>
      ) : (
        <div className="space-y-10">
          {/* Reading History */}
          <section>
            <div className="mb-4 flex items-center gap-2">
              <History className="h-5 w-5 text-indigo-400" />
              <h2 className="text-lg font-semibold text-zinc-100">Continue Reading</h2>
            </div>
            {history.length === 0 ? (
              <p className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-6 text-sm text-zinc-400">
                No reading history yet. Open any manga chapter to start tracking progress.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {history.map((h) => (
                  <Link
                    key={`${h.sourceId}:${h.mangaUrl}`}
                    href={buildReadHref(h.sourceId, h.mangaUrl, h.chapterUrl)}
                    className="flex items-center gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3 transition hover:border-indigo-500/50 hover:bg-zinc-900"
                  >
                    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                      {h.thumbnailUrl && (
                        <img
                          src={proxyImg(
                            h.thumbnailUrl,
                            allSources.find((s) => s.id === h.sourceId)?.baseUrl,
                          )}
                          alt={h.mangaTitle}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-zinc-100">{h.mangaTitle}</p>
                      <p className="mt-0.5 truncate text-xs text-indigo-300">{h.chapterName}</p>
                      <p className="mt-1 font-mono text-[11px] text-zinc-500">
                        {h.sourceId} · Page {h.pageIndex + 1}/{Math.max(h.totalPages, 1)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Bookmarks */}
          <section>
            <div className="mb-4 flex items-center gap-2">
              <Bookmark className="h-5 w-5 text-indigo-400" />
              <h2 className="text-lg font-semibold text-zinc-100">Bookmarks</h2>
            </div>
            {bookmarks.length === 0 ? (
              <p className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-6 text-sm text-zinc-400">
                No bookmarked manga yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {bookmarks.map((b) => (
                  <MangaCard
                    key={`${b.sourceId}:${b.url}`}
                    sourceId={b.sourceId}
                    url={b.url}
                    title={b.title}
                    thumbnailUrl={b.thumbnailUrl}
                    referer={allSources.find((s) => s.id === b.sourceId)?.baseUrl}
                    badge={b.sourceId}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 text-sm text-zinc-400 sm:px-6">
          Loading KeiyoushiWeb catalog...
        </div>
      }
    >
      <BrowseContent />
    </Suspense>
  );
}
