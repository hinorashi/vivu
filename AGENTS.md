# Hướng dẫn cho agent — Vi Vu Làng Sen

Ứng dụng Three.js tham quan Khu di tích Kim Liên (Làng Sen, Nghệ An): chế độ toàn cảnh, đi bộ, bay; nền ảnh vệ tinh + OSM. Chi tiết nguồn dữ liệu, giấy phép và cấu trúc: [README.md](README.md).

## Ngôn ngữ

- Tài liệu cho người đọc (README, docs, ghi chú trong UI): **tiếng Việt** có dấu đầy đủ.
- Instruction cho agent và hội thoại với người dùng: **tiếng Việt**.
- Định danh, lệnh, đường dẫn, mã nguồn giữ nguyên dạng gốc (thường là tiếng Anh).
- Mọi nội dung trên giao diện dùng giọng vui vẻ, hóm hỉnh nhưng ôn hòa; câu ngắn, súc tích, đơn giản, dễ hiểu. Ưu tiên sự thân thiện, gắn kết cộng đồng; không kích động hoặc làm ai thấy bị xa lánh.

## Thuật ngữ sản phẩm

- **Vi Vu**: tính năng du lịch 3D; chỉ bắt đầu khi người dùng chọn **Đi bộ** hoặc **Bay** và có phiên di chuyển. **Toàn cảnh** chỉ là quan sát bản đồ, chưa tính là đang Vi Vu.
- **Đi bộ (`walk`)**: chế độ Vi Vu theo mặt đất; actor và camera di chuyển trên lối đi ở độ cao người.
- **Bay (`fly`)**: chế độ Vi Vu trên không; actor và camera được đổi độ cao trong phiên.
- **Phiên Vi Vu**: khoảng từ lúc chọn Đi bộ/Bay đến khi rời; dùng để ghép actor, Presence, thông báo và thống kê hành trình.
- **Navigation pane** (`navigation-pane`): cụm điều hướng chế độ gồm **Toàn cảnh / Đi bộ / Bay**. Khi cần tên code, ưu tiên `viewButtons` hoặc `navigation pane`, không gọi chung là menu.
- **Ghim góp ý**: chế độ chọn tọa độ trên cảnh để mở form góp ý; không làm kết thúc phiên Vi Vu.
- **Location pane** / **pane địa điểm**: bảng Chi tiết của điểm đang chọn. Không đổi chế độ Vi Vu khi chỉ mở hoặc xem pane.
- **Roster Vi Vu**: danh sách người đang Vi Vu, kèm tên, chế độ và khoảng cách; nút đếm người là trigger mở roster.
- **Khách vãng lai**: người chỉ xem map 3D ở Toàn cảnh, chưa có phiên Vi Vu. Thông báo cho khách vãng lai theo số người đang Vi Vu, không theo tên từng người vào/rời.
- **Khách Vi Vu**: người tham gia phiên mà chưa đăng nhập; dùng tên tự chọn/ngẫu nhiên và `visitor_id`.
- **Thành viên Vi Vu**: người tham gia phiên đã đăng nhập; hành trình gắn `user_id`.
- **Tour lobby**: kênh Realtime chung cho người Vi Vu và khách vãng lai; chỉ Presence/Broadcast tạm thời, không phải nơi lưu thống kê.
- **System notice**: toast ở cạnh trên giữa dùng cho chào/biệt Vi Vu và số lượng online; phân biệt với toast tác vụ ở góc dưới.
- **Hành trình**: bản ghi hoàn thành của một phiên, gồm thời gian, quãng đường, chế độ và loại danh tính; không lưu tọa độ hay đường đi.
- **Lối / lối đi (road)**: một phần của bản đồ (`kind:'road'`; trong Live Editor là `edits.paths` hoặc `edits.roads`). Lối đi quyết định chỗ khách đi bộ được và vẽ lên mặt đất.
- **Tuyến / tuyến đường (route)**: đường chạy hoạt cảnh của một xe/người do Live Editor thêm (`mover.route`). Tuyến không đổi bản đồ hay chỗ đi được; muốn khách đi được thì vẽ lối đi.
- **Chế độ Live Editor**: **Vật thể** (`object`, nhà/cây/xe/người có trong Catalog), **Cảnh quan** (`landscape`, lớp nền 2D: lối, vùng, bùng binh, cây cảnh quan chung) và **Tuyến đường** (`route`, tuyến của xe/người). **Cây cảnh quan** là cây OSM/tán suy luận sinh hàng loạt, không phải vật thể Catalog.

