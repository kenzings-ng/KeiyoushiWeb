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

function extractTsReaderPages(html: string, $: cheerio.CheerioAPI, referer: string): PageItem[] {
  let payloadText = '';

  const inlineMatch = html.match(/ts_reader\.run\((\{[\s\S]*?\})\)/);
  if (inlineMatch?.[1]) {
    payloadText = inlineMatch[1];
  } else {
    const b64Src = $('script[src^="data:text/javascript;base64,"]').attr('src');
    if (b64Src) {
      try {
        const decoded = Buffer.from(b64Src.split(',')[1] ?? '', 'base64').toString('utf8');
        const m = decoded.match(/ts_reader\.run\((\{[\s\S]*?\})\)/);
        if (m?.[1]) payloadText = m[1];
      } catch {
        // ignore base64 parse failure
      }
    }
  }

  if (!payloadText) return [];
  try {
    const parsed = JSON.parse(payloadText) as {
      sources?: Array<{ images?: string[] }>;
    };
    const imgs = parsed.sources?.[0]?.images ?? [];
    return imgs
      .map((u) => u.trim())
      .filter((u) => u.startsWith('http') || u.startsWith('//'))
      .map((imageUrl, index) => ({
        index,
        imageUrl: imageUrl.startsWith('//') ? `https:${imageUrl}` : imageUrl,
        referer,
      }));
  } catch {
    return [];
  }
}

export const mangaThemesiaAdapter: SourceAdapter = {
  async browse(source: SourceDef, opts: BrowseParams): Promise<BrowseResult> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const page = Math.max(opts.page ?? 1, 1);

    const candidateUrls: string[] = [];
    if (opts.mode === 'search' && opts.query?.trim()) {
      const q = encodeURIComponent(opts.query.trim());
      candidateUrls.push(
        `${base}/${page > 1 ? `page/${page}/` : ''}?s=${q}`,
        `${base}/manga/?title=${q}&page=${page}`,
        `${base}/series/?title=${q}&page=${page}`,
      );
    } else {
      const order = opts.mode === 'popular' ? 'popular' : 'update';
      candidateUrls.push(
        `${base}/manga/?page=${page}&order=${order}`,
        `${base}/series/?page=${page}&order=${order}`,
      );
    }

    let finalHtml = '';
    let lastStatus = 404;
    let lastErr: unknown = null;
    for (const candidate of candidateUrls) {
      try {
        const res = await fetchHtml(candidate, { referer: `${base}/` });
        lastStatus = res.status;
        if (res.status < 400) {
          const $probe = cheerio.load(res.html);
          if (
            $probe('.utao .uta .imgu, .listupd .bs .bsx, .listo .bs .bsx').length > 0 ||
            candidate === candidateUrls[candidateUrls.length - 1]
          ) {
            finalHtml = res.html;
            break;
          }
        }
      } catch (err) {
        lastErr = err;
      }
    }

    if (!finalHtml) {
      if (lastErr && lastStatus === 404) {
        throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
      }
      assertNotCloudflare(lastStatus, '', source.name);
      return { items: [], hasNextPage: false, page };
    }

    assertNotCloudflare(lastStatus, finalHtml, source.name);
    const $ = cheerio.load(finalHtml);

    const items: SManga[] = [];
    const seen = new Set<string>();
    $('.utao .uta .imgu, .listupd .bs .bsx, .listo .bs .bsx').each((_, el) => {
      const card = $(el);
      const a = card.find('a').first();
      const href = resolveUrl(a.attr('href'), base);
      if (!href || seen.has(href)) return;
      const title =
        a.attr('title')?.trim() ||
        card.find('.tt, .ntitle').first().text().trim() ||
        card.find('img').attr('alt')?.trim() ||
        '';
      if (!title) return;
      seen.add(href);
      const thumb = pickImgSrc(card.find('img').first(), base);
      const latestChapter = card.find('.epxs').first().text().trim() || undefined;
      items.push({
        id: href,
        url: href,
        title,
        thumbnailUrl: thumb,
        sourceId: source.id,
        latestChapter,
      });
    });

    const hasNextPage = $('div.pagination a.next, div.hpage a.r, a.next.page-numbers').length > 0;
    return { items, hasNextPage, page };
  },

  async getMangaDetails(source: SourceDef, mangaUrlOrId: string): Promise<MangaDetails> {
    const base = source.baseUrl.replace(/\/+$/, '');
    const targetUrl = resolveUrl(mangaUrlOrId, base);
    const { status, html } = await fetchHtml(targetUrl, { referer: `${base}/` });
    assertNotCloudflare(status, html, source.name);
    const $ = cheerio.load(html);

    const title = $('h1.entry-title, .ts-breadcrumb li:last-child span').first().text().trim() || 'Untitled';
    const thumbnailUrl = pickImgSrc($('.thumb img, .sertothumb img').first(), base);
    const genres = $('.mgen a, .seriestugenre a')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean);
    const description = $(
      'div[itemprop=description], .entry-content[itemprop=description], .seriestuhead .entry-content',
    )
      .first()
      .text()
      .trim();

    let author = '';
    let artist = '';
    let rawStatus = '';
    $('.infotable tr, .tsinfo .imptdt, .fmed').each((_, el) => {
      const txt = $(el).text();
      const lower = txt.toLowerCase();
      const val = $(el).find('td:last-child, i, span').last().text().trim();
      if (!val || val === '-') return;
      if (lower.includes('author')) author = author || val;
      else if (lower.includes('artist')) artist = artist || val;
      else if (lower.includes('status')) rawStatus = rawStatus || val;
    });

    const chapters: SChapter[] = [];
    $('div.bxcl li, div.cl li, #chapterlist li').each((_, li) => {
      const a = $(li).find('.eph-num a, a').first();
      const href = resolveUrl(a.attr('href'), base);
      const name = ($(li).find('.chapternum').text() || a.text()).replace(/\s+/g, ' ').trim();
      if (!href || !name) return;
      const dateUpload = $(li).find('.chapterdate').text().trim() || undefined;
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

    const tsPages = extractTsReaderPages(html, $, targetUrl);
    if (tsPages.length > 0) {
      return tsPages;
    }

    const pages: PageItem[] = [];
    $('#readerarea img').each((_, el) => {
      const src = pickImgSrc($(el), base);
      if (!src) return;
      const lower = src.toLowerCase();
      if (lower.includes('discord') || lower.includes('paypal') || lower.includes('banner')) {
        return;
      }
      pages.push({ index: pages.length, imageUrl: src, referer: targetUrl });
    });
    return pages;
  },
};
