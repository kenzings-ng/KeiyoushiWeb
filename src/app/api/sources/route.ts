import { NextRequest, NextResponse } from 'next/server';
import { assertSafeHttpUrl } from '@/lib/http';
import {
  fetchKeiyoushiCatalogByLang,
  fetchSingleKeiyoushiExtension,
  parseBuildGradleKts,
  toSourceDef,
} from '@/lib/keiyoushi-sync';
import {
  readSources,
  removeCustomSource,
  setSourceEnabled,
  upsertCustomSource,
  upsertCustomSourcesBatch,
} from '@/lib/store';
import type { EngineType, KeiyoushiCatalogEntry, SourceDef } from '@/types/manga';

const VALID_ENGINES = new Set<EngineType>([
  'mangakatana',
  'mangapark',
  'mangadex',
  'madara',
  'mangathemesia',
  'wpcomics',
  'iken',
]);

export async function GET(req: NextRequest) {
  try {
    const sources = await readSources();
    const catalogLang = req.nextUrl.searchParams.get('catalogLang')?.trim();
    if (!catalogLang) {
      return NextResponse.json({ sources });
    }
    const rawLimit = Number(req.nextUrl.searchParams.get('limit') || '150');
    const { entries, totalDirs } = await fetchKeiyoushiCatalogByLang(catalogLang, {
      limit: Number.isFinite(rawLimit) ? rawLimit : 150,
      onlySupported: false,
      includeAdult: false,
    });
    return NextResponse.json({ sources, catalog: entries, totalDirs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load sources' },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? '');

    if (action === 'toggle') {
      const id = String(body.id ?? '').trim();
      const enabled = Boolean(body.enabled);
      if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
      const sources = await setSourceEnabled(id, enabled);
      return NextResponse.json({ sources });
    }

    if (action === 'importUrl') {
      const pathOrUrl = String(body.pathOrUrl ?? '').trim();
      if (!pathOrUrl) {
        return NextResponse.json({ error: 'Missing pathOrUrl' }, { status: 400 });
      }
      const entry = await fetchSingleKeiyoushiExtension(pathOrUrl);
      if (entry.contentWarning === 'ADULT') {
        return NextResponse.json(
          { error: `Skipped ${entry.name}: ADULT sources are disabled by default.`, entry },
          { status: 400 },
        );
      }
      const def = toSourceDef(entry);
      if (!def) {
        return NextResponse.json(
          {
            error: `Extension "${entry.name}" uses theme "${entry.theme}" which is not in the 6 supported web engines yet.`,
            entry,
          },
          { status: 400 },
        );
      }
      await assertSafeHttpUrl(def.baseUrl);
      const sources = await upsertCustomSource(def);
      return NextResponse.json({ sources, imported: def });
    }

    if (action === 'importEntry') {
      const entry = body.entry as KeiyoushiCatalogEntry | undefined;
      if (!entry) return NextResponse.json({ error: 'Missing entry' }, { status: 400 });
      const def = toSourceDef(entry);
      if (!def) {
        return NextResponse.json({ error: 'Unsupported entry theme' }, { status: 400 });
      }
      await assertSafeHttpUrl(def.baseUrl);
      const sources = await upsertCustomSource(def);
      return NextResponse.json({ sources, imported: def });
    }

    if (action === 'importBatch') {
      const rawEntries = Array.isArray(body.entries) ? (body.entries as KeiyoushiCatalogEntry[]) : [];
      const defs: SourceDef[] = [];
      for (const entry of rawEntries.slice(0, 60)) {
        if (entry?.contentWarning === 'ADULT') continue;
        const def = toSourceDef(entry);
        if (!def) continue;
        try {
          await assertSafeHttpUrl(def.baseUrl);
          defs.push(def);
        } catch {
          // skip unsafe URLs
        }
      }
      if (defs.length === 0) {
        return NextResponse.json({ error: 'No valid supported entries in batch' }, { status: 400 });
      }
      const sources = await upsertCustomSourcesBatch(defs);
      return NextResponse.json({ sources, importedCount: defs.length });
    }

    if (action === 'importGradle') {
      const gradleText = String(body.gradleText ?? '');
      const pathHint = String(body.path ?? 'src/custom/extension');
      const entry = parseBuildGradleKts(gradleText, pathHint);
      if (!entry) {
        return NextResponse.json({ error: 'Could not parse build.gradle.kts content' }, { status: 400 });
      }
      const def = toSourceDef(entry);
      if (!def) {
        return NextResponse.json(
          { error: `Parsed "${entry.name}" (${entry.theme}), but only madara/mangathemesia/wpcomics/standalone engines are supported.` },
          { status: 400 },
        );
      }
      await assertSafeHttpUrl(def.baseUrl);
      const sources = await upsertCustomSource(def);
      return NextResponse.json({ sources, imported: def });
    }

    if (action === 'addCustom') {
      const name = String(body.name ?? '').trim();
      const lang = String(body.lang ?? 'en').trim().toLowerCase() || 'en';
      const baseUrl = String(body.baseUrl ?? '').trim().replace(/\/+$/, '');
      const engine = String(body.engine ?? '') as EngineType;

      if (!name || !baseUrl || !VALID_ENGINES.has(engine)) {
        return NextResponse.json({ error: 'Invalid custom source fields' }, { status: 400 });
      }
      await assertSafeHttpUrl(baseUrl);
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
      const customDef: SourceDef = {
        id: String(body.id ?? '').trim() || `custom-${lang}-${slug}-${Date.now().toString(36)}`,
        name,
        lang,
        baseUrl,
        engine,
        theme: engine,
        contentWarning: 'SAFE',
        enabled: true,
      };
      const sources = await upsertCustomSource(customDef);
      return NextResponse.json({ sources, imported: customDef });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update sources' },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id')?.trim();
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    const sources = await removeCustomSource(id);
    return NextResponse.json({ sources });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete source' },
      { status: 500 },
    );
  }
}
