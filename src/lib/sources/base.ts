import type { Cheerio } from 'cheerio';
import type { AnyNode } from 'domhandler';
import { resolveUrl } from '@/lib/http';
import type { BrowseResult, MangaDetails, PageItem, SourceDef } from '@/types/manga';

export interface BrowseParams {
  mode: 'popular' | 'latest' | 'search';
  query?: string;
  page?: number;
}

export interface SourceAdapter {
  browse(source: SourceDef, opts: BrowseParams): Promise<BrowseResult>;
  getMangaDetails(source: SourceDef, mangaUrlOrId: string): Promise<MangaDetails>;
  getPageList(source: SourceDef, chapterUrlOrId: string): Promise<PageItem[]>;
}

const ATTR_PRIORITY = [
  'data-src',
  'data-original',
  'data-lazy-src',
  'data-cdn',
  'data-cfsrc',
  'src',
] as const;

export function pickImgSrc(el: Cheerio<AnyNode>, baseUrl: string): string {
  for (const attr of ATTR_PRIORITY) {
    const raw = (el.attr(attr) ?? '').trim();
    if (!raw || raw.startsWith('data:image/svg') || raw.startsWith('data:image/gif')) {
      continue;
    }
    const resolved = resolveUrl(raw, baseUrl);
    if (resolved) return resolved;
  }
  return '';
}

export function extractChapterNumber(title: string, url?: string): number | undefined {
  const m1 = title.match(/(?:ch(?:apter|\.)?|chương|chap|ep(?:isode|\.)?)\s*[:#-]?\s*(\d+(?:\.\d+)?)/i);
  if (m1) return Number(m1[1]);
  if (url) {
    const m2 = url.match(/\/(?:c|ch|chapter|chuong)[-_]?(\d+(?:\.\d+)?)(?:[/?#]|$)/i);
    if (m2) return Number(m2[1]);
  }
  const m3 = title.match(/^(\d+(?:\.\d+)?)\b/);
  return m3 ? Number(m3[1]) : undefined;
}

export function normalizeStatus(raw: string): MangaDetails['status'] {
  const s = raw.toLowerCase();
  if (s.includes('ongoing') || s.includes('đang') || s.includes('publishing')) return 'Ongoing';
  if (s.includes('complete') || s.includes('hoàn') || s.includes('finished') || s.includes('end')) return 'Completed';
  if (s.includes('hiatus') || s.includes('tạm')) return 'Hiatus';
  if (s.includes('cancel') || s.includes('drop')) return 'Cancelled';
  return raw.trim() || 'Unknown';
}

export function assertNotCloudflare(status: number, html: string, sourceName: string): void {
  if (status === 403 || status === 503 || status === 429) {
    if (
      html.includes('Just a moment...') ||
      html.includes('cf-browser-verification') ||
      html.includes('challenge-platform')
    ) {
      throw new Error(
        `${sourceName} returned HTTP ${status} Cloudflare protection. Pick another source or try again later.`,
      );
    }
    throw new Error(`${sourceName} returned HTTP ${status}.`);
  }
  if (status >= 400) {
    throw new Error(`${sourceName} returned HTTP ${status}.`);
  }
}
