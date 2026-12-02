import fs from 'node:fs/promises';
import path from 'node:path';
import type { SourceDef } from '@/types/manga';

const DATA_DIR = path.join(process.cwd(), 'data');
const SOURCES_FILE = path.join(DATA_DIR, 'sources.json');

export const BUILTIN_SOURCES: SourceDef[] = [
  // Fast English Aggregators & Official API
  {
    id: 'mangakatana',
    name: 'MangaKatana',
    lang: 'en',
    baseUrl: 'https://mangakatana.com',
    engine: 'mangakatana',
    contentWarning: 'MIXED',
    keiyoushiPath: 'src/en/mangakatana',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'mangapark',
    name: 'MangaPark Pro',
    lang: 'en',
    baseUrl: 'https://mangapark.pro',
    engine: 'mangapark',
    contentWarning: 'MIXED',
    requiresNote: 'Uses JSON catalog + MangaKatana/MangaDex mirrors',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'mangadex',
    name: 'MangaDex',
    lang: 'en',
    baseUrl: 'https://api.mangadex.org',
    engine: 'mangadex',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/all/mangadex',
    isBuiltin: true,
    enabled: true,
  },

  // Active Iken Scanlation Groups (same-day / weekly updates)
  {
    id: 'hivescans',
    name: 'Hive Scans',
    lang: 'en',
    baseUrl: 'https://hivetoons.org',
    engine: 'iken',
    theme: 'iken',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/en/hivescans',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'vortexscans',
    name: 'Vortex Scans',
    lang: 'en',
    baseUrl: 'https://vortexscans.org',
    engine: 'iken',
    theme: 'iken',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/en/vortexscans',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'orionscans',
    name: 'Orion Scans',
    lang: 'en',
    baseUrl: 'https://orion-scans.com',
    engine: 'iken',
    theme: 'iken',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/en/orionscans',
    isBuiltin: true,
    enabled: true,
  },

  // Active MangaThemesia & Madara Sources (same-day / recent updates)
  {
    id: 'kingofshojo',
    name: 'King of Shojo',
    lang: 'en',
    baseUrl: 'https://kingofshojo.com',
    engine: 'mangathemesia',
    theme: 'mangathemesia',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/en/kingofshojo',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'arenascans',
    name: 'Arena Scans',
    lang: 'en',
    baseUrl: 'https://arenascan.com',
    engine: 'mangathemesia',
    theme: 'mangathemesia',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/en/arenascans',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'mangatrend',
    name: 'Manga Trend',
    lang: 'en',
    baseUrl: 'https://mangatrend.org',
    engine: 'mangathemesia',
    theme: 'mangathemesia',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/en/mangatrend',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'manhwatop',
    name: 'ManhwaTop',
    lang: 'en',
    baseUrl: 'https://manhwatop.com',
    engine: 'madara',
    theme: 'madara',
    contentWarning: 'MIXED',
    keiyoushiPath: 'src/en/manhwatop',
    isBuiltin: true,
    enabled: true,
  },

  // Fast Vietnamese WPComics Sources (minute/hour updates)
  {
    id: 'nettruyenco',
    name: 'NetTruyenCO',
    lang: 'vi',
    baseUrl: 'https://nettruyenar.com',
    engine: 'wpcomics',
    theme: 'wpcomics',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/vi/nettruyenco',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'nettruyenviet',
    name: 'NetTruyenViet',
    lang: 'vi',
    baseUrl: 'https://nettruyenviet10.com',
    engine: 'wpcomics',
    theme: 'wpcomics',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/vi/nettruyenviet',
    isBuiltin: true,
    enabled: true,
  },
  {
    id: 'nhattruyen',
    name: 'NhatTruyen',
    lang: 'vi',
    baseUrl: 'https://nhattruyenqq.com',
    engine: 'wpcomics',
    theme: 'wpcomics',
    contentWarning: 'SAFE',
    keiyoushiPath: 'src/vi/nhattruyen',
    isBuiltin: true,
    enabled: true,
  },
];

interface StoredState {
  disabledBuiltinIds: string[];
  customSources: SourceDef[];
}

async function readState(): Promise<StoredState> {
  try {
    const raw = await fs.readFile(SOURCES_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    return {
      disabledBuiltinIds: Array.isArray(parsed.disabledBuiltinIds) ? parsed.disabledBuiltinIds : [],
      customSources: Array.isArray(parsed.customSources) ? parsed.customSources : [],
    };
  } catch {
    return { disabledBuiltinIds: [], customSources: [] };
  }
}

async function writeState(state: StoredState): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(SOURCES_FILE, JSON.stringify(state, null, 2), 'utf8');
}

export async function readSources(): Promise<SourceDef[]> {
  const state = await readState();
  const disabledSet = new Set(state.disabledBuiltinIds);
  const builtins = BUILTIN_SOURCES.map((s) => ({
    ...s,
    enabled: !disabledSet.has(s.id),
  }));

  const builtinIds = new Set(builtins.map((s) => s.id));
  const custom = state.customSources.filter((s) => !builtinIds.has(s.id));
  return [...builtins, ...custom];
}

export async function getSourceById(id: string): Promise<SourceDef | undefined> {
  const all = await readSources();
  return all.find((s) => s.id === id);
}

export async function upsertCustomSource(source: SourceDef): Promise<SourceDef[]> {
  return upsertCustomSourcesBatch([source]);
}

export async function upsertCustomSourcesBatch(sourcesToAdd: SourceDef[]): Promise<SourceDef[]> {
  const state = await readState();
  const builtinIds = new Set(BUILTIN_SOURCES.map((b) => b.id));
  const builtinPaths = new Set(BUILTIN_SOURCES.map((b) => b.keiyoushiPath).filter(Boolean));
  const builtinUrls = new Set(BUILTIN_SOURCES.map((b) => b.baseUrl.replace(/\/+$/, '').toLowerCase()));

  for (const src of sourcesToAdd) {
    const cleanUrl = src.baseUrl.replace(/\/+$/, '');
    if (
      builtinIds.has(src.id) ||
      (src.keiyoushiPath && builtinPaths.has(src.keiyoushiPath)) ||
      builtinUrls.has(cleanUrl.toLowerCase())
    ) {
      continue;
    }
    const clean: SourceDef = {
      ...src,
      baseUrl: cleanUrl,
      isBuiltin: false,
    };
    const idx = state.customSources.findIndex((s) => s.id === clean.id);
    if (idx >= 0) {
      state.customSources[idx] = clean;
    } else {
      state.customSources.push(clean);
    }
  }
  await writeState(state);
  return readSources();
}

export async function setSourceEnabled(id: string, enabled: boolean): Promise<SourceDef[]> {
  const state = await readState();
  if (BUILTIN_SOURCES.some((b) => b.id === id)) {
    const set = new Set(state.disabledBuiltinIds);
    if (enabled) set.delete(id);
    else set.add(id);
    state.disabledBuiltinIds = [...set];
  } else {
    state.customSources = state.customSources.map((s) =>
      s.id === id ? { ...s, enabled } : s,
    );
  }
  await writeState(state);
  return readSources();
}

export async function removeCustomSource(id: string): Promise<SourceDef[]> {
  const state = await readState();
  state.customSources = state.customSources.filter((s) => s.id !== id);
  await writeState(state);
  return readSources();
}
