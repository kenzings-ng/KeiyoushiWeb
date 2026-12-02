import dns from 'node:dns/promises';
import net from 'node:net';

export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const API_USER_AGENT = 'KeiyoushiWeb/1.0';

function isMangaDexHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'mangadex.org' || host.endsWith('.mangadex.org') || host.endsWith('.mangadex.network');
  } catch {
    return false;
  }
}

export function resolveUrl(href: string | undefined | null, baseUrl: string): string {
  const raw = (href ?? '').trim();
  if (!raw || raw.startsWith('data:') || raw.startsWith('javascript:') || raw === '#') {
    return '';
  }
  if (raw.startsWith('//')) {
    const baseProto = baseUrl.startsWith('http://') ? 'http:' : 'https:';
    return `${baseProto}${raw}`;
  }
  try {
    return new URL(raw, baseUrl).toString();
  } catch {
    return '';
  }
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast/reserved
  return false;
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (net.isIPv4(ip)) {
    return isBlockedIpv4(ip);
  }
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true;
    const v4Mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (v4Mapped) return isBlockedIpv4(v4Mapped[1]);
    return false;
  }
  return true;
}

export async function assertSafeHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Blocked non-HTTP protocol: ${parsed.protocol}`);
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error(`Blocked internal hostname: ${host}`);
  }
  const cleanHost = host.replace(/^\[|\]$/g, '');
  if (net.isIP(cleanHost)) {
    if (isBlockedIpAddress(cleanHost)) {
      throw new Error(`Blocked private/loopback IP: ${cleanHost}`);
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(cleanHost, { all: true, verbatim: true });
    if (!records.length) {
      throw new Error(`Hostname did not resolve: ${cleanHost}`);
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        throw new Error(`Blocked hostname resolving to private IP (${rec.address}): ${cleanHost}`);
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Blocked')) {
      throw err;
    }
    // Preserve clear upstream lookup failures rather than letting raw DNS codes pass unvalidated
    throw new Error(`DNS resolution failed for ${cleanHost}: ${err instanceof Error ? err.message : String(err)}`);
  }

  return parsed;
}

export function buildHeaders(
  url: string,
  opts?: { referer?: string; accept?: string; apiClient?: boolean; noReferer?: boolean; extra?: Record<string, string> },
): Record<string, string> {
  const useApiClient = opts?.apiClient ?? isMangaDexHost(url);
  if (useApiClient) {
    return {
      'User-Agent': API_USER_AGENT,
      Accept: opts?.accept ?? 'application/json,image/*,*/*;q=0.8',
      ...(opts?.extra ?? {}),
    };
  }

  let origin = '';
  try {
    origin = new URL(url).origin + '/';
  } catch {
    origin = '';
  }
  const headers: Record<string, string> = {
    'User-Agent': DEFAULT_USER_AGENT,
    Accept:
      opts?.accept ??
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9,vi;q=0.8',
    ...(opts?.extra ?? {}),
  };
  if (!opts?.noReferer) {
    headers.Referer = opts?.referer || origin;
  }
  return headers;
}

export async function fetchWithRetry(
  url: string,
  init?: RequestInit & { timeoutMs?: number; retries?: number; skipSsrfCheck?: boolean },
): Promise<Response> {
  if (!init?.skipSsrfCheck) {
    await assertSafeHttpUrl(url);
  }
  const retries = init?.retries ?? 1;
  const timeoutMs = init?.timeoutMs ?? 20000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: init?.headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export async function fetchHtml(
  url: string,
  opts?: { referer?: string; method?: string; body?: string; extraHeaders?: Record<string, string>; timeoutMs?: number },
): Promise<{ status: number; finalUrl: string; html: string }> {
  const res = await fetchWithRetry(url, {
    method: opts?.method ?? 'GET',
    body: opts?.body,
    timeoutMs: opts?.timeoutMs ?? 20000,
    headers: buildHeaders(url, {
      referer: opts?.referer,
      extra: opts?.extraHeaders,
    }),
  });
  const html = await res.text();
  return { status: res.status, finalUrl: res.url || url, html };
}

export async function fetchJson<T = unknown>(
  url: string,
  opts?: { referer?: string; extraHeaders?: Record<string, string>; timeoutMs?: number },
): Promise<T> {
  const res = await fetchWithRetry(url, {
    timeoutMs: opts?.timeoutMs ?? 20000,
    headers: buildHeaders(url, {
      referer: opts?.referer,
      accept: 'application/json,text/plain,*/*',
      extra: opts?.extraHeaders,
    }),
  });
  if (!res.ok) {
    const snippet = (await res.text().catch(() => '')).slice(0, 200);
    throw new Error(`HTTP ${res.status} from ${url}: ${snippet}`);
  }
  return (await res.json()) as T;
}

export function sniffImageMime(buf: Uint8Array, contentTypeHint?: string | null, url?: string): string {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (buf.length >= 4 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return 'image/gif';
  }
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (buf.length >= 12 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    const brand = String.fromCharCode(buf[8], buf[9], buf[10], buf[11]);
    if (brand === 'avif' || brand === 'avis') {
      return 'image/avif';
    }
  }

  const hint = (contentTypeHint ?? '').split(';')[0].trim().toLowerCase();
  if (hint.startsWith('image/')) {
    return hint;
  }

  const cleanPath = (url ?? '').split('?')[0].toLowerCase();
  if (cleanPath.endsWith('.png')) return 'image/png';
  if (cleanPath.endsWith('.webp')) return 'image/webp';
  if (cleanPath.endsWith('.gif')) return 'image/gif';
  if (cleanPath.endsWith('.avif')) return 'image/avif';
  return 'image/jpeg';
}
