# Kiến thức chung

Tài liệu này lưu các kiến thức bền vững, đã kiểm chứng của dự án để agent tra cứu và tái sử dụng giữa các phiên làm việc.

## OpenStreetMap và graph nguồn tham chiếu

### Phạm vi của hai nguồn dữ liệu

- [lang-sen.geo.json](./lang-sen.geo.json) là snapshot OpenStreetMap trong vùng dự án. Nó chứa các feature OSM như đường, nhà, mặt nước, cây và bề mặt; chỉ một phần trong đó được dùng làm địa điểm Vi Vu.
- [assets/place-graph.json](./assets/place-graph.json) không phải chỉ mục của toàn bộ GeoJSON. Graph chỉ gồm:
  - địa điểm được khai báo trong [src/places.js](./src/places.js);
  - toàn bộ điểm chụp VR360 và scene StarGlobal trong catalog;
  - các ánh xạ biên tập từ [assets/place-links.json](./assets/place-links.json);
  - quan hệ `part_of` nối điểm chụp với tour.
- Vì vậy, một OSM feature có thể nằm trong GeoJSON nhưng không có node trong graph.
- Các node địa điểm Vi Vu dùng OSM ID ở dạng `vivu:<osmId>`; chẳng hạn `way/428165586` trong danh mục trở thành node `vivu:way/428165586`.

### Tra cứu trực tiếp trên OpenStreetMap

Feature đã có ID OSM có thể mở trực tiếp theo dạng:

- node: `https://www.openstreetmap.org/node/<id>`
- way: `https://www.openstreetmap.org/way/<id>`
- relation: `https://www.openstreetmap.org/relation/<id>`

Ví dụ đã kiểm chứng: `way/428165577` có trong snapshot OSM với kiểu `building`, và mở được tại <https://www.openstreetmap.org/way/428165577>. Hiện đối tượng này chưa được khai báo trong danh mục địa điểm nên chưa có node trong graph nguồn.

### Đưa OSM feature vào graph

1. Đảm bảo feature tồn tại trong [lang-sen.geo.json](./lang-sen.geo.json).
2. Khai báo địa điểm tương ứng trong [src/places.js](./src/places.js), giữ ID OSM ổn định dạng `node/...`, `way/...` hoặc `relation/...`.
3. Khi có nguồn tour liên quan, thêm ánh xạ có bằng chứng vào [assets/place-links.json](./assets/place-links.json).
4. Sinh và kiểm tra graph bằng `npm run graph:build`, `npm run graph:check` và `node --test test/place-graph.test.js`.
5. Không sửa trực tiếp [assets/place-graph.json](./assets/place-graph.json); đây là kết quả sinh.

ID hoặc vị trí OSM không tự xác nhận công năng, hình dáng hoặc đường đi thực địa. Nếu thông tin chưa được đối chiếu, ghi rõ trong bằng chứng và mức chắc chắn.

## Góp ý cộng đồng trên bản đồ 3D

### Kiến trúc và ranh giới

- Frontend trên GitHub Pages kết nối trực tiếp Supabase; không có backend runtime riêng.
- `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` là dữ liệu công khai. Mọi an toàn phụ thuộc vào `GRANT`, RLS, trigger và các policy server-side.
- Môi trường dùng schema riêng: `vivu_dev` cho dev, `vivu_prod` cho production. Có thể dùng hai Supabase project riêng để cách ly cả `auth.users`.
- `admins` là allowlist quyền quản trị, không dùng `profiles.is_admin` và không ghi cờ quyền vào OAuth metadata.
- `profiles` lưu tên hiển thị và bí danh tái sử dụng; chỉ tài khoản hiện tại hoặc admin được đọc. Luồng public không join `profiles` để tránh lộ tên thật của nội dung ẩn danh.
- Không đưa `service_role`/`SUPABASE_SECRET_KEY`, OAuth secret, database password hoặc secret backend vào `VITE_*`, bundle hoặc GitHub Variables.
- Cập nhật schema bằng migration trong `supabase/migrations/` và `npm run db:push:dev` / `npm run db:push:prod`; không sửa schema hosted riêng qua SQL Editor.

### Mô hình dữ liệu và ý nghĩa trạng thái

Góp ý `feedback` và bình luận `feedback_comments` dùng hai trục độc lập:

1. `visibility` chỉ áp dụng cho feedback: `public` hoặc `private`.
2. `status` biểu thị vòng đời kiểm duyệt/xử lý.
3. `deleted_at` biểu thị soft delete và được giữ trong audit.

| Status | Góp ý | Bình luận | Hiển thị công khai |
|---|---|---|---|
| `pending` | Chờ duyệt | Chờ duyệt | Không |
| `approved` | Đã duyệt, chưa xử lý | Đã duyệt | Có nếu feedback là `public`, chưa xóa |
| `resolved` | Đã xử lý | Không dùng | Có nếu feedback là `public`, chưa xóa |
| `rejected` | Admin chủ động ẩn | Admin chủ động ẩn | Không |