## Mã hóa

- Tệp văn bản dùng **UTF-8 không BOM**. Giữ nguyên tiếng Việt có dấu; không lưu chuỗi mojibake như `Cáº¥u hÃ¬nh` hoặc `tiáº¿ng Viá»‡t`.
- Khi sửa tệp đã có dấu (đặc biệt `.env*`, Markdown và file cấu hình): kiểm tra bằng bộ đọc UTF-8 và đọc lại các dòng tiếng Việt sau khi lưu. Giữ nguyên biến, khóa và giá trị cấu hình nếu chỉ sửa mã hóa/bình luận.

## Nguồn hướng dẫn

`AGENTS.md` chứa quy tắc chung. Các tệp dưới đây chứa hợp đồng chuyên biệt, dùng bổ sung chứ không thay thế quy tắc chung:

- Khi dựng/sửa mô hình, vật liệu hoặc bố trí cảnh: đọc [models.instructions.md](.github/instructions/models.instructions.md).
- Khi sửa đường đi, va chạm, cửa nhà, camera hoặc hoạt cảnh: đọc [walking-motion.instructions.md](.github/instructions/walking-motion.instructions.md).
- Khi thêm địa điểm, khai thác tour, sửa metadata hoặc graph: đọc [reference-data.instructions.md](.github/instructions/reference-data.instructions.md).
- Khi thêm/sửa nút, link hành động hoặc icon điều khiển: đọc [ui-buttons.instructions.md](.github/instructions/ui-buttons.instructions.md).
- Khi sửa [README.md](README.md), [KNOWLEDGE.md](KNOWLEDGE.md) hoặc [SETUP.md](SETUP.md): đọc [documentation.instructions.md](.github/instructions/documentation.instructions.md), đặc biệt mục lục ở đầu tài liệu trước khi chọn vị trí bổ sung.
- Khi sửa feedback, admin moderation, OAuth/Supabase, status hoặc RLS: đọc [feedback.instructions.md](.github/instructions/feedback.instructions.md) và phần “Góp ý cộng đồng” trong [KNOWLEDGE.md](KNOWLEDGE.md).
- Khi chuẩn bị/tái thiết lập Supabase, Google OAuth, Facebook Login, CI secret hoặc môi trường dev/production: đọc [SETUP.md](SETUP.md). Cập nhật đây là nguồn chuẩn cho các bước hệ thống bên thứ ba thay vì chỉ ghi chú trong README.
- Khi phục dựng từ ảnh/bản đồ hoặc chọn procedural/Blender/AI: dùng skill [web-3d-reconstruction](.agents/skills/web-3d-reconstruction/SKILL.md). Chỉ đọc skill con trong [.agents/skills/](.agents/skills/) liên quan tới công việc.

Copilot dùng `applyTo` để nạp hướng dẫn theo đường dẫn. Agent khác đọc các tệp được dẫn theo loại công việc; không cần nạp toàn bộ hướng dẫn chuyên biệt mỗi lượt.

## Lệnh và kiểm chứng

- [package.json](package.json) là nguồn lệnh: `npm run dev`, `npm test` (`node --test`), `npm run build`.
- Chạy nhóm test nhỏ nhất bao phủ thay đổi, ví dụ `node --test test/people.test.js test/walkways.test.js`; build khi thay đổi mã ứng dụng. Cảnh báo bundle > 500 KB đã biết.
- Thay đổi hình ảnh 3D: xem cảnh trong trình duyệt từ điểm đứng liên quan và kiểm tra console; test hình học không thay thế kiểm chứng hình ảnh. Báo rõ bước chưa xác minh.
- Chỉ sửa tài liệu/instruction: kiểm tra liên kết, phạm vi áp dụng và `git diff --check`; không cần build hay chạy test ứng dụng.
- Không thêm dependency, test runner hay công cụ build khi chưa cần thiết.

## Changelog

