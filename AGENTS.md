# Hướng dẫn cho agent — Vi Vu Làng Sen

Ứng dụng Three.js tham quan Khu di tích Kim Liên (Làng Sen, Nghệ An): chế độ toàn cảnh, đi bộ, bay; nền ảnh vệ tinh + OSM. Chi tiết nguồn dữ liệu, giấy phép và cấu trúc: [README.md](README.md).

## Ngôn ngữ

- Tài liệu cho người đọc (README, docs, ghi chú trong UI): **tiếng Việt** có dấu đầy đủ.
- Instruction cho agent và hội thoại với người dùng: **tiếng Việt**.
- Định danh, lệnh, đường dẫn, mã nguồn giữ nguyên dạng gốc (thường là tiếng Anh).

## Mã hóa

- Tệp văn bản dùng **UTF-8 không BOM**. Giữ nguyên tiếng Việt có dấu; không lưu chuỗi mojibake như `Cáº¥u hÃ¬nh` hoặc `tiáº¿ng Viá»‡t`.
- Khi sửa tệp đã có dấu (đặc biệt `.env*`, Markdown và file cấu hình): kiểm tra bằng bộ đọc UTF-8 và đọc lại các dòng tiếng Việt sau khi lưu. Giữ nguyên biến, khóa và giá trị cấu hình nếu chỉ sửa mã hóa/bình luận.

## Nguồn hướng dẫn

`AGENTS.md` chứa quy tắc chung. Các tệp dưới đây chứa hợp đồng chuyên biệt, dùng bổ sung chứ không thay thế quy tắc chung:

- Khi dựng/sửa mô hình, vật liệu hoặc bố trí cảnh: đọc [models.instructions.md](.github/instructions/models.instructions.md).
- Khi sửa đường đi, va chạm, cửa nhà, camera hoặc hoạt cảnh: đọc [walking-motion.instructions.md](.github/instructions/walking-motion.instructions.md).
- Khi thêm địa điểm, khai thác tour, sửa metadata hoặc graph: đọc [reference-data.instructions.md](.github/instructions/reference-data.instructions.md).
- Khi phục dựng từ ảnh/bản đồ hoặc chọn procedural/Blender/AI: dùng skill [web-3d-reconstruction](.agents/skills/web-3d-reconstruction/SKILL.md). Chỉ đọc skill con trong [.agents/skills/](.agents/skills/) liên quan tới công việc.

Copilot dùng `applyTo` để nạp hướng dẫn theo đường dẫn. Agent khác đọc các tệp được dẫn theo loại công việc; không cần nạp toàn bộ hướng dẫn chuyên biệt mỗi lượt.

## Lệnh và kiểm chứng

- [package.json](package.json) là nguồn lệnh: `npm run dev`, `npm test` (`node --test`), `npm run build`.
- Chạy nhóm test nhỏ nhất bao phủ thay đổi, ví dụ `node --test test/people.test.js test/walkways.test.js`; build khi thay đổi mã ứng dụng. Cảnh báo bundle > 500 KB đã biết.
- Thay đổi hình ảnh 3D: xem cảnh trong trình duyệt từ điểm đứng liên quan và kiểm tra console; test hình học không thay thế kiểm chứng hình ảnh. Báo rõ bước chưa xác minh.
- Chỉ sửa tài liệu/instruction: kiểm tra liên kết, phạm vi áp dụng và `git diff --check`; không cần build hay chạy test ứng dụng.
- Không thêm dependency, test runner hay công cụ build khi chưa cần thiết.

## Quy trình và ranh giới

- Kiểm tra worktree trước khi sửa; giữ nguyên thay đổi không thuộc yêu cầu vì có thể có công việc song song.
- Tái sử dụng helper/factory có sẵn; đồng bộ test và tài liệu trực tiếp liên quan. Số lượng đối tượng, cấu trúc chi tiết và trạng thái triển khai tra trong mã/README thay vì lưu lịch sử vào instruction.
- Ảnh báo, Google Maps và tour 360 chỉ để **quan sát** và gắn link; không tải ảnh/tile của họ vào repo hoặc nhúng vào sản phẩm. Ảnh chụp màn hình tham khảo là tệp tạm, xoá sau khi dùng.
- Asset nhị phân chỉ nhận CC0/CC-BY và phải ghi nguồn trong README.
- Vị trí, công năng hoặc hình dáng suy đoán phải ghi “phỏng dựng”/“minh họa” trong ghi chú điểm đến.
- Không commit/push khi người dùng chưa yêu cầu.
