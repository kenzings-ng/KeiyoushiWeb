import { NextRequest, NextResponse } from 'next/server';
import {
  assertSafeHttpUrl,
  buildHeaders,
  fetchWithRetry,
  sniffImageMime,
} from '@/lib/http';

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

export async function GET(req: NextRequest) {
  const targetUrl = req.nextUrl.searchParams.get('url')?.trim() || '';
  const refererParam = req.nextUrl.searchParams.get('referer')?.trim() || '';

  if (!targetUrl) {
    return NextResponse.json({ error: 'Missing url query parameter' }, { status: 400 });
  }

  try {
    await assertSafeHttpUrl(targetUrl);
    if (refererParam) {
      await assertSafeHttpUrl(refererParam);
    }

    const accept = 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8';
    const profiles = [
      buildHeaders(targetUrl, { referer: refererParam || undefined, accept }),
      buildHeaders(targetUrl, { noReferer: true, accept }),
      buildHeaders(targetUrl, { apiClient: true, accept }),
    ];

    let res: Response | null = null;
    for (let i = 0; i < profiles.length; i++) {
      res = await fetchWithRetry(targetUrl, {
        timeoutMs: 25000,
        retries: i === 0 ? 1 : 0,
        skipSsrfCheck: true, // already verified above
        headers: profiles[i],
      });
      if (res.status !== 403) break;
    }
    if (!res) {
      return NextResponse.json({ error: 'Proxy fetch failed' }, { status: 502 });
    }

    // Re-validate final URL after any redirects to prevent open-redirect SSRF
    if (res.url && res.url !== targetUrl) {
      await assertSafeHttpUrl(res.url);
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: `Upstream image returned HTTP ${res.status}` },
        { status: res.status === 404 ? 404 : 502 },
      );
    }

    const contentLength = Number(res.headers.get('content-length') || '0');
    if (contentLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Upstream image exceeds size limit' }, { status: 413 });
    }

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Upstream image exceeds size limit' }, { status: 413 });
    }

    const buf = new Uint8Array(arrayBuf);
    const headText = new TextDecoder().decode(buf.slice(0, 64)).trimStart().toLowerCase();
    if (headText.startsWith('<!doctype') || headText.startsWith('<html')) {
      return NextResponse.json(
        { error: 'Upstream returned HTML page instead of image' },
        { status: 502 },
      );
    }

    const mime = sniffImageMime(buf, res.headers.get('content-type'), res.url || targetUrl);

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Proxy fetch failed';
    const status = msg.startsWith('Blocked') || msg.startsWith('Invalid URL') ? 403 : 502;
    return NextResponse.json({ error: msg }, { status });
  }
}
