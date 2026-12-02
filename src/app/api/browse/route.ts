import { NextRequest, NextResponse } from 'next/server';
import { browseAllSources, browseSource } from '@/lib/sources/registry';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sourceId = sp.get('sourceId')?.trim() || 'all';
  const lang = sp.get('lang')?.trim() || 'all';
  const rawMode = sp.get('mode')?.trim() || 'latest';
  const mode: 'popular' | 'latest' | 'search' =
    rawMode === 'popular' || rawMode === 'search' ? rawMode : 'latest';
  const query = sp.get('q')?.trim() || '';
  const page = Math.max(Number(sp.get('page') || '1') || 1, 1);

  try {
    const result =
      sourceId === 'all'
        ? await browseAllSources({ lang, mode, query, page })
        : await browseSource(sourceId, { mode, query, page });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to browse source' },
      { status: 502 },
    );
  }
}
