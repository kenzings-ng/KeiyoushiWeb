'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Rows3,
} from 'lucide-react';
import {
  buildMangaHref,
  buildReadHref,
  getReaderPrefs,
  proxyImg,
  recordReadProgress,
  saveReaderPrefs,
  type ReaderPrefs,
} from '@/lib/client-library';
import type { MangaDetails, PageItem, SChapter } from '@/types/manga';

function ReaderImage({
  page,
  onVisible,
  onClickNext,
}: {
  page: PageItem;
  onVisible?: (index: number) => void;
  onClickNext?: () => void;
}) {
  const [retryTick, setRetryTick] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!onVisible || !imgRef.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onVisible(page.index);
        }
      },
      { threshold: 0.4 },
    );
    obs.observe(imgRef.current);
    return () => obs.disconnect();
  }, [onVisible, page.index]);

  const src = `${proxyImg(page.imageUrl, page.referer)}&r=${retryTick}`;

  return (
    <div
      ref={imgRef}
      onClick={onClickNext}
      className={`relative flex w-full flex-col items-center justify-center bg-zinc-950 ${
        onClickNext ? 'cursor-pointer' : ''
      }`}
    >
      {!loaded && !failed && (
        <div className="flex h-72 w-full items-center justify-center bg-zinc-900/50 text-xs text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading page {page.index + 1}...
        </div>
      )}

      {failed ? (
        <div className="my-4 flex flex-col items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-xs text-zinc-300">
          <span>Failed to load page {page.index + 1}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFailed(false);
              setLoaded(false);
              setRetryTick((t) => t + 1);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-zinc-100 hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry image
          </button>
        </div>
      ) : (
        <img
          src={src}
          alt={`Page ${page.index + 1}`}
          loading={page.index < 3 ? 'eager' : 'lazy'}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`h-auto w-full select-none object-contain transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'h-0 opacity-0'
          }`}
        />
      )}
    </div>
  );
}