`pending` **không phải** “đang ẩn”. Cả `pending` và `rejected` đều không public, nhưng filter/nhãn trong admin phải phân biệt:

- **Chờ duyệt** lọc `pending` của feedback hoặc comment con.
- **Đang ẩn** lọc `rejected` của feedback hoặc comment con.
- Cùng thread thỏa nhiều filter khi vừa có nội dung pending vừa có nội dung rejected.
- “Đang xử lý” không phải label cần hiển thị ở form user cho `approved`; user chỉ cần thấy nhãn `Chờ kiểm duyệt` cho bài của mình và nhãn `Đã xử lý` cho nội dung resolved.

RLS cho public chỉ đọc feedback `visibility = 'public'` có status `approved/resolved` và comment `approved` thuộc thread public đã duyệt. User tạo feedback/comment luôn phải dùng `auth.uid()` làm `author_id` và bắt đầu ở `pending`.

Tự duyệt được cấu hình riêng theo schema trong bảng singleton `feedback_settings`:

- Giá trị mặc định `auto_approve = false`; chỉ admin đọc cấu hình và gọi RPC `set_feedback_auto_approve(boolean)`.
- User vẫn chỉ insert `pending`. Trigger `AFTER INSERT` server-side mới chuyển bài hoặc comment mới sang `approved` khi switch đang bật; client không thể ghi trực tiếp `approved` để bỏ qua RLS.
- Trigger chỉ chạy cho bản ghi mới từ tài khoản đã đăng nhập. Bật/tắt không cập nhật nội dung cũ.
- Khi auto-approve bật, frontend gửi `moderation_reasons` cùng bản ghi. Trigger Supabase tự duyệt khi mảng rỗng; nội dung nghi ngờ giữ `pending`.
- Bộ lọc local chỉ dùng luật/regex JavaScript, không dependency, API hay gửi dữ liệu ra bên ngoài. Từ điển tiếng Việt duy nhất ở `bad-words-filter/vi.json`; các định dạng TXT trùng đã loại bỏ. Tín hiệu còn lại là link/quảng cáo và chuỗi vô nghĩa.
- Tín hiệu moderation không phải án phạt: không tự đổi sang `rejected`, không xóa và không có quyết định ngữ nghĩa tự động. Human-in-the-loop là admin duyệt/ẩn/xóa sau khi đọc nội dung.
- `moderation_reasons` là tín hiệu tin cậy từ frontend theo lựa chọn hiện tại, không phải bằng chứng chống bypass. RLS vẫn yêu cầu insert bắt đầu bằng `pending`; nếu yêu cầu bảo vệ trước request thủ công, chuyển luật vào Edge Function/trigger và không tin mảng do client gửi.
- `feedback_settings` cùng trigger/RPC phải được cài đồng bộ cho `public`, `vivu_dev`, `vivu_prod` bằng migration.

### Danh tính và ẩn danh

- Nội dung không ẩn danh hiển thị tên và email theo dạng `Tên provider (email)`.
- Tên provider được chuẩn hóa theo thứ tự Việt Nam: ưu tiên `family_name/last_name + given_name/first_name`, sau đó `full_name/name`, cuối cùng mới dùng phần trước `@` của email.
- `author_name` và `author_email` là snapshot server-side gắn vào từng feedback/comment khi ghi. User đổi hồ sơ hoặc provider sau này không làm đổi tên của nội dung cũ.
- Khi `is_anonymous = true`, trigger xóa `author_name` và `author_email` của bản ghi public; giao diện chỉ nhận `anonymous_name`.
- Nếu có bí danh, nhãn public là `<bí danh> (ẩn danh)`. Nếu thiếu bí danh, dùng `Người dùng ẩn danh`; không hardcode cụm “Bí danh (ẩn danh)” như tên mẫu.
- Admin được phép tra email/danh tính thật qua RPC allowlist để kiểm duyệt, nhưng giao diện user không join `profiles`.
- Bí danh lưu trong profile để tái sử dụng và snapshot lại vào từng nội dung để lịch sử không đổi khi user đổi bí danh.

### Phạm vi feedback và UI bản đồ

Ba scope là:

- `system`: góp ý tổng thể.
- `place`: góp ý địa điểm Vi Vu đã chọn, gắn `place_id`.
- `location`: tọa độ được chọn trực tiếp trên scene 3D.

Quy ước tương tác:

