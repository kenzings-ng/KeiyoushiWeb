'use client';

export interface BookmarkEntry {
  sourceId: string;
  url: string;
  title: string;
  thumbnailUrl: string;
  addedAt: number;
}

export interface HistoryEntry {
  sourceId: string;
  mangaUrl: string;
  mangaTitle: string;
  thumbnailUrl: string;
  chapterUrl: string;
  chapterName: string;
  pageIndex: number;
  totalPages: number;
  updatedAt: number;
}

export interface ReaderPrefs {
  mode: 'webtoon' | 'single';
  maxWidth: number; // px, 0 = 100%
}

const BOOKMARKS_KEY = 'keiyoushiweb:bookmarks:v1';
const HISTORY_KEY = 'keiyoushiweb:history:v1';
const PREFS_KEY = 'keiyoushiweb:prefs:v1';

export function proxyImg(url?: string, referer?: string): string {
  if (!url) return '';
  if (url.startsWith('/api/proxy')) return url;
  const params = new URLSearchParams({ url });
  if (referer) params.set('referer', referer);
  return `/api/proxy?${params.toString()}`;
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota failures
  }
}

export function getBookmarks(): BookmarkEntry[] {
  return readJson<BookmarkEntry[]>(BOOKMARKS_KEY, []);
}

export function isBookmarked(sourceId: string, url: string): boolean {
  return getBookmarks().some((b) => b.sourceId === sourceId && b.url === url);
}

export function toggleBookmark(entry: Omit<BookmarkEntry, 'addedAt'>): boolean {
  const list = getBookmarks();
  const idx = list.findIndex((b) => b.sourceId === entry.sourceId && b.url === entry.url);
  if (idx >= 0) {
    list.splice(idx, 1);
    writeJson(BOOKMARKS_KEY, list);
    return false;
  }
  list.unshift({ ...entry, addedAt: Date.now() });
  writeJson(BOOKMARKS_KEY, list);
  return true;
}

export function getHistory(): HistoryEntry[] {
  return readJson<HistoryEntry[]>(HISTORY_KEY, []);
}

export function recordReadProgress(entry: Omit<HistoryEntry, 'updatedAt'>): void {
  const list = getHistory().filter(
    (h) => !(h.sourceId === entry.sourceId && h.mangaUrl === entry.mangaUrl),
  );
  list.unshift({ ...entry, updatedAt: Date.now() });
  writeJson(HISTORY_KEY, list.slice(0, 100));
}

export function getMangaHistory(sourceId: string, mangaUrl: string): HistoryEntry | undefined {
  return getHistory().find((h) => h.sourceId === sourceId && h.mangaUrl === mangaUrl);
}

export function getReaderPrefs(): ReaderPrefs {
  return readJson<ReaderPrefs>(PREFS_KEY, { mode: 'webtoon', maxWidth: 820 });
}

export function saveReaderPrefs(prefs: ReaderPrefs): void {
  writeJson(PREFS_KEY, prefs);
}

export function buildMangaHref(sourceId: string, url: string): string {
  const sp = new URLSearchParams({ sourceId, url });
  return `/manga?${sp.toString()}`;
}

export function buildReadHref(sourceId: string, mangaUrl: string, chapterUrl: string): string {
  const sp = new URLSearchParams({ sourceId, mangaUrl, chapterUrl });
  return `/read?${sp.toString()}`;
}
