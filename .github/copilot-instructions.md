Làm theo [AGENTS.md](../AGENTS.md) — nguồn hướng dẫn chung của repo. Skill dự án nằm trong `.agents/skills/`.

- Khi tra cứu, phát hiện hoặc xác minh kiến thức chung, bền vững về kiến trúc, dữ liệu, tích hợp hay vận hành của dự án: đọc [KNOWLEDGE.md](../KNOWLEDGE.md) trước và bổ sung kiến thức đã xác minh vào đó. Không lưu trạng thái tạm thời, lịch sử thay đổi hoặc chi tiết dễ tra trực tiếp trong mã/cấu hình.
- Khi chuẩn bị Supabase, Google/Facebook OAuth, CI secret hoặc môi trường dev/production: đọc và cập nhật [SETUP.md](../SETUP.md) cùng thay đổi cấu hình.
- Mọi thông báo và xác nhận giao diện dùng `toast` trong [src/toast.js](../src/toast.js): `info/success/warning/error` cho thông báo, `confirm` hoặc `confirmDelete` cho xác nhận; nút hoặc click ngoài phải đóng xác nhận ngay sau lựa chọn.