- Giữ hai đầu ra changelog: [CHANGELOG.md](CHANGELOG.md) là nguồn nhật ký nội bộ theo Keep a Changelog cho người phát triển/vận hành; [changelog.html](changelog.html) là bản thân thiện, súc tích dành cho người dùng và được đưa vào ứng dụng.
- Khi thay đổi hành vi người dùng nhận thấy, bảo mật hoặc vận hành đã hoàn tất, dùng skill `changelog` và cập nhật đồng bộ cả hai bản theo nhóm Added/Changed/Deprecated/Removed/Fixed/Security. Hai bản có cùng mốc phiên bản và phân loại, nhưng cho phép cách diễn đạt và mức chi tiết khác nhau.
- Đối chiếu mã và kiểm thử thực tế; gộp mục trùng, không liệt kê refactor nội bộ hoặc từng commit. Giữ nguyên lịch sử đã phát hành; không tự đổi phiên bản, tag, commit/push hay phát hành.
- Dùng chỉ dẫn này như lời nhắc suy luận ngữ nghĩa. Không thêm hook PostToolUse/Stop tự viết changelog vì hook không biết thay đổi đã hoàn tất hay đáng ghi.

## Hiệu năng tải 3D

- Giữ chiến lược **skeleton-first**: [src/landscape-skeleton.js](src/landscape-skeleton.js) phải dựng nền bản đồ, cây và footprint nhà ngay trong frame đầu; phần chi tiết ở [src/landscape.js](src/landscape.js) chỉ được `import()` và dựng tăng dần sau đó. Không đưa các factory mô hình/phần tử người trở lại import tĩnh của bundle khởi động, không chặn toàn bộ render bằng `await` một nhóm asset lớn.
- Chia công việc dựng chi tiết thành các chặng có `requestAnimationFrame` hoặc cơ chế nhường frame tương đương; gọi `onProgress` khi chuyển chặng để UI luôn phản hồi. Interface đồng bộ cũ cho test chỉ là wrapper, không được làm nhánh production mất tính tăng dần.
- Asset dùng trong runtime ưu tiên bản tối ưu đã kiểm chứng: GLB dạng Meshopt trong `assets/` và texture WebP. `EXT_meshopt_compression` bắt buộc cấu hình `MeshoptDecoder` cho `GLTFLoader`; mỗi asset nén phải qua `inspect`, `validate` và smoke test browser. Giữ bản nguồn JPG/GLB gốc cạnh bản tối ưu để bảo toàn nguồn/giấy phép và khả năng tái tạo.
- Service Worker [public/sw.js](public/sw.js) chỉ đăng ký khi `import.meta.env.PROD`: HTML dùng network-first, asset tĩnh bất biến dùng cache-first. Khi chiến lược hoặc tập asset có thể gây cache cũ, tăng `CACHE_VERSION`; không cache truy vấn API/auth và không chặn development bằng SW.
- Hiệu ứng xuất hiện dùng root transform trong [src/scene-growth.js](src/scene-growth.js): tween `scale.y`/`position.y`, không clone geometry/material, không cập nhật shadow mỗi frame. Tôn trọng `prefers-reduced-motion`; khôi phục đúng scale/position gốc sau tween và không hồi quy về “appear” tức thời trong production trừ khi hiệu ứng bị tắt theo lựa chọn hệ thống.

## Quy trình và ranh giới

- Kiểm tra worktree trước khi sửa; giữ nguyên thay đổi không thuộc yêu cầu vì có thể có công việc song song.
- Tái sử dụng helper/factory có sẵn; đồng bộ test và tài liệu trực tiếp liên quan. Số lượng đối tượng, cấu trúc chi tiết và trạng thái triển khai tra trong mã/README thay vì lưu lịch sử vào instruction.
- Ảnh báo, Google Maps và tour 360 chỉ để **quan sát** và gắn link; không tải ảnh/tile của họ vào repo hoặc nhúng vào sản phẩm. Ảnh chụp màn hình tham khảo là tệp tạm, xoá sau khi dùng.
- Asset nhị phân chỉ nhận CC0/CC-BY và phải ghi nguồn trong README.
- Vị trí, công năng hoặc hình dáng suy đoán phải ghi “phỏng dựng”/“minh họa” trong ghi chú điểm đến.
- Không commit/push khi người dùng chưa yêu cầu.
