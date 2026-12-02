import { getSourceById, readSources } from '@/lib/store';
import type { BrowseResult, EngineType, MangaDetails, PageItem, SManga, SourceDef } from '@/types/manga';
import type { BrowseParams, SourceAdapter } from './base';
import { ikenAdapter } from './iken';
import { madaraAdapter } from './madara';
import { mangaDexAdapter } from './mangadex';
import { mangaKatanaAdapter } from './mangakatana';
import { mangaParkAdapter } from './mangapark';
import { mangaThemesiaAdapter } from './mangathemesia';
import { wpComicsAdapter } from './wpcomics';

const ADAPTER_MAP: Record<EngineType, SourceAdapter> = {
  mangakatana: mangaKatanaAdapter,
  mangapark: mangaParkAdapter,
  mangadex: mangaDexAdapter,
  madara: madaraAdapter,
  mangathemesia: mangaThemesiaAdapter,
  wpcomics: wpComicsAdapter,
  iken: ikenAdapter,
};

export async function requireSource(sourceId: string): Promise<SourceDef> {
  const source = await getSourceById(sourceId);
  if (!source) {
    throw new Error(`Unknown source: ${sourceId}`);
  }
  if (!source.enabled) {
    throw new Error(`Source "${source.name}" is disabled.`);
  }
  return source;
}

export function getAdapterForEngine(engine: EngineType): SourceAdapter {
  const adapter = ADAPTER_MAP[engine];
  if (!adapter) {
    throw new Error(`Unsupported engine: ${engine}`);
  }
  return adapter;
}

function enrichBrowseResult(source: SourceDef, res: BrowseResult): BrowseResult {
  return {
    ...res,
    items: res.items.map((it) => ({
      ...it,
      sourceName: it.sourceName || source.name,
      thumbnailReferer: it.thumbnailReferer || source.baseUrl,
    })),
  };
}

export async function browseSource(sourceId: string, opts: BrowseParams): Promise<BrowseResult> {
  const source = await requireSource(sourceId);
  const res = await getAdapterForEngine(source.engine).browse(source, opts);
  return enrichBrowseResult(source, res);
}

export async function browseAllSources(
  opts: BrowseParams & { lang?: string },
): Promise<BrowseResult & { activeCount: number; totalCount: number }> {
  const all = await readSources();
  const langFilter = opts.lang?.trim().toLowerCase();
  const targets = all.filter(
    (s) => s.enabled && (!langFilter || langFilter === 'all' || s.lang === langFilter),
  );

  if (targets.length === 0) {
    return { items: [], hasNextPage: false, page: opts.page ?? 1, activeCount: 0, totalCount: 0 };
  }

  const perSourceTimeoutMs = 8000;
  const settled = await Promise.allSettled(
    targets.map(async (src) => {
      const task = getAdapterForEngine(src.engine).browse(src, opts);
      const res = await Promise.race([
        task,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`${src.name} timeout`)), perSourceTimeoutMs),
        ),
      ]);
      return enrichBrowseResult(src, res);
    }),
  );

  const buckets: SManga[][] = [];
  let anyNext = false;
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value.items.length > 0) {
      buckets.push(r.value.items);
      if (r.value.hasNextPage) anyNext = true;
    }
  }

  // Round-robin interleave so every source surfaces its newest / top hits first
  const merged: SManga[] = [];
  const maxItems = 60;
  let round = 0;
  while (merged.length < maxItems) {
    let pushedInRound = false;
    for (const b of buckets) {
      if (round < b.length) {
        merged.push(b[round]);
        pushedInRound = true;
        if (merged.length >= maxItems) break;
      }
    }
    if (!pushedInRound) break;
    round++;
  }

  return {
    items: merged,
    hasNextPage: anyNext,
    page: opts.page ?? 1,
    activeCount: buckets.length,
    totalCount: targets.length,
  };
}

export async function fetchMangaDetails(sourceId: string, mangaUrlOrId: string): Promise<MangaDetails> {
  const source = await requireSource(sourceId);
  return getAdapterForEngine(source.engine).getMangaDetails(source, mangaUrlOrId);
}

export async function fetchChapterPages(sourceId: string, chapterUrlOrId: string): Promise<PageItem[]> {
  const source = await requireSource(sourceId);
  return getAdapterForEngine(source.engine).getPageList(source, chapterUrlOrId);
}
