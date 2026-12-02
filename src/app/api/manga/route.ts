import { NextRequest, NextResponse } from 'next/server';
import { fetchMangaDetails } from '@/lib/sources/registry';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sourceId = sp.get('sourceId')?.trim() || '';
  const url = sp.get('url')?.trim() || '';

  if (!sourceId || !url) {
    return NextResponse.json({ error: 'Missing sourceId or url parameter' }, { status: 400 });
  }

  try {
    const manga = await fetchMangaDetails(sourceId, url);
    return NextResponse.json({ manga });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load manga details' },
      { status: 502 },
    );
  }
}
