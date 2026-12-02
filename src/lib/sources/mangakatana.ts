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

export const mangaKatanaAdapter: SourceAdapter = {
  async browse(source: SourceDef, opts: BrowseParams): Promise<BrowseResult> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const page = Math.max(opts.page ?? 1, 1);

    let url = `${base}/latest${page > 1 ? `/page/${page}` : ''}`;
    if (opts.mode === 'popular') {
      url = `${base}/manga${page > 1 ? `/page/${page}` : ''}?filter=1&include_mode=and&bookmark_opts=off&chapters=1&order=numc`;
    } else if (opts.mode === 'search' && opts.query?.trim()) {
      const q = encodeURIComponent(opts.query.trim());
      url = `${base}/${page > 1 ? `page/${page}/` : ''}?search=${q}&search_by=book_name`;
    }

    const { status, finalUrl, html } = await fetchHtml(url, { referer: `${base}/` });
    assertNotCloudflare(status, html, source.name);
    const $ = cheerio.load(html);

    // Search with exact 1 hit redirects directly to /manga/<slug>.<id>
    if (finalUrl.includes('/manga/') && $('h1.heading').length > 0 && $('div#book_list > div.item').length === 0) {
      const title = $('h1.heading').first().text().trim();
      const thumb = pickImgSrc($('div.media div.cover img').first(), base);
      return {
        items: title
          ? [{ id: finalUrl, url: finalUrl, title, thumbnailUrl: thumb, sourceId: source.id }]
          : [],
        hasNextPage: false,
        page,
      };
    }

    const items: SManga[] = [];
    $('div#book_list > div.item').each((_, el) => {
      const card = $(el);
      const link = card.find('div.text > h3 > a').first();
      const href = resolveUrl(link.attr('href'), base);
      const title = link.text().trim();
      if (!href || !title) return;
      const thumb = pickImgSrc(card.find('div.wrap_img img').first(), base);
      const latestChapter = card.find('div.chapter a').first().text().trim() || undefined;
      items.push({
        id: href,
        url: href,
        title,
        thumbnailUrl: thumb,
        sourceId: source.id,
        latestChapter,
      });
    });

    const hasNextPage = $('a.next.page-numbers').length > 0;
    return { items, hasNextPage, page };
  },

  async getMangaDetails(source: SourceDef, mangaUrlOrId: string): Promise<MangaDetails> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const targetUrl = resolveUrl(mangaUrlOrId, base);
    const { status, html } = await fetchHtml(targetUrl, { referer: `${base}/` });
    assertNotCloudflare(status, html, source.name);
    const $ = cheerio.load(html);

    const title = $('h1.heading').first().text().trim() || 'Untitled';
    const altRaw = $('.alt_name').first().text().trim();
    const altTitles = altRaw ? altRaw.split(/;\s*|\n/).map((s) => s.trim()).filter(Boolean) : [];
    const author = $('.author').map((_, el) => $(el).text().trim()).get().filter(Boolean).join(', ');
    const statusText = normalizeStatus($('.value.status').first().text().trim());
    const genres = $('.genres > a').map((_, el) => $(el).text().trim()).get().filter(Boolean);
    const description = $('.summary > p').text().trim();
    const thumbnailUrl = pickImgSrc($('div.media div.cover img').first(), base);

    const chapters: SChapter[] = [];
    $('div.chapters table tbody tr, tr:has(.chapter)').each((_, row) => {
      const link = $(row).find('.chapter a, a').first();
      const href = resolveUrl(link.attr('href'), base);
      const name = link.text().trim();
      if (!href || !name) return;
      const dateUpload = $(row).find('.update_time').text().trim() || undefined;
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
      altTitles,
      thumbnailUrl,
      sourceId: source.id,
      author,
      status: statusText,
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

    const arrayNames = new Set<string>(['thzq', 'ytaw']);
    const dataSrcMatch = html.match(/data-src',\s*(\w+)/);
    if (dataSrcMatch?.[1]) {
      arrayNames.add(dataSrcMatch[1]);
    }

    for (const varName of arrayNames) {
      const re = new RegExp(`var\\s+${varName}\\s*=\\s*(\\[[\\s\\S]*?\\]);`);
      const m = html.match(re);
      if (!m?.[1]) continue;
      const urls = [...m[1].matchAll(/['"](https?:\/\/[^'"]+)['"]/g)].map((x) => x[1]);
      if (urls.length > 0) {
        return urls.map((imageUrl, index) => ({
          index,
          imageUrl,
          referer: targetUrl,
        }));
      }
    }

    // Fallback DOM check if script arrays change
    const $ = cheerio.load(html);
    const pages: PageItem[] = [];
    $('#imgs img, div.wrap_img img').each((_, el) => {
      const src = pickImgSrc($(el), base);
      if (src) {
        pages.push({ index: pages.length, imageUrl: src, referer: targetUrl });
      }
    });
    return pages;
  },
};