function ReaderContent() {
  const sp = useSearchParams();
  const router = useRouter();

  const sourceId = sp.get('sourceId') || '';
  const mangaUrl = sp.get('mangaUrl') || '';
  const chapterUrl = sp.get('chapterUrl') || '';

  const [pages, setPages] = useState<PageItem[]>([]);
  const [manga, setManga] = useState<MangaDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [prefs, setPrefs] = useState<ReaderPrefs>({ mode: 'webtoon', maxWidth: 820 });
  const [hudVisible, setHudVisible] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);

  useEffect(() => {
    setPrefs(getReaderPrefs());
  }, []);

  useEffect(() => {
    if (!sourceId || !chapterUrl) {
      setError('Missing sourceId or chapterUrl.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    setCurrentPage(0);

    const pQuery = new URLSearchParams({ sourceId, url: chapterUrl });
    fetch(`/api/pages?${pQuery.toString()}`)
      .then(async (res) => {
        const json = (await res.json()) as { pages?: PageItem[]; error?: string };
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        setPages(json.pages ?? []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load pages');
      })
      .finally(() => setLoading(false));
  }, [sourceId, chapterUrl]);

  useEffect(() => {
    if (!sourceId || !mangaUrl) return;
    const mQuery = new URLSearchParams({ sourceId, url: mangaUrl });
    fetch(`/api/manga?${mQuery.toString()}`)
      .then((res) => res.json())
      .then((json: { manga?: MangaDetails }) => {
        if (json.manga) setManga(json.manga);
      })
      .catch(() => {});
  }, [sourceId, mangaUrl]);

  const { currentChapter, prevChapter, nextChapter } = useMemo(() => {
    const list = manga?.chapters ?? [];
    const idx = list.findIndex((c) => c.url === chapterUrl);
    if (idx < 0 || list.length === 0) {
      return {
        currentChapter: undefined as SChapter | undefined,
        prevChapter: undefined as SChapter | undefined,
        nextChapter: undefined as SChapter | undefined,
      };
    }

    // Detect whether chapters list is newest-first (descending) or oldest-first
    const firstNum = list[0]?.chapterNumber ?? 0;
    const lastNum = list[list.length - 1]?.chapterNumber ?? 0;
    const isDescending = firstNum >= lastNum;

    return {
      currentChapter: list[idx],
      prevChapter: isDescending ? list[idx + 1] : list[idx - 1],
      nextChapter: isDescending ? list[idx - 1] : list[idx + 1],
    };
  }, [manga, chapterUrl]);

  // Save reading progress to localStorage
  useEffect(() => {
    if (!sourceId || !mangaUrl || !chapterUrl || pages.length === 0) return;
    recordReadProgress({
      sourceId,
      mangaUrl,
      mangaTitle: manga?.title || 'Manga',
      thumbnailUrl: manga?.thumbnailUrl || '',
      chapterUrl,
      chapterName: currentChapter?.name || 'Chapter',
      pageIndex: currentPage,
      totalPages: pages.length,
    });
  }, [sourceId, mangaUrl, chapterUrl, manga, currentChapter, currentPage, pages.length]);

  const goToChapter = useCallback(
    (ch?: SChapter) => {
      if (!ch) return;
      router.push(buildReadHref(sourceId, mangaUrl || ch.url, ch.url));
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [router, sourceId, mangaUrl],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setHudVisible((v) => !v);
      } else if (prefs.mode === 'single') {
        if (e.key === 'ArrowRight') {
          if (currentPage < pages.length - 1) setCurrentPage((p) => p + 1);
          else if (nextChapter) goToChapter(nextChapter);
        } else if (e.key === 'ArrowLeft') {
          if (currentPage > 0) setCurrentPage((p) => p - 1);
          else if (prevChapter) goToChapter(prevChapter);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prefs.mode, currentPage, pages.length, nextChapter, prevChapter, goToChapter]);

  const updatePrefs = (patch: Partial<ReaderPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveReaderPrefs(next);
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100">
      {/* Sticky HUD Toolbar */}
      <header
        className={`fixed top-0 inset-x-0 z-50 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md transition-transform duration-200 ${
          hudVisible ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href={mangaUrl ? buildMangaHref(sourceId, mangaUrl) : `/?sourceId=${encodeURIComponent(sourceId)}`}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              title="Back to Manga Details"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <p className="max-w-[180px] truncate text-xs font-semibold text-zinc-100 sm:max-w-xs sm:text-sm">
                {manga?.title ?? 'Reader'}
              </p>
              <p className="truncate font-mono text-[11px] text-zinc-400">
                {currentChapter?.name ?? 'Loading chapter...'} · Page {currentPage + 1}/{Math.max(pages.length, 1)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Chapter Dropdown */}
            {manga && manga.chapters.length > 0 && (
              <select
                value={chapterUrl}
                onChange={(e) => {
                  const chosen = manga.chapters.find((c) => c.url === e.target.value);
                  goToChapter(chosen);
                }}
                className="max-w-[150px] rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-indigo-500 sm:max-w-[200px]"
              >
                {manga.chapters.map((c) => (
                  <option key={c.url} value={c.url}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={!prevChapter}
              onClick={() => goToChapter(prevChapter)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-35"
              title="Previous Chapter"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Prev</span>
            </button>
            <button
              type="button"
              disabled={!nextChapter}
              onClick={() => goToChapter(nextChapter)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-35"
              title="Next Chapter"
            >
              <span className="hidden md:inline">Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() =>
                updatePrefs({ mode: prefs.mode === 'webtoon' ? 'single' : 'webtoon' })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-indigo-300 hover:bg-zinc-800"
              title="Toggle Webtoon / Single Page"
            >
              {prefs.mode === 'webtoon' ? (
                <>
                  <Rows3 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Webtoon</span>
                </>
              ) : (
                <>
                  <Columns2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Single Page</span>
                </>
              )}
            </button>

            <select
              value={prefs.maxWidth}
              onChange={(e) => updatePrefs({ maxWidth: Number(e.target.value) })}
              className="hidden rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-300 outline-none sm:inline-block"
              title="Reader Width"
            >
              <option value={640}>Compact (640px)</option>
              <option value={820}>Standard (820px)</option>
              <option value={1024}>Wide (1024px)</option>
              <option value={0}>Full Width</option>
            </select>

            <button
              type="button"
              onClick={() => setHudVisible(false)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
              title="Hide Controls (press H)"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Floating Show Controls Pill */}
      {!hudVisible && (
        <button
          type="button"
          onClick={() => setHudVisible(true)}
          className="fixed top-3 right-3 z-50 inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-200 shadow-lg backdrop-blur-md hover:bg-zinc-800"
        >
          <Eye className="h-3.5 w-3.5" />
          HUD (H)
        </button>
      )}

      {/* Main Reader Canvas */}
      <div className="pt-14 pb-20">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-28 text-sm text-zinc-400">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-indigo-400" />
            Extracting chapter pages...
          </div>
        ) : error ? (
          <div className="mx-auto mt-12 max-w-lg rounded-2xl border border-red-900/60 bg-red-950/30 p-6 text-sm text-red-200">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 text-red-400" />
              <div>
                <p className="font-semibold">Failed to load chapter</p>
                <p className="mt-1 text-red-300/90">{error}</p>
              </div>
            </div>
          </div>
        ) : pages.length === 0 ? (
          <div className="py-24 text-center text-sm text-zinc-500">
            No pages returned for this chapter.
          </div>
        ) : prefs.mode === 'webtoon' ? (
          <div
            className="mx-auto flex flex-col items-center"
            style={{ maxWidth: prefs.maxWidth > 0 ? `${prefs.maxWidth}px` : '100%' }}
            onClick={() => setHudVisible((v) => !v)}
          >
            {pages.map((page) => (
              <ReaderImage
                key={`${chapterUrl}:${page.index}`}
                page={page}
                onVisible={(idx) => setCurrentPage(idx)}
              />
            ))}
          </div>
        ) : (
          <div
            className="mx-auto flex flex-col items-center px-2"
            style={{ maxWidth: prefs.maxWidth > 0 ? `${prefs.maxWidth}px` : '100%' }}
          >
            <ReaderImage
              key={`${chapterUrl}:single:${currentPage}`}
              page={pages[currentPage] ?? pages[0]}
              onClickNext={() => {
                if (currentPage < pages.length - 1) setCurrentPage((p) => p + 1);
                else if (nextChapter) goToChapter(nextChapter);
              }}
            />

            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                disabled={currentPage <= 0}
                onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 disabled:opacity-40"
              >
                Prev Page
              </button>
              <span className="font-mono text-xs text-zinc-400">
                {currentPage + 1} / {pages.length}
              </span>
              <button
                type="button"
                disabled={currentPage >= pages.length - 1}
                onClick={() => setCurrentPage((p) => Math.min(pages.length - 1, p + 1))}
                className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 disabled:opacity-40"
              >
                Next Page
              </button>
            </div>
          </div>
        )}

        {/* Bottom Chapter Navigation */}
        {!loading && pages.length > 0 && (
          <div className="mx-auto mt-10 flex max-w-2xl items-center justify-between gap-3 px-4">
            <button
              type="button"
              disabled={!prevChapter}
              onClick={() => goToChapter(prevChapter)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
              {prevChapter ? prevChapter.name : 'First Chapter'}
            </button>
            <button
              type="button"
              disabled={!nextChapter}
              onClick={() => goToChapter(nextChapter)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500"
            >
              {nextChapter ? nextChapter.name : 'Latest Chapter'}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReadPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-black text-sm text-zinc-400">
          Loading reader...
        </div>
      }
    >
      <ReaderContent />
    </Suspense>
  );
}
