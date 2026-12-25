# Thiết lập hệ thống bên thứ ba

Tài liệu này hướng dẫn dựng lại các dịch vụ bên thứ ba mà Vi Vu phụ thuộc. Mọi secret chỉ lưu trong Dashboard, môi trường CI hoặc file `.local` bị Git bỏ qua; không commit secret và không dùng biến `VITE_*` cho giá trị phải giữ kín.

## Mục lục

- [Kiến trúc nên dùng](#kiến-trúc-nên-dùng)
- [1. Chọn cách tạo project Supabase](#1-chọn-cách-tạo-project-supabase)
  - [Nhánh A — Tạo project mới, khuyến nghị cho Vi Vu](#nhánh-a-tạo-project-mới-khuyến-nghị-cho-vi-vu)
  - [Nhánh B — Supabase Branch](#nhánh-b-supabase-branch-dùng-cho-preview-hoặc-staging-ngắn-hạn)
  - [Nhánh C — Restore/clone toàn project](#nhánh-c-restoreclone-toàn-project-chỉ-khi-thật-sự-cần-bản-sao)
- [2. Cấu hình Supabase project](#2-cấu-hình-supabase-project)
  - [Biến môi trường và secret](#biến-môi-trường-và-secret)
  - [Wizard thiết lập](#wizard-thiết-lập)
  - [Copy dữ liệu production sang dev](#copy-dữ-liệu-production-sang-dev)
  - [Kiểm tra Vi vu online sau migration](#kiểm-tra-vi-vu-online-sau-migration)
  - [Trò chuyện chung](#trò-chuyện-chung)
  - [Trợ lý @Sen và hướng dẫn viên](#trợ-lý-sen-và-hướng-dẫn-viên)
- [3. Google OAuth](#3-google-oauth)
- [4. Facebook Login](#4-facebook-login)
- [5. GitHub Pages và CI](#5-github-pages-và-ci)
- [6. Checklist trước khi bật production](#6-checklist-trước-khi-bật-production)
- [Sự cố thường gặp](#sự-cố-thường-gặp)
- [Nguồn Supabase nên kiểm tra khi cấu hình thay đổi](#nguồn-supabase-nên-kiểm-tra-khi-cấu-hình-thay-đổi)

## Kiến trúc nên dùng

Production và development dùng hai Supabase project độc lập:

| Môi trường | Supabase project | Schema Data API | File cấu hình |
|---|---|---|---|
| Development | `vivu-dev` | `vivu` | `.env.dev` |
| Production | `vivu-prod` | `vivu` | `.env.prod` |

Cả hai project dùng cùng tên schema `vivu` để migration và lệnh vận hành giống nhau. Việc cách ly môi trường nằm ở project Supabase riêng, không nằm ở tên schema.

Không expose `public`, chỉ expose `vivu` trên cả hai project.

## 1. Chọn cách tạo project Supabase

### Nhánh A — Tạo project mới, khuyến nghị cho Vi Vu

Dùng khi tạo cặp dev/prod chuẩn, đặc biệt khi production đã có dữ liệu thật và dev không cần tài khoản production.

1. Tạo project development và production trong Supabase Dashboard.
2. Chọn cùng phiên bản PostgreSQL/region phù hợp, rồi đặt mật khẩu database riêng cho từng project.
3. Cấu hình từng project độc lập theo phần [Supabase project](#2-cấu-hình-supabase-project).
4. Sao chép `.env.dev.example` thành `.env.dev` và `.env.prod.example` thành `.env.prod`.
5. Điền đúng Project URL và Publishable Key tương ứng; giữ `VITE_SUPABASE_SCHEMA=vivu`. Có thể chỉnh `VITE_ONLINE_ROSTER_LIMIT` để giới hạn số người hiển thị trong popup vi vu (mặc định `10`).
6. Áp migration:

   ```powershell
   npm ci
   npm run db:login
   npm run db:push:dev -- --dry-run
   npm run db:push:dev
   npm run db:push:prod -- --dry-run
   npm run db:push:prod
   ```

7. Nếu cần dữ liệu nghiệp vụ để test, ưu tiên dữ liệu seed giả. Có thể dùng `npm run db:copy:prod-to-dev` theo [hướng dẫn copy dữ liệu](#copy-dữ-liệu-production-sang-dev), nhưng không copy password/token/session OAuth từ production.
8. Xác nhận dev và production đăng nhập được với người dùng riêng, không dùng chung `auth.users`.

**Hoàn tất khi:** schema đúng được expose; migration history khớp; login dev không xuất hiện trong production và ngược lại; frontend đọc/ghi đúng schema; Advisors không còn lỗi nghiêm trọng.

### Nhánh B — Supabase Branch, dùng cho preview hoặc staging ngắn hạn

Supabase Branch là bản clone cô lập có instance/API credentials riêng và tự lấy cấu hình/schema từ base project. Theo thiết lập mặc định, branch không có dữ liệu production; OAuth secret và SMTP password được thay bằng placeholder.

1. Bật Branching hoặc mở Branches trong Supabase Dashboard.
### Trợ lý @Sen và hướng dẫn viên

Trợ lý @Sen là bot trong chat chung, trả lời câu hỏi bằng Gemini dựa trên kho tư liệu đã duyệt, ghi chú của ban quản trị và tra cứu Google. Hướng dẫn viên tại khu nhà trưng bày cung cấp hai mục **Nghe kể** và **Giải đố**.
2. Tạo persistent branch nếu cần môi trường dev lâu dài; tạo preview branch cho PR/test ngắn hạn.
3. Chỉ bật **Include data** khi đã đánh giá dữ liệu production được sao chép và bảo vệ đúng.
4. Cấu hình lại:
   - OAuth Client ID/Secret
   - SMTP secret
   - Redirect URLs
   - API credentials trong CI/frontend
5. Áp migration và Edge Functions qua Git flow hoặc migration history của base project.
6. Chạy smoke test rồi merge hoặc xóa branch.

Không dùng một branch nối liền với production làm thay thế lâu dài cho project dev độc lập. Merge branch có thể đưa thay đổi cấu hình/schema về production; thao tác này phải được review và xác nhận.

### Nhánh C — Restore/clone toàn project, chỉ khi thật sự cần bản sao

Supabase có tính năng **Restore to a New Project** cho paid plan có physical backup. Luồng này:

- copy database schema, data, roles, `auth.users` và khóa mã hóa;
- tạo project mới hoàn toàn độc lập;
- không copy đầy đủ Storage objects, Edge Functions, OAuth/Auth settings, API keys, Realtime/Database settings hay integrations;
- có thể khởi động lại cron/webhook/wrapper có tác dụng bên ngoài ngay sau restore.

Các bước:

1. Kiểm tra gói Supabase, physical backup và chi phí project mới.
2. Dừng hoặc kiểm kê `pg_cron`, webhook và integration có thể tác động ra ngoài.
3. Vào Database Backups → **Restore to a New Project**, chọn backup/PITR và hoàn tất restore.
4. Cấu hình lại toàn bộ mục chưa được copy trong project mới.
5. Đổi API key/URL trong môi trường mới; tuyệt đối không giữ production key nếu đây là dev.
6. Chạy Advisors, kiểm tra RLS/GRANT, Realtime, OAuth, Storage và các job có side effect.

Nếu chưa dùng paid plan có physical backup, dùng nhánh A. Restore SQL thủ công chỉ dành cho di chuyển DB chuyên biệt; không nên dùng cho việc tách dev/prod thông thường.

## 2. Cấu hình Supabase project

Thực hiện riêng cho từng project:

1. **Data API → Exposed schemas**
   - dev: chỉ `vivu`
   - production: chỉ `vivu`
   - không expose `public` hoặc `private`
2. **Authentication → URL Configuration**
   - production Site URL: `https://hinorashi.github.io/vivu/`
   - production Redirect URLs chỉ gồm URL HTTPS thật:
     - `https://hinorashi.github.io/vivu/`
     - `https://hinorashi.github.io/vivu/admin.html`
     - `https://hinorashi.github.io/vivu/data-deletion.html`
     - `https://hinorashi.github.io/vivu/admin/graph.html`
   - dev mới thêm:
     - `http://localhost:5173`
     - `http://127.0.0.1:5173`
     - các route admin cần thiết
   - không thêm `localhost`, `127.0.0.1`, IP LAN hoặc wildcard vào production; ưu tiên URL đầy đủ thay vì `**`
3. **Authentication → Password**
   - bật **Leaked password protection**
   - mật khẩu tối thiểu 8 ký tự
   - bật refresh token rotation
4. **Authentication → Providers**
   - chỉ bật Google/Facebook đã cấu hình đầy đủ;
   - lưu Client Secret/App Secret ở đây, không lưu trong repo.
5. **Authentication → Rate Limits**
   - giữ giới hạn phù hợp và kiểm tra lại khi đổi gói/tải.
6. **Database → Advisors**
   - xử lý finding `ERROR` trước deploy;
   - review thủ công mọi `SECURITY DEFINER`, RLS và GRANT.
7. **Database → Publications**
   - chỉ bật Realtime cho bảng thật sự cần; migration chat tự thêm `vivu.global_chat_messages` vào `supabase_realtime`;
   - không thêm `global_chat_sessions` hoặc `global_chat_settings`.
8. **Realtime → Settings**
   - bật public channels vì lobby Vi Vu dùng `Presence` và `Broadcast` cho cả khách chưa nhập vai và khách chưa đăng nhập;
   - lobby dùng Broadcast/Presence; chat dùng Postgres Changes có RLS, không thêm `tour_sessions` vào publication: bảng này chỉ nhận dữ liệu khi người dùng rời phiên;
   - nếu chính sách project chỉ cho private channels, phải thiết kế Realtime Authorization riêng trước khi bật chức năng nhiều người.
9. Cấp quyền admin:

   ```powershell
   $env:SUPABASE_SECRET_KEY = "<SUPABASE_SECRET_KEY>"
   npm run admin:grant:dev -- --email "user@example.com"
   npm run admin:grant:prod -- --email "user@example.com"
   ```

Secret chỉ tồn tại trong terminal hiện tại. `admin:grant:*` yêu cầu đúng profile/schema và không nên dùng production secret cho tác vụ dev.
Migration môi trường phải cấp `USAGE` trên `vivu` và quyền quản lý tối thiểu trên bảng `admins` cho `service_role`. Nếu lệnh trả `42501 permission denied for schema`, áp migration mới nhất đúng profile trước khi chạy lại.

### Biến môi trường và secret

| Biến | Vị trí | Phạm vi | Ghi chú |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `.env.dev` / `.env.prod` | Công khai | Project URL đúng môi trường |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env.dev` / `.env.prod` | Công khai | Publishable key đúng project; an toàn chỉ khi GRANT/RLS đúng |
| `VITE_SUPABASE_PROFILE` | `.env.dev` / `.env.prod` | Công khai | Phải là `dev` trong mode dev và `prod` trong mode prod |
| `VITE_SUPABASE_SCHEMA` | `.env.dev` / `.env.prod` | Công khai | Luôn là `vivu` |
| `VITE_AUTH_GOOGLE_ENABLED` | env/GitHub Variables | Công khai | Bật/tắt nút frontend; không thay việc bật provider trong Supabase |
| `VITE_AUTH_FACEBOOK_ENABLED` | env/GitHub Variables | Công khai | Bật chỉ sau khi provider/callback đã smoke test |
| `VITE_ONLINE_ROSTER_LIMIT` | env | Công khai | Số người hiện trong popup roster; mặc định `10` |
| `VITE_OVERVIEW_AUTO_ROTATE_IDLE_SECONDS` | env | Công khai | Thời gian chờ tự xoay Toàn cảnh; mặc định `10` |
| `VITE_FEEDBACK_PIN_BOUNCE_SECONDS` | env | Công khai | Hiệu ứng pin góp ý; mặc định `2`, `0` để tắt |
| `CHAT_HISTORY_MINUTES` | `.env.dev` / `.env.prod` | Công khai, cấu hình server | Số phút lịch sử chat; sau khi đổi phải chạy script DB tương ứng |
| `SUPABASE_DB_PASSWORD` / `PRODUCTION_DB_PASSWORD` | terminal / GitHub Secret | Secret | Áp migration qua PostgreSQL/Session pooler; không đặt trong `VITE_*` |
| `SUPABASE_POOLER_HOST` | `.env.prod` / terminal | Kết nối server | Host Session pooler IPv4 cho CI/migration |
| `SUPABASE_SECRET_KEY` | terminal khi cấp quyền admin | Secret | Chỉ dùng Data API service role; không thay database password hoặc PAT |
| `SUPABASE_PROD_DB_URL` / `SUPABASE_DEV_DB_URL` | `.env.*.local` / terminal | Secret | Chỉ dùng cho copy dữ liệu |
| `SUPABASE_DEV_SECRET_KEY` | `.env.dev.local` / terminal | Secret | Tạo tài khoản giả lập cho FK khi copy sang dev |

`SUPABASE_JWKS_URL` không cần cấu hình trong Vi Vu hiện tại: Supabase client/REST/Auth xử lý xác minh JWT. Không thêm service role, database password, OAuth Client Secret/App Secret vào biến `VITE_*`, GitHub Variables, bundle hoặc log.

Quota, chế độ pause và cách tính phí Supabase theo gói có thể thay đổi. Không hardcode con số từ gói hiện tại vào runbook: kiểm tra Dashboard/Usage trước thay đổi kiến trúc, và xem yêu cầu “luôn nóng” để quyết định nâng gói.

`.env.local` legacy chỉ được dùng khi đã kiểm chứng rõ Vite mode dev. Production phải đọc `.env.prod` hoặc biến CI rõ ràng; không dùng `.env.local` để cấu hình production.

### Wizard thiết lập

Script [scripts/setup-facebook-supabase.ps1](./scripts/setup-facebook-supabase.ps1) có thể hướng dẫn phần Supabase/Facebook/GitHub:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-facebook-supabase.ps1
```

Mặc định chạy profile production, mở Dashboard đúng vị trí, áp migration, cập nhật `.env.prod` và dùng `gh variable` nếu GitHub CLI đã đăng nhập. Dùng `-Environment dev` để tạo/cấu hình `.env.dev`; tác vụ này không ghi đè GitHub Variables production. App Secret vẫn được dán trực tiếp trong Supabase Dashboard, không đi qua script, terminal history hoặc repo.

Wizard là trợ giúp thao tác, không phải nguồn chân lý. Kiểm tra lại diff `.env.*`, Dashboard, migration dry-run và checklist production trước khi xác nhận.

### Copy dữ liệu production sang dev

Chỉ chạy khi cần dùng dữ liệu production để kiểm thử dev; cả source và target phải là hai database/project khác nhau. Script đọc schema `vivu`, sắp bảng theo khóa ngoại, dùng transaction và kiểm tra lại FK trước khi commit. Mặc định giữ dữ liệu đã có ở dev; `--update-existing` chỉ cập nhật theo khóa chính.

Tạo hai file local đã được Git bỏ qua:

```dotenv
# .env.prod.local
SUPABASE_PROD_DB_URL=postgresql://postgres:...@...:5432/postgres

# .env.dev.local
SUPABASE_DEV_DB_URL=postgresql://postgres:...@...:5432/postgres
SUPABASE_DEV_SECRET_KEY=<SUPABASE_DEV_SECRET_KEY>
```

Lấy URL trong Supabase Dashboard → **Connect** và ưu tiên Session pooler trên mạng chỉ có IPv4. Secret dev chỉ dùng để tạo tài khoản giả cho khóa ngoại `auth.users` chưa tồn tại; script không copy password, token OAuth hay session. Tài khoản giả dùng email `vivu-copy-<uuid>@vivu.invalid` và không in mật khẩu ngẫu nhiên ra terminal.

Luôn kiểm tra trước rồi mới xác nhận:

```powershell
npm run db:copy:prod-to-dev -- --dry-run
npm run db:copy:prod-to-dev -- --yes
```

Dùng `--update-existing` khi muốn đồng bộ trạng thái/thiết lập của bản ghi đã tồn tại. Dry run hiển thị số lượng theo trạng thái để phân biệt dữ liệu không được copy với dữ liệu bị RLS hoặc giao diện lọc.

### Kiểm tra Vi vu online sau migration

1. Xác nhận `tour_sessions` đã có RLS, `anon/authenticated` chỉ có `INSERT`, và chỉ admin có quyền `SELECT`.
   - Mọi bản ghi mới mang `visitor_id`, `traveler_name` và `claim_key`; bản đăng nhập mang thêm `user_id` lấy từ JWT ở trigger.
   - `claim_tour_session` chỉ grant cho `authenticated`, kiểm tra cặp `session_id + claim_key` và không cho khách update trực tiếp bảng.
   - `my_tour_metrics` chỉ grant cho `authenticated`, kiểm tra `auth.uid()` và chỉ trả một dòng tổng hợp trọn đời của tài khoản đang gọi; user vẫn không có quyền `SELECT` trực tiếp `tour_sessions`.
   - `admin_tour_users` gom hành trình theo tài khoản hoặc `visitor_id`, chỉ admin gọi được và dùng cho Dashboard; `day_count = null` trả toàn bộ hành trình, Dashboard phân trang 10 người và cho sort từng cột.
2. Mở trang map ở hai tab/trình duyệt: để tab đầu ở Toàn cảnh, tab sau chọn Đi bộ/Bay. Xác nhận tab Toàn cảnh vẫn nhận thông báo vào/rời ở giữa cạnh trên mà không sinh avatar.
3. Kiểm tra một tab góc nhìn thứ nhất/thứ ba; tab còn lại vẫn thấy model và bảng tên.
4. Đăng nhập, mở Hồ sơ Vi Vu, đổi tên/bí danh rồi xác nhận toàn bộ feedback/comment cũ đổi nhãn theo profile hiện tại. Provider OAuth cập nhật không được ghi đè tên đã sửa.
5. Rời đi rồi xác nhận dashboard admin nhận thêm một phiên, tổng thời gian/quãng đường thay đổi và không có tọa độ/tên trong bảng dữ liệu.
6. Trong lúc Vi Vu bằng tài khoản đã đăng nhập, bấm bộ chỉ số phiên và xác nhận popup chỉ hiện tổng số chuyến, thời gian, quãng đường và số lần Đi bộ/Bay của chính tài khoản; nút tương ứng bị khóa với khách chưa đăng nhập.
7. Smoke test hai dialog: khách được gợi ý đăng nhập nhưng vẫn vào bằng tên tự chọn/tên ngẫu nhiên; khi rời được gợi ý nhận hành trình hoặc tiếp tục lưu dưới khách.
8. Tắt public channels trong môi trường không hỗ trợ thì giao diện phải báo Realtime lỗi; thống kê insert và luồng bản đồ đơn vẫn hoạt động độc lập.
9. Mở một tài khoản đã đăng nhập, đổi lớp nền, tự xoay, nhạc, chuyển động cảnh vật và ba tùy chọn nhãn rồi tải lại trang: lựa chọn phải được đọc lại từ `profiles.user_preferences` mà không cần bấm Lưu hồ sơ. `label_preferences` vẫn phải khớp ba cờ nhãn để tương thích trong lúc deploy. “Tuyến từ QL46” không được lưu. Đăng xuất và kiểm tra trình duyệt khách: chỉ nhạc cùng ba cờ nhãn dùng localStorage như cũ; lớp nền, tự xoay và chuyển động cảnh không được khôi phục qua reload và không ghi đè hồ sơ tài khoản.
10. Mở Hồ sơ Vi Vu, chọn một mẫu Đi bộ và một mẫu Bay rồi tải lại trang để xác nhận hai lựa chọn được đọc từ `profiles.walk_actor_variant`/`fly_actor_variant`. Khi đang Vi Vu, đổi đúng mẫu của chế độ hiện tại phải thay actor, không tạo phiên mới hoặc tăng thời gian/quãng đường giả; chế độ còn lại dùng mẫu mới khi chuyển tab Đi bộ/Bay. Chọn “Bất ngờ mỗi chuyến” phải lưu `null` và lần vào/chuyển chế độ tiếp theo vẫn chọn ngẫu nhiên trong catalog hợp lệ. Kiểm tra riêng bốn mẫu Poly Pizza: card dùng ảnh đúng model, lựa chọn được ghi, GLB tải đúng clip `Walk` và hai tab nhìn thấy cùng `actorVariant`.

### Trò chuyện chung

- Cấu hình `CHAT_HISTORY_MINUTES=30` trong `.env.dev`/`.env.prod`; chấp nhận số nguyên `0..1440`. Với thành viên, `0` chỉ cho xem tin từ lúc tham gia; với khách chưa đăng nhập, `0` chỉ nhận tin mới sau khi mở trang. Đây không phải secret và không dùng tiền tố `VITE_`.
- Chạy `npm run db:push:dev -- --yes` hoặc `npm run db:push:prod -- --yes` sau khi đổi. Script áp migration rồi cập nhật `global_chat_settings`; `--dry-run` chỉ kiểm tra, không ghi cấu hình. CI dùng cùng script; nếu pipeline bỏ qua bước DB với thay đổi chỉ ở `.env`, phải chạy lệnh cấu hình thủ công. Chỉ build lại frontend chưa đủ.
- Khoảng lịch sử mới áp dụng cho lượt tham gia mới. Tin trước mốc bị chặn bởi cả RPC và RLS, không bị xóa khỏi DB. Lượt đang mở vẫn được đọc tin kể từ mốc đã cấp.
- Không expose schema `private`. Client chỉ gọi RPC trong `vivu`. `anon` chỉ được SELECT tin trong cửa sổ lùi gần đây qua RLS để xem và nhận Realtime; không được insert/update/delete. Chỉ tài khoản thật được tham gia; Supabase anonymous sign-in vẫn là khách xem.
- Chat hiển thị tên hồ sơ, không email hoặc bí danh Vi Vu. Tin nhắn và sự kiện lưu đến khi xóa tài khoản hoặc quản trị viên xử lý dữ liệu; không tự hết hạn sau 30 phút. Chủ tin và quản trị viên trong `vivu.admins` xóa tin qua RPC có kiểm tra membership, chủ sở hữu và allowlist ngay tại DB.
- Mention được gửi qua `global_chat_send`; metadata chỉ chứa ID người được nhắc và vị trí Unicode trong nội dung. RPC thành viên chỉ hoạt động với membership/JWT còn hạn; server từ chối mention người đã rời hoặc nhãn không còn khớp hồ sơ hiện tại. Tên hồ sơ `Sen` được dành riêng cho trợ lý để tránh hai nghĩa của `@Sen`.
- Tab giữ phiên bằng heartbeat 30 giây, lease 120 giây. Khi đóng trang/đăng xuất, frontend gửi leave; nếu mất mạng hoặc trình duyệt bị dừng, thao tác chat tiếp theo sau khi hết lease chốt sự kiện rời. Khi không còn ai online, sự kiện có thể chỉ xuất hiện lúc người kế tiếp tham gia. Nhiều tab cùng tài khoản chỉ sinh một sự kiện tham gia đầu tiên/rời cuối cùng.

Kiểm chứng sau migration:

1. Chạy [supabase/scripts/test-global-chat.sql](./supabase/scripts/test-global-chat.sql) bằng `supabase db query --remote=<project-ref> --file <đường-dẫn> --yes` cho đúng môi trường. Script kiểm tra quyền đọc công khai, ranh giới lịch sử, xóa chủ/admin, gửi lại idempotent, nhiều tab, danh sách active member, mention `@tên`/`@Sen` và mất kết nối trong transaction luôn rollback.
2. Hai tài khoản trên hai trình duyệt: mở chat bên phải, gửi tiếng Việt/emoji, xác nhận tin xuất hiện trực tiếp; HTML trong tin phải là chữ, không thực thi. Mỗi người xóa được tin của mình, không xóa được tin người khác; tài khoản trong `admins` xóa được mọi tin.
3. Đóng khung vẫn tham gia, tin mới tăng badge và nút chat rung nhẹ; mở lại xóa badge. Khi đăng xuất, khách chỉ còn chế độ xem cửa sổ gần đây, không còn ô gửi và nút đăng nhập mời tham gia.
4. Kiểm tra PC, mobile dọc/ngang và bàn phím: khung không tràn, vùng nhập luôn bấm được, nhập chữ không điều khiển camera. Xác nhận toast tham gia nêu đúng khoảng lịch sử từ DB.
5. Hai thành viên mở chat; gõ `@` ở một tab phải hiện người còn lại và `@Sen`, không hiện chính mình hay người đã rời. Dùng ↑/↓ + Enter, Tab hoặc chạm chọn; tin gửi tô nổi tên, người được nhắc nhận toast. Khi người kia rời nhưng tab còn giữ danh sách cũ, gửi mention phải bị DB từ chối rõ ràng.
6. Đóng tab cuối/đăng xuất và xác nhận tài khoản khác nhận sự kiện rời; nếu cố ý mất mạng, đợi hết lease và một lượt heartbeat. Tải lại trang vẫn đọc được tin trong cửa sổ cho phép.

### Trợ lý tư liệu @Sen và hướng dẫn viên

Bài và câu đố được lưu, duyệt và sửa trên DB (`vivu.knowledge_articles`, `vivu.knowledge_quiz`). Thông tin bản địa chỉ có trong câu chuyện ngày thường, không thuận tiện tìm trên Internet, được quản trị viên thêm theo từng câu trong `vivu.knowledge_local_facts`; câu này là dữ liệu RAG cho @Sen, không phải chỉ dẫn hệ thống như `knowledge_bot_notes`. `assets/knowledge/` (nguồn, bài ngắn) chỉ là bản nháp AI soạn để seed lần đầu, không được đóng gói vào frontend. Câu đố nháp có đáp án nằm ở `private/knowledge/quiz.json`: thư mục này bị `.gitignore` (repo công khai) và dev server trả 403, nên giữ bản sao riêng hoặc trỏ tới vị trí khác bằng biến `KNOWLEDGE_QUIZ_FILE`. Mọi môi trường, kể cả dev, chỉ dùng bài/câu đố `approved`: `knowledge_search` và hướng dẫn viên không trả mục `pending`/`retired`. Câu bản địa do admin thêm được dùng ngay nhưng không đi vào hướng dẫn viên. Trước khi duyệt bài nào, @Sen chỉ trả lời “chưa tìm thấy tư liệu” nếu cũng chưa có câu bản địa phù hợp và nút hướng dẫn viên bị ẩn.

Secret của Edge Function `chat-bot` đặt riêng từng project, không đưa vào `.env.*` hay `VITE_*`:

| Secret | Dev | Production | Ghi chú |
|---|---|---|---|
| `LLM_API_KEY` | Tùy chọn | Nên có | Key của nhà cung cấp ở `LLM_BASE_URL` (mặc định OpenAI; Gemini thì lấy ở Google AI Studio). Không có key thì @Sen trích nguyên đoạn tư liệu khớp nhất. Khi dùng OpenAI, key này cũng tạo embedding |
| `LLM_BASE_URL` | Tùy chọn | Tùy chọn | Endpoint kiểu OpenAI. Trỏ tới `https://generativelanguage.googleapis.com/v1beta/openai/` thì bật **chế độ Gemini** (API gốc `generateContent`). Để trống là OpenAI (Responses API); endpoint khác dùng Chat Completions |
| `LLM_MODEL` | Tùy chọn | Bắt buộc với nhà cung cấp khác OpenAI/Gemini | Model trả lời @Sen của nhà cung cấp; phải trả được JSON. Mặc định `gpt-6-luna` (OpenAI) hoặc `gemini-helium` (Gemini). Ở chế độ Gemini, nút **Viết lại AI** luôn dùng riêng `gemini-3.5-flash-lite` |
| `KNOWLEDGE_HOURLY_LIMIT` | Tùy chọn | Tùy chọn | Số câu hỏi mỗi thành viên mỗi giờ; mặc định `5` |
| `KNOWLEDGE_FULL_CONTEXT_CHARS` | Tùy chọn | Tùy chọn | Kho bài `approved` dưới ngưỡng này (ký tự) được gửi trọn vào prompt; mặc định `60000`, `0` để luôn dùng tìm kiếm. Tăng ngưỡng làm tăng token mỗi câu hỏi |
| `GEMINI_GROUNDING` | Tùy chọn | Tùy chọn | Chỉ có tác dụng ở chế độ Gemini: `off` để tắt tra cứu Google Search; mặc định bật |
| `KNOWLEDGE_HISTORY_TURNS` | Tùy chọn | Tùy chọn | Số lượt hỏi đáp trước đó của chính người hỏi trong phiên chat được gửi kèm; mặc định `5`, trong khoảng `0`–`10` |

```powershell
npx supabase secrets set LLM_API_KEY=<khóa-OpenAI> --remote=<project-ref> --yes
```

Chế độ Gemini (khuyên dùng). Lấy key ở Google AI Studio rồi đặt:

```powershell
npx supabase secrets set LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/ LLM_MODEL=gemini-helium LLM_API_KEY=<khóa-Gemini> --remote=<project-ref> --yes
```

`GEMINI_API_KEY`/`GEMINI_MODEL` không còn được đọc; project nào từng đặt thì chuyển giá trị sang `LLM_API_KEY`/`LLM_MODEL` rồi `npx supabase secrets unset GEMINI_API_KEY GEMINI_MODEL --remote=<project-ref>`. Ở chế độ Gemini, mỗi câu hỏi (kể cả lời chào) được gửi kèm toàn bộ bài `approved` (hoặc kết quả `knowledge_search` khi kho vượt ngưỡng), ghi chú của ban quản trị, lịch sử hỏi đáp trong phiên và công cụ Google Search. Gemini lỗi hoặc trả sai định dạng thì function thử lại qua endpoint Chat Completions của Gemini rồi mới quay về trích đoạn tư liệu.

Riêng action **Viết lại AI** dùng `gemini-3.5-flash-lite` và không gọi Google Search; `LLM_MODEL` vẫn chỉ điều khiển phần trả lời @Sen, không đổi model viết lại.

Trước khi bật Gemini cho production, kiểm tra lại [điều khoản Gemini API](https://ai.google.dev/gemini-api/terms) và trang pricing. Những điểm đã đối chiếu khi triển khai:

- **Grounding với Google Search**: điều khoản yêu cầu chỉ hiển thị kết quả cho chính người hỏi, kèm khối Search Suggestions và không chèn nội dung khác vào kết quả. @Sen đăng câu trả lời **công khai** trong chat chung, nên cách dùng này **chưa đúng điều khoản**; chủ dự án đã chấp nhận rủi ro này. Muốn tuân thủ chặt thì đặt `GEMINI_GROUNDING=off`. Khi có grounding, UI luôn hiện Search Suggestions dưới câu trả lời.
- **Dữ liệu**: gói miễn phí cho phép Google dùng prompt và câu trả lời để cải thiện sản phẩm, người duyệt của Google có thể đọc. Grounding lưu prompt 30 ngày. Người dùng ở EEA, Anh hoặc Thụy Sĩ chỉ được phục vụ bằng gói trả phí. Đừng đưa dữ liệu cá nhân vào tư liệu hay ghi chú.
- **Độ tuổi**: điều khoản yêu cầu ứng dụng không hướng tới người dưới 18 tuổi.
- **Chi phí**: token được ghi vào thống kê chi phí bên dưới. Lượt tra Google Search tính phí riêng theo trang pricing và hiện chưa được đếm, nên theo dõi thêm trên Google AI Studio.

Muốn dùng nhà cung cấp kiểu OpenAI khác (Groq, OpenRouter…) thì đặt `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` của nhà cung cấp đó; chế độ Gemini tự tắt.

Hạn mức và điều kiện gói miễn phí do nhà cung cấp quyết định và hay thay đổi; kiểm tra trên dashboard của họ trước khi bật cho production, đặc biệt điều khoản dùng dữ liệu prompt của gói miễn phí. Embedding chỉ chạy khi nhà cung cấp là OpenAI (`LLM_BASE_URL` trống) vì cột cố định `vector(1536)` của `text-embedding-3-small`; dùng nhà cung cấp khác thì tìm kiếm chỉ dùng full-text, chấp nhận được khi kho còn vừa prompt.

Secret cũ `OPENAI_API_KEY`, `OPENAI_MODEL` không còn được đọc. Project nào từng đặt thì chuyển giá trị sang `LLM_API_KEY`/`LLM_MODEL` rồi xóa:

```powershell
npx supabase secrets unset OPENAI_API_KEY OPENAI_MODEL --remote=<project-ref>
```

Sau khi đặt secret và deploy function, mở `admin.html?view=knowledge` và bấm **Kiểm tra kết nối LLM**: function gửi một câu hỏi mẫu qua đúng prompt/JSON schema của @Sen (kèm một embedding nếu dùng OpenAI), rồi báo nhà cung cấp, model, thời gian phản hồi hoặc lỗi gốc. Chỉ tài khoản trong `vivu.admins` gọi được; mỗi lần bấm tốn một lượt gọi LLM.

Mọi lượt gọi LLM (trả lời, embedding, kiểm tra kết nối) được cộng dồn theo ngày vào `vivu.llm_usage_daily` (migration `20261225102000_llm_usage_daily.sql`) và hiện ở khối **Chi phí gọi LLM** trên dashboard admin. Token lấy từ trường `usage` nhà cung cấp trả về; chi phí là **ước tính** theo giá USD trên 1 triệu token đặt bằng secret tùy chọn:

| Secret | Ghi chú |
|---|---|
| `LLM_PRICE_INPUT_PER_M` | Giá token vào của `LLM_MODEL`, ví dụ `0.30` |
| `LLM_PRICE_OUTPUT_PER_M` | Giá token ra (gồm token suy nghĩ), ví dụ `2.50` |
| `LLM_REWRITE_PRICE_INPUT_PER_M` | Giá token vào riêng của `gemini-3.5-flash-lite`; bỏ trống để kế thừa `LLM_PRICE_INPUT_PER_M` |
| `LLM_REWRITE_PRICE_OUTPUT_PER_M` | Giá token ra riêng của `gemini-3.5-flash-lite`; bỏ trống để kế thừa `LLM_PRICE_OUTPUT_PER_M` |
| `LLM_EMBEDDING_PRICE_PER_M` | Giá `text-embedding-3-small`, chỉ cần khi dùng OpenAI |

Lấy giá trên trang pricing của nhà cung cấp cho đúng model rồi đặt, ví dụ:

```powershell
npx supabase secrets set LLM_PRICE_INPUT_PER_M=0.30 LLM_PRICE_OUTPUT_PER_M=2.50 --remote=<project-ref> --yes
```

Chưa đặt giá thì vẫn đếm lượt gọi và token, chi phí ghi `$0` kèm số “lượt chưa có giá”. Giá được chốt lúc gọi, đổi model/giá sau đó không tính lại lịch sử. Gói miễn phí hoặc giảm giá theo hạn mức không được trừ, nên con số chỉ để theo dõi xu hướng, không thay hóa đơn. Thứ tự áp dụng luôn là `npm run db:push:<env> -- --yes` rồi `npm run functions:deploy:<env>`. Migration có bảng/RPC nhật ký Sen phải được áp trước khi deploy function `chat-bot`; deploy function trước sẽ làm câu hỏi @Sen lỗi vì chưa có `knowledge_bot_complete`.

Secret cũ `KNOWLEDGE_INCLUDE_PENDING` không còn tác dụng; nếu project nào từng đặt thì xóa đi:

```powershell
npx supabase secrets unset KNOWLEDGE_INCLUDE_PENDING --remote=<project-ref>
```

Thứ tự triển khai cho mỗi môi trường:

1. Áp migration (`npm run db:push:dev -- --yes`; production đi qua CI).
2. Deploy function: `npm run functions:deploy:dev` hoặc `npm run functions:deploy:prod`. Lệnh dùng `supabase login`/`SUPABASE_ACCESS_TOKEN`; CI hiện **không** tự deploy function.
3. Seed bản nháp lên DB (mọi mục vào trạng thái chờ duyệt):

   ```powershell
   npm run knowledge:check
   npm run knowledge:seed:dev
   npm run knowledge:seed:prod -- --dry-run
   npm run knowledge:seed:prod
   ```

   Seed chỉ thêm mục mới theo `id` (`on conflict do nothing`), không ghi đè hay xóa bài đã sửa/duyệt trên DB, nên chạy lại an toàn. Thiếu file câu đố riêng thì `knowledge:check`/`knowledge:seed` dừng và báo đường dẫn. `--dry-run` in cả đáp án ra terminal, đừng dán log đó công khai. Sau seed, mọi chỉnh sửa làm trên trang admin; sửa JSON không cập nhật mục đã có. Đặt `SUPABASE_DB_PASSWORD` nếu muốn seed qua Session pooler thay vì project đã `link`.
4. Duyệt và bổ sung dữ liệu trên `admin.html?view=knowledge` (tab **Tư liệu Quê Bác**) bằng tài khoản trong allowlist quản trị góp ý. Người duyệt đọc đối chiếu nguồn, có thể sửa tiêu đề/nội dung bài và câu hỏi/lựa chọn/đáp án/lời giải, rồi bấm **Duyệt**. Câu đố chỉ duyệt được sau khi bài gốc đã duyệt. **Ngưng dùng** ẩn mục khỏi @Sen và hướng dẫn viên mà không xóa. Khối **Câu hỏi khách gửi @Sen** lưu lại câu hỏi, câu trả lời, điểm đang xem, nguồn và trạng thái có tư liệu trong bảng `vivu.knowledge_bot_interactions`; RLS chỉ cho tài khoản trong allowlist admin `SELECT`, còn client không có quyền ghi. Dùng bộ lọc thời gian/trạng thái và nút phân trang để rà soát câu Sen trả lời dự phòng, từ đó viết bài, câu bản địa hoặc ghi chú. Khi tài khoản bị xóa, nhật ký của tài khoản cũng bị xóa; xóa tin chat không làm mất bản ghi phục vụ rà soát. Khối **Thông tin bản địa cho @Sen** nhận từng dòng 5–500 ký tự: khi dán nhiều dòng rồi lưu, mỗi dòng tạo một bản ghi riêng để tìm kiếm, embedding, sửa và xóa độc lập. Dòng trống bị bỏ qua. Nút **Chép tất cả** chép toàn bộ câu theo từng dòng để dán sang dev/production; nút **Chép** ở từng câu chỉ chép mục đó. **Viết lại AI** gọi `gemini-3.5-flash-lite` để đề xuất cách diễn đạt mới nhưng không tự lưu; xem hai cột câu cũ/câu đề xuất rồi bấm **Lưu câu mới**, hoặc **Viết lại tiếp** để thử phương án khác và **Hủy** để giữ nguyên câu gốc. Function không tra web và được ghi chi phí theo loại `rewrite` (có thể cấu hình riêng `LLM_REWRITE_PRICE_*`). Thêm/sửa xong có hiệu lực ở câu hỏi kế tiếp; xóa là Sen không dùng câu đó nữa. Chỉ nhập sự thật cần Sen tra cứu, không dán chỉ dẫn kiểu “hãy trả lời như…” vì nội dung tư liệu và prompt có ranh giới an toàn khác nhau. Khối **@Sen chưa trả lời được…** ở đầu tab liệt kê câu hỏi Sen chưa trả lời được (tối đa 50 câu mới nhất, tự xóa sau 90 ngày). Đánh dấu một hoặc nhiều câu (hoặc **Chọn tất cả**), tùy chọn viết **ghi chú cho Sen** rồi bấm **Xử lý N câu đã chọn**. Ghi chú (≤ 1000 ký tự) được lưu ở `vivu.knowledge_bot_notes` và gửi kèm mọi câu hỏi sau đó như chỉ dẫn của ban quản trị, ví dụ cách đáp câu trêu đùa hay thông tin thực tế còn thiếu. Viết bằng lời của mình, không dán nguyên văn câu hỏi của khách vào ghi chú, vì ghi chú được model coi là chỉ dẫn đáng tin. Mục **Ghi chú cho Sen** liệt kê, thêm và xóa ghi chú; tổng ghi chú vượt khoảng 8.000 ký tự thì ghi chú cũ nhất bị bỏ khỏi prompt. Thông tin cần dẫn nguồn thì vẫn nên viết bài trong `assets/knowledge/` rồi seed.
5. Embedding tự bổ sung: khi @Sen phải dùng tìm kiếm (kho vượt `KNOWLEDGE_FULL_CONTEXT_CHARS` hoặc thiếu key), function tạo embedding cho tối đa 8 bài `approved` và 8 câu bản địa còn thiếu mỗi lượt hỏi (cần `LLM_API_KEY` của OpenAI); sửa nội dung sẽ xóa embedding cũ để tạo lại. Thiếu key thì bot vẫn tìm bằng full-text.
6. Build frontend. Hướng dẫn viên tải bài đã duyệt qua RPC khi mở trang nên cần kết nối Supabase; đáp án câu đố chỉ được chấm ở server, client không nhận trước đáp án.

**Hoàn tất khi:**

- [supabase/scripts/test-knowledge-bot.sql](./supabase/scripts/test-knowledge-bot.sql) chạy bằng `supabase db query --remote=<project-ref> --file <đường-dẫn> --yes` in `knowledge bot ok` (script rollback, không để lại dữ liệu).
- `npm run sen:eval:dev` báo mọi lượt đạt. Script chỉ chạy trên project dev (đọc `.env.dev`, cần `supabase login`), hỏi bộ câu chuẩn trong [scripts/sen-eval.json](./scripts/sen-eval.json) qua function thật bằng tài khoản tạm rồi xóa tài khoản và các câu đã ghi vào hàng chờ. Chạy lại sau khi đổi model, prompt hoặc duyệt thêm bài; thêm câu vào bộ chuẩn khi phát hiện câu trả lời sai.
- Thành viên gõ “@Sen giếng Cốc ở đâu?” trong chat: tin trả lời công khai trích câu hỏi gốc, có link nguồn; câu hỏi ngoài tư liệu được từ chối lịch sự; câu thứ `KNOWLEDGE_HOURLY_LIMIT + 1` trong giờ nhận cảnh báo hết lượt.
- Mở `admin.html?view=knowledge`: khối **Câu hỏi khách gửi @Sen** hiện đúng câu vừa gửi và câu trả lời, có thời gian, tài khoản, điểm đang xem, nguồn và trạng thái **Có tư liệu**/**Cần tối ưu**/**Chưa hoàn tất**; đổi bộ lọc và sang trang cũ hơn không lộ dữ liệu cho tài khoản không phải admin.
- Hỏi tiếp “@Sen ai đào nó?” ngay sau câu trên: Sen hiểu “nó” là giếng Cốc. Mở pane một địa điểm có tư liệu rồi hỏi “@Sen chỗ này là gì?”: Sen trả lời về đúng điểm đó.
- Thêm một câu bản địa thử trong tab tư liệu, hỏi Sen bằng từ khóa chỉ có trong câu đó: Sen phải trả lời từ câu mới, sửa câu là câu hỏi kế tiếp dùng nội dung mới, xóa câu thì Sen không dùng nó nữa. Tài khoản thường và khách không đọc/ghi trực tiếp bảng `knowledge_local_facts`.
- Ở chế độ Gemini: câu ngoài tư liệu nhưng thuộc chủ đề (ví dụ người đi cùng Bác trong lần về quê) được trả lời kèm tên nguồn web và khối Search Suggestions; bấm gợi ý mở Google ở tab mới. Thêm một ghi chú thử trên admin thì câu hỏi tương ứng ngay sau đó đi theo ghi chú; xóa ghi chú thử sau khi kiểm tra.
- Bấm **Viết lại AI** ở một câu bản địa: câu gốc không đổi, preview hiện hai bản để đối chiếu. Bấm **Viết lại tiếp** phải đưa phương án khác; chỉ **Lưu câu mới** mới cập nhật DB và embedding được tạo lại sau đó.
- Khách chưa đăng nhập đọc được tin của @Sen trong cửa sổ lịch sử nhưng không hỏi được.
- Không môi trường nào trả lời từ bài `pending`; RPC `knowledge_guide_content` gọi bằng anon key chỉ trả mục `approved` và không có trường `answer`; đọc thẳng bảng `knowledge_quiz` bằng anon key bị từ chối.
- Duyệt một bài trên trang admin thì bộ đếm và bộ lọc cập nhật ngay; nút hướng dẫn viên xuất hiện khi đứng gần khu nhà trưng bày.

## 3. Google OAuth

### Khi dùng hai project Supabase

Khuyến nghị tạo một Google OAuth client riêng cho production và một client riêng cho development. Mỗi client phải có callback của đúng Supabase project:

```text
https://<project-ref>.supabase.co/auth/v1/callback
```

Các bước:

1. Vào Google Cloud Console → Google Auth Platform.
2. Cấu hình Branding/Audience:
   - Homepage: `https://hinorashi.github.io/vivu/`
   - Privacy Policy: `https://hinorashi.github.io/vivu/privacy.html`
   - Terms: `https://hinorashi.github.io/vivu/terms.html`
3. Chỉ xin scope `openid`, email và profile cơ bản.
4. Tạo OAuth client loại **Web application** cho từng môi trường.
5. Authorized JavaScript Origins:
   - production: `https://hinorashi.github.io`
   - dev: `http://localhost:5173` và `http://127.0.0.1:5173` nếu cần
6. Authorized Redirect URI:
   - dùng đúng callback của Supabase project tương ứng
7. Dán Client ID/Secret vào Supabase Authentication → Providers → Google của đúng project.
8. Xác nhận OAuth consent screen:
   - Testing chỉ phục vụ test users;
   - Production theo đối tượng dùng công khai và quy trình xác minh hiện hành của Google.

**Hoàn tất khi:** đăng nhập Google thành công từ trang map và admin; callback không rơi về nhầm project; tài khoản dev không hiện trong production.

## 4. Facebook Login

Facebook hiện chưa được bật trong Vi Vu. Khi cần bật:

1. Tạo Facebook Consumer app riêng cho production; có thể dùng test app riêng cho development.
2. Chọn use case **Authenticate and request data from users with Facebook Login**.
3. Chỉ xin `public_profile` và `email`.
4. Cấu hình:
   - App Domains: `hinorashi.github.io` và hostname `<project-ref>.supabase.co`
   - Valid OAuth Redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`
   - Privacy Policy: `https://hinorashi.github.io/vivu/privacy.html`
   - Data Deletion: `https://hinorashi.github.io/vivu/data-deletion.html`
   - Terms: `https://hinorashi.github.io/vivu/terms.html`
   - Category: `Education` hoặc loại phù hợp đang được Meta cung cấp
5. Dán App ID/App Secret vào đúng Supabase project.
6. Giữ app ở Development Mode nếu chỉ dùng tester/app role. Khi phát hành công khai, hoàn tất App Review/Business Verification mà dashboard yêu cầu.
7. Đặt `VITE_AUTH_FACEBOOK_ENABLED=true` chỉ sau khi provider và callback đã smoke test.

Không thêm URL localhost/LAN vào Meta App Domains hoặc Facebook callback; Facebook chỉ gọi callback Supabase. Các URL local chỉ nằm trong Redirect URLs của Supabase project dev.

## 5. GitHub Pages và CI

Frontend production đọc cấu hình công khai từ `.env.prod`. Trong GitHub repository variables, các cờ tùy chọn được workflow đọc trực tiếp gồm:

- `VITE_AUTH_GOOGLE_ENABLED`
- `VITE_AUTH_FACEBOOK_ENABLED`
- `VITE_SITE_URL` (mặc định `https://hinorashi.github.io/vivu/`)

Mỗi lần push `main`, workflow kiểm tra graph/build trước và đối chiếu diff commit với `supabase/migrations/`. Job migration chỉ chạy khi thư mục này có thay đổi: nó dry-run rồi áp migration Supabase production trước khi deploy GitHub Pages. Push không đổi migration bỏ qua job này nhưng vẫn deploy bình thường. Lỗi phát hiện thay đổi, build hoặc migration sẽ dừng deploy frontend; `concurrency` giữ một luồng production tại một thời điểm và không hủy migration đang chạy.

Trong **GitHub repository → Settings → Secrets and variables → Actions**, tạo Actions secret:

- `PRODUCTION_DB_PASSWORD`: mật khẩu database của đúng project production.

Workflow đặt `ENABLE_SUPABASE_MIGRATIONS=true` trực tiếp trong `.github/workflows/deploy.yml`; không cần tạo repository variable. Khi diff có thay đổi trong `supabase/migrations/`, lỗi migration sẽ chặn Pages. Khi diff không chạm thư mục này, job migration được bỏ qua và job deploy được tiếp tục.

Project ref và Session pooler host được đọc từ `VITE_SUPABASE_URL` và `SUPABASE_POOLER_HOST` trong `.env.prod`. Khi có `PRODUCTION_DB_PASSWORD`, script ghép URL Session pooler IPv4 rồi chạy CLI v3 với `--remote=<url> --yes`; không phụ thuộc trạng thái `supabase link` hoặc PAT. GitHub Actions runner không hỗ trợ endpoint database direct IPv6. Mật khẩu chỉ nằm trong secret và URL kết nối chỉ tồn tại trong process của CLI, không được ghi vào `.env.prod`, GitHub Variables hoặc log.

`SUPABASE_SECRET_KEY` chỉ xác thực Data API với `service_role`; nó không phải Supabase Personal Access Token và không thay thế được database password. Không đặt key này vào workflow migration và không tạo endpoint “chạy SQL tùy ý” bằng key service role chỉ để CI áp migration.

Publishable key và Project URL là dữ liệu công khai nhưng vẫn phụ thuộc RLS/GRANT. Không đặt trong repository, GitHub Variables hoặc secret không cần thiết:

- `SUPABASE_SECRET_KEY` hoặc `service_role`
- Google Client Secret
- Facebook App Secret

### Chuyển SEO sang custom domain `namdan.net`

Không đổi canonical sang domain mới trước khi DNS và GitHub Pages đã phục vụ được domain đó. Khi domain đã sẵn sàng:

1. Thêm `namdan.net` vào **Repository → Settings → Pages → Custom domain** và cấu hình DNS theo bản ghi mà GitHub yêu cầu.
2. Thêm `public/CNAME` chứa đúng `namdan.net`, sau đó bật **Enforce HTTPS** khi chứng thư đã cấp.
3. Đặt Actions variable `VITE_SITE_URL=https://namdan.net/`. Build sẽ tự đổi canonical, Open Graph, JSON-LD, sitemap và URL trong robots.
4. Cập nhật Site URL/Redirect URLs trong Supabase, đồng thời cập nhật OAuth domain và link chính sách/điều khoản của Google/Facebook sang `https://namdan.net/`.
5. Trong Google Search Console, xác minh Domain property `namdan.net`, giữ property cũ đủ thời gian chuyển tiếp và gửi `https://namdan.net/sitemap.xml`.
6. Smoke test cả `/`, `/privacy.html`, `/terms.html`, `/data-deletion.html`, `/robots.txt` và `/sitemap.xml` bằng HTTPS; xác nhận canonical không còn `hinorashi.github.io`.

Khi vẫn dùng GitHub Pages project site, `robots.txt` nằm dưới `/vivu/robots.txt` nhưng crawler chỉ tra robots ở origin `https://hinorashi.github.io/robots.txt`. Vì vậy sitemap phải được gửi trực tiếp qua Search Console và trang quản trị phụ thuộc vào `noindex`, không phụ thuộc vào quy tắc `Disallow`.

Không dùng `supabase migration repair` để che lịch sử lệch, sửa schema hosted qua SQL Editor hoặc chạy hai migration production song song. Migration phải tương thích với frontend cũ đang phục vụ trong khoảng từ lúc database đổi đến lúc GitHub Pages deploy xong. Nếu áp migration thành công nhưng deploy Pages lỗi, sửa/chạy lại workflow; `db push` sẽ bỏ qua migration đã áp dụng. Rollback giao diện không tự rollback database: schema cần migration đảo ngược riêng, được review và kiểm chứng trước khi đưa về production.

**Hoàn tất khi:** graph check/build xanh; dry-run không báo lệch migration; CI áp đúng migration production; GitHub Pages chỉ deploy sau migration; OAuth quay về đúng trang và bundle không chứa secret backend.

## 6. Checklist trước khi bật production

- [ ] Production chỉ expose `vivu`.
- [ ] Dev chỉ expose `vivu`.
- [ ] Production không có Redirect URL localhost, IP LAN hoặc wildcard.
- [ ] Hai project dùng API key và OAuth credential riêng.
- [ ] Leaked Password Protection đã bật.
- [ ] JWT expiry, refresh token rotation và rate limit đã review.
- [ ] Migration đã áp dụng qua CLI, không sửa schema hosted thủ công ngoài migration.
- [ ] GitHub Actions đã có `PRODUCTION_DB_PASSWORD` của đúng production project.
- [ ] `VITE_SITE_URL` khớp domain public đang phục vụ và kết thúc bằng `/`.
- [ ] `.env.prod` có Session pooler host IPv4 lấy từ Dashboard → Connect; workflow không dùng endpoint direct IPv6.
- [ ] `ENABLE_SUPABASE_MIGRATIONS=true` đã được giữ trong `.github/workflows/deploy.yml`.
- [ ] Khi có migration mới, deploy Pages chỉ chạy sau job migration production thành công; khi không có migration, job migration được bỏ qua mà deploy vẫn tiếp tục.
- [ ] RLS/GRANT/profile policy đã smoke test bằng `anon` và `authenticated`.
- [ ] Realtime cho public Presence/Broadcast và `tour_sessions` insert-only đã smoke test ở hai trình duyệt.
- [ ] Function `chat-bot` đã deploy, có bộ `LLM_*` (chế độ Gemini hoặc nhà cung cấp khác) và **Kiểm tra kết nối LLM** báo ✓; đã chạy `knowledge:seed:prod` và duyệt tư liệu trên `admin.html?view=knowledge`.
- [ ] Đã thêm/sửa/xóa thử một câu bản địa trên `admin.html?view=knowledge`; script `test-knowledge-bot.sql` qua và `anon`/thành viên thường không đọc được bảng câu bản địa.
- [ ] Đã áp migration mở loại `rewrite` trong thống kê LLM; thử viết lại AI, retry và lưu trên admin báo đúng loại trong Dashboard.
- [ ] Security Advisor không còn finding `ERROR`.
- [ ] Backup/restore hoặc rollback đã xác định.
- [ ] Google login đã test ở map/admin.
- [ ] Facebook chỉ bật sau khi hoàn tất phần provider hiện tại.
- [ ] Không có secret trong `dist/`, repo, log hoặc GitHub Variables.

## Sự cố thường gặp

### Supabase báo `Invalid schema: vivu`

Dashboard **Project Settings → Data API → Exposed schemas** phải expose `vivu` đúng project. `supabase/config.jsonc` chỉ cấu hình Supabase local, không đổi project hosted. Sau khi lưu, đợi Data API tải lại schema rồi kiểm tra bằng `anon/authenticated`.

### OAuth local quay về production

Nếu mở `http://192.168.1.124:5173/` nhưng OAuth quay về GitHub Pages, Supabase đang bỏ `redirect_to` do URL LAN không có trong Redirect URLs của project dev. Thêm đúng URL cần dùng vào **Authentication → URL Configuration → Redirect URLs** của project dev:

- `http://192.168.1.124:5173/`
- `http://192.168.1.124:5173/admin.html`
- `http://192.168.1.124:5173/data-deletion.html`

Chỉ dùng URL LAN khi project đó là dev; ưu tiên hostname cố định hoặc loopback `localhost`/`127.0.0.1`. Không đưa URL local/LAN vào Meta App Domains, Facebook Valid OAuth Redirect URI hoặc allowlist production. Google/Facebook chỉ gọi callback Supabase.

## Nguồn Supabase nên kiểm tra khi cấu hình thay đổi

- [Branching](https://supabase.com/docs/guides/deployment/branching)
- [Restore to a New Project](https://supabase.com/docs/guides/platform/clone-project)
- [Backup and Restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- [Personal access tokens](https://supabase.com/docs/guides/platform/personal-access-tokens)

Dashboard và quyền theo plan có thể thay đổi. Trước thao tác hosted, đối chiếu bước thực tế trong tài liệu Supabase hiện hành và chạy dry-run/smoke test khi CLI hỗ trợ.
