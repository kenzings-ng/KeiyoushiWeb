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

export const madaraAdapter: SourceAdapter = {
  async browse(source: SourceDef, opts: BrowseParams): Promise<BrowseResult> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const page = Math.max(opts.page ?? 1, 1);
    const pageSeg = page > 1 ? `page/${page}/` : '';

    let url = `${base}/manga/${pageSeg}?m_orderby=latest`;
    if (opts.mode === 'popular') {
      url = `${base}/manga/${pageSeg}?m_orderby=views`;
    } else if (opts.mode === 'search' && opts.query?.trim()) {
      url = `${base}/${pageSeg}?s=${encodeURIComponent(opts.query.trim())}&post_type=wp-manga`;
    }

    const { status, html } = await fetchHtml(url, { referer: `${base}/` });
    assertNotCloudflare(status, html, source.name);
    const $ = cheerio.load(html);

    const items: SManga[] = [];
    const seen = new Set<string>();
    $('div.page-item-detail, div.c-tabs-item__content, div.manga__item').each((_, el) => {
      const card = $(el);
      const link = card.find('.post-title h3 a, .post-title h5 a, .post-title a, .item-thumb a').first();
      const href = resolveUrl(link.attr('href'), base);
      if (!href || seen.has(href)) return;
      const title =
        card.find('.post-title h3 a, .post-title h5 a, .post-title a').first().text().trim() ||
        link.attr('title')?.trim() ||
        '';
      if (!title) return;
      seen.add(href);

      const thumb = pickImgSrc(card.find('.item-thumb img, .tab-thumb img, img').first(), base);
      const latestChapter = card.find('.chapter-item .chapter a, .latest-chap .chapter a').first().text().trim() || undefined;
      items.push({
        id: href,
        url: href,
        title,
        thumbnailUrl: thumb,
        sourceId: source.id,
        latestChapter,
      });
    });

    const hasNextPage = $('a.nextpostslink, .nav-previous a, a.next.page-numbers').length > 0;
    return { items, hasNextPage, page };
  },

  async getMangaDetails(source: SourceDef, mangaUrlOrId: string): Promise<MangaDetails> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const targetUrl = resolveUrl(mangaUrlOrId, base);
    const { status, html } = await fetchHtml(targetUrl, { referer: `${base}/` });
    assertNotCloudflare(status, html, source.name);
    const $ = cheerio.load(html);

    const title =
      $('div.post-title h1, div.post-title h3, #manga-title > h1')
        .first()
        .clone()
        .children('span')
        .remove()
        .end()
        .text()
        .trim() || 'Untitled';
    const thumbnailUrl = pickImgSrc($('div.summary_image img').first(), base);
    const author = $('div.author-content a')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean)
      .join(', ');
    const artist = $('div.artist-content a')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean)
      .join(', ');
    const genres = $('div.genres-content a')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean);

    let rawStatus = '';
    $('div.post-content_item, div.post-status .post-content_item').each((_, row) => {
      const heading = $(row).find('.summary-heading').text().toLowerCase();
      if (heading.includes('status')) {
        rawStatus = $(row).find('.summary-content').text().trim();
      }
    });

    const description =
      $('div.description-summary div.summary__content p')
        .map((_, el) => $(el).text().trim())
        .get()
        .filter(Boolean)
        .join('\n\n') || $('div.description-summary div.summary__content').text().trim();

    const extractChaptersFromDom = ($doc: cheerio.CheerioAPI): SChapter[] => {
      const list: SChapter[] = [];
      $doc('li.wp-manga-chapter').each((_, li) => {
        const a = $doc(li).find('a').first();
        const rawHref = (a.attr('href') ?? '').trim();
        if (!rawHref || rawHref === '#' || rawHref.startsWith('javascript:')) return;
        const href = resolveUrl(rawHref, base);
        const name = a.text().trim();
        if (!href || !name) return;
        const dateUpload = $doc(li).find('span.chapter-release-date').text().trim() || undefined;
        list.push({
          id: href,
          url: href,
          name,
          chapterNumber: extractChapterNumber(name, href),
          dateUpload,
        });
      });
      return list;
    };

    let chapters = extractChaptersFromDom($);

    // Madara AJAX chapter fallback (/{manga}/ajax/chapters/ -> admin-ajax.php)
    if (chapters.length === 0) {
      const ajaxUrl = targetUrl.replace(/\/+$/, '') + '/ajax/chapters/';
      try {
        const ax = await fetchHtml(ajaxUrl, {
          method: 'POST',
          referer: targetUrl,
          extraHeaders: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (ax.status < 400 && ax.html) {
          chapters = extractChaptersFromDom(cheerio.load(ax.html));
        }
      } catch {
        // try admin-ajax fallback below
      }
    }

    if (chapters.length === 0) {
      const postId =
        $('#manga-chapters-holder').attr('data-id') ||
        $('input.rating-post-id').attr('value') ||
        html.match(/manga_id['"]?\s*[:=]\s*['"]?(\d+)/)?.[1];
      if (postId) {
        try {
          const ax2 = await fetchHtml(`${base}/wp-admin/admin-ajax.php`, {
            method: 'POST',
            referer: targetUrl,
            body: `action=manga_get_chapters&manga=${encodeURIComponent(postId)}`,
            extraHeaders: {
              'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
              'X-Requested-With': 'XMLHttpRequest',
            },
          });
          if (ax2.status < 400 && ax2.html) {
            chapters = extractChaptersFromDom(cheerio.load(ax2.html));
          }
        } catch {
          // ignore
        }
      }
    }

    return {
      id: targetUrl,
      url: targetUrl,
      title,
      thumbnailUrl,
      sourceId: source.id,
      author: author || undefined,
      artist: artist || undefined,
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
    $('div.page-break img, li.blocks-gallery-item img, .reading-content img').each((_, el) => {
      const src = pickImgSrc($(el), base);
      if (!src || seen.has(src)) return;
      seen.add(src);
      pages.push({ index: pages.length, imageUrl: src, referer: targetUrl });
    });

    if (pages.length === 0) {
      const preloadedMatch = html.match(/chapter_preloaded_images\s*=\s*(\[[\s\S]*?\])/);
      if (preloadedMatch?.[1]) {
        const urls = [...preloadedMatch[1].matchAll(/['"](https?:\/\/[^'"]+)['"]/g)].map((m) => m[1]);
        urls.forEach((raw, idx) => {
          const cleaned = raw.replace(/\\\//g, '/');
          pages.push({ index: idx, imageUrl: cleaned, referer: targetUrl });
        });
      }
    }

    return pages;
  },
};
