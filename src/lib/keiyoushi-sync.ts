import type { ContentRating, EngineType, KeiyoushiCatalogEntry, SourceDef } from '@/types/manga';

const SUPPORTED_THEMES: Record<string, EngineType> = {
  madara: 'madara',
  mangathemesia: 'mangathemesia',
  wpcomics: 'wpcomics',
  iken: 'iken',
};

const STANDALONE_ENGINES: Record<string, EngineType> = {
  mangakatana: 'mangakatana',
  mangapark: 'mangapark',
  mangadex: 'mangadex',
};

export function inferEngineFromThemeOrSlug(theme?: string, slug?: string, baseUrl?: string): EngineType | undefined {
  const t = (theme ?? '').trim().toLowerCase();
  if (t && SUPPORTED_THEMES[t]) return SUPPORTED_THEMES[t];
  const s = (slug ?? '').trim().toLowerCase();
  if (s && STANDALONE_ENGINES[s]) return STANDALONE_ENGINES[s];
  if (baseUrl) {
    try {
      const host = new URL(baseUrl).hostname.toLowerCase();
      if (host.includes('mangakatana')) return 'mangakatana';
      if (host.includes('mangapark')) return 'mangapark';
      if (host.includes('mangadex')) return 'mangadex';
    } catch {
      // ignore invalid URL
    }
  }
  return undefined;
}

export function parseBuildGradleKts(content: string, keiyoushiPath = ''): KeiyoushiCatalogEntry | null {
  const nameMatch = content.match(/\bname\s*=\s*"([^"]+)"/);
  const themeMatch = content.match(/\btheme\s*=\s*"([^"]+)"/);
  const ratingMatch = content.match(/contentWarning\s*=\s*ContentWarning\.(SAFE|MIXED|ADULT)/);
  const langMatch = content.match(/\blang\s*=\s*"([^"]+)"/);
  const directBaseUrl = content.match(/\bbaseUrl\s*=\s*"([^"]+)"/);
  const customBaseUrl = content.match(/baseUrl\s*\{[\s\S]*?custom\(\s*"([^"]+)"/);
  const pkgMatch = content.match(/\bextClass\s*=\s*"\.?([A-Za-z0-9_]+)"/);

  const pathParts = keiyoushiPath.replace(/^\/+|\/+$/g, '').split('/');
  const pathLang = pathParts.length >= 3 && pathParts[0] === 'src' ? pathParts[1] : '';
  const pathSlug = pathParts.length >= 3 && pathParts[0] === 'src' ? pathParts[2] : '';

  const name = nameMatch?.[1]?.trim() || pkgMatch?.[1] || pathSlug;
  const lang = langMatch?.[1]?.trim() || pathLang || 'en';
  const theme = themeMatch?.[1]?.trim() || '';
  const baseUrl = (directBaseUrl?.[1] || customBaseUrl?.[1] || '').trim().replace(/\/+$/, '');
  const contentWarning: ContentRating =
    (ratingMatch?.[1] as ContentRating | undefined) ?? 'SAFE';

  if (!name || !baseUrl.startsWith('http')) {
    return null;
  }

  const slug = pathSlug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const engine = inferEngineFromThemeOrSlug(theme, slug, baseUrl);

  return {
    id: `ky-${lang}-${slug}`,
    name,
    lang,
    slug,
    theme: theme || (engine ?? 'custom'),
    baseUrl,
    contentWarning,
    keiyoushiPath: keiyoushiPath || `src/${lang}/${slug}`,
    supported: Boolean(engine),
    engine,
  };
}

export function toSourceDef(entry: KeiyoushiCatalogEntry): SourceDef | null {
  if (!entry.supported || !entry.engine) return null;
  return {
    id: entry.id,
    name: entry.name,
    lang: entry.lang,
    baseUrl: entry.baseUrl,
    engine: entry.engine,
    theme: entry.theme,
    contentWarning: entry.contentWarning,
    keiyoushiPath: entry.keiyoushiPath,
    enabled: true,
  };
}

