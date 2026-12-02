import { fetchJson } from '@/lib/http';
import type { BrowseResult, MangaDetails, PageItem, SChapter, SManga, SourceDef } from '@/types/manga';
import { normalizeStatus, type BrowseParams, type SourceAdapter } from './base';

interface IkenGenre {
  id: number;
  name: string;
}

interface IkenChapter {
  id: number;
  slug: string;
  number: string | number;
  title?: string | null;
  createdAt?: string;
  isLocked?: boolean | null;
  isTimeLocked?: boolean | null;
  price?: number | null;
  chapterPurchased?: boolean | null;
}

interface IkenManga {
  id: number;
  slug: string;
  postTitle: string;
  postContent?: string | null;
  isNovel?: boolean;
  featuredImage?: string | null;
  alternativeTitles?: string | null;
  author?: string | null;
  artist?: string | null;
  seriesType?: string | null;
  seriesStatus?: string | null;
  genres?: IkenGenre[];
  chapters?: IkenChapter[];
}

function getApiBase(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  return clean.startsWith('https://api.') ? clean : clean.replace(/^https:\/\//, 'https://api.');
}

async function fetchIkenJson<T>(source: SourceDef, pathAndQuery: string): Promise<T> {
  const base = source.baseUrl.replace(/\/+$/, '');
  const api = getApiBase(base);
  try {
    return await fetchJson<T>(`${api}${pathAndQuery}`, { referer: `${base}/`, timeoutMs: 15000 });
  } catch (err) {
    if (api === base) throw err;
    return await fetchJson<T>(`${base}${pathAndQuery}`, { referer: `${base}/`, timeoutMs: 15000 });
  }
}

function stripHtml(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .trim();
}

function isChapterUnlocked(c: IkenChapter): boolean {
  if (c.isLocked || c.isTimeLocked) return false;
  if (c.price && c.price > 0 && !c.chapterPurchased) return false;
  return true;
}

export const ikenAdapter: SourceAdapter = {
  async browse(source: SourceDef, opts: BrowseParams): Promise<BrowseResult> {
    const page = Math.max(opts.page ?? 1, 1);
    const perPage = 24;
    const params = new URLSearchParams({
      page: String(page),
      perPage: String(perPage),
      orderDirection: 'desc',
      orderBy: opts.mode === 'popular' ? 'totalViews' : 'lastChapterAddedAt',
    });
    if (opts.mode === 'search' && opts.query?.trim()) {
      params.set('searchTerm', opts.query.trim());
    }

    const res = await fetchIkenJson<{ posts?: IkenManga[]; totalCount?: number }>(
      source,
      `/api/query?${params.toString()}`,
    );

    const posts = (res.posts ?? []).filter(
      (p) => !p.isNovel && p.seriesType?.toLowerCase() !== 'novel',
    );
    const items: SManga[] = posts.map((p) => ({
      id: `${p.slug}#${p.id}`,
      url: `${p.slug}#${p.id}`,
      title: p.postTitle,
      thumbnailUrl: p.featuredImage || '',
      sourceId: source.id,
      latestChapter: p.chapters?.[0] ? `Ch. ${p.chapters[0].number}` : undefined,
    }));

    const total = res.totalCount ?? 0;
    return {
      items,
      hasNextPage: total > page * perPage || posts.length >= perPage,
      page,
    };
  },

  async getMangaDetails(source: SourceDef, mangaUrlOrId: string): Promise<MangaDetails> {
    const clean = mangaUrlOrId.replace(/^https?:\/\/[^/]+\/series\//, '');
    const slug = clean.split('#')[0].split('/')[0];

    const dto = await fetchIkenJson<{ totalChapterCount?: number; post: IkenManga }>(
      source,
      `/api/post?postSlug=${encodeURIComponent(slug)}`,
    );
    const p = dto.post;
    let rawChapters = p.chapters ?? [];

    if (
      (rawChapters.length === 0 || (dto.totalChapterCount ?? 0) > rawChapters.length) &&
      p.id
    ) {
      try {
        const extra = await fetchIkenJson<{ post?: { chapters?: IkenChapter[] } }>(
          source,
          `/api/chapters?postId=${p.id}`,
        );
        if (extra.post?.chapters?.length && extra.post.chapters.length >= rawChapters.length) {
          rawChapters = extra.post.chapters;
        }
      } catch {
        // keep inline chapters on fallback failure
      }
    }

    const genres = [
      ...(p.seriesType ? [p.seriesType.charAt(0).toUpperCase() + p.seriesType.slice(1).toLowerCase()] : []),
      ...(p.genres ?? []).map((g) => g.name),
    ].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

    const chapters: SChapter[] = rawChapters
      .filter(isChapterUnlocked)
      .map((c) => {
        const suffix = c.title?.trim() ? ` - ${c.title.trim()}` : '';
        return {
          id: String(c.id),
          url: String(c.id),
          name: `Chapter ${c.number}${suffix}`,
          chapterNumber: Number.isFinite(Number(c.number)) ? Number(c.number) : undefined,
          dateUpload: c.createdAt ? c.createdAt.slice(0, 10) : undefined,
        };
      });

    return {
      id: `${p.slug}#${p.id}`,
      url: `${p.slug}#${p.id}`,
      title: p.postTitle,
      altTitles: p.alternativeTitles
        ? p.alternativeTitles.split(/,\s*|;\s*|\n/).map((s) => s.trim()).filter(Boolean)
        : undefined,
      thumbnailUrl: p.featuredImage || '',
      sourceId: source.id,
      author: p.author || undefined,
      artist: p.artist || undefined,
      status: normalizeStatus(p.seriesStatus || ''),
      genres,
      description: stripHtml(p.postContent),
      chapters,
    };
  },

  async getPageList(source: SourceDef, chapterUrlOrId: string): Promise<PageItem[]> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const idPart = chapterUrlOrId.includes('#')
      ? chapterUrlOrId.split('#').pop()!
      : chapterUrlOrId.trim();
    const chapterId = encodeURIComponent(idPart);

    const data = await fetchIkenJson<{
      chapter?: {
        images?: Array<{ url: string; order?: number | null }>;
        isPermanentlyLocked?: boolean;
        isLockedByCoins?: boolean;
      };
    }>(source, `/api/chapter?chapterId=${chapterId}`);

    if (data.chapter?.isLockedByCoins || data.chapter?.isPermanentlyLocked) {
      throw new Error(`${source.name}: This chapter is coin-locked on the origin site.`);
    }

    const imgs = [...(data.chapter?.images ?? [])].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0),
    );
    return imgs
      .map((im) => im.url?.trim())
      .filter(Boolean)
      .map((imageUrl, index) => ({
        index,
        imageUrl,
        referer: `${base}/`,
      }));
  },
};
