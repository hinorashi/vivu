# Vi Vu · Làng Sen

Bản tham quan Three.js của Làng Sen (xã Kim Liên, Nghệ An). Ghim [Làng Sen Quê Bác](https://maps.app.goo.gl/6HNV7NbQZ4jLYAFt6) xác định gốc tọa độ **18.6747468° B, 105.5554976° Đ**. Bản dựng kết hợp ảnh vệ tinh, bản đồ chiều cao tán cây và mặt bằng OSM trên khoảng **1,89 × 1,78 km**, gồm cả nút rẽ từ Quốc lộ 46; không dùng ảnh nền hoặc mô hình của Google.

## Mục lục

- [Chạy](#chạy)
  - [Phím tắt tham quan](#phím-tắt-tham-quan)
- [Trò chuyện chung](#trò-chuyện-chung)
- [Thống kê lượt truy cập](#thống-kê-lượt-truy-cập)
  - [Cách hoạt động](#cách-hoạt-động)
  - [Ý nghĩa các chỉ số](#ý-nghĩa-các-chỉ-số)
  - [Hạn chế quan trọng](#hạn-chế-quan-trọng)
- [Góp ý trực tiếp trong cảnh 3D](#góp-ý-trực-tiếp-trong-cảnh-3d)
  - [Supabase](#supabase)
    - [Copy dữ liệu production sang dev](#copy-dữ-liệu-production-sang-dev)
    - [Facebook Login](#facebook-login)
    - [Google Login](#google-login)
    - [Các biến Supabase: biến nào thực sự cần?](#các-biến-supabase-biến-nào-thực-sự-cần)
  - [Kiểm duyệt](#kiểm-duyệt)
- [FAQ](#faq)
  - [Vì sao Supabase báo `Invalid schema: vivu`?](#vì-sao-supabase-báo-invalid-schema-vivu)
  - [Vì sao đăng nhập Google từ IP LAN quay về trang production?](#vì-sao-đăng-nhập-google-từ-ip-lan-quay-về-trang-production)
- [Tham quan](#tham-quan)
  - [Phục dựng từ ảnh thực địa](#phục-dựng-từ-ảnh-thực-địa)
    - [Mặt đường và mạng đi bộ](#mặt-đường-và-mạng-đi-bộ)
    - [Công trình và cảnh quan](#công-trình-và-cảnh-quan)
  - [Blender](#blender)
- [Module mô hình tái sử dụng](#module-mô-hình-tái-sử-dụng)
- [Knowledge graph nguồn tham chiếu](#knowledge-graph-nguồn-tham-chiếu)
- [Deploy GitHub Pages](#deploy-github-pages)
- [Nguồn và độ chính xác](#nguồn-và-độ-chính-xác)
  - [Tour 360° tham khảo](#tour-360-tham-khảo)
  - [Ảnh vệ tinh và cây](#ảnh-vệ-tinh-và-cây)

## Chạy

Cần Node.js 22.12+ và trình duyệt hỗ trợ WebGL 2.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in trên terminal. `npm test` kiểm tra phép chiếu và vị trí đi bộ; `npm run build` xuất trang tĩnh vào `dist`; `npm run preview` phục vụ bản đã build. Dữ liệu và thư viện của bản đồ 3D được đóng gói cùng ứng dụng, không cần API key, CDN hay truy vấn bản đồ lúc tham quan. Nếu bật góp ý cộng đồng, frontend nạp Supabase client theo nhu cầu và kết nối Auth, Postgres, Realtime qua cấu hình công khai.

Dev server dùng cờ `--host` chuẩn của Vite để nhận đồng thời `localhost`, `127.0.0.1` và các địa chỉ IP LAN của máy. Vite chỉ in một URL Local cùng các URL Network; `http://127.0.0.1:5173/` vẫn dùng được dù không được liệt kê riêng.

Vite dùng hai mode cố định: `npm run dev` nạp `.env.dev`, còn `npm run build` và `npm run preview` nạp `.env.prod`. `npm run build:dev` chỉ dùng khi cần kiểm tra artifact của profile phát triển.

Các trang tài liệu ở URL gốc (`privacy.html`, `terms.html`, `data-deletion.html`, `changelog.html`) dùng chung topbar và footer qua [scripts/vite-page-shell.mjs](./scripts/vite-page-shell.mjs). Layout được chèn bởi plugin Vite lúc dev/build nên URL pháp lý cho OAuth và GitHub Pages không thay đổi.

Nhật ký thay đổi có hai đầu ra: [CHANGELOG.md](./CHANGELOG.md) là bản nội bộ theo Keep a Changelog cho người phát triển và vận hành; [changelog.html](./changelog.html) là bản ngắn gọn, thân thiện dành cho người dùng trong ứng dụng. Hai bản giữ cùng mốc phiên bản và chỉ khác mức độ diễn giải.

Nếu một port đang bị process khác chiếm, truyền số port cần giải phóng:

```sh
npm run port:kill -- 5173
```

Script chỉ dừng process đang listen chính xác port đó.

### Phím tắt tham quan

- **Q / E**: địa điểm trước / sau khi ở Toàn cảnh hoặc Đi bộ; đến cuối danh sách sẽ quay vòng.
- Trong chế độ **Bay**, **Q / E** vẫn là hạ thấp / bay lên.
- **R**: nhảy ngẫu nhiên đến một địa điểm khác, giữ nguyên chế độ tham quan.
- **Esc hoặc chuột phải**: khi đang khóa/rê chuột để nhìn quanh, thoát chế độ nhìn này trước; bấm lần nữa sẽ về Toàn cảnh.
- **Chế độ Tự vi vu:** tên gọi cho thao tác click/chạm điểm đến rồi tự di chuyển và tùy ý nhìn quanh.
- **Sơ đồ vị trí:** bấm khung ở góc dưới bên phải để phóng to toàn khu di tích. Vị trí khách đang Vi Vu được cập nhật kể cả khi bạn xem Toàn cảnh; click/chạm trái một điểm trống để Đi bộ hoặc tiếp tục Tự vi vu tới đó. Đóng sơ đồ bằng **Esc**, nút **Đóng** hoặc bấm ra ngoài khung.
- Giữ phím đổi điểm không gây nhảy liên tục. Phím tắt không chạy khi nhập liệu, chọn trong danh sách, dùng tổ hợp Alt/Ctrl/Meta hoặc mở Lời mở đầu.

## Trò chuyện chung

Nút bong bóng nhỏ ở mép phải mở **Chuyện trò Làng Sen**, dùng được trên điện thoại và máy tính. Tài khoản đăng nhập tự tham gia khi vào trang, kể cả ở Toàn cảnh; đóng khung chỉ ẩn giao diện, không rời phòng. Khách chưa đăng nhập được xem tin trong cửa sổ gần đây và nhận báo hiệu khi có tin mới, nhưng cần đăng nhập để gửi tin.

Khi tham gia, bạn được thông báo về khoảng lịch sử được xem: mặc định tối đa **30 phút trước lúc vào**, cộng tin mới trong lượt hiện tại. Khách vãng lai dùng cửa sổ lùi liên tục theo cùng số phút. Tin nhắn và sự kiện tham gia/rời được lưu trong DB; tên lấy từ hồ sơ hiện tại, không hiển thị email hay áp dụng tùy chọn ẩn danh của phiên Vi Vu. Mỗi tin tối đa 1000 ký tự. Trên cả PC lẫn điện thoại, Enter gửi tin, Shift + Enter xuống dòng; nút mũi tên cũng gửi được tin. Có chỉ báo tin chưa đọc và rung nhẹ nút chat khi khung đóng. Chủ tin nhắn được xóa tin của mình, quản trị viên được xóa mọi tin nhắn.

Đổi `CHAT_HISTORY_MINUTES` trong `.env.dev` hoặc `.env.prod` rồi chạy `npm run db:push:dev -- --yes` hoặc `npm run db:push:prod -- --yes` để áp cấu hình phía DB; build frontend riêng không thay đổi quyền đọc. Xem giới hạn và checklist trong [SETUP.md](./SETUP.md#trò-chuyện-chung).

## Thống kê lượt truy cập

### Cách hoạt động

Khi cảnh 3D đầu tiên xuất hiện, Vi Vu nhớ ngẫu nhiên một dấu hiệu cho trình duyệt và một dấu hiệu riêng cho tab đang mở. Tải lại trong cùng tab không làm tăng lượt truy cập; mở tab mới thường được tính là một lượt mới nhưng vẫn thuộc cùng trình duyệt.

Một lượt mới làm tăng chỉ số hôm nay và tổng lượt truy cập. Một trình duyệt chưa từng ghi nhận sẽ làm tăng **Lượng người dùng**. Việc mở trang và xem **Toàn cảnh** đã được tính; không cần bắt đầu phiên **Đi bộ** hoặc **Bay**.

Chi tiết triển khai, bảng dữ liệu và luồng xử lý được lưu trong [KNOWLEDGE.md](./KNOWLEDGE.md#thống-kê-truy-cập-trang).

### Ý nghĩa các chỉ số

| Chỉ số | Ý nghĩa |
|---|---|
| **Vi vu hôm nay / Truy cập hôm nay** | Số lượt mở trang được ghi lần đầu trong ngày theo giờ Việt Nam |
| **Truy cập / Tổng lượt truy cập** | Tổng số lượt mở trang khác nhau từ trước đến nay |
| **Lượt khách / Lượng người dùng** | Số trình duyệt khác nhau từ trước đến nay, là chỉ số ước tính |

### Hạn chế quan trọng

- **Lượng người dùng** không phải số tài khoản, số người thật hay số người đang online.
- Nhiều tab cùng trình duyệt vẫn là một người dùng nhưng có thể tạo nhiều lượt truy cập.
- Cùng một người dùng nhiều thiết bị, browser, profile hoặc chế độ ẩn danh có thể được tính nhiều lần.
- Nhiều người cùng dùng một profile trình duyệt có thể chỉ được tính thành một người dùng.
- Xóa dữ liệu trình duyệt hoặc đổi profile có thể tạo một ID người dùng mới.
- Đăng nhập không gộp ID trình duyệt cũ với tài khoản.
- **Lượng người dùng** là số trọn đời. Chuỗi 30 ngày trong dashboard chỉ thể hiện lượt truy cập, không phải người dùng duy nhất.
- Thống kê không lưu IP, tên, email, vị trí hay đường đi tham quan.

## Góp ý trực tiếp trong cảnh 3D

Trên mobile và máy tính, danh sách điểm đến luôn hiện trên bản đồ. **Chi tiết** mặc định mở trên PC/tablet (rộng hơn 700 px), thu gọn trên mobile; trạng thái này được áp dụng khi mở trang, chọn điểm đến hoặc chuyển qua ngưỡng kích thước màn hình. Bạn vẫn có thể tự đóng/mở bảng. Bảng chứa mô tả, Google Maps/360° và **Nguồn đối chiếu**; nút **Góp ý địa điểm này** nằm bên ngoài để bấm ngay cả khi bảng đóng. **Tùy chọn** gom nền bản đồ, tuyến từ QL46, tự xoay camera, nhạc nền và nút dừng/bật chuyển động. Ở Toàn cảnh, camera mặc định tự xoay ngược chiều kim đồng hồ quanh địa điểm đang chọn sau 10 giây không thao tác; thao tác vào bản đồ sẽ tạm dừng vòng xoay. Có thể đổi thời gian chờ bằng `VITE_OVERVIEW_AUTO_ROTATE_IDLE_SECONDS` trong `.env.dev` hoặc `.env.prod`. Người dùng có thể tắt/bật từng chế độ trong Tùy chọn. Nhạc nền bật mặc định, chọn ngẫu nhiên bài khởi đầu và cùng bắt đầu sau khoảng chờ này khi camera tự xoay; bộ nút icon cạnh Tùy chọn cho phép chuyển bài trước/sau, phát/tạm dừng và tải bài hiện tại. Hết bài sẽ tự chuyển tiếp, còn Pause chủ động được giữ nguyên cho lần tự xoay sau. Lựa chọn bật/tắt nhạc được nhớ trên trình duyệt. Playlist được Vite tự quét đệ quy từ thư mục `music/` khi chạy hoặc build: thêm, đổi tên, chuyển thư mục con hoặc xóa file nhạc (`mp3`, `ogg`, `wav`, `m4a`, `aac`, `flac`, `webm`) không cần sửa mã. Tên hiển thị giữ nguyên tên file trên disk, gồm cả phần mở rộng. Hai bảng mở lần lượt ngay dưới hàng nút Chi tiết / Tùy chọn, đẩy nút góp ý xuống dưới thay vì che lên nút; chạm lại nút, chạm vào cảnh hoặc nhấn `Esc` để thu gọn. Khi đang xem tuyến từ QL46, chạm vào cảnh để tắt tuyến và trở lại toàn cảnh mặc định.

Góp ý là một lớp tương tác trong bản đồ, không phải form tách biệt. Khách chưa đăng nhập có thể đọc các ghim và bình luận đã duyệt khi tính năng được bật. Người dùng đăng nhập qua OAuth provider đang được bật trong môi trường có thể:

1. Bấm **Góp ý** để đọc góp ý tổng thể hoặc thảo luận đã duyệt.
2. Nút **Góp ý địa điểm này** ở khu thông tin mở form cho địa điểm Vi Vu đang chọn và tự gắn `place_id`.
3. Trong panel góp ý hoặc nút nhanh cạnh cụm chế độ tham quan, bấm **Ghim góp ý trên bản đồ** rồi chạm đơn vào cảnh để chọn tọa độ. Vuốt/kéo vẫn xoay camera và không tạo ghim. Sau chạm, pin nảy trong 2 giây trước khi mở form; đổi thời lượng bằng `VITE_FEEDBACK_PIN_BOUNCE_SECONDS` trong `.env.dev` hoặc `.env.prod` (`0` để bỏ hiệu ứng).
4. Bấm nhãn loại góp ý để chọn; bấm lại để bỏ chọn. Có thể chọn `Đề xuất`, báo thiếu/sai vị trí, sai mô hình, nguồn hoặc lỗi sử dụng. Không chọn loại nào được lưu thành `Góp ý chung`.
5. Thêm mô tả, chọn công khai/riêng và tùy chọn ẩn danh. Nội dung không ẩn danh hiển thị `tên (email)` lấy từ hồ sơ hiện tại. Khi ẩn danh, nội dung chỉ hiển thị bí danh hiện tại dạng `<bí danh> (ẩn danh)`; bảng bài/bình luận chỉ lưu `author_id`.
6. Trả lời một thread. Bình luận mới theo cùng chế độ kiểm duyệt với góp ý: mặc định chờ quản trị viên duyệt. Khi admin bật **Tự duyệt nội dung mới**, nội dung sạch được duyệt ngay; nội dung nghi ngờ do bộ lọc local gắn cờ vẫn vào hàng chờ. Tác giả có thể xóa mềm góp ý hoặc bình luận của mình; nội dung biến khỏi giao diện nhưng vẫn hiện trong nhật ký quản trị.

Pin công khai được project vào cùng camera/tọa độ của bản đồ. Marker unresolved dùng màu cam; group đã xử lý dùng màu xanh lá. Góp ý `resolved` trong form có nền xanh nhạt và tick tròn ở bên phải. Bài `pending` của chính người gửi hiện trong feed kèm trạng thái **Chờ kiểm duyệt** và có marker riêng chỉ tác giả nhìn thấy; người khác chỉ thấy marker sau khi bài public được duyệt. Góp ý riêng tư chỉ giữ marker cho tác giả. Xóa mềm hoặc đổi sang `rejected` sẽ đồng thời loại marker khỏi bản đồ. Thay đổi feedback, trạng thái và bình luận được Realtime đồng bộ cho các khách đang xem; RLS chặn người khác khỏi nội dung pending/riêng tư.

### Supabase

Các bước dựng/cô lập project Supabase, cấu hình OAuth Google/Facebook và checklist secret/production được duy trì tập trung trong [SETUP.md](./SETUP.md). Khi thay đổi hệ thống bên thứ ba, cập nhật tài liệu đó thay vì chỉ mô tả trong README.

GitHub Pages chỉ phục vụ frontend. Các migration nền tạo bảng `profiles`, `admins`, `feedback`, `feedback_comments`, event, trigger, RPC, Realtime và toàn bộ RLS. [Migration chuẩn hóa schema](./supabase/migrations/20261203195026_normalize_vivu_schema_and_author_profiles.sql) đổi schema ứng dụng thành `vivu` trên cả dev và production, đồng thời bỏ snapshot tác giả khỏi bảng nội dung. [Migration tự duyệt](./supabase/migrations/20261202221500_feedback_auto_approve.sql) thêm cấu hình singleton `feedback_settings`; [migration moderation frontend](./supabase/migrations/20261203010000_feedback_frontend_moderation_followup.sql) cài cột lý do nghi ngờ và chỉ tự duyệt nội dung không bị gắn cờ.

| Profile | File cấu hình | Schema |
|---|---|---|
| `dev` | `.env.dev` | `vivu` |
| `prod` | `.env.prod` | `vivu` |

Nên dùng **hai Supabase project riêng**, mỗi project chỉ được frontend của một profile truy cập. Cả hai dùng cùng schema `vivu`, trong khi project riêng cách ly hoàn toàn `auth.users`, Storage và các dữ liệu do Supabase quản lý. Không dùng chung một project nếu không chấp nhận cùng danh sách tài khoản và thao tác xóa tài khoản tác động cả hai môi trường.

1. Tạo một project Supabase cho dev và một project cho production. Migration chuẩn hóa tự chọn schema cũ có dữ liệu và đổi tên thành `vivu`; nếu cả `vivu_dev` lẫn `vivu_prod` cùng có dữ liệu trong một project, migration dừng để tránh gộp nhầm môi trường.
2. Trong repo, sao chép [.env.dev.example](./.env.dev.example) thành `.env.dev` và [.env.prod.example](./.env.prod.example) thành `.env.prod`. Điền URL, Publishable Key và giữ `VITE_SUPABASE_SCHEMA=vivu`. `.env.local` legacy vẫn được Vite hiểu là cấu hình dev; production tuyệt đối phải có profile `prod` trong `.env.prod` hoặc biến CI.
3. Trong **Supabase Dashboard → Project Settings → Data API → Exposed schemas**, chỉ expose schema `vivu` ở cả project dev và project production. Đây là bước bắt buộc cho Supabase hosted; [config.jsonc](./supabase/config.jsonc) chỉ cấu hình Supabase local. Nếu frontend báo `Invalid schema: vivu`, schema chưa được expose hoặc Data API chưa tải lại cấu hình.
4. Cài dependencies và chạy migration bằng Supabase CLI trên từng project thay vì copy từng file vào SQL Editor:

   ```powershell
   npm ci
   npm run db:login
   npm run db:push:dev
   npm run db:push:prod
   ```

   `db:push:dev` và `db:push:prod` đọc Project URL từ `.env.dev`/`.env.prod`. Khi có `SUPABASE_DB_PASSWORD` và `SUPABASE_POOLER_HOST`, script dùng Session pooler IPv4 và không phụ thuộc project đã liên kết; nếu không có mật khẩu terminal, script mới liên kết project rồi chạy `db push --remote`. Có thể truyền cờ CLI như `npm run db:push:dev -- --dry-run`; CI còn truyền `--yes` vì Supabase CLI v3 bắt buộc xác nhận thay đổi hosted. Lệnh `npm run db:push` vẫn dùng project đang liên kết gần nhất. Nếu cố ý dùng local stack, chạy `npx supabase start` rồi `npx supabase db push`. Migration vẫn nằm trong `supabase/migrations/` và có lịch sử áp dụng trong database.
5. Tách dev và production thành hai Supabase project riêng. Project production chỉ allowlist các URL HTTPS thực của GitHub Pages, gồm trang chủ, `admin.html`, `data-deletion.html` và `admin/graph.html`; không thêm `localhost`, `127.0.0.1`, IP LAN hoặc wildcard. Các URL phát triển chỉ đặt trong Redirect URLs của project dev/local. Site URL production là URL trang chủ chính thức.
6. Chỉ bật các OAuth provider đang sẵn sàng trong **Authentication → Providers**, lưu Client Secret chỉ trong Supabase Dashboard. Bật **Leaked password protection**, giữ độ dài mật khẩu tối thiểu 8 ký tự và kiểm tra **Authentication → Rate Limits**. Trạng thái nút frontend được điều khiển độc lập bằng `VITE_AUTH_GOOGLE_ENABLED` và `VITE_AUTH_FACEBOOK_ENABLED`; mặc định Google bật, Facebook tắt.
7. Đăng nhập tài khoản quản trị một lần qua [trang admin](./admin.html). Nếu chưa có quyền, trang sẽ hiện email + UUID của phiên hiện tại, nút copy lệnh cấp quyền đúng profile và email liên hệ lấy từ các tài khoản trong bảng `admins`. Migration `admin_contact_emails` chỉ trả email liên hệ cho người dùng đã xác thực.
8. Trong terminal local, cấp quyền bằng email:

   ```powershell
   $env:SUPABASE_SECRET_KEY="sb_secret_..."
   npm run admin:grant:dev -- --email "user@example.com"
   npm run admin:grant:prod -- --email "user@example.com"
   ```

   Có thể thu hồi bằng cách thêm `--remove`. URL được đọc từ `.env.dev` hoặc `.env.prod`; script bắt buộc profile và từ chối schema không khớp. Secret key chỉ tồn tại trong process terminal hiện tại; đừng đặt vào `.env.dev`, `.env.prod`, `VITE_*`, commit hoặc GitHub Variables.

#### Copy dữ liệu production sang dev

Lệnh sau copy từng bảng dữ liệu từ schema `vivu` của project production sang schema `vivu` của project dev; dòng trùng khóa chính/khóa unique được bỏ qua. Script sắp xếp bảng theo khóa ngoại, chạy trong transaction, kiểm tra lại toàn bộ quan hệ FK rồi mới commit.

Tạo hai file local đã được Git bỏ qua:

```dotenv
# .env.prod.local
SUPABASE_PROD_DB_URL=postgresql://postgres:...@...:5432/postgres

# .env.dev.local
SUPABASE_DEV_DB_URL=postgresql://postgres:...@...:5432/postgres
SUPABASE_DEV_SECRET_KEY=sb_secret_...
```

Lấy database URL trong Supabase Dashboard → **Connect**. Dùng Session pooler trên mạng chỉ có IPv4. Kết nối hosted mặc định dùng TLS `require` để mã hóa kênh, nhưng không xác thực chứng chỉ máy chủ; cách này tương thích pooler/proxy cấp chứng chỉ self-signed. Để xác thực đầy đủ, tải CA từ **Database settings** rồi thêm `?sslmode=verify-full&sslrootcert=/đường/dẫn/ca.crt` vào DB URL. `SUPABASE_SECRET_KEY` chỉ cần ở dev để tạo tài khoản giả lập cho các FK `auth.users` chưa tồn tại; script không copy mật khẩu, token OAuth hoặc session từ production. Có thể thay hai khóa URL bằng biến terminal `SUPABASE_PROD_DB_URL` / `SUPABASE_DEV_DB_URL`, và key dev bằng `SUPABASE_DEV_SECRET_KEY`.

Chạy thử trước, sau đó xác nhận:

```powershell
npm run db:copy:prod-to-dev -- --dry-run
npm run db:copy:prod-to-dev -- --yes
```

Mặc định, khóa đã có ở dev được giữ nguyên. Khi cần đồng bộ cả trạng thái/thiết lập của dữ liệu cũ trong project production, thêm `--update-existing`:

```powershell
npm run db:copy:prod-to-dev -- --yes --update-existing
```

Lệnh sẽ chỉ cập nhật theo khóa chính; hạn chế này giúp dữ liệu dev bám sát prod mà không thêm bản ghi từ khóa khác. Dry run in số feedback public/approved hoặc resolved/active để phân biệt “đã copy” với dữ liệu bị RLS/UI cố ý lọc.

Tài khoản dev giả lập dùng email dạng `vivu-copy-<uuid>@vivu.invalid`, nhận mật khẩu ngẫu nhiên không được in ra và chỉ phục vụ các quan hệ dữ liệu. Nếu trùng email, script map sang tài khoản dev hiện có. Script yêu cầu source và target là hai project/database khác nhau vì cả hai đều dùng schema `vivu`.

9. Khi deploy GitHub Pages, giữ URL, publishable key, profile, schema và Session pooler host production trong `.env.prod`. Tùy chọn tạo repository variables `VITE_AUTH_GOOGLE_ENABLED` hoặc `VITE_AUTH_FACEBOOK_ENABLED` (`true`/`false`) để đổi provider được hiển thị; nếu không đặt, workflow dùng Google bật và Facebook tắt. Thêm Actions secret `PRODUCTION_DB_PASSWORD` để workflow áp migration production qua IPv4. Chi tiết ranh giới rollback nằm trong [SETUP.md](./SETUP.md).

Khi cả hai biến auth provider đều là `false`, frontend ẩn toàn bộ nút, marker, panel góp ý và không kết nối lớp feedback của Supabase. Vi Vu không tự chuyển sang anonymous sign-in: Supabase hiện tắt anonymous sign-ins, còn RLS/schema yêu cầu người dùng đã xác thực và `author_id` thuộc `profiles`; bật ghi anonymous sẽ cần thiết kế quota, chính sách dữ liệu và luồng xóa tài khoản riêng.

Có thể chạy wizard PowerShell để đi qua toàn bộ Facebook/Supabase/GitHub setup:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-facebook-supabase.ps1
```

Mặc định wizard cấu hình profile `prod`, mở đúng dashboard, áp migration, cập nhật `.env.prod` và dùng `gh variable` nếu GitHub CLI đã đăng nhập. Chạy với `-Environment dev` để tạo `.env.dev`; profile này không ghi đè GitHub Actions Variables của production. Facebook App Secret chỉ được dán trực tiếp trong Supabase Dashboard, không đi qua script hay repo.

#### Facebook Login

Ở bước tạo Facebook app, chọn **Consumer** và use case **Authenticate and request data from users with Facebook Login**. Không chọn “Facebook Login for Business”, quản lý Pages hay dữ liệu doanh nghiệp. Ở bước Business, có thể chọn **I don't want to connect a business portfolio yet**: thao tác này đúng cho quá trình tạo app và nghĩa là chưa gắn tài sản/doanh nghiệp, không có nghĩa app sẽ được phép phát hành cho người dùng ngoài app roles.

Vi Vu chỉ yêu cầu `public_profile` và `email`; không yêu cầu dữ liệu khác trên Facebook. Nếu đã chọn sai app type/use case thì nên tạo Consumer app mới vì Meta không cho đổi hai lựa chọn này sau khi tạo.

Phân biệt ba mức sử dụng:

- **Chỉ tài khoản quản trị/tester:** giữ app ở Development Mode, thêm tài khoản vào **App Roles / Test Users**. Không cần hoàn tất Business Verification. `public_profile` ở trạng thái **Sẵn sàng thử nghiệm** đã đủ cho các tài khoản role/tester.
- **Người dùng Facebook ngoài app roles, quy mô công khai:** app phải hoàn tất quá trình Meta yêu cầu để tăng/duyệt access rồi chuyển Live. Theo màn hình hiện tại của app Vi Vu, Meta yêu cầu **Business Verification** cho việc tăng `public_profile` lên mức phục vụ người dùng ngoài app roles, đồng thời cần hoàn tất các bước **App Review / Release** được dashboard hiển thị.
- **Chỉ dùng Google cho công chúng:** Facebook có thể giữ ở Development Mode hoặc bỏ nút Facebook khỏi giao diện; không cần Business Verification để Google hoạt động.

Do đó, việc “không kết nối business portfolio” khi tạo app không đồng nghĩa “không cần Business Verification khi phát hành công khai”. Câu trả lời chính xác cho cấu hình hiện tại là: không bắt buộc portfolio để phát triển/test; có thể bắt buộc verification khi Meta yêu cầu Advanced Access để đưa login cho người dùng bên ngoài app roles. Mỗi app có thể hiển thị yêu cầu khác nhau, nên luôn lấy trạng thái trong **Use cases → Facebook Login → Quyền và tính năng** làm chuẩn.

Trong Supabase **Authentication → Providers → Facebook**, dán App ID vào Client ID và App Secret vào Client Secret. App Secret chỉ nằm trong Supabase Dashboard. Cần cấu hình hai trường riêng biệt trong đúng app Meta:

- **Settings → Basic → App Domains:** chỉ thêm hostname có tên miền cấp cao nhất, không có scheme, path hoặc port, gồm `hinorashi.github.io` và `<project-ref>.supabase.co`. Không thêm `localhost` hoặc `127.0.0.1`; Meta từ chối cả hai ở App Domains.
- **Facebook Login → Settings → Valid OAuth Redirect URIs:** thêm đúng `https://<project-ref>.supabase.co/auth/v1/callback`, không có trailing slash. Không thêm URL GitHub Pages hoặc `localhost:5173` vào trường này vì Facebook chỉ gọi lại Supabase; Supabase mới quay về Vi Vu.

Trước khi kiểm tra, xác nhận trang **Settings → Basic** đang thuộc chính App ID xuất hiện trong `client_id` của URL đăng nhập. Lưu thay đổi ở cả hai màn hình và chờ vài phút nếu Meta chưa áp dụng cấu hình mới.

Để test Facebook local, thêm `http://localhost:5173/` và `http://127.0.0.1:5173/` vào Redirect URLs của **project dev**, không phải project production, và không thêm chúng vào Meta App Domains. Nếu Meta vẫn chặn URL quay về local, kiểm tra flow trên bản deploy production trước; khi cần hoàn tất đăng nhập ngay trong dev server, dùng một HTTPS tunnel riêng cho dev.

Thông tin bắt buộc cho Facebook Basic Settings:

- **App icon 1024×1024:** [app-icon-1024.png](./assets/app-icon-1024.png)
- **Privacy Policy URL:** `https://hinorashi.github.io/vivu/privacy.html`
- **User Data Deletion URL:** `https://hinorashi.github.io/vivu/data-deletion.html`
- **Terms of Service URL:** `https://hinorashi.github.io/vivu/terms.html`
- **Category:** chọn **Education**; nếu dashboard có mục **Travel and Local**, có thể chọn mục đó vì bản đồ di sản. Với mô tả hiện tại, không chọn Games, Business hay Shopping.

Hai URL pháp lý cần được deploy qua GitHub Pages trước khi Facebook kiểm tra. Trang xóa dữ liệu xác thực lại người dùng và gọi `delete_my_data`; migration bổ sung nằm trong [20261201224500_user_data_deletion.sql](./supabase/migrations/20261201224500_user_data_deletion.sql).

#### Google Login

Google là lựa chọn phù hợp để cho người dùng công chúng đăng nhập mà không cần Meta Business Verification:

1. Tạo hoặc chọn một project trong [Google Cloud Console](https://console.cloud.google.com/).
2. Mở [Google Auth Platform](https://console.cloud.google.com/auth/overview):
   - Cấu hình **Audience**.
   - Ở chế độ Testing có thể thêm tối đa các tài khoản test cần thiết; khi cần người dùng công cộng, phát hành OAuth consent screen sang Production theo quy trình Google.
   - Cấu hình **Branding** với tên ứng dụng, email hỗ trợ và các URL:
     - Homepage: `https://hinorashi.github.io/vivu/`
     - Privacy Policy: `https://hinorashi.github.io/vivu/privacy.html`
     - Terms of Service: `https://hinorashi.github.io/vivu/terms.html`
   - Trong **Data Access/Scopes**, chỉ thêm `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
3. Mở **Clients**, tạo **OAuth client ID** loại **Web application**.
4. Thêm **Authorized JavaScript origins**:
   - `https://hinorashi.github.io`
   - `http://localhost:5173` khi phát triển cục bộ
   - `http://127.0.0.1:5173` khi truy cập bằng loopback IP
5. Thêm **Authorized redirect URI** bằng callback lấy trực tiếp từ Supabase **Authentication → Providers → Google**:
   - dạng production: `https://<project-ref>.supabase.co/auth/v1/callback`
6. Copy Google Client ID và Client Secret, rồi bật Google provider trong Supabase và dán hai giá trị đó tại **Authentication → Providers → Google**.
7. Trong Supabase **Authentication → URL Configuration**, giữ:
   - Site URL: `https://hinorashi.github.io/vivu/`
   - Redirect URLs: production root, `admin.html`, `data-deletion.html`, cùng các URL local tương ứng.
8. Deploy Vi Vu và kiểm tra đăng nhập Google từ cả trang bản đồ và trang admin.

Google Client Secret chỉ lưu trong Supabase Dashboard. Không đưa secret này vào `.env.dev`, `.env.prod`, GitHub Actions Variables hoặc mã nguồn. Client ID cũng không cần đưa vào frontend vì `supabase.auth.signInWithOAuth({ provider: 'google' })` gọi flow qua Supabase.

Publishable key thiết kế để dùng ở browser và được RLS bảo vệ. Tuyệt đối không đưa `service_role` key, database password, OAuth client secret hay provider secret vào biến `VITE_*`, GitHub Variables hoặc mã nguồn. Trang admin không có secret riêng: mỗi thao tác vẫn phải vượt qua RLS và `is_feedback_admin()`.

`admins` là allowlist quyền quản trị, còn `profiles` chỉ chứa thông tin hiển thị:

- `auth.users` thuộc schema do Supabase quản lý; không thêm cờ nghiệp vụ vào đó.
- `profiles` không cho browser join trực tiếp khi đọc nội dung công khai; giao diện lấy tên/bí danh/email hiện tại qua RPC giới hạn. Việc thêm `is_admin` vào bảng profile vẫn tăng nguy cơ policy hoặc update code làm lộ/sửa sai cờ quyền.
- `admins` có khóa ngoại tới `auth.users`, không có policy cho browser thêm admin và chỉ user hiện tại được đọc row của mình. `is_feedback_admin()` dùng allowlist này, nên cấp/thu hồi chỉ là thêm/xóa một dòng.
- Quyền admin không phụ thuộc dữ liệu metadata từ OAuth/JWT; nó được quản lý server-side và cascade khi user bị xóa.

#### Các biến Supabase: biến nào thực sự cần?

Kiến trúc Vi Vu hiện tại là **GitHub Pages → Supabase REST/Auth/Realtime trực tiếp**, không có backend riêng. Frontend cần bốn biến Supabase, trong đó hai biến profile/schema là cặp cố định theo mode; hai biến auth provider bên dưới là tùy chọn:

| Biến | Cần trong Vi Vu hiện tại? | Ghi chú bảo mật |
|---|---:|---|
| `VITE_SUPABASE_URL` | Có | Project URL công khai. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Có | Khóa công khai, được quyền Postgres `anon`/`authenticated` và RLS giới hạn. Có thể xuất hiện trong bundle trình duyệt. |
| `VITE_SUPABASE_PROFILE` | Có | `dev` hoặc `prod`; phải khớp mode Vite. |
| `VITE_SUPABASE_SCHEMA` | Có | Luôn là `vivu`; cấu hình khác sẽ dừng build/runtime. |
| `VITE_AUTH_GOOGLE_ENABLED` | Có | `true` bật nút đăng nhập Google; mặc định `true`. |
| `VITE_AUTH_FACEBOOK_ENABLED` | Có | `true` bật nút đăng nhập Facebook; mặc định `false`. Giá trị chỉ hiện nút, không thay thế việc bật provider trong Supabase Dashboard. |
| `VITE_OVERVIEW_AUTO_ROTATE_IDLE_SECONDS` | Có | Số giây chờ trước khi camera Toàn cảnh tự xoay và nhạc nền cùng bắt đầu; mặc định `10`. |
| `VITE_FEEDBACK_PIN_BOUNCE_SECONDS` | Có | Thời gian pin góp ý nảy sau khi chọn tọa độ; mặc định `2`. Dùng `0` để mở form ngay. |
| `SUPABASE_SECRET_KEY` / `service_role` | Không | Bypass RLS, chỉ dùng ở server, Edge Function hoặc job mà bạn hoàn toàn kiểm soát. Không đặt trong `VITE_*`, GitHub Pages bundle hay GitHub Variables. |
| `SUPABASE_PROD_DB_URL` / `SUPABASE_DEV_DB_URL` | Chỉ cho script copy DB | Chuỗi kết nối PostgreSQL phía server; chứa mật khẩu nên đặt trong `.env.dev.local` / `.env.prod.local` hoặc biến terminal, tuyệt đối không đặt trong file env đã theo dõi. Script vẫn nhận `SUPABASE_DB_URL` riêng trong từng file profile. |
| `SUPABASE_JWKS_URL` | Không | URL công khai chứa khóa xác minh JWT; chỉ cần khi một backend riêng tự verify JWT. Supabase client hiện đã nhận, refresh và gửi JWT; Supabase REST/Auth/Realtime tự xác minh. |
| Google/Facebook Client Secret | Không ở frontend | Chỉ lưu trong Supabase **Authentication → Providers**. OAuth Client ID/App ID là thông tin công khai, nhưng trong luồng hiện tại frontend không cần chúng vì Supabase quản lý OAuth. |

`SUPABASE_JWKS_URL` thường suy ra được từ Project URL theo dạng `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json`. Giá trị này không phải secret, nhưng không cần cấu hình cho Vi Vu hiện tại. `SUPABASE_SECRET_KEY` hoàn toàn khác: đây là master key cho dữ liệu, tuyệt đối không đưa vào browser dù đặt tên biến nào.

Hai biến client chỉ **an toàn khi đi kèm RLS đúng**; publishable key không phải cơ chế chống spam hay che dữ liệu. Trong migration hiện tại, guest chỉ đọc feedback/comment `approved`, user chỉ tạo dữ liệu `pending` dưới chính UUID của mình, và thao tác admin phải thỏa `is_feedback_admin()`. Khi thêm bảng hoặc RPC mới phải kiểm tra lại `GRANT`, RLS và tham số đầu vào trước khi deploy.

Không áp cooldown theo tài khoản trong trigger Postgres: người dùng được gửi/bình luận nhiều lần hợp lệ mà không phải chờ một phút. Chống lạm dụng hiện dựa trên OAuth + RLS, giới hạn độ dài, trạng thái pending và kiểm duyệt. Supabase Auth Rate Limits bảo vệ các endpoint đăng nhập; cấu hình tại **Authentication → Rate Limits** thay vì chặn nghiệp vụ góp ý. Nếu lưu lượng tăng tới mức cần quota cho Postgres REST/Reatime, ưu tiên bật giám sát/log, CAPTCHA hoặc dùng Edge Function + rate limiter theo IP/người dùng; không đặt giới hạn giây cứng trong bảng nghiệp vụ. Migration [20261202010500_remove_feedback_write_cooldowns.sql](./supabase/migrations/20261202010500_remove_feedback_write_cooldowns.sql) gỡ các trigger cooldown khỏi project đã triển khai.

Kế hoạch hiện tại đủ dùng với Supabase Free ở quy mô nhỏ: unlimited API requests, 50.000 MAU, 500 MB database, 5 GB egress và 1 GB file storage. Dự án Free có thể tạm dừng sau một tuần không hoạt động; vì vậy cần Pro khi yêu cầu là luôn nóng hoặc dự án đã có lượng truy cập ổn định. Theo dõi dashboard thay vì mở rộng kiến trúc sớm.

### Kiểm duyệt

Trang quản trị có hai khu chính: [góp ý cộng đồng](./admin.html) và [graph nguồn](./admin/graph.html). Góp ý và bình luận được quản lý chung theo thread:

- Checkbox **Đã xử lý**, switch **Hiện/Ẩn**, nút xóa và collapse nằm cùng cụm action trên góc phải.
- Switch toàn cục **Tự duyệt nội dung mới** điều khiển cả góp ý và bình luận. Mặc định tắt; chỉ nội dung sạch tạo sau khi bật mới chuyển `pending → approved`. Nội dung nghi ngờ giữ `pending`, còn nội dung đã gửi không đổi trạng thái.
- Switch gọi RPC chỉ dành cho admin. Client chỉ được insert trạng thái `pending`; frontend chạy luật nhẹ và gửi kèm `moderation_reasons`, còn trigger Supabase chỉ tự duyệt khi switch bật và mảng lý do rỗng.
- Bộ lọc local chạy ở frontend, không gửi dữ liệu ra ngoài và không dùng ML/API. Nó chỉ gắn lý do cho từ tục tĩu/xúc phạm, link/quảng cáo và chuỗi vô nghĩa. Admin thấy lý do ngay trong thread `pending` và là người quyết định cuối cùng.
- Thiết kế này chủ động tin kết quả gửi từ frontend. Request REST thủ công có thể tự tạo mảng lý do rỗng và bỏ qua bộ lọc; đây là rủi ro spam được chấp nhận, còn RLS vẫn chặn ghi trực tiếp trạng thái `approved`.
- Thread có bình luận `pending` tự mở; thread không có nội dung chờ duyệt tự thu gọn. Có nút thu/mở toàn bộ.
- Có filter chip **Ẩn danh**, **Chờ duyệt**, **Đang ẩn**; sort asc/desc theo chờ duyệt, chờ xử lý, thời gian hoặc số bình luận; phân trang 10 thread/trang.
- `pending` nghĩa là chờ duyệt. `rejected` nghĩa là admin chủ động ẩn. Hai trạng thái không được gộp dù cả hai đều không công khai.
- Dashboard tổng hợp số lượng theo trạng thái và địa điểm có nhiều phản hồi.

Nội dung đã xóa biến khỏi giao diện công khai nhưng vẫn hiện trong quản trị dưới nhãn **Đã xóa**. Nội dung ẩn danh chỉ hiện bí danh ở giao diện công khai; admin vẫn được tra danh tính thật để kiểm duyệt/chống lạm dụng. Dữ liệu chưa hiện chỉ người gửi hoặc admin đọc được. Khi bật tự duyệt, bộ lọc local có chủ ý thiên về nhạy thay vì cứng rắn: kết quả nghi ngờ chỉ giữ `pending`, không tự ẩn/xóa nội dung, và admin vẫn quyết định cuối cùng. Bộ lọc chạy trong [feedback-domain.js](./src/feedback-domain.js); trigger Supabase đọc `moderation_reasons` mà frontend gửi để áp chế độ.

Chi tiết kiến trúc, status, hồ sơ tác giả động, UX, pagination và checklist kiểm chứng được tổng hợp trong [KNOWLEDGE.md](./KNOWLEDGE.md#góp-ý-cộng-đồng-trên-bản-đồ-3d).

## FAQ

### Vì sao Supabase báo `Invalid schema: vivu`?

Schema phải được expose trong Supabase hosted. Cấu hình [supabase/config.jsonc](./supabase/config.jsonc) chỉ áp dụng cho Supabase local và không thay đổi project hosted.

Vào **Supabase Dashboard → Project Settings → Data API → Exposed schemas**, thêm `vivu` ở project tương ứng, bấm **Save**, đợi Data API tải lại cấu hình rồi refresh ứng dụng.

### Vì sao đăng nhập Google từ IP LAN quay về trang production?

Nếu mở `http://192.168.1.124:5173/` nhưng sau OAuth hệ thống quay về `https://hinorashi.github.io/vivu/`, Supabase đang bỏ `redirect_to` và fallback về **Site URL** vì URL LAN không khớp Redirect URL allowlist hosted. App đã gửi đúng origin LAN trong request OAuth.

Trong **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs của project dev**, thêm:

- `http://192.168.1.124:5173/`
- `http://192.168.1.124:5173/admin.html`
- `http://192.168.1.124:5173/data-deletion.html`

Chỉ dùng pattern LAN nếu project đó không phục vụ production; ưu tiên liệt kê URL chính xác. Nếu IP LAN đổi theo DHCP, cập nhật IP hoặc dùng hostname DNS nội bộ ổn định. Không thêm IP LAN vào Google Authorized redirect URI; Google chỉ gọi callback Supabase `https://<dev-project-ref>.supabase.co/auth/v1/callback`.

## Tham quan

- **Toàn cảnh:** dùng WASD hoặc phím mũi tên để di chuyển theo hướng nhìn (giữ Shift để đi nhanh), kéo để xoay, cuộn hoặc chụm hai ngón để thu phóng. Các phím cũng hoạt động khi xem toàn tuyến. Chọn nhãn trên bản đồ để ngắm một địa điểm, rồi bấm **Đi bộ** hoặc **Bay** để xuất phát tại đó. Bấm **Toàn cảnh** để lấy lại khung hình chung.
- **Đi bộ / Tự vi vu:** click/chạm một điểm trên mặt đất để tự đi tới đó theo đoạn thẳng; nếu vật cản chắn đường, chức năng dừng để chọn đích gần hơn. Đích trong vòng 30 m dùng neo mặt đất giản dị; ngoài 30 m dùng neo nổi để vẫn nhìn thấy từ xa. Trên PC, click cũng khóa chuột và rê chuột để nhìn quanh bằng chấm ngọc trắng trong vòng kính xanh; Esc hoặc chuột phải thả chuột. Khi trình duyệt không cho khóa, vẫn có thể rê chuột trong bản đồ rồi dùng Esc hoặc chuột phải để thoát. WASD hoặc phím mũi tên tiếp tục điều khiển thủ công; nút **Chạy nhanh** hoặc Shift tăng gấp đôi tốc độ. Tầm mắt cao 1,65 m; không đi xuyên nhà, xuống ao hoặc ra ngoài vùng bản đồ.
- **Bay:** click/chạm để tự bay ngang tới điểm chọn; luôn dùng neo nổi vì cần nhận diện rõ điểm đích từ trên cao. E để lên, Q để xuống. Nút **Bay nhanh** và Shift tăng gấp đôi tốc độ. Có thể đổi qua lại giữa bay và đi bộ; nếu hạ xuống ao hoặc nhà, ứng dụng tìm đất trống lân cận.
- Trên màn hình cảm ứng, chạm để tới điểm, vuốt để nhìn và dùng cụm phím điều hướng, kể cả nút tăng/giảm độ cao khi bay. Sơ đồ nhỏ luôn hướng bắc; mũi tên chỉ hướng nhìn. Ở chế độ toàn cảnh, nó đánh dấu tâm quan sát.
- **Nền → Vệ tinh / Sơ đồ:** thay lớp nền mà không làm đổi vị trí người xem. Lớp vệ tinh mặc định giữ các nét đường, sân và ao OSM để vẫn đọc được ở tầm mắt.
- **Điểm đến:** ngoài các điểm di tích, cảnh quan và góc ảnh, có thể đến ngay **Cổng tam quan**, **Sân chính · bồn hoa, cột cờ**, **Nhà bái đường**, **Nhà trưng bày số 1/2**, **Nhà tưởng niệm · phỏng dựng**, **Giếng Cốc · phỏng dựng**, **Dãy hàng lưu niệm · minh họa**, các nhà trong cụm Làng Sen (xem mục *Tour 360° tham khảo*), **Cây đa · sân vận động**, **Đền làng Sen**, **Hồ phun nước**, **Nút rẽ Quốc lộ 46**, **Bãi xe Làng Sen** hoặc **Bãi gửi xe phía tây**. Chọn nhãn hoặc chọn từ danh sách, kể cả khi điểm nằm ngoài khung nhìn. Chọn góc ảnh từ danh sách sẽ đưa người xem tới ghim ở chế độ đi bộ; điểm phỏng dựng nhà tưởng niệm dùng dấu nhà OSM và vị trí đứng gần góc ảnh.
- **Tuyến từ QL46:** xem toàn bộ đường màu cam (~1,99 km, tính cả đoạn đầu trên quốc lộ) từ [QL.46](https://www.openstreetmap.org/way/52674269), rẽ tại [nút giao](https://www.openstreetmap.org/node/2495059885), qua [đường vào](https://www.openstreetmap.org/way/426084616) và vòng xuyến tới bãi xe. Bấm lại để về làng. Nhãn “Đường vào khu di tích” mô tả chức năng, không phải tên hành chính. Bản đồ không xác định ranh giới khu di tích.
- **Chuyển động cảnh vật:** mặc định **bật chuyển động**. Bấm **Cảnh vật tĩnh** để đóng băng đồng thời người, xe, cờ, mặt nước và vòi phun; bấm **Bật chuyển động** để tiếp tục từ trạng thái đang dừng, không nhảy theo thời gian đã tạm dừng. Có thể chọn cảnh tĩnh khi cần giảm chuyển động. Khi ẩn tab hoặc mở hộp thuyết minh, hoạt cảnh cũng tạm dừng.
- **Xe tham quan:** ô tô, xe máy và xe đạp di chuyển theo chiều đường trên một vòng khép kín quanh làng và trên tuyến vào bãi xe. Bãi gửi xe phía tây theo footprint OSM có ba kiểu xe khách 29 chỗ, hai kiểu xe khách 9 chỗ và bốn kiểu xe con; một số xe đậu cố định, các xe còn lại đi vòng khép kín từ đường vào `way/428481030`/`way/428481341`, qua trục bến `way/428481082`, vòng đường cong `way/428480895` rồi ra bến. Góc rẽ được làm mượt theo waypoint OSM. Hai hàng cây giữa bãi gồm một dải cỏ hẹp cây thưa và một đảo rộng cây rậm, được chỉnh theo góc StarGlobal trên cao “Khu vực cổng ra vào 3”. Xe chạy dùng footprint chữ nhật theo kích thước thực, giữ khoảng cách tối thiểu 3 m với xe chạy và 0,6 m với cảnh tĩnh. Khi gặp xe ngược chiều, xe footprint nhỏ hơn lùi và né sang lề cho xe lớn; sau khi đường thoáng thì nhập làn lại, tránh đứng khóa vô hạn. Xe trong bãi, xe trên đường và người đi bộ dùng chung [bộ tránh va chạm](./src/avoidance.js): gặp người/xe cùng chiều thì dừng chờ hẳn 3 giây (đường đủ rộng thì vượt); gặp ngược chiều thì bên ưu tiên thấp lùi/né ra xa khoảng 5 m, đứng chờ 3 giây rồi nhập lại tuyến, nên không còn giật cục từng khung hình. Đoạn vào/ra chung một làn ở bãi phía tây chỉ cho một xe đi mỗi lượt. Ở chỗ lối đi bộ cắt qua đường hoặc qua làn xe bãi Làng Sen, ô tô, xe máy, xe đạp và xe trong bãi nhường người đi bộ theo cùng quy tắc chờ 3 giây hoặc lùi 5 m, luôn giữ cách người ít nhất 0,4 m. Mặt bãi là bê tông liền khối không vân gạch; số lượng, chủng loại cây và mật độ xe là minh họa, không phải kiểm kê hiện trạng.
- **Bãi xe Làng Sen:** footprint nam theo OSM `way/428480343` được chia thành ba khoảng cỏ/cây song song theo góc nhìn trên cao. Hàng cây được chừa khe để nối lối bộ hành, các ô đỗ nằm ngoài vòng chạy; ba xe di chuyển trên vòng khép kín nối các đường `way/428481157`, `way/428481262`, `way/428481000`, `way/428481462`, `way/428481089` và `way/428481277`. Góc nhìn, đường nối và mật độ mô hình đối chiếu StarGlobal “Khu vực cổng ra vào 4” cùng hai ảnh tham khảo; kiểu xe, số lượng xe đỗ, chủng loại cây vẫn là phục dựng minh họa.
- **Người tham quan:** 109 nhân vật minh họa gồm 73 khách đi bộ ngoài trời, sáu khách vào/ra nhà, tám khách đứng nghe hai hướng dẫn viên cầm cờ hiệu, 14 người ngồi nghỉ trên 10 ghế có sẵn, bốn người giơ máy ảnh và hai sĩ quan an ninh đi tuần. Có thêm 15 mẫu: nữ áo dài; hai trẻ em nam, hai trẻ em nữ; hai thanh niên nam, hai thanh niên nữ; người cao tuổi nam/nữ; người trung niên bộ đội, bác sĩ, nông dân; sĩ quan an ninh. Các mẫu khác nhau về vóc dáng, tóc, quần áo và phụ kiện: nón lá, mũ lưỡi trai, kính, tai nghe, túi đeo, ống nghe… Có 22 tuyến ngoài trời đã kiểm tra trên mặt lát, gồm hồ–cổng, sân chính, các lối tới giếng Cốc và nhà cổ, đình, nhà thờ, nhà Lào, cây đa–sân vận động, đền, bãi xe và nhà văn hóa. Những lối bị bồn cây/vật cản cắt ngang không được dùng làm tuyến đi thẳng. Sáu khách đi qua cửa mở của nhà ông Hoàng Xuân Tiệng, ông Nguyễn Danh Khai và ông Vương Hoàng Mỹ, bước lên nền cao 0,24 m, dừng trong nhà 8–12 giây rồi đi ra; đây là lối và hoạt cảnh minh họa, không xác nhận quy định mở cửa thực tế. Hai sĩ quan tuần tra sân trước và lối đông cây đa, không mang vũ khí. Người ngồi bám hướng và vị trí từng ghế; hướng dẫn viên có thẻ đeo và cử chỉ giới thiệu. Mẫu người do ứng dụng tự dựng, không đại diện cho cá nhân, đồng phục chính thức, nhân sự hay mật độ khách thực tế.
- **Mở Google Maps** mở liên kết địa điểm đã biết hoặc ghim tọa độ của điểm được chọn, không phải tọa độ camera. **Mở ảnh gốc** là liên kết riêng tới [Ao sen](https://maps.app.goo.gl/4wQ4gyhwBeeghNCP7) hoặc [Nhà tưởng niệm](https://maps.app.goo.gl/PazvvMdET4MSbN766). Chỉ mở Google khi người xem bấm liên kết; không cần khóa API. Để thêm liên kết chia sẻ chính thức cho một điểm, đặt `mapsUrl` trong [danh mục điểm đến](./src/places.js); `photoUrl` chỉ dành cho ảnh.
- **Nguồn vị trí:** [Đình làng Sen](https://dulichnamdan.nghean.gov.vn/vi/dinhlangsen) và [Nhà thờ họ Nguyễn Sinh](https://dulichnamdan.nghean.gov.vn/vi/nhathonguyensinh) dùng tọa độ công bố trên Cổng du lịch Nam Đàn. Đây là ghim tham quan, không phải ranh giới kiến trúc đã đo. Nhà văn hóa Kim Liên đánh dấu [khuôn viên theo OSM](https://www.openstreetmap.org/way/446762236); vị trí, kích thước và hình dáng nhà trong khuôn viên là ước tính, chưa xác minh từ ảnh thực địa. Nhà cụ Nguyễn Sinh Sắc ([cổng du lịch](https://dulichnamdan.nghean.gov.vn/vi/nhacunguyensinhsac)) được đặt theo tọa độ ảnh 360° bên trong nhà của VR360, vì OSM chưa có dấu nhà; sai số có thể vài chục mét.

### Phục dựng từ ảnh thực địa

#### Mặt đường và mạng đi bộ

Trong phạm vi mô hình cụm **Làng Sen** (không phải toàn bộ các cụm di tích Kim Liên ngoài bản đồ), đường OSM, sân chính, bãi xe và các nhánh tiếp cận được dựng bằng mặt lát có chi tiết ở tầm mắt:

- Đá/gạch **ngà sáng**, mạch nhỏ và xếp so le cho sân, cổng, lối đi bộ và vỉa hè; bê tông chia ô cho đường nội bộ, lối ven hồ và sân nhà văn hóa. Đường xe chạy chính giữ màu nhựa, không lát gạch toàn bộ lòng đường.
- Lối ven hai hồ sen rộng minh họa 2,2 m, các khoảng lát trước sáu ghế đá và nhánh nối ra đường chung; cỏ được chừa khỏi phần lát. Vỉa hè 1,5 m trên một số đường bao, đường phía bắc và gần vòng xuyến là **phỏng dựng**, không suy diễn mọi tuyến đường đều có vỉa hè.
- Rà soát kết nối từ bãi xe tới **36 điểm đến**, gồm cổng–sân–các nhà tưởng niệm/trưng bày, hội trường, các điểm dịch vụ và vệ sinh, hồ phun nước, hồ sen–giếng Cốc, các nếp nhà, đình, nhà thờ, cây đa–sân vận động, đền và nhà văn hóa. Hai ghim góc ảnh và nút QL46 không phải đích bắt buộc của mạng nội bộ. Nhánh tới nhà cụ Nhậm và cụm dịch vụ phía tây đi vòng mặt bằng nhà, không xuyên nhà; điểm đứng hội trường tránh bồn cây. Các nhánh dịch vụ là phỏng dựng, không xác nhận lối đi thực địa.
- Mặt lát được cắt theo nhà, nước, bồn cây, tường, tiện ích và thân cây; giữ các lỗ/đảo OSM. Cây OSM và bụi tre/cau trang trí dùng footprint va chạm chung trong [map.js](./src/map.js). Cây nền suy luận không mọc giữa các lối lát mới.

Vị trí đường/sân gốc theo OSM, tham khảo bề mặt bê tông ở [hồ sen](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node57) và đá lát sáng ở [cổng tam quan](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node54), [sân chính](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node60). **Bề rộng, nhánh nối thiếu trong OSM, vỉa hè, khoảng nghỉ và vật liệu chưa xác minh là ước tính/minh họa**, không phải khảo sát hoặc hướng dẫn tham quan thực địa. Không sử dụng ảnh tour làm texture.

[walkways.js](./src/walkways.js) cung cấp các mặt bằng và `contains(x, z)` để phân biệt vùng lát có thể đứng với cỏ/nước/vật cản; [paving.js](./src/models/paving.js) dựng cùng dữ liệu thành ba mesh vật liệu. Kiểm thử flood-fill trên lưới 0,5 m kiểm tra khoảng trống bán kính 0,3 m ở tâm và tám hướng, từ bãi xe tới từng điểm đứng và khoảng nghỉ trước ghế. [Bố trí người](./src/people-layout.js) dùng các tuyến cố định đã kiểm tra cả lượt đi, lượt về và vòng quay đầu; **chưa có navmesh, tìm đường động hoặc tránh nhau theo đám đông**. Nhân vật là trang trí, không thêm vật cản động cho camera WASD. Chế độ WASD vẫn cho đi trên đất/cỏ trống như trước; không bị ép vào mặt lát.

Chạy kiểm tra riêng: `node --test test/walkways.test.js`. Mẫu `createPavedPath` với hai style `classic`/`ivory` cũ vẫn được giữ để tái sử dụng; cảnh dùng mặt lát chung để tránh dựng chồng các lối cũ. Khi nhập lại OSM, script giữ thêm `surface`, `width`, `sidewalk`, `access`, `foot`; đường có cấm đi bộ hoặc quyền truy cập riêng không được tự đưa vào mạng tham quan.

#### Công trình và cảnh quan

Nhà năm gian, mái tranh, phên tre và nhà ngang tham khảo [ảnh Báo Nghệ An](https://baonghean.vn/binh-yen-nhung-nep-nha-tranh-noi-que-bac-10198832.html). Nhà tưởng niệm tham khảo mái ngói hai tầng, cột gỗ, bậc đá và chậu cây trong [ảnh Toplist Nghệ An](https://toplistnghean.vn/du-lich/nha-tuong-niem-chu-tich-ho-chi-minh) và [Bảo tàng Hồ Chí Minh](https://baotanghochiminh.vn/le-ky-niem-60-nam-bac-ho-ve-tham-que-lan-thu-hai-va-khanh-thanh-nha-tuong-niem-chu-tich-ho-chi-minh.htm). Đình và nhà thờ tham khảo ảnh ở [Đình làng Sen](https://dulichnamdan.nghean.gov.vn/vi/dinhlangsen), [Nhà thờ họ Nguyễn Sinh](https://dulichnamdan.nghean.gov.vn/vi/nhathonguyensinh) và [Kim Lien Monuments Park, Liftold / CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:Kim_Lien_Monuments_Park.JPG). Ảnh chỉ được xem để tham khảo, không nhúng vào ứng dụng.

Cụm khu tưởng niệm được nhận diện lại bằng tọa độ các ảnh 360° mặt đất của [VR360](https://vr360.com.vn/projects/ditich-langkimlien-vr360/) (xem mục *Tour 360° tham khảo*): [way 241936043](https://www.openstreetmap.org/way/241936043) — OSM ghi là nhà cụ Phó bảng — thực ra chứa ảnh **Nhà bái đường**; [way 428165580](https://www.openstreetmap.org/way/428165580) chứa ảnh bên trong **Nhà tưởng niệm**; [way 428165586](https://www.openstreetmap.org/way/428165586) và [way 428165582](https://www.openstreetmap.org/way/428165582) là **Nhà trưng bày số 1, 2**. Cổng tam quan, bồn hoa “LÀNG SEN QUÊ BÁC”, cột cờ và hàng cây cảnh được đặt trên trục sân suy ra từ các mặt bằng và ảnh này; kiến trúc phỏng dựng theo ảnh flycam và ảnh mặt đất của tour. Hướng hiên, tỉ lệ, bố trí, chi tiết khuất và nhà văn hóa đều có phần suy đoán; không dùng bản đồ này để khảo sát di tích.

Đợt bổ sung cảnh quan:

- **Giếng Cốc:** tham khảo [ảnh và mô tả Báo Nghệ An, 12/06/2024](https://baonghean.vn/gieng-coc-noi-gan-bo-nhung-ky-niem-thoi-nien-thieu-cua-bac-10273945.html): lòng chảo rộng hơn 8 m, bờ đá và lối bậc xuống nước. Mô hình có lòng giếng thấp hơn mặt đất, mặt nước và bậc đá; vị trí đặt theo ảnh 360° VR360 node4–5 (cạnh ao, gần nhà cụ Sắc), **độ sâu hiển thị và mực nước chưa xác minh**. Vùng miệng được khoét khỏi nền và chặn đi bộ để không có mặt đất xuyên giếng.
- **Nếp nhà và cây:** thêm một nhà tranh ba gian minh họa trên dấu nhà OSM chưa tên, cau lá xẻ và bụi tre có đốt, dựa trên không khí sân vườn trong [ảnh các nếp nhà Làng Sen](https://baonghean.vn/binh-yen-nhung-nep-nha-tranh-noi-que-bac-10198832.html). Bài có cả ảnh Hoàng Trù; không chuyển tọa độ hoặc nhận dạng nhà ở Hoàng Trù thành nhà ở Làng Sen. Vị trí các cây bổ sung là trang trí, không phải kiểm kê thực địa; vẫn giữ cây OSM và tránh thêm đỉnh tán suy luận trùng cây trang trí.
- **Hàng lưu niệm:** tái sử dụng một mẫu gian hàng cho năm dấu nhà cạnh bãi xe phía tây, thêm quầy, mái che, nón, chậu, sách và biển tên chung. [Visit Nghệ An](https://visitnghean.gov.vn/tin-tuc/dau-an-lang-sen-qua-luu-niem-goi-nho-bac-ho-va-que-huong) cung cấp bối cảnh về quà lưu niệm, **không xác thực kiến trúc quầy hay công năng từng dấu nhà**. Đây không phải tên hoặc quảng cáo cho cửa hàng có thật.
- **Ao:** mặt nước và gợn nước theo các đường bờ OSM, tôn trọng đảo/lỗ trong đa giác. Hai ao `way/428166830` và `way/428166826` có cụm lá, thân và hoa sen minh họa. Không suy ra mùa hoa hay mật độ sen từ ảnh Sentinel‑2.
- **Hồ sen cạnh giếng Cốc:** điểm đến riêng theo GPS ảnh mặt đất [VR360 node57](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node57), giữa hai hồ [OSM 428481681](https://www.openstreetmap.org/way/428481681) và [428481677](https://www.openstreetmap.org/way/428481677), không phải hồ phun nước hay ghim ảnh Google Maps cũ. Bổ sung hơn 3.000 lá nổi/lá cao, hơn 500 hoa nở/nụ/gương, lan can xanh kiểu tre giằng chéo quanh hồ phía bắc, sáu ghế đá, bốn thùng rác xanh nắp vàng, 16 cây cao thấp và chín thảm cỏ có cọng cỏ 3D, gồm dải cỏ men bờ. Bờ hồ, lan can, thùng rác và cây rợp bóng được đối chiếu qua nhiều hướng node57; mật độ sen, ghế, cây, thảm cỏ và vị trí từng tiện ích là **phỏng dựng/minh họa**, không suy ra mùa hoa hoặc số lượng cây thật. Chừa lối đi giữa hai hồ, không phủ cỏ lên mặt nước, nhà hoặc đường OSM.
- **Cụm lối đi ba nếp nhà, hồ sen và Giếng Cốc:** ba nhánh từ hồ qua Giếng Cốc tới nhà ông Vương Hoàng Mỹ, ông Nguyễn Danh Khai và nhà cụ Nguyễn Sinh Sắc được khóa lại bằng tọa độ ảnh VR360 node32, node23 và node24–26. Góc ảnh trên cao bổ sung cho thấy nhóm nhà xoay theo lối đi, không cùng trục 0°; cảnh xoay đồng bộ footprint nhà, gian bếp, sân, hàng rào, cây và biển thay vì chỉ đổi hướng mái. Các góc StarGlobal “Vương Hoàng Mỹ 1/3”, “Nguyễn Danh Khai 1/2” và “Nguyễn Sinh Sắc 1/2/6” cho thấy ngõ đất gạch đỏ hẹp, rẽ theo khe cổng, dọc hai bên là tre, cau, bụi rậm, hàng rào mây/tre thấp và cổng sân; không phải đường bê tông thẳng. Vị trí từng cây, chiều dài rào, độ rộng lối và biển giới thiệu vẫn là **ước tính/minh họa**, không xác nhận ranh giới thực địa.
- **Ẩn nhãn để đối chiếu hình:** mở **Tùy chọn → Ẩn toàn bộ nhãn** để tắt đồng thời nhãn địa điểm, nhãn tuyến và marker góp ý; cảnh 3D, biển vật lý và các control tham quan vẫn giữ nguyên.

Mô hình công trình chủ yếu được dựng bằng hình học Three.js; các tài nguyên chung sau được đóng gói cục bộ, không phải bản quét di tích:

- [Bamboo Fence Panel](https://poly.pizza/m/dVwByrifEmj), Jarlan Perez, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): dùng làm phên, đã đổi màu và tỷ lệ.
- [Large Pot](https://poly.pizza/m/svKwC59PIO), Isa Lousberg, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): dùng làm chậu cây, đã đổi tỷ lệ.
- Vật liệu Poly Haven, [CC0](https://polyhaven.com/license): [Thatch Roof Angled](https://polyhaven.com/a/thatch_roof_angled) của Dimitrios Savva và Rob Tuytel; [Bamboo Wall 03](https://polyhaven.com/a/bamboo_wall_03) và [Clay Roof Tiles](https://polyhaven.com/a/clay_roof_tiles) của Amal Kumar.

Một ảnh chia sẻ có ích để đối chiếu kiểu mái, cửa và vật liệu; nó không cung cấp chiều sâu, tỷ lệ tuyệt đối hay mặt sau bị khuất. Vi Vu chỉ liên kết tới ảnh Google Maps, không trích ảnh, Street View hay lưới 3D của Google để tái tạo công trình. Nếu tác giả cho phép sử dụng, lấy **ảnh gốc trực tiếp từ tác giả** theo phạm vi quyền đã thống nhất.

Để làm mô hình sát thực hơn, chụp nhiều góc quanh cùng một công trình (khi được phép), giữ các phần kề nhau chồng lấn khoảng 70–80% và đo ít nhất một kích thước thật để đặt tỷ lệ. Dùng [COLMAP](https://colmap.github.io/tutorial.html) hoặc Meshroom để khớp ảnh và dựng lưới, kiểm tra lại kích thước độc lập, sửa các phần khuất trong Blender, rồi xuất GLB theo mét cho Three.js. Với ao sen, mặt nước phản chiếu và lá chuyển động khó khớp ảnh; nên đo đường bờ, dùng ảnh để đối chiếu thực vật thay vì coi mặt nước là một vật thể tĩnh.

### Blender

1. Kiểm tra: `npm run blender -- --check` in phiên bản và xuất thử khối lập phương thành GLB hợp lệ. Script tìm Blender theo biến môi trường `BLENDER`, rồi `C:\Program Files\Blender Foundation\Blender *\blender.exe`, rồi PATH.
2. Dựng theo quy ước: 1 unit = 1 m, đáy đặt ở Z=0 của Blender, mặt tiền hướng −Y của Blender (thành +Z sau khi exporter đổi trục sang +Y lên). Áp dụng scale/rotation (Ctrl+A) trước khi xuất.
3. Xuất: `npm run blender -- model.blend assets/ten-mau-v1.glb` (chạy [blender-export.py](./scripts/blender-export.py) không giao diện, áp modifier, bỏ camera/đèn, không nén Draco vì bộ nạp không cấu hình Draco). Tệp GLB đã có sẽ không bị ghi đè; đổi thiết kế thì xuất tên `-v2`.
4. Tích hợp: import URL GLB trong [bộ nạp tài nguyên](./src/heritage-assets.js), dùng `model(...)` của bộ dựng trong một factory/variant mới ở `src/models/*`, thêm test render và ghi giấy phép.

## Module mô hình tái sử dụng

Hình học không chứa tọa độ Làng Sen. Các factory trả về `THREE.Group` theo mét, nền ở Y=0, mặt trước hướng +Z; có thể đặt, xoay, thu phóng hoặc `clone(true)` trong cảnh khác.

- [Nhà cửa](./src/models/buildings.js): `createBuilding(style, width, depth, assets)` với các mẫu `thatch`, `thatch-open` (nhà tranh có cửa mở thật và hai bậc lên nền), `kitchen`, `memorial`, `dinh`, `nhatho`, `vanhoa`, `baiduong`, `trungbay`, `memorial-v2`, `ngoi-tre` (khung phên tre mái ngói), `nha-go` (nhà gỗ mái ngói, hồi trát vữa), `loren` (lò rèn), `lao` (nhà sàn Lào hai tầng mái), `den` (đền nhỏ có tường sân, cổng sắt) — danh sách `buildingStyles`. [Thông số cửa](./src/house-access.js) dùng chung cho hình học, hành lang va chạm, mặt lát và cao độ người/camera; chỉ hành lang cửa được mở, phần còn lại của nhà vẫn chặn đi bộ. Khi đổi thiết kế, thêm biến thể mới (vd. `memorial-v2`) thay vì sửa hay xóa mẫu cũ.
- [Cây và đồ vật](./src/models/scenery.js): `createPalm`, `createBamboo`, `createBanyan` (cây đa có bia đá, bồn bó vỉa), `createPitch` (sân bóng, khung thành), `createFountain(radius, basin)` (vòi phun, có hoặc không bể lan can), `createVillageWell`, `createKiosk`, `createSign`, `createGate` (cổng tam quan, kèm `gateBlocks` để tạo va chạm mà vẫn đi qua ba cửa), `createFlowerBed` (bồn hoa chữ + cột cờ), `createFlag` (quốc kỳ tỉ lệ 2:3, sao vàng chính giữa, bán kính bằng 1/5 chiều dài; sóng gió chạy trên GPU theo đồng hồ `wind` và dừng cùng nút **Cảnh vật tĩnh**), `createBonsai`. Biển hỗ trợ xuống dòng; cần Canvas 2D của trình duyệt.
- [Người tham quan](./src/models/people.js): `createPerson(role, variant = 'classic')` trả về mẫu độc lập với các vai `walker`, `guide`, `seated`, `photographer`; `personVariants` liệt kê mẫu gốc và 15 mẫu bổ sung. Mẫu `classic` giữ nguyên thiết kế cũ. `posePerson` điều khiển khớp chân/tay, giữ bàn chân nằm ngang khi bước; người cao tuổi bước nhẹ hơn, áo dài có hai tà chuyển động riêng. Trẻ em có chiều cao khoảng 1,3–1,4 m và đầu lớn hơn theo tỷ lệ. Các mẫu người cao tuổi cũng được đặt ngồi nghỉ đúng mặt ghế. [Bộ hoạt cảnh](./src/people.js) gom instancing theo vai và mẫu: 109 người trong 159 mesh, khoảng 101.000 tam giác, dùng chung vật liệu màu đỉnh; người ngồi/chụp ảnh được ghép thành mẫu tĩnh, không tạo từng mesh riêng cho từng người. [Bố trí tuyến](./src/people-layout.js) tái sử dụng lối tiếp cận đã lát, giữ hai chiều đi/quay đầu liên tục và có thời gian dừng riêng khi vào nhà. Nhân vật không đổ bóng vào bản đồ bóng tĩnh để tránh bóng bị lưu tại vị trí cũ. Không cần thêm thư viện hoặc tài nguyên bên ngoài.
- [Mặt nước và nền](./src/models/water.js): `createPond(rings, { lotus, seed, lotusStyle })` nhận đa giác X/Z, vòng đầu là bờ ngoài, các vòng sau là đảo; `lotusStyle: 'detailed'` dùng mẫu sen mới, mặc định `classic` giữ mẫu cũ. Cùng `createGroundGeometry(bounds, holes)` để khoét miệng giếng mà giữ UV đúng với bản đồ.
- [Hoa sen](./src/models/lotus.js): `createLotus(stage)` có hoa nở (`open`, 27 cánh cong ba lớp, màu chuyển từ hồng nhạt tới đầu cánh, nhị và đài sen), nụ (`bud`) và gương (`seedpod`); `createLotusLeaf()` có phiến lá lõm, mép lượn và gân tỏa tia. `createLotusPatch(sites)` ghép các vị trí, tỉ lệ và góc xoay thành `InstancedMesh`, dùng chung hình học thay vì tạo mesh cho từng bông. Đây là tạo hình thủ tục minh họa, không phải quét thực vật.
- **Sen phủ hồ:** `createPond(rings, { lotus: true, lotusStyle: 'meadow' })` giữ hai kiểu `classic`/`detailed`, thêm thảm sen cao thấp dày, kiểm tra khoảng cách tới bờ và đảo trước khi trồng. `createRaisedLotusLeaf()` thêm cuống cong cho lá cao; `createLotusPatch(sites, { detail: 'field' })` giảm phân đoạn cho trồng đại trà nhưng giữ cánh ba lớp và gân lá, mặc định `full` giữ mẫu cũ. Mỗi hồ dùng tối đa 16 mesh cho toàn bộ cụm sen.
- [Cảnh quan hồ sen](./src/models/pond-garden.js): `createPondRail(length)`, `createLitterBin()` và `createPondLawn(width, depth, seed)` là các factory độc lập, tái sử dụng được. Ghế đá dùng lại `createEntranceProp('bench')`; các bản sao ghế/thùng rác và cây dùng chung geometry/material. Cọng cỏ dùng instancing, nhận bóng nhưng không đổ bóng từng cọng. Lan can, thân cây và tiện ích có footprint trong bản đồ; thảm cỏ vẫn đi qua được.
- [Hồ phun nước](./src/models/fountain-garden.js): `createFountainGarden(width, depth, { planting, paving })` giữ lại `createFountain` cũ; `paving: 'ivory'` dùng gạch ngà sáng, mặc định `classic` giữ sân lát cũ. Mặt bằng dùng [OSM way 428166830](https://www.openstreetmap.org/way/428166830), hoa sen bốn cánh, lan can, hoa lá và sân lát tham khảo VR360 node66 và node158. Lòng hồ, độ sâu, kết cấu và các phần khuất là phỏng dựng, không phải số đo; nền được khoét theo mặt bằng và hồ chặn đi bộ. Sóng và tia nước dừng cùng nút **Cảnh vật tĩnh**.
- [Cây khuôn viên](./src/models/garden-trees.js): `createGardenTree(species, height, seed)` có bàng (`bang`, tán phân tầng), phượng (`phuong`, tán rộng có hoa), đại (`dai`, thân phân nhánh thấp, hoa trắng) và cau (`cau`, tái sử dụng `createPalm`). Các bản sao dùng chung geometry/material, khác kích thước, góc xoay và dáng tán theo seed cố định. Cụm hồ, lối vào và hàng quán dùng 22 vị trí bất quy tắc, có va chạm thân cây và lọc cây nền trùng chỗ. Tham khảo StarGlobal các góc cổng ra vào [1](https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/?startscene=scene_khu-vuc-cong-ra-vao-view_(1)), [8](https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/?startscene=scene_khu-vuc-cong-ra-vao-view_(8)), [9](https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/?startscene=scene_khu-vuc-cong-ra-vao-view_(9)), [10](https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/?startscene=scene_khu-vuc-cong-ra-vao-view_(10)); chủng loại và từng vị trí là **minh họa**, không phải kiểm kê thực vật. Hồ đang dùng `{ planting: 'lotus-v2' }` với sen mới dày theo cụm, bụi hoa cao thấp ngẫu nhiên có seed; hai mẫu `classic` (mặc định) và `lush` vẫn dựng được.
- [Lối hồ – cổng tam quan](./src/models/entrance-garden.js): `createPavedPath(points, width, { style })` lát theo đường gấp khúc trong hệ local. `style: 'ivory'` dùng gạch chữ nhật ngà sáng, lát so le nửa viên, ron sáng khoảng 4 mm; tuyến hồ–cổng, sân tưởng niệm và sân quanh hồ dùng mẫu này. Mặc định `classic` vẫn giữ thiết kế cũ. `createEntranceProp(kind, label)` tạo bảng khung đỏ (`exhibit`), biển chỉ hướng (`direction`), ghế đá (`bench`) và bồn hoa (`planter`). Tuyến bám [đường OSM 428165938](https://www.openstreetmap.org/way/428165938), nối vào cổng đã định vị; kiểu sân đá, tán cây và khung bảng tham khảo [VR360 node54](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node54). Bổ sung sáu cây lớn nhỏ không đối xứng, bốn bảng chữ, hai biển hướng, hai ghế và sáu bồn hoa, có va chạm và giữ lối đi liên tục rộng ít nhất 2,8 m. **Vị trí, chủng loại, đồ trang trí và nội dung chữ là minh họa**; không sao chép ảnh triển lãm trong tour. Mẫu cũ của cổng và biển vẫn được giữ.
- [Cổng, tường và sân tưởng niệm](./src/models/memorial-garden.js): các factory mới `createMemorialGate`, `createMemorialFence(length)`, `createGardenBorder(length)`, `createCourtPlanter('bonsai' | 'lotus', seed)`, `createCourtLamp` và `createMemorialFlowerBed(width, depth)` giữ nguyên các mẫu cổng, chậu và bồn hoa cũ. Cổng đá có ba lối mở, cánh cửa đỏ mở vào trong, ô trang trí nổi và mái ngói thấp xanh xám; tường chia ô và nắp trụ tham khảo [VR360 node54](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node54). Các đoạn tường bên, phía sau **phỏng dựng theo khoảng bao sân OSM**, không phải ranh giới hành chính hay hàng rào đã khảo sát của toàn Khu di tích Kim Liên. Bốn lối mở bên/sau giữ thông tuyến, gồm lối theo [OSM way 428481339](https://www.openstreetmap.org/way/428481339).
- **Sân chính:** lát các khoảng sân và đường bên bồn cây, không phủ lên nhà hoặc vườn OSM. Bốn bồn có bó vỉa và hàng cây thấp chặn đi xuyên; đi vòng theo hai lối bên rộng thông thoáng ít nhất 2,8 m, điểm đứng bồn hoa được chuyển ra lối ngang. Bổ sung chậu men xanh viền vàng, bonsai nhiều tầng, chậu sen, hai ghế, sáu đèn cầu và bảy cây khác loài/kích thước; bồn hoa có sen trang trí và cờ dùng lại hiệu ứng gió. Kiểu dáng tham khảo [VR360 node60](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node60), vị trí từng cây, đồ vật, họa tiết và tỉ lệ vẫn là minh họa. Bản sao chậu/cây dùng chung geometry và material.
- [Cây đa riêng của sân chính 04](./src/models/courtyard-banyan.js): `createCourtyardBanyan(size = 18, seed = 62)` thay cây bàng minh họa giữa sân bằng thân đa chạc, cành ngang lớn, rễ bạnh/rễ buông, cột chống và tán rộng bất quy tắc. Lá nhỏ dùng chung hình học qua `InstancedMesh`. Bồn vuông bó đá nhiều gờ, viền cây cắt thấp, cây cảnh góc bồn, hoa nhỏ và bia minh họa tham khảo [VR360 node62](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node62); neo vào [OSM way 428166825](https://www.openstreetmap.org/way/428166825). Cạnh bồn 18 m, hình dáng, vị trí từng rễ/cột chống và trang trí là **ước lượng**, không phải số đo hoặc xác nhận lịch sử của cây. Bồn có footprint riêng chặn đi xuyên, không chồng thêm viền bồn cũ; hai lối bên và điểm đứng sân chính vẫn thông. Đây **không phải cây đa sân vận động**, và các factory cây cũ vẫn giữ nguyên.
- [Cây đa sân vận động](./src/models/banyan-v2.js): `createBanyanV2(seed)` có thân nhiều gân, rễ bạnh, cành cong, rễ buông bất quy tắc và tán lệch theo seed cố định; thêm bồn tròn, viền đá, bia và biển xanh theo [VR360 node176](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node176). Bồn/rễ chặn đi bộ, vành lát bên ngoài vẫn đi được. Dáng cây, vị trí và kích thước là phỏng dựng; nội dung bia tự viết, không sao chép văn bản trên ảnh. `createBanyan` cũ vẫn dựng được.
- [Chi tiết sân trong](./src/models/courtyard-details.js): `createCourtyardDetail(kind, options)` bổ sung mẫu `lamp` (cột đèn ba cầu, không tạo nguồn sáng động), `planter` (chậu đá đa giác viền vàng, cây `dai`/`tung`/`giay`, tùy chọn `height`, `seed`), `incense` (lư đồng ba chân, lòng lõm, quai cong và chân hương) và `steps` (ba bậc đá, lan can dốc và trụ đầu). Mỗi mẫu trả về `THREE.Group` theo mét để tái sử dụng; mẫu đèn/chậu cũ vẫn giữ nguyên. Hình dáng chậu, cây cắt tầng, cây đại và hoa giấy tham khảo [node60](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node60), [node62](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node62). Bổ sung 14 cây đất cao thấp, sáu cột đèn, bốn chậu cây và hai lối bậc bên hiên bái đường, tất cả trong tường bao sân tưởng niệm. **Loài cây, số lượng, vị trí là minh họa; lư hương và các bậc phụ chưa được xác minh trong ảnh thực địa.** Các đế, bậc và thân cây có footprint trong bản đồ; bậc/hiên là vật cản, chưa mô phỏng đi lên. Hai lối vòng bồn cây, lối qua cổng và các điểm đứng vẫn thông.
  Hai kiểu cây mới `tung` (tùng cắt tầng) và `giay` (hoa giấy) cũng dùng được độc lập qua [createGardenTree](./src/models/garden-trees.js), cùng quy ước chiều cao và seed như các loài cũ.
- [Bộ dựng nội bộ](./src/models/builder.js) gộp hình học màu và dùng chung material. GLB được nạp một lần bằng [bộ nạp tài nguyên](./src/heritage-assets.js); các bản sao phên/chậu dùng chung geometry và material.
- [Bố trí địa điểm](./src/heritage.js) và [dữ liệu bố trí](./src/village-layout.js) mới biết tọa độ, hướng nhìn và dấu nhà OSM. Va chạm được tạo trong [bản đồ](./src/map.js), không phụ thuộc việc đổi hình thức mô hình.
- [Mẫu ô tô](./src/models/vehicles.js), [vạch ô đỗ](./src/models/parking-bay.js) và [hoạt cảnh hai bãi](./src/parking.js) dựng theo mét, mặt trước hướng +Z. Bề mặt bê tông phẳng dùng kiểu `smooth-concrete`; các xe đỗ, đảo cỏ và gốc cây có footprint va chạm trong bản đồ. Xe chạy giữ 3 m với nhau và 0,6 m với cảnh tĩnh bằng footprint chữ nhật xoay theo hướng xe. Khi gặp xe lớn hơn trong đoạn hẹp, xe nhỏ lùi/né vào vị trí an toàn rồi nhập lại làn; test mô phỏng dài phải bắt được cả overlap lẫn deadlock. [Bố trí](./src/village-layout.js) giữ `westParkingSite` và `langSenParkingSite` độc lập; controller chỉ chung thuật toán, không trộn footprint hoặc tuyến.

```js
import { createBuilding } from './src/models/buildings.js';
import { createPalm } from './src/models/scenery.js';
import { createPond } from './src/models/water.js';

const house = createBuilding('kitchen', 9, 5, heritageAssets);
house.position.set(20, 0, -10);
house.rotation.y = Math.PI / 2;
scene.add(house);

const palm = createPalm(8);
const secondPalm = palm.clone(true);
secondPalm.position.x = 6;
scene.add(palm, secondPalm);

scene.add(createPond([[[-8,-5],[8,-5],[8,5],[-8,5],[-8,-5]]], { lotus: true }));
```

Thêm mesh vào cảnh không tự tạo va chạm: khi bố trí nhà/ao mới, phải khai báo mặt bằng tương ứng trước khi tạo danh sách chướng ngại trong bản đồ. Khi chỉ xóa một bản sao, không `dispose()` geometry/material đang được các bản sao khác dùng chung. `npm test` kiểm tra tái sử dụng mô hình, đảo trong ao, miệng giếng, UV nền và các luồng tham quan hiện có.

## Knowledge graph nguồn tham chiếu

Mở **Graph nguồn** trên thanh đầu trang quản trị, hoặc **Tra cứu graph nguồn** ở từng điểm đến. [Trang graph](./admin/graph.html) tìm tên có/không dấu và ID, lọc nguồn/mức chắc chắn, liệt kê điểm chưa ánh xạ; chọn node để tra ngược từ một góc tour về các điểm Vi Vu sử dụng nó. Sơ đồ lân cận hiển thị tối đa 24 quan hệ cho dễ đọc, danh sách bằng chứng bên dưới luôn đầy đủ. Bộ lọc chỉ áp dụng danh sách kết quả; **Chưa ánh xạ** xét riêng nguồn đang chọn. Có thể trở lại cảnh bằng `?place=<ID điểm đến>`.

Chọn **JSON** thay SQLite/WAL vì ứng dụng được phục vụ tĩnh, danh mục còn nhỏ và cần xem lịch sử/diff trong Git; không cần máy chủ hay dependency mới. Tham khảo pipeline trích xuất → phân giải → truy vấn của [CodeGraph](https://github.com/colbymchenry/codegraph) và mô hình node/edge + nguồn/bằng chứng của [Graphify](https://github.com/Graphify-Labs/graphify/blob/main/ARCHITECTURE.md), không sao chép hoặc cài hai công cụ.

- **Dữ liệu đầu vào:** danh mục Vi Vu từ [places](./src/places.js), 147 điểm chụp [VR360](./assets/panoramas.json), 160 scene đang hoạt động của [StarGlobal](./assets/starglobal-scenes.json). Chỉ lưu ID, tiêu đề, GPS điểm chụp, ngày lấy metadata và liên kết; không tải ảnh/tile. `null` ghi rõ dữ liệu nguồn không công bố/chưa phân loại.
- **Biên tập:** sửa [place-links.json](./assets/place-links.json), không sửa trực tiếp kết quả sinh. Mỗi ánh xạ chỉ rõ địa điểm, tour, `scenes` hoặc `prefix`, quan hệ, mức chắc chắn, cách trích xuất và bằng chứng. Prefix chọn nhóm góc do nguồn đặt tên, không xác nhận mọi ảnh đều thấy toàn bộ công trình. Tên kỹ thuật có thể cũ hoặc sai: scene có ID nhắc nhà thờ nhưng tiêu đề lại là cây đa; không ghép chỉ bằng ID hoặc GPS gần nhất.
- **Kết quả:** [place-graph.json](./assets/place-graph.json) gồm `version`, `nodes`, `edges`. Node có ID ổn định `vivu:<placeId>`, `vr360:<nodeId>`, `starglobal:<sceneId>` hoặc `tour:<provider>`. Quan hệ `depicts` thể hiện địa điểm, `nearby` chỉ cùng khu vực, `appearance_reference` chỉ tham khảo hình dáng, `part_of` nối điểm chụp vào tour. Ghim ảnh được giữ riêng với vai trò `photo_pin`, không biến thành tâm công trình.
- **Độ chắc chắn:** `confirmed` = đã đối chiếu, `approximate` = ước lượng, `unverified` = cần xác minh. `EXTRACTED` / `INFERRED` mô tả **cách tạo quan hệ**, độc lập mức chắc chắn: một liên kết `tour360` được trích từ mã nguồn chưa tự chứng minh đúng mọi chi tiết trong ảnh. Mỗi edge có `evidence`, `sourceFile`, `sourceLocator` để truy lại nguồn.
- [Module graph](./src/place-graph.js) kiểm tra ID, đầu quan hệ, GPS và deep-link; cung cấp tìm kiếm, lân cận, nguồn của điểm đến và đường liên hệ ngắn nhất. Đường qua node tour chỉ nói hai điểm dùng cùng nguồn, không phải chúng là cùng địa điểm hoặc có đường đi thực địa.

Sau khi sửa danh mục, ánh xạ hoặc mặt bằng:

```sh
npm run graph:build
npm run graph:check
npm test
```

Kết quả sinh có thứ tự ổn định; `graph:check` và test phát hiện graph cũ, đầu liên kết bị mất, ID trùng hoặc bằng chứng thiếu. Lưu cả dữ liệu nguồn lẫn JSON kết quả trong cùng thay đổi.

Để làm mới VR360, chạy importer đã nêu bên dưới. Với StarGlobal, mở tour, chờ tải xong rồi chạy trong **DevTools Console của tour** đoạn sau; lưu nội dung clipboard thành [starglobal-scenes.json](./assets/starglobal-scenes.json), kiểm tra diff trước khi sinh lại graph. Đọc danh mục **đang hoạt động** vì XML thô chứa cả scene đã bị tour gỡ:

```js
const k = document.querySelector('#panorama');
const scenes = Array.from({ length: Number(k.get('scene.count')) }, (_, i) => {
  const read = key => k.get(`scene[${i}].${key}`);
  const id = read('name'), lat = read('lat'), lng = read('lng');
  return {
    id, title: read('title') || null,
    position: lat != null && lat !== '' && lng != null && lng !== '' ? [Number(lng), Number(lat)] : null,
    aerial: id.includes('flycam') ? true : null
  };
});
copy(JSON.stringify({
  source: 'https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/',
  retrieved: new Date().toISOString().slice(0, 10),
  note: 'Metadata krpano; không chứa ảnh. GPS là điểm chụp; null là chưa rõ.',
  scenes
}, null, 2));
```

## Deploy GitHub Pages

[Workflow](./.github/workflows/deploy.yml) chạy khi push `main` hoặc bấm **Run workflow**: `npm ci` → kiểm tra graph → build → upload `dist` → dry-run migration production → áp migration → deploy bằng OIDC. Quyền ghi Pages chỉ cấp cho job deploy; job migration dùng secret `PRODUCTION_DB_PASSWORD` với Session pooler IPv4. Chỉ deploy nhánh `main`, và frontend không deploy nếu migration thất bại.

Repo đích: [hinorashi/vivu](https://github.com/hinorashi/vivu). Trong **Settings → Pages → Build and deployment**, chọn **Source: GitHub Actions**. Cấu hình database password production theo [SETUP.md](./SETUP.md), rồi push thay đổi khi sẵn sàng. Địa chỉ dự kiến sau lần deploy thành công: **https://hinorashi.github.io/vivu/**. Việc thêm workflow không tự xuất bản trang.

[Cấu hình Vite](./vite.config.js) build bản đồ, graph và [trang quản trị](./admin.html), dùng base tương đối để tài nguyên hoạt động ở `/vivu/` lẫn máy chủ cục bộ.

## Nguồn và độ chính xác

[Dữ liệu GeoJSON](./lang-sen.geo.json): © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), theo giấy phép [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bản trích lấy ngày 01/12/2026 (giờ Việt Nam) từ [OSM Map API](https://api.openstreetmap.org/api/0.6/map.json?bbox=105.5509,18.6705,105.5688,18.6865). Để tạo lại, lưu kết quả API dưới dạng JSON rồi chạy `node scripts/import-osm.mjs <đường-dẫn-tệp>`. Bộ chuyển đổi giữ hình học, tên, số hiệu, chiều đường và các thuộc tính cần để hiển thị, bỏ thông tin tài khoản người đóng góp.

Mỗi đơn vị trong cảnh tương ứng một mét. Đường, ao, mảng vườn, bãi đỗ, sân đi bộ (kể cả vòng trong), hàng cây và mặt bằng nhà lấy từ OSM. Bề rộng đường, hình mái và chiều cao nhà là minh họa. Nền phẳng; vùng trống không có nghĩa là ngoài thực địa không có công trình. Tên các nhà trong cụm tưởng niệm đối chiếu với tọa độ ảnh 360° VR360, không theo nhãn OSM.

### Tour 360° tham khảo

Hai tour công khai được dùng để **quan sát và gắn liên kết**, không tải ảnh/tile vào repo:

- [VR360 – Di tích Kim Liên](https://vr360.com.vn/projects/ditich-langkimlien-vr360/) (Pano2VR): `node scripts/import-panoramas.mjs` đọc `pano.xml` và ghi [danh sách điểm chụp](./assets/panoramas.json) gồm mã node, tiêu đề, kinh/vĩ độ, hướng và cờ `aerial` (ảnh drone; tọa độ đó là vị trí máy bay, không phải công trình). Điểm đến có trường `tour360` hiện nút **Xem 360°**. Tour luôn bắt đầu từ ảnh flycam sau nút “Bắt đầu tham quan”; bấm nút đó trong tab 360° rồi bấm lại **Tới điểm này trong tab 360°** ở Vi Vu để nhảy đúng điểm (Vi Vu dùng lại cùng tab và đổi hash).
- [StarGlobal Smart Heritage 3D](https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/) (krpano): xem sơ đồ quy hoạch, góc flycam và ảnh mặt đất quanh hồ/lối vào; danh mục metadata và ánh xạ được theo dõi trong graph nêu trên.

Tọa độ VR360 là ước lượng, lệch 10–40 m giữa các ảnh cùng một nhà; dùng để nhận diện dấu nhà OSM, không dùng làm số đo.

**Cụm di tích Làng Sen** dựng thêm theo tọa độ ảnh mặt đất VR360, đối chiếu thứ tự trên sơ đồ cụm di tích của StarGlobal: nhà ông Hoàng Xuân Tiệng (node19), ông Nguyễn Danh Khai (node23), ông Vương Hoàng Mỹ (node32) — mỗi nhà gồm nhà chính và bếp tranh —, lò rèn Cố Điền (node7), nhà cụ Nguyễn Sinh Nhậm (node12, phên tre mái ngói), nhà thầy Vương Thúc Quý (node14), nhà lưu niệm của nước CHDCND Lào ([way 428165593](https://www.openstreetmap.org/way/428165593), node164), cây đa và sân vận động (node176–177), đền làng Sen (node178), vòi phun trong ao trước quảng trường (node158). Giếng Cốc dời tới cạnh ao theo node4–5. Trừ nhà Lào, OSM chưa có dấu nhà: mặt bằng, kích thước, hướng và kích thước sân bóng đều là **phỏng dựng**.
### Ảnh vệ tinh và cây

- **Mặt đất:** [Sentinel‑2C L2A, 07/04/2026, ô 48QWF](https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a/items/S2C_T48QWF_20260407T034116_L2A). [Ảnh màu cắt](./assets/sentinel.png) có 189 × 178 pixel, độ phân giải gốc 10 m; không đủ để nhận dạng lá sen, mái hiên hoặc từng thân cây. Kiểm tra lớp SCL (20 m) trong vùng trích, chỉ gặp lớp 4, 5 và 6, không gặp lớp mây/bóng mây. Ảnh được chiếu lại về WGS84, bắc ở trên, khớp bốn mép GeoJSON, không làm nét bằng AI. *Contains modified Copernicus Sentinel data (2026).* [Điều khoản Copernicus](https://dataspace.copernicus.eu/terms-and-conditions).
- **Cây:** Meta and World Resources Institute (WRI), 2024, [High Resolution Canopy Height Maps](https://registry.opendata.aws/dataforgood-fb-forests/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source imagery for CHM © 2016 Maxar. Truy cập 01/12/2026. Đây là dữ liệu **ước tính chiều cao**, không phải ảnh Maxar dùng làm texture. [Bản trích đã xử lý](./assets/canopy.json) giữ tọa độ và chiều cao các đỉnh tán từ ô `132210310` (~1,1 m/pixel tại Kim Liên). Các đỉnh từ 3 m trở lên được lọc theo khoảng cách và NDVI ≥ 0,32 từ B04/B08 của cảnh Sentinel. Khi dựng 3D, bỏ thân cây nằm trong nhà, ao, sân lát, bãi xe, đường hoặc quá gần cây đã vẽ trên OSM. Hai nguồn không cùng thời điểm; tâm tán, chiều cao và số lượng biểu tượng không phải số đo hay kiểm kê thực địa.
- **Tái tạo dữ liệu:** chạy `uv run scripts/import-satellite.py` từ thư mục dự án. Script đọc theo vùng từ các GeoTIFF công khai, kiểm tra độ phủ và lớp mây rồi xuất hai tài nguyên cục bộ. Chỉ bước tạo lại cần Python và Internet; chạy ứng dụng không cần hai thứ này ngoài việc phục vụ trang cục bộ.
