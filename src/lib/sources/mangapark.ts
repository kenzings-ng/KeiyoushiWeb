import { fetchJson, resolveUrl } from '@/lib/http';
import type { BrowseResult, MangaDetails, PageItem, SChapter, SManga, SourceDef } from '@/types/manga';
import type { BrowseParams, SourceAdapter } from './base';

interface MpRel {
  id: string;
  type: string;
  attributes?: {
    name?: string;
    fileName?: string;
    imageUrl?: string;
  };
}

interface MpManga {
  id: string;
  attributes: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    status?: string;
    lastChapter?: string | null;
    tags?: Array<{ attributes?: { name?: Record<string, string> } }>;
  };
  relationships?: MpRel[];
}

interface MpChapter {
  id: string;
  attributes: {
    chapter?: string | null;
    title?: string | null;
    translatedLanguage?: string | null;
    publishAt?: string | null;
    createdAt?: string | null;
  };
  relationships?: MpRel[];
}

function pickLocalized(map?: Record<string, string>): string {
  if (!map) return '';
  return map.en || Object.values(map).find((v) => v && v.trim()) || '';
}

function extractCover(manga: MpManga, base: string): string {
  const rel = (manga.relationships ?? []).find((r) => r.type === 'cover_art');
  const raw = rel?.attributes?.imageUrl || rel?.attributes?.fileName || '';
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')) {
    return resolveUrl(raw, base);
  }
  return `https://uploads.mangadex.org/covers/${manga.id}/${raw}.256.jpg`;
}

function mapManga(m: MpManga, source: SourceDef, base: string): SManga {
  return {
    id: m.id,
    url: m.id,
    title: pickLocalized(m.attributes?.title) || m.id,
    thumbnailUrl: extractCover(m, base),
    sourceId: source.id,
    latestChapter: m.attributes?.lastChapter ? `Ch. ${m.attributes.lastChapter}` : undefined,
  };
}

export const mangaParkAdapter: SourceAdapter = {
  async browse(source: SourceDef, opts: BrowseParams): Promise<BrowseResult> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const page = Math.max(opts.page ?? 1, 1);
    const limit = 24;
    const offset = (page - 1) * limit;

    let endpoint = `${base}/api/latest?limit=${limit}`;
    if (opts.mode === 'search' && opts.query?.trim()) {
      endpoint = `${base}/api/search?q=${encodeURIComponent(opts.query.trim())}&limit=${limit}&offset=${offset}`;
    } else if (opts.mode === 'popular') {
      endpoint =
        page === 1
          ? `${base}/api/trending?limit=${limit}`
          : `${base}/api/manga?limit=${limit}&offset=${offset}&order=followedCount`;
    } else if (page > 1) {
      endpoint = `${base}/api/manga?limit=${limit}&offset=${offset}`;
    }

    const json = await fetchJson<{ data?: MpManga[]; total?: number }>(endpoint, {
      referer: `${base}/`,
    });
    const list = Array.isArray(json.data) ? json.data : [];
    const items = list.map((m) => mapManga(m, source, base));
    const hasNextPage =
      typeof json.total === 'number' ? offset + items.length < json.total : items.length >= limit;

    return { items, hasNextPage, page };
  },

  async getMangaDetails(source: SourceDef, mangaUrlOrId: string): Promise<MangaDetails> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const cleanId = mangaUrlOrId.replace(/^https?:\/\/[^/]+\/title\//, '').split('/')[0];

    const [metaRes, chRes] = await Promise.all([
      fetchJson<{ data: MpManga }>(`${base}/api/manga/${encodeURIComponent(cleanId)}`, {
        referer: `${base}/`,
      }),
      fetchJson<{ data?: MpChapter[] }>(
        `${base}/api/manga/${encodeURIComponent(cleanId)}/chapters?limit=500&offset=0`,
        { referer: `${base}/` },
      ),
    ]);

    const m = metaRes.data;
    const rels = m.relationships ?? [];
    const author = rels
      .filter((r) => r.type === 'author' && r.attributes?.name)
      .map((r) => r.attributes!.name!)
      .join(', ');
    const artist = rels
      .filter((r) => r.type === 'artist' && r.attributes?.name)
      .map((r) => r.attributes!.name!)
      .join(', ');
    const genres = (m.attributes?.tags ?? [])
      .map((t) => pickLocalized(t.attributes?.name))
      .filter(Boolean);

    const chapters: SChapter[] = (chRes.data ?? []).map((c) => {
      const chNumStr = (c.attributes?.chapter ?? '').trim();
      const titleStr = (c.attributes?.title ?? '').trim();
      const label = [chNumStr ? `Ch. ${chNumStr}` : '', titleStr].filter(Boolean).join(' - ') || c.id;
      const scanRel = (c.relationships ?? []).find((r) => r.type === 'scanlation_group');
      return {
        id: c.id,
        url: c.id,
        name: label,
        chapterNumber: chNumStr ? Number(chNumStr) : undefined,
        dateUpload: (c.attributes?.publishAt || c.attributes?.createdAt || '').slice(0, 10) || undefined,
        scanlator: scanRel?.attributes?.name,
      };
    });

    return {
      id: m.id,
      url: m.id,
      title: pickLocalized(m.attributes?.title) || cleanId,
      altTitles: (m.attributes?.altTitles ?? []).map((a) => pickLocalized(a)).filter(Boolean),
      thumbnailUrl: extractCover(m, base),
      sourceId: source.id,
      author: author || undefined,
      artist: artist || undefined,
      status: m.attributes?.status || 'Unknown',
      genres,
      description: pickLocalized(m.attributes?.description),
      chapters,
    };
  },

  async getPageList(source: SourceDef, chapterUrlOrId: string): Promise<PageItem[]> {
    const base = source.baseUrl.replace(/\/+$/, '');
    let chapterId = chapterUrlOrId.trim();
    const pathMatch = chapterId.match(/\/chapter\/([^/?#]+)/);
    if (pathMatch) {
      chapterId = pathMatch[1];
    }

    let endpoint: string;
    if (chapterId.startsWith('mk_')) {
      const inner = decodeURIComponent(chapterId.slice(3));
      endpoint = `${base}/api/mk/pages?url=${encodeURIComponent(inner)}`;
    } else {
      endpoint = `${base}/api/chapter/${encodeURIComponent(chapterId)}/pages`;
    }

    const res = await fetchJson<{ pages?: string[]; dataSaver?: string[] }>(endpoint, {
      referer: `${base}/`,
    });
    const rawPages = res.pages?.length ? res.pages : res.dataSaver ?? [];

    return rawPages
      .map((u) => u.trim())
      .filter(Boolean)
      .map((raw, index) => {
        // Unwrap mangapark's own /api/proxy?url=... if present, otherwise resolve against base
        let finalUrl = resolveUrl(raw, base);
        if (finalUrl.includes('/api/proxy?url=')) {
          try {
            const inner = new URL(finalUrl).searchParams.get('url');
            if (inner && inner.startsWith('http')) {
              finalUrl = inner;
            }
          } catch {
            // keep resolved URL
          }
        }
        return {
          index,
          imageUrl: finalUrl,
          referer: `${base}/`,
        };
      });
  },
};
