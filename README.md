# KeiyoushiWeb

Trình đọc truyện tranh nền web lấy cảm hứng từ [keiyoushi/extensions-source](https://github.com/keiyoushi/extensions-source), xây dựng bằng **Next.js 15 (App Router)**, **TypeScript**, **Cheerio** và **Tailwind CSS**.

> [!NOTE]
> **KeiyoushiWeb không lưu sẵn kho truyện hay database chương truyện.** Mọi danh sách truyện, chi tiết chương và link trang ảnh đều được kéo **trực tiếp (live)** từ website nguồn gốc tại thời điểm bạn truy cập, tương tự cơ chế extension trên Mihon / Tachiyomi.

---

## Cài đặt & Chạy nhanh

```bash
npm install
npm run build
npm run start
```

Hoặc chạy chế độ phát triển (hot-reload):

```bash
npm run dev
```

Mở trình duyệt tại http://localhost:3000 (giao diện đọc/duyệt) và http://localhost:3000/sources (quản lý & đồng bộ nguồn).

---

## Hướng dẫn chi tiết cách dùng Sources

### 1. Duyệt & Tìm kiếm trên Trang chủ (`/`)

Tại [page.tsx](src/app/page.tsx), thanh nguồn phía trên hoạt động theo 2 lớp:

1. **Bộ lọc ngôn ngữ (`Language: ALL | EN | VI ...`)**:
   - Lọc nhanh các nút nguồn hiển thị bên dưới theo mã ngôn ngữ.
   - Đồng thời giới hạn phạm vi các nguồn được gộp khi bạn không chọn nguồn cụ thể.
2. **Chọn nguồn cụ thể hoặc gộp tất cả nguồn**:
   - **Không chọn nguồn nào (mặc định khi mới vào `/`)**: tự động chạy chế độ **gộp tất cả nguồn đang bật** (`aggregated`):
     - Tab **Latest Updates** / **Popular**: gọi song song các nguồn trong bộ lọc ngôn ngữ hiện tại (timeout 8 giây/nguồn để 1 site chậm không làm treo toàn bộ) và trộn xen kẽ tối đa 60 bộ mới/hot nhất, kèm **tên nguồn** ngay dưới mỗi bìa truyện.
     - **Global Search**: nhập từ khóa vào ô tìm kiếm sẽ tìm đồng thời trên toàn bộ nguồn cùng lúc — rất tiện để so sánh nhanh nguồn nào đang có chương mới hơn.
   - **Bấm chọn 1 nguồn bất kỳ** (ví dụ `Hive Scans`, `NetTruyenCO`, `MangaDex`): chuyển URL sang `/?sourceId=<id>` để chỉ duyệt, sắp xếp hoặc tìm kiếm riêng trên nguồn đó.
   - **Bấm lại đúng nguồn đang được tô sáng**: bỏ chọn để quay lại chế độ gộp tất cả nguồn ban đầu.

---

### 2. Danh sách 13 Nguồn mặc định & 7 Engine hỗ trợ

Các nguồn cài sẵn được định nghĩa trong [store.ts](src/lib/store.ts) và ánh xạ qua [registry.ts](src/lib/sources/registry.ts):

| ID (`sourceId`) | Tên hiển thị | Ngôn ngữ | Engine (`src/lib/sources/`) | URL gốc (`baseUrl`) |
| :--- | :--- | :---: | :--- | :--- |
| `mangakatana` | MangaKatana | `en` | `mangakatana` ([mangakatana.ts](src/lib/sources/mangakatana.ts)) | `https://mangakatana.com` |
| `mangapark` | MangaPark Pro | `en` | `mangapark` ([mangapark.ts](src/lib/sources/mangapark.ts)) | `https://mangapark.pro` |
| `mangadex` | MangaDex | `en` | `mangadex` ([mangadex.ts](src/lib/sources/mangadex.ts)) | `https://api.mangadex.org` |
| `hivescans` | Hive Scans | `en` | `iken` ([iken.ts](src/lib/sources/iken.ts)) | `https://hivetoons.org` |
| `vortexscans` | Vortex Scans | `en` | `iken` ([iken.ts](src/lib/sources/iken.ts)) | `https://vortexscans.org` |
| `orionscans` | Orion Scans | `en` | `iken` ([iken.ts](src/lib/sources/iken.ts)) | `https://orion-scans.com` |
| `kingofshojo` | King of Shojo | `en` | `mangathemesia` ([mangathemesia.ts](src/lib/sources/mangathemesia.ts)) | `https://kingofshojo.com` |
| `arenascans` | Arena Scans | `en` | `mangathemesia` ([mangathemesia.ts](src/lib/sources/mangathemesia.ts)) | `https://arenascan.com` |
| `mangatrend` | Manga Trend | `en` | `mangathemesia` ([mangathemesia.ts](src/lib/sources/mangathemesia.ts)) | `https://mangatrend.org` |
| `manhwatop` | ManhwaTop | `en` | `madara` ([madara.ts](src/lib/sources/madara.ts)) | `https://manhwatop.com` |
| `nettruyenco` | NetTruyenCO | `vi` | `wpcomics` ([wpcomics.ts](src/lib/sources/wpcomics.ts)) | `https://nettruyenar.com` |
| `nettruyenviet` | NetTruyenViet | `vi` | `wpcomics` ([wpcomics.ts](src/lib/sources/wpcomics.ts)) | `https://nettruyenviet10.com` |
| `nhattruyen` | NhatTruyen | `vi` | `wpcomics` ([wpcomics.ts](src/lib/sources/wpcomics.ts)) | `https://nhattruyenqq.com` |

---

### 3. Thêm nguồn từ GitHub `keiyoushi/extensions-source` (`/sources`)

Mở trang **Sources & Sync** tại http://localhost:3000/sources ([sources/page.tsx](src/app/sources/page.tsx)):

#### Cách 1: Quét danh mục theo ngôn ngữ (**Fetch GitHub Catalog**)
1. Chọn ngôn ngữ cần quét trong danh sách: `en`, `vi`, `id`, `es`, `fr`, `pt`, `tr`, `ar`, `th`, `zh`, `ja`, `all`.
2. Bấm **Fetch GitHub Catalog** — server ([keiyoushi-sync.ts](src/lib/keiyoushi-sync.ts)) sẽ đọc file `build.gradle.kts` của tối đa `150` extension trong thư mục `src/<lang>/` trên `keiyoushi/extensions-source`.
3. Sử dụng ô **Filter catalog...** để lọc theo tên/domain/theme và giữ tick **Supported only** để chỉ hiện các extension tương thích sẵn.
4. Bấm **+ Import** trên từng thẻ để cài lẻ, hoặc bấm **+ Import ... Supported** để thêm hàng loạt (tối đa 30 nguồn mỗi lượt).

#### Cách 2: Dán trực tiếp đường dẫn / link GitHub (**Import by Path**)
Nhập đường dẫn thư mục extension (ví dụ `src/en/arenascans`, `src/vi/nettruyenco`) hoặc URL GitHub đầy đủ dạng `https://github.com/keiyoushi/extensions-source/tree/main/src/vi/...` rồi bấm **Import by Path**.

> [!IMPORTANT]
> **Vì sao nhiều extension hiện nhãn `Custom .kt` không import được?**
> Trên repo gốc của Keiyoushi có hơn 1.700 extension, nhưng phần lớn viết bộ bóc tách HTML/API bằng Kotlin riêng (`Custom .kt`) chứ không dùng theme chuẩn. **KeiyoushiWeb** chỉ tự động import được những extension sử dụng **4 multisrc theme** (`iken`, `madara`, `mangathemesia`, `wpcomics`) hoặc 3 nguồn riêng (`mangakatana`, `mangapark`, `mangadex`).
> Ngoài ra, các nguồn có `ContentWarning.ADULT` hoặc tên/slug 18+ được tự động bỏ qua khi sync, và hệ thống tự chặn import trùng với các nguồn đã có sẵn.

---

### 4. Tự thêm website bất kỳ (`Add Custom Multisrc Site`)

Khi một trang web bạn thích bị đổi tên miền mới (mirror) hoặc chưa có trong preset, bạn có thể tự thêm ngay ở cuối trang http://localhost:3000/sources:

1. **Source Name**: Tên hiển thị (ví dụ `NetTruyen Moi`).
2. **Lang**: Mã ngôn ngữ ngắn (`vi`, `en`, `zh`, `id`...).
3. **Base URL**: URL gốc không có đường dẫn con ở cuối (ví dụ `https://tenmiencuaban.com`). Server sẽ kiểm tra URL hợp lệ và chặn IP nội bộ/localhost trước khi lưu.
4. **Engine**: Chọn đúng bộ khung website đang chạy:
   - **`Iken`**: Site scanlation thế hệ mới dùng API `https://api.<domain>/api/query`, đường dẫn truyện dạng `/series/<slug>`.
   - **`Madara`**: Site WordPress theme Madara, URL truyện dạng `/manga/<ten-truyen>/`, hỗ trợ load danh sách chương inline hoặc qua `/ajax/chapters/` và `wp-admin/admin-ajax.php`.
   - **`MangaThemesia`**: Site WordPress theme MangaThemesia (`ts_reader.run` hoặc `#readerarea img`), thường dùng `/manga/` hoặc `/series/`.
   - **`WPComics`**: Các site Việt Nam giao diện NetTruyen/NhatTruyen cổ điển, danh sách truyện nằm ở `/tim-truyen?sort=0`.
   - **`MangaKatana` / `MangaPark` / `MangaDex`**: Nếu có domain mirror tương thích cùng cấu trúc API/HTML.

**Lưu trữ & Quản lý:**
- Trạng thái bật/tắt của preset mặc định và danh sách nguồn bạn tự thêm/sync được lưu xuống file cục bộ tại `data/sources.json` (file này đã nằm trong `.gitignore`, không bị đẩy lên GitHub).
- Trên giao diện **Installed Sources**, bạn có thể bấm **Enabled / Disabled** để ẩn/hiện bất kỳ nguồn nào khỏi trang chủ (và khỏi chế độ gộp nguồn), hoặc bấm biểu tượng thùng rác để xóa các nguồn custom đã thêm.

---

### 5. Dùng Source trực tiếp qua HTTP API

Nếu muốn gọi API từ script ngoài hoặc công cụ khác:

- **Lấy danh sách nguồn / Quét GitHub catalog**:
  - `GET /api/sources` — trả về toàn bộ nguồn trong `data/sources.json` + preset.
  - `GET /api/sources?catalogLang=en&limit=150` — quét tối đa `limit` (1–250) manifest từ `keiyoushi/extensions-source`.
  - `POST /api/sources` với JSON `{ "action": "toggle", "id": "manhwatop", "enabled": false }` (hoặc `importUrl`, `importBatch`, `importGradle`, `addCustom`).
  - `DELETE /api/sources?id=<customId>` — xóa nguồn custom.
- **Duyệt / Tìm kiếm truyện**:
  - `GET /api/browse?sourceId=all&lang=all&mode=latest&page=1` (chế độ gộp nguồn).
  - `GET /api/browse?sourceId=hivescans&mode=search&q=martial&page=1` (1 nguồn cụ thể).
- **Lấy chi tiết truyện & Danh sách chương**:
  - `GET /api/manga?sourceId=<id>&url=<encodedUrlOrSlug>`
- **Lấy danh sách ảnh trang đọc**:
  - `GET /api/pages?sourceId=<id>&url=<encodedChapterUrlOrId>`
- **Image Proxy (chống hotlink + kiểm tra SSRF)**:
  - `GET /api/proxy?url=<encodedImageUrl>&referer=<encodedReferer>`

---

### 6. Dành cho Developer: Cách thêm Engine / Adapter mới

Để hỗ trợ thêm một theme multisrc hoặc trang nguồn riêng từ `keiyoushi/extensions-source`:

1. Thêm tên engine vào `EngineType` trong [manga.ts](src/types/manga.ts) và `VALID_ENGINES` trong [route.ts](src/app/api/sources/route.ts).
2. Tạo file adapter mới tại `src/lib/sources/<engine>.ts` cài đặt interface `SourceAdapter` ([base.ts](src/lib/sources/base.ts)): `browse`, `getMangaDetails`, `getPageList`.
3. Đăng ký adapter vào `ADAPTER_MAP` trong [registry.ts](src/lib/sources/registry.ts).
4. Nếu là multisrc theme trên Keiyoushi, thêm ánh xạ theme vào `SUPPORTED_THEMES` trong [keiyoushi-sync.ts](src/lib/keiyoushi-sync.ts) để tự động nhận diện khi sync từ GitHub; có thể thêm preset mặc định vào `BUILTIN_SOURCES` trong [store.ts](src/lib/store.ts).

---

## Xử lý sự cố thường gặp

- **Trang chủ báo `HTTP 403` / Cloudflare**: Website nguồn đã bật lớp bảo vệ chống bot (Turnstile/Cloudflare Challenge). Hãy tắt nguồn đó ở `/sources` hoặc chuyển sang nguồn khác cùng bộ truyện.
- **Ảnh bìa hoặc trang đọc bị lỗi `403` / `502`**: Kiểm tra lại `Base URL` của nguồn custom (phải khớp đúng domain đang hoạt động để [proxy](src/app/api/proxy/route.ts) gửi đúng header `Referer`), hoặc bấm nút **Retry image** trong trình đọc [read/page.tsx](src/app/read/page.tsx).
- **Nguồn `MangaDex` bị timeout / không kết nối được**: Một số nhà mạng chặn kết nối thẳng tới `api.mangadex.org` — cần bật VPN hoặc đổi DNS sang cấu hình cho phép truy cập MangaDex.
- **Nguồn Việt Nam (`WPComics`) mất ảnh hoặc không ra truyện**: Các site này thường xuyên đổi đuôi domain; hãy kiểm tra lại domain sống mới nhất trên trang gốc hoặc qua `Fetch GitHub Catalog` rồi cập nhật bằng **Add Custom Multisrc Site**.
