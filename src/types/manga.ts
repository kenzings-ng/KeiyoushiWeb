export type EngineType =
  | 'mangakatana'
  | 'mangapark'
  | 'mangadex'
  | 'madara'
  | 'mangathemesia'
  | 'wpcomics'
  | 'iken';

export type ContentRating = 'SAFE' | 'MIXED' | 'ADULT';

export interface SourceDef {
  id: string;
  name: string;
  lang: string;
  baseUrl: string;
  engine: EngineType;
  theme?: string;
  contentWarning?: ContentRating;
  isBuiltin?: boolean;
  requiresNote?: string;
  keiyoushiPath?: string; // e.g., src/vi/nettruyenviet
  iconUrl?: string;
  enabled: boolean;
}

export interface SManga {
  id: string; // URL or source-specific ID
  url: string; // Full URL or path
  title: string;
  thumbnailUrl: string;
  thumbnailReferer?: string;
  sourceId: string;
  sourceName?: string;
  latestChapter?: string;
  rating?: string;
}

export interface MangaDetails extends SManga {
  altTitles?: string[];
  author?: string;
  artist?: string;
  status?: 'Ongoing' | 'Completed' | 'Hiatus' | 'Cancelled' | 'Unknown' | string;
  genres: string[];
  description: string;
  chapters: SChapter[];
}

export interface SChapter {
  id: string;
  url: string;
  name: string;
  chapterNumber?: number;
  dateUpload?: string;
  scanlator?: string;
}

export interface PageItem {
  index: number;
  imageUrl: string;
  referer?: string;
}

export interface BrowseResult {
  items: SManga[];
  hasNextPage: boolean;
  page: number;
}

export interface KeiyoushiCatalogEntry {
  id: string;
  name: string;
  lang: string;
  slug: string;
  theme: string;
  baseUrl: string;
  contentWarning: ContentRating;
  keiyoushiPath: string;
  supported: boolean;
  engine?: EngineType;
}
