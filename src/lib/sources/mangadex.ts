import { fetchJson } from '@/lib/http';
import type { BrowseResult, MangaDetails, PageItem, SChapter, SManga, SourceDef } from '@/types/manga';
import type { BrowseParams, SourceAdapter } from './base';

interface MdRel {
  id: string;
  type: string;
  attributes?: {
    name?: string;
    fileName?: string;
  };
}

interface MdManga {
  id: string;
  attributes: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    status?: string;
    lastChapter?: string | null;
    tags?: Array<{ attributes?: { name?: Record<string, string> } }>;
  };
  relationships?: MdRel[];
}

interface MdChapter {
  id: string;
  attributes: {
    chapter?: string | null;
    title?: string | null;
    translatedLanguage?: string | null;
    publishAt?: string | null;
    readableAt?: string | null;
    externalUrl?: string | null;
  };
  relationships?: MdRel[];
}

function pickLang(map?: Record<string, string>, pref = 'en'): string {
  if (!map) return '';
  return map[pref] || map.en || Object.values(map).find((v) => v && v.trim()) || '';
}

function coverUrl(manga: MdManga): string {
  const rel = (manga.relationships ?? []).find((r) => r.type === 'cover_art');
  const file = rel?.attributes?.fileName;
  return file ? `https://uploads.mangadex.org/covers/${manga.id}/${file}.256.jpg` : '';
}

function wrapNetworkError(err: unknown, source: SourceDef): never {
  const msg = err instanceof Error ? err.message : String(err);
  const isConnErr = /fetch failed|ECONNREFUSED|ETIMEDOUT|ENOTFOUND/i.test(msg);
  throw new Error(
    isConnErr
      ? `${source.name} (${source.baseUrl}) failed: ${msg}. Note: api.mangadex.org may be unreachable on some ISPs without VPN.`
      : `${source.name} (${source.baseUrl}) failed: ${msg}`,
  );
}