interface GitHubContentItem {
  name: string;
  path: string;
  type: 'dir' | 'file';
}

export async function fetchKeiyoushiCatalogByLang(
  lang: string,
  options?: { limit?: number; onlySupported?: boolean; includeAdult?: boolean },
): Promise<{ entries: KeiyoushiCatalogEntry[]; totalDirs: number }> {
  const cleanLang = lang.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() || 'vi';
  const listUrl = `https://api.github.com/repos/keiyoushi/extensions-source/contents/src/${cleanLang}`;
  const res = await fetch(listUrl, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'KeiyoushiWeb/1.0',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for src/${cleanLang}`);
  }
  const items = (await res.json()) as GitHubContentItem[];
  const dirs = items.filter((it) => it.type === 'dir');
  const limit = Math.min(Math.max(options?.limit ?? 150, 1), 250);
  const slice = dirs.slice(0, limit);

  const includeAdult = Boolean(options?.includeAdult);
  const onlySupported = options?.onlySupported ?? false;
  const entries: KeiyoushiCatalogEntry[] = [];

  // Concurrency pool of 14 against raw.githubusercontent.com (no GitHub API rate limit)
  const queue = [...slice];
  const workers = Array.from({ length: 14 }, async () => {
    while (queue.length > 0) {
      const dir = queue.shift();
      if (!dir) break;
      const rawUrl = `https://raw.githubusercontent.com/keiyoushi/extensions-source/main/${dir.path}/build.gradle.kts`;
      try {
        const r = await fetch(rawUrl, {
          headers: { 'User-Agent': 'KeiyoushiWeb/1.0' },
          signal: AbortSignal.timeout(10000),
        });
        if (!r.ok) continue;
        const text = await r.text();
        const parsed = parseBuildGradleKts(text, dir.path);
        if (!parsed) continue;
        const nsfwSlug = /(hentai|nsfw|porn|xxx|18\+|truyensex|nhentai|manhwa18)/i;
        if (!includeAdult && (parsed.contentWarning === 'ADULT' || nsfwSlug.test(parsed.name) || nsfwSlug.test(parsed.slug))) {
          continue;
        }
        if (onlySupported && !parsed.supported) continue;
        entries.push(parsed);
      } catch {
        // skip unresponsive entries
      }
    }
  });
  await Promise.all(workers);

  entries.sort((a, b) => Number(b.supported) - Number(a.supported) || a.name.localeCompare(b.name));
  return { entries, totalDirs: dirs.length };
}

export async function fetchSingleKeiyoushiExtension(
  githubOrPath: string,
): Promise<KeiyoushiCatalogEntry> {
  let cleanPath = githubOrPath.trim();
  const ghTreeMatch = cleanPath.match(/keiyoushi\/extensions-source\/(?:tree|blob)\/[^/]+\/(.+)/i);
  if (ghTreeMatch) {
    cleanPath = ghTreeMatch[1];
  }
  cleanPath = cleanPath.replace(/^\/+|\/+$/g, '').replace(/\/build\.gradle\.kts$/i, '');
  if (!cleanPath.startsWith('src/')) {
    throw new Error('Expected path like "src/vi/nettruyenviet" or GitHub extension folder URL');
  }
  const rawUrl = `https://raw.githubusercontent.com/keiyoushi/extensions-source/main/${cleanPath}/build.gradle.kts`;
  const res = await fetch(rawUrl, {
    headers: { 'User-Agent': 'KeiyoushiWeb/1.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Could not fetch build.gradle.kts at ${cleanPath} (HTTP ${res.status})`);
  }
  const text = await res.text();
  const parsed = parseBuildGradleKts(text, cleanPath);
  if (!parsed) {
    throw new Error(`Could not parse extension metadata in ${cleanPath}/build.gradle.kts`);
  }
  return parsed;
}