- Nút góp ý của địa điểm đang chọn chỉ mở form cho `place_id`; không bắt user ghim tọa độ lại.
- “Ghim góp ý trên bản đồ” bật mode chọn tọa độ với pin cursor nhấp nháy, giới hạn trong bounds của map.
- Khi form đang nhập, WASD/camera shortcut phải bỏ qua input, textarea, select và `contenteditable`.
- Click ngoài panel đóng panel và hủy draft; click trong panel hoặc trigger mở panel không bị đóng.
- Đổi địa điểm đang chọn sẽ đóng panel để không che cảnh mới.
- Bấm feedback location trong feed focus camera tới tọa độ; feedback place focus địa điểm; feedback system không đổi camera.
- Bài `pending` của chính user được hợp nhất vào feed để user nhìn thấy trạng thái `Chờ kiểm duyệt`, nhưng không tạo marker công khai.
- Marker unresolved dùng màu cam từ token `--status-pending`; chỉ group mà mọi item đã `resolved` mới dùng màu xanh từ `--status-resolved`.
- Card resolved có nền xanh nhạt, tick trong vòng tròn ở phía phải. Label scope `tọa độ/địa điểm` dùng tông tím xám riêng có border, không tái dùng màu trạng thái.
- Form hiển thị thứ tự: tiêu đề → scope/type/status → nội dung → author + ngày; có số bình luận.
- Detail thread không lặp tiêu đề trong section highlight. Tiêu đề nằm ở header, phần còn lại là metadata, nội dung và bình luận.
- Sau OAuth, `sessionStorage` lưu view/draft để mở lại đúng form; logout ở topbar, không render section đăng xuất lặp trong form.

### Admin moderation

- Góp ý và bình luận quản lý trong cùng một giao diện thread, không tách tab.
- Switch **Tự duyệt nội dung mới** là cấu hình toàn cục cho cả feedback/comment trong schema đang dùng. Khi tắt, luồng mới về `pending`; khi bật, luồng sạch theo kiểm tra frontend được trigger chuyển sang `approved`, còn luồng có `moderation_reasons` vẫn ở `pending`.
- Hàng chờ ưu tiên thread có feedback/comment `pending`, sau đó feedback `approved` chờ xử lý.
- Filter chip không dùng dropdown:
  - `Ẩn danh`: feedback hoặc comment con có `is_anonymous`.
  - `Chờ duyệt`: feedback hoặc comment con `pending`.
  - `Đang ẩn`: feedback hoặc comment con `rejected`.
- Sort click/reclick asc/desc cho ưu tiên chờ duyệt, chờ xử lý, thời gian tạo và số bình luận. Mặc định descending.
- Phân trang hiện tại là client-side, 10 thread/trang trên tối đa 300 feedback/comment gần nhất. Khi dữ liệu vượt ngưỡng này, chuyển sang cursor/server pagination thay vì âm thầm thiếu thread cũ.
- Action của feedback nằm cùng góc phải: checkbox “Đã xử lý”, switch Hiện/Ẩn, Xóa, collapse.
- Action của comment cũng ở góc trên phải: switch Hiện/Ẩn và Xóa.
- Thread có bình luận pending tự mở; không có thì tự thu gọn. Có thêm nút Mở tất cả/Thu gọn tất cả.
- Switch Hiện/Ẩn chỉ đổi `approved/resolved ↔ rejected`. Pending phải được duyệt bằng switch sang trạng thái hiện; checkbox “Đã xử lý” chỉ đổi `approved ↔ resolved`.
- `deleted_at` là soft delete; không dùng status `rejected` thay cho xóa và không gộp “ẩn” với `deleted`.
- UI dùng SVG outline cục bộ, không thêm Font Awesome/Flaticon/CDN hay dependency icon chỉ cho dashboard.

### An toàn và validation

- Giới hạn feedback: tiêu đề 3–120 ký tự, chi tiết 10–3000 ký tự.
- Bình luận: 2–2000 ký tự.
- Bí danh: 1–60 ký tự.
- Giữ cùng nguồn hằng số ở frontend cho HTML `minlength/maxlength` và validator; database phải có check constraint tương ứng.
- Text dài trong card, heading, author/email và admin comment phải có `min-width: 0` và `overflow-wrap: anywhere`.
- Không có cooldown ghi trong trigger nghiệp vụ. Chống spam dựa trên OAuth, RLS, pending/review và Supabase Auth Rate Limits; nếu lưu lượng tăng thì thêm CAPTCHA/Edge Function/rate limiter có log, không đặt giới hạn giây cứng vào bảng.
- Bộ lọc từ khóa chỉ là tín hiệu client; RLS + GRANT + moderation state mới là ranh giới bảo mật.

### Kiểm chứng khi sửa feedback

1. Chạy `node --test test/feedback.test.js test/admin-domain.test.js`.
2. Chạy `npm run build` khi sửa UI hoặc module.
3. Với thay đổi schema/RLS, kiểm tra migration theo cả `public`, `vivu_dev`, `vivu_prod`; chạy dry-run/push đúng profile trước khi test live.
4. Với chế độ tự duyệt, kiểm tra cả hai chiều trên dev/prod: tắt → feedback/comment mới vào `pending`; bật → nội dung bình thường vào `approved`, nội dung bị gắn cờ vào `pending`; xác nhận bản ghi cũ không đổi và user không thể insert trực tiếp `approved`.
5. Với thay đổi bản đồ/panel, kiểm tra browser ở desktop và mobile: login, pending riêng, approved, resolved, anonymous, click ngoài, camera focus, typing không làm map di chuyển, marker/camera, Realtime.
