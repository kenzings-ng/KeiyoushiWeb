import { NextRequest, NextResponse } from 'next/server';
import { fetchChapterPages } from '@/lib/sources/registry';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sourceId = sp.get('sourceId')?.trim() || '';
  const url = sp.get('url')?.trim() || '';

  if (!sourceId || !url) {
    return NextResponse.json({ error: 'Missing sourceId or url parameter' }, { status: 400 });
  }

  try {
    const pages = await fetchChapterPages(sourceId, url);
    return NextResponse.json({ pages });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load chapter pages' },
      { status: 502 },
    );
  }
}
