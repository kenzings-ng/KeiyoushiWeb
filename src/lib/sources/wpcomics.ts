import * as cheerio from 'cheerio';
import { fetchHtml, resolveUrl } from '@/lib/http';
import type { BrowseResult, MangaDetails, PageItem, SChapter, SManga, SourceDef } from '@/types/manga';
import {
  assertNotCloudflare,
  extractChapterNumber,
  normalizeStatus,
  pickImgSrc,
  type BrowseParams,
  type SourceAdapter,
} from './base';

export const wpComicsAdapter: SourceAdapter = {
  async browse(source: SourceDef, opts: BrowseParams): Promise<BrowseResult> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const page = Math.max(opts.page ?? 1, 1);

    let url = `${base}/tim-truyen?sort=0&page=${page}`;
    if (opts.mode === 'popular') {
      url = `${base}/tim-truyen?sort=10&page=${page}`;
    } else if (opts.mode === 'search' && opts.query?.trim()) {
      url = `${base}/tim-truyen?keyword=${encodeURIComponent(opts.query.trim())}&page=${page}`;
    }

    const { status, html } = await fetchHtml(url, { referer: `${base}/` });
    assertNotCloudflare(status, html, source.name);
    const $ = cheerio.load(html);

    const items: SManga[] = [];
    const seen = new Set<string>();
    $('div.items div.item').each((_, el) => {
      const card = $(el);
      const link = card.find('figcaption h3 a, h3 a, div.image a').first();
      const href = resolveUrl(link.attr('href'), base);
      if (!href || seen.has(href)) return;
      const title =
        card.find('figcaption h3 a, h3 a').first().text().trim() ||
        link.attr('title')?.trim() ||
        '';
      if (!title) return;
      seen.add(href);

      const thumb = pickImgSrc(card.find('div.image img, img').first(), base);
      const latestChapter = card.find('ul.comic-item li.chapter a, li.chapter a').first().text().trim() || undefined;
      items.push({
        id: href,
        url: href,
        title,
        thumbnailUrl: thumb,
        sourceId: source.id,
        latestChapter,
      });
    });

    const hasNextPage = $('ul.pagination li.active + li a, a[rel="next"]').length > 0;
    return { items, hasNextPage, page };
  },

  async getMangaDetails(source: SourceDef, mangaUrlOrId: string): Promise<MangaDetails> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const targetUrl = resolveUrl(mangaUrlOrId, base);
    const { status, html } = await fetchHtml(targetUrl, { referer: `${base}/` });
    assertNotCloudflare(status, html, source.name);
    const $ = cheerio.load(html);

    const title = $('h1.title-detail').first().text().trim() || 'Untitled';
    const root = $('article#item-detail');
    const thumbnailUrl = pickImgSrc(root.find('div.col-image img, img').first(), base);
    const author =
      root.find('li.author p.col-xs-8, li.author p:last-child').text().trim() || undefined;
    const rawStatus = root.find('li.status p.col-xs-8, li.status p:last-child').text().trim();
    const genres = root
      .find('li.kind p.col-xs-8 a, li.kind a')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean);
    const description = $('div.detail-content p').text().trim() || $('div.detail-content').text().trim();

    const chapters: SChapter[] = [];
    $('div.list-chapter li.row:not(.heading)').each((_, row) => {
      const a = $(row).find('div.chapter a, a').first();
      const href = resolveUrl(a.attr('href'), base);
      const name = a.text().trim();
      if (!href || !name) return;
      const dateUpload = $(row).find('div.col-xs-4, div.no-wrap').first().text().trim() || undefined;
      chapters.push({
        id: href,
        url: href,
        name,
        chapterNumber: extractChapterNumber(name, href),
        dateUpload,
      });
    });

    return {
      id: targetUrl,
      url: targetUrl,
      title,
      thumbnailUrl,
      sourceId: source.id,
      author: author === 'Đang cập nhật' ? undefined : author,
      status: normalizeStatus(rawStatus),
      genres,
      description,
      chapters,
    };
  },

  async getPageList(source: SourceDef, chapterUrlOrId: string): Promise<PageItem[]> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const targetUrl = resolveUrl(chapterUrlOrId, base);
    const { status, html } = await fetchHtml(targetUrl, { referer: `${base}/` });
    assertNotCloudflare(status, html, source.name);
    const $ = cheerio.load(html);

    const pages: PageItem[] = [];
    const seen = new Set<string>();
    $('div.page-chapter > img, div.page-chapter img, li.blocks-gallery-item img').each((_, el) => {
      const src = pickImgSrc($(el), base);
      if (!src || seen.has(src)) return;
      seen.add(src);
      pages.push({ index: pages.length, imageUrl: src, referer: targetUrl });
    });

    return pages;
  },
};
