# KeiyoushiWeb

Web manga reader powered by extension architectures inspired by [keiyoushi/extensions-source](https://github.com/keiyoushi/extensions-source), built with Next.js 15 (App Router), TypeScript, Cheerio, and Tailwind CSS.

## Features

- **Multi-Source Engine Architecture (`src/lib/sources/`)**:
  - **Iken** (`iken.ts`) — JSON API multisrc (`lib-multisrc/iken`: Hive Scans, Vortex Scans, Orion Scans)
  - **MangaKatana** (`mangakatana.ts`) — browse/search/details/chapter arrays (`thzq` / `ytaw`)
  - **MangaPark Pro** (`mangapark.ts`) — JSON catalog + MangaKatana/MangaDex mirrors
  - **MangaDex** (`mangadex.ts`) — Official `api.mangadex.org` v5 client with real-time `/chapter?order[readableAt]=desc` English Latest Updates feed
  - **Madara** (`madara.ts`) — WordPress Madara multisrc theme + `/ajax/chapters/` & `admin-ajax.php` fallback
  - **MangaThemesia** (`mangathemesia.ts`) — MangaThemesia theme + `ts_reader.run` / DOM extractor
  - **WPComics** (`wpcomics.ts`) — WPComics multisrc theme (NetTruyenCO, NetTruyenViet, NhatTruyen)
- **Aggregated Browse & Global Search (`/`, `src/app/page.tsx`)**:
  - When no individual source is selected, automatically aggregates Latest Updates, Popular, and Search across all enabled sources (filterable by language `ALL` / `EN` / `VI`).
  - Click any source pill to filter to that single source; click it again to deselect back to aggregated mode.
- **Live Keiyoushi GitHub Syncer (`src/lib/keiyoushi-sync.ts`, `/sources`)**:
  - Fetches & parses `build.gradle.kts` manifests directly from `keiyoushi/extensions-source` on GitHub across 12 languages (`en`, `vi`, `id`, `es`, `fr`, `pt`, `tr`, `ar`, `th`, `zh`, `ja`, `all`) or direct GitHub folder path, skipping `ADULT` / NSFW entries by default and preventing duplicate imports against installed presets.
- **SSRF-Safe Image Proxy (`src/app/api/proxy/route.ts`)**:
  - Handles anti-hotlink `Referer` headers and MangaDex client `User-Agent` profiles cleanly.
  - Blocks non-HTTP protocols, `localhost`, internal hostnames, private/loopback IP ranges (via both DNS lookup and post-redirect validation), and sniffs image magic bytes (`JPEG`, `PNG`, `WebP`, `GIF`, `AVIF`).
- **Dark Web Reader (`src/app/read/page.tsx`)**:
  - **Webtoon (Vertical)** and **Single Page** modes, configurable reader width, chapter switcher dropdown, Prev/Next chapter navigation, keyboard shortcuts (`H` HUD toggle, Left/Right arrows in Single Page mode), bookmarks & reading history in `localStorage`.

## Getting Started

```bash
npm install
npm run build
npm run start
```

Or run in development mode:

```bash
npm run dev
```

Open http://localhost:3000 in your browser.