export const mangaDexAdapter: SourceAdapter = {
  async browse(source: SourceDef, opts: BrowseParams): Promise<BrowseResult> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const page = Math.max(opts.page ?? 1, 1);
    const lang = source.lang || 'en';
    const limit = 24;
    const offset = (page - 1) * limit;

    try {
      // Latest Updates: query /chapter ordered by readableAt DESC so we get real-time newest uploads in target language
      if (opts.mode === 'latest') {
        const chParams = new URLSearchParams({
          limit: '96',
          offset: String((page - 1) * 48),
          'order[readableAt]': 'desc',
          includeFutureUpdates: '0',
        });
        chParams.append('translatedLanguage[]', lang);
        chParams.append('contentRating[]', 'safe');
        chParams.append('contentRating[]', 'suggestive');

        const chRes = await fetchJson<{ data?: MdChapter[]; total?: number }>(
          `${base}/chapter?${chParams.toString()}`,
          { timeoutMs: 12000 },
        );

        const latestChapMap = new Map<string, string>();
        const orderedIds: string[] = [];
        for (const c of chRes.data ?? []) {
          if (c.attributes?.externalUrl) continue;
          const mRel = (c.relationships ?? []).find((r) => r.type === 'manga');
          if (!mRel?.id || latestChapMap.has(mRel.id)) continue;
          const chStr = (c.attributes?.chapter ?? '').trim();
          latestChapMap.set(mRel.id, chStr ? `Ch. ${chStr}` : 'Oneshot');
          orderedIds.push(mRel.id);
          if (orderedIds.length >= limit) break;
        }

        if (orderedIds.length === 0) {
          return { items: [], hasNextPage: false, page };
        }

        const mParams = new URLSearchParams({ limit: String(orderedIds.length) });
        mParams.append('includes[]', 'cover_art');
        for (const id of orderedIds) mParams.append('ids[]', id);

        const mRes = await fetchJson<{ data?: MdManga[] }>(
          `${base}/manga?${mParams.toString()}`,
          { timeoutMs: 12000 },
        );
        const byId = new Map((mRes.data ?? []).map((m) => [m.id, m]));

        const items: SManga[] = orderedIds
          .map((id) => byId.get(id))
          .filter((m): m is MdManga => Boolean(m))
          .map((m) => ({
            id: m.id,
            url: m.id,
            title: pickLang(m.attributes?.title, lang) || m.id,
            thumbnailUrl: coverUrl(m),
            sourceId: source.id,
            latestChapter: latestChapMap.get(m.id) || (m.attributes?.lastChapter ? `Ch. ${m.attributes.lastChapter}` : undefined),
          }));

        return { items, hasNextPage: (chRes.data ?? []).length >= 96, page };
      }

      const params = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
      });
      params.append('includes[]', 'cover_art');
      params.append('contentRating[]', 'safe');
      params.append('contentRating[]', 'suggestive');
      params.append('availableTranslatedLanguage[]', lang);

      if (opts.mode === 'search' && opts.query?.trim()) {
        params.set('title', opts.query.trim());
      } else {
        params.set('order[followedCount]', 'desc');
        params.set('hasAvailableChapters', 'true');
      }

      const json = await fetchJson<{ data?: MdManga[]; total?: number }>(
        `${base}/manga?${params.toString()}`,
        { timeoutMs: 12000 },
      );
      const items: SManga[] = (json.data ?? []).map((m) => ({
        id: m.id,
        url: m.id,
        title: pickLang(m.attributes?.title, lang) || m.id,
        thumbnailUrl: coverUrl(m),
        sourceId: source.id,
        latestChapter: m.attributes?.lastChapter ? `Ch. ${m.attributes.lastChapter}` : undefined,
      }));
      const total = json.total ?? 0;
      return { items, hasNextPage: offset + items.length < total, page };
    } catch (err) {
      wrapNetworkError(err, source);
    }
  },

  async getMangaDetails(source: SourceDef, mangaUrlOrId: string): Promise<MangaDetails> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const lang = source.lang || 'en';
    const idMatch = mangaUrlOrId.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    const mangaId = idMatch?.[1] ?? mangaUrlOrId;

    try {
      const buildFeedUrl = (withLang: boolean) => {
        const sp = new URLSearchParams({
          limit: '500',
          'order[readableAt]': 'desc',
          includeFutureUpdates: '0',
        });
        if (withLang) sp.append('translatedLanguage[]', lang);
        sp.append('includes[]', 'scanlation_group');
        sp.append('contentRating[]', 'safe');
        sp.append('contentRating[]', 'suggestive');
        return `${base}/manga/${mangaId}/feed?${sp.toString()}`;
      };

      const [meta, primaryFeed] = await Promise.all([
        fetchJson<{ data: MdManga }>(
          `${base}/manga/${mangaId}?includes[]=cover_art&includes[]=author&includes[]=artist`,
          { timeoutMs: 12000 },
        ),
        fetchJson<{ data?: MdChapter[] }>(buildFeedUrl(true), { timeoutMs: 12000 }),
      ]);

      let feedData = (primaryFeed.data ?? []).filter((c) => !c.attributes?.externalUrl);
      // Fallback to all languages only if target language has zero readable chapters
      if (feedData.length === 0) {
        const allFeed = await fetchJson<{ data?: MdChapter[] }>(buildFeedUrl(false), { timeoutMs: 12000 });
        feedData = (allFeed.data ?? []).filter((c) => !c.attributes?.externalUrl);
      }

      const m = meta.data;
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
        .map((t) => pickLang(t.attributes?.name))
        .filter(Boolean);

      const chapters: SChapter[] = feedData.map((c) => {
        const num = (c.attributes?.chapter ?? '').trim();
        const title = (c.attributes?.title ?? '').trim();
        const langTag = c.attributes?.translatedLanguage ? `[${c.attributes.translatedLanguage}] ` : '';
        const label =
          langTag + ([num ? `Ch. ${num}` : '', title].filter(Boolean).join(' - ') || 'Oneshot');
        const scanRel = (c.relationships ?? []).find((r) => r.type === 'scanlation_group');
        return {
          id: c.id,
          url: c.id,
          name: label,
          chapterNumber: num ? Number(num) : undefined,
          dateUpload: (c.attributes?.readableAt || c.attributes?.publishAt || '').slice(0, 10) || undefined,
          scanlator: scanRel?.attributes?.name,
        };
      });

      return {
        id: m.id,
        url: m.id,
        title: pickLang(m.attributes?.title, lang) || m.id,
        altTitles: (m.attributes?.altTitles ?? []).map((a) => pickLang(a, lang)).filter(Boolean),
        thumbnailUrl: coverUrl(m),
        sourceId: source.id,
        author: author || undefined,
        artist: artist || undefined,
        status: m.attributes?.status || 'Unknown',
        genres,
        description: pickLang(m.attributes?.description, lang),
        chapters,
      };
    } catch (err) {
      wrapNetworkError(err, source);
    }
  },

  async getPageList(source: SourceDef, chapterUrlOrId: string): Promise<PageItem[]> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const idMatch = chapterUrlOrId.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    const chapterId = idMatch?.[1] ?? chapterUrlOrId;

    try {
      const json = await fetchJson<{
        baseUrl: string;
        chapter: { hash: string; data: string[]; dataSaver?: string[] };
      }>(`${base}/at-home/server/${chapterId}`, { timeoutMs: 12000 });

      const host = json.baseUrl.replace(/\/+$/, '');
      const hash = json.chapter.hash;
      const files = json.chapter.data?.length ? json.chapter.data : json.chapter.dataSaver ?? [];
      const modeDir = json.chapter.data?.length ? 'data' : 'data-saver';

      return files.map((file, index) => ({
        index,
        imageUrl: `${host}/${modeDir}/${hash}/${file}`,
      }));
    } catch (err) {
      wrapNetworkError(err, source);
    }
  },
};
