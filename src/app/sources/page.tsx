'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { EngineType, KeiyoushiCatalogEntry, SourceDef } from '@/types/manga';

const CATALOG_LANGS = [
  { code: 'en', label: 'English (en)' },
  { code: 'vi', label: 'Vietnamese (vi)' },
  { code: 'id', label: 'Indonesian (id)' },
  { code: 'es', label: 'Spanish (es)' },
  { code: 'fr', label: 'French (fr)' },
  { code: 'pt', label: 'Portuguese (pt)' },
  { code: 'tr', label: 'Turkish (tr)' },
  { code: 'ar', label: 'Arabic (ar)' },
  { code: 'th', label: 'Thai (th)' },
  { code: 'zh', label: 'Chinese (zh)' },
  { code: 'ja', label: 'Japanese (ja)' },
  { code: 'all', label: 'Multilingual (all)' },
];

export default function SourcesPage() {
  const [sources, setSources] = useState<SourceDef[]>([]);
  const [loadingSources, setLoadingSources] = useState(true);

  // GitHub catalog syncer
  const [catalogLang, setCatalogLang] = useState('en');
  const [catalog, setCatalog] = useState<KeiyoushiCatalogEntry[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [onlySupported, setOnlySupported] = useState(true);
  const [importingBatch, setImportingBatch] = useState(false);

  // Direct Keiyoushi URL / path import
  const [pathInput, setPathInput] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);

  // Custom multisrc form
  const [customName, setCustomName] = useState('');
  const [customLang, setCustomLang] = useState('en');
  const [customBaseUrl, setCustomBaseUrl] = useState('');
  const [customEngine, setCustomEngine] = useState<EngineType>('madara');
  const [addingCustom, setAddingCustom] = useState(false);

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadSources = useCallback(async () => {
    setLoadingSources(true);
    try {
      const res = await fetch('/api/sources');
      const json = (await res.json()) as { sources?: SourceDef[] };
      setSources(json.sources ?? []);
    } finally {
      setLoadingSources(false);
    }
  }, []);

  useEffect(() => {
    loadSources();
  }, [loadSources]);

  const handleSyncCatalog = async () => {
    setLoadingCatalog(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/sources?catalogLang=${encodeURIComponent(catalogLang)}`);
      const json = (await res.json()) as {
        catalog?: KeiyoushiCatalogEntry[];
        totalDirs?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setCatalog(json.catalog ?? []);
      setCatalogTotal(json.totalDirs ?? 0);
    } catch (err) {
      setNotice({
        type: 'err',
        msg: err instanceof Error ? err.message : 'GitHub sync failed',
      });
    } finally {
      setLoadingCatalog(false);
    }
  };

  const handleToggle = async (src: SourceDef) => {
    const res = await fetch('/api/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle', id: src.id, enabled: !src.enabled }),
    });
    const json = (await res.json()) as { sources?: SourceDef[] };
    if (json.sources) setSources(json.sources);
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/sources?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const json = (await res.json()) as { sources?: SourceDef[] };
    if (json.sources) setSources(json.sources);
  };

  const handleImportEntry = async (entry: KeiyoushiCatalogEntry) => {
    setNotice(null);
    const res = await fetch('/api/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'importEntry', entry }),
    });
    const json = (await res.json()) as { sources?: SourceDef[]; imported?: SourceDef; error?: string };
    if (!res.ok) {
      setNotice({ type: 'err', msg: json.error || 'Import failed' });
      return;
    }
    if (json.sources) setSources(json.sources);
    setNotice({ type: 'ok', msg: `Imported "${entry.name}" (${entry.engine})` });
  };

  const handleImportPath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathInput.trim()) return;
    setImportingUrl(true);
    setNotice(null);
    try {
      const res = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'importUrl', pathOrUrl: pathInput.trim() }),
      });
      const json = (await res.json()) as { sources?: SourceDef[]; imported?: SourceDef; error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (json.sources) setSources(json.sources);
      setPathInput('');
      setNotice({ type: 'ok', msg: `Imported "${json.imported?.name}" from GitHub!` });
    } catch (err) {
      setNotice({ type: 'err', msg: err instanceof Error ? err.message : 'Import failed' });
    } finally {
      setImportingUrl(false);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingCustom(true);
    setNotice(null);
    try {
      const res = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'addCustom',
          name: customName,
          lang: customLang,
          baseUrl: customBaseUrl,
          engine: customEngine,
        }),
      });
      const json = (await res.json()) as { sources?: SourceDef[]; imported?: SourceDef; error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (json.sources) setSources(json.sources);
      setCustomName('');
      setCustomBaseUrl('');
      setNotice({ type: 'ok', msg: `Added custom source "${json.imported?.name}"` });
    } catch (err) {
      setNotice({ type: 'err', msg: err instanceof Error ? err.message : 'Add failed' });
    } finally {
      setAddingCustom(false);
    }
  };

  const isEntryInstalled = useCallback(
    (entry: KeiyoushiCatalogEntry) => {
      const cleanBase = entry.baseUrl.replace(/\/+$/, '').toLowerCase();
      return sources.some(
        (s) =>
          s.id === entry.id ||
          (Boolean(s.keiyoushiPath) && s.keiyoushiPath === entry.keiyoushiPath) ||
          s.baseUrl.replace(/\/+$/, '').toLowerCase() === cleanBase,
      );
    },
    [sources],
  );
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalog.filter((entry) => {
      if (onlySupported && !entry.supported) return false;
      if (q && !entry.name.toLowerCase().includes(q) && !entry.baseUrl.toLowerCase().includes(q) && !entry.theme.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [catalog, catalogSearch, onlySupported]);

  const unimportedSupported = useMemo(
    () => filteredCatalog.filter((e) => e.supported && !isEntryInstalled(e)),
    [filteredCatalog, isEntryInstalled],
  );

  const handleImportBatch = async () => {
    if (unimportedSupported.length === 0) return;
    setImportingBatch(true);
    setNotice(null);
    try {
      const res = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'importBatch', entries: unimportedSupported.slice(0, 30) }),
      });
      const json = (await res.json()) as { sources?: SourceDef[]; importedCount?: number; error?: string };
      if (!res.ok) throw new Error(json.error || 'Batch import failed');
      if (json.sources) setSources(json.sources);
      setNotice({ type: 'ok', msg: `Imported ${json.importedCount ?? 0} Keiyoushi sources!` });
    } catch (err) {
      setNotice({ type: 'err', msg: err instanceof Error ? err.message : 'Batch import failed' });
    } finally {
      setImportingBatch(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Keiyoushi Extension Sources &amp; GitHub Sync
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Parse <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-indigo-300">build.gradle.kts</code> manifests
          from <span className="font-mono text-zinc-300">keiyoushi/extensions-source</span> and run compatible
          multisrc themes (<strong>Iken</strong>, <strong>Madara</strong>, <strong>MangaThemesia</strong>,{' '}
          <strong>WPComics</strong>, <strong>MangaKatana</strong>, <strong>MangaPark</strong>, <strong>MangaDex</strong>) directly on the web.
        </p>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'ok'
              ? 'border-emerald-800/60 bg-emerald-950/30 text-emerald-200'
              : 'border-red-900/60 bg-red-950/30 text-red-200'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          )}
          <span>{notice.msg}</span>
        </div>
      )}

      {/* Installed Sources */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-100">Installed Sources ({sources.length})</h2>
        </div>

        {loadingSources ? (
          <p className="text-sm text-zinc-400">Loading installed sources...</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sources.map((src) => (
              <div
                key={src.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-zinc-100">{src.name}</span>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                      {src.lang}
                    </span>
                    <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                      {src.engine}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-zinc-500">{src.baseUrl}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/?sourceId=${encodeURIComponent(src.id)}`}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    Browse
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleToggle(src)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      src.enabled
                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {src.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  {!src.isBuiltin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(src.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 text-zinc-500 hover:border-red-800 hover:text-red-400"
                      title="Delete custom source"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sync from Keiyoushi GitHub */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-indigo-400" />
            <h2 className="text-lg font-semibold text-zinc-100">
              Sync from keiyoushi/extensions-source
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={catalogLang}
              onChange={(e) => setCatalogLang(e.target.value)}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none focus:border-indigo-500"
            >
              {CATALOG_LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loadingCatalog}
              onClick={handleSyncCatalog}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {loadingCatalog ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Fetch GitHub Catalog
            </button>
          </div>
        </div>

        {/* Direct GitHub path importer */}
        <form onSubmit={handleImportPath} className="mb-5 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            placeholder="Paste Keiyoushi path or URL (e.g. src/vi/doctruyen3q or https://github.com/keiyoushi/extensions-source/tree/main/src/vi/nettruyenviet)"
            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={importingUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Import by Path
          </button>
        </form>

        {catalog.length > 0 && (
          <div>
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-zinc-400">
                Scanned {catalog.length} non-ADULT manifests (out of {catalogTotal} extensions in{' '}
                <code className="text-zinc-300">src/{catalogLang}</code>) · showing {filteredCatalog.length}.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Filter catalog..."
                    className="w-40 rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pr-2.5 pl-8 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
                  />
                </div>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={onlySupported}
                    onChange={(e) => setOnlySupported(e.target.checked)}
                    className="accent-indigo-500"
                  />
                  Supported only
                </label>

                {unimportedSupported.length > 0 && (
                  <button
                    type="button"
                    disabled={importingBatch}
                    onClick={handleImportBatch}
                    className="rounded-lg bg-emerald-600/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-600/30 disabled:opacity-50"
                  >
                    {importingBatch
                      ? 'Importing...'
                      : `+ Import ${Math.min(unimportedSupported.length, 30)} Supported`}
                  </button>
                )}
              </div>
            </div>

            <div className="grid max-h-[460px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCatalog.map((entry) => {
                const isInstalled = isEntryInstalled(entry);
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-zinc-100">
                          {entry.name}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            entry.supported
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          {entry.theme}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">
                        {entry.baseUrl}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <a
                        href={`https://github.com/keiyoushi/extensions-source/tree/main/${entry.keiyoushiPath}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300"
                      >
                        GitHub <ExternalLink className="h-3 w-3" />
                      </a>

                      {isInstalled ? (
                        <span className="text-[11px] font-medium text-emerald-400">Installed</span>
                      ) : entry.supported ? (
                        <button
                          type="button"
                          onClick={() => handleImportEntry(entry)}
                          className="rounded-lg bg-indigo-600/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 ring-1 ring-indigo-500/40 hover:bg-indigo-600/30"
                        >
                          + Import
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-600">Custom .kt</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Add Custom Multisrc Site */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
        <div className="mb-4 flex items-center gap-2">
          <Globe className="h-5 w-5 text-indigo-400" />
          <h2 className="text-lg font-semibold text-zinc-100">
            Add Custom Multisrc Site
          </h2>
        </div>

        <form onSubmit={handleAddCustom} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            required
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Source Name (e.g. TruyenQQ)"
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            required
            value={customLang}
            onChange={(e) => setCustomLang(e.target.value)}
            placeholder="Lang (vi / en)"
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
          />
          <input
            type="url"
            required
            value={customBaseUrl}
            onChange={(e) => setCustomBaseUrl(e.target.value)}
            placeholder="https://example.com"
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500 lg:col-span-2"
          />
          <div className="flex gap-2">
            <select
              value={customEngine}
              onChange={(e) => setCustomEngine(e.target.value as EngineType)}
              className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200 outline-none focus:border-indigo-500"
            >
              <option value="iken">Iken</option>
              <option value="madara">Madara</option>
              <option value="mangathemesia">MangaThemesia</option>
              <option value="wpcomics">WPComics</option>
              <option value="mangakatana">MangaKatana</option>
              <option value="mangapark">MangaPark</option>
              <option value="mangadex">MangaDex</option>
            </select>
            <button
              type="submit"
              disabled={addingCustom}
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
