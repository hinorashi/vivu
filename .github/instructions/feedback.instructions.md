---
description: Hợp đồng cho feedback 3D, kiểm duyệt, OAuth và Supabase.
applyTo: "src/feedback-map.js,src/feedback-domain.js,src/admin.js,src/admin-domain.js,src/admin.css,src/style.css,admin.html,supabase/migrations/*.sql,scripts/set-admin.mjs,scripts/push-supabase.mjs,test/feedback.test.js,test/admin-domain.test.js,SETUP.md"
---

# Feedback, kiểm duyệt và Supabase

- Đọc phần “Góp ý cộng đồng trên bản đồ 3D” trong [KNOWLEDGE.md](../../KNOWLEDGE.md) trước khi đổi dữ liệu hoặc hành vi.
- Khi thiết lập/cấu hình Supabase, OAuth Google/Facebook, CI secret hoặc tách dev/production, dùng [SETUP.md](../../SETUP.md) làm nguồn chuẩn. Cập nhật SETUP.md cùng thay đổi cấu hình để tài liệu không lệch Dashboard.
- Không gộp `pending` với `rejected`: pending là chờ duyệt, rejected là admin chủ động ẩn. Public chỉ đọc feedback `public + approved/resolved` và comment `approved`.
- Nội dung user `approved` không hiện badge “Đang xử lý”; `resolved` mới được tô xanh và có tick. Bài pending của chính user được hiện trong feed nhưng không tạo marker public.
- `feedback` và `feedback_comments` chỉ lưu `author_id`; không lưu snapshot tên, email hay bí danh. Luồng public lấy hồ sơ hiện tại qua `public_profile_names(uuid[])`; chỉ admin mới join trực tiếp `profiles`.
- Title/body/alias phải validate cùng giới hạn ở frontend và DB. Không bỏ qua RLS/GRANT chỉ vì publishable key hoặc RLS policy trông đúng.
- Admin quản lý feedback/comment trong cùng thread. Giữ action top-right, filter chip, sort asc/desc, pagination 10 item và auto-collapse thread không có comment pending.
- Không thêm cooldown ghi vào bảng nghiệp vụ. Dùng OAuth, pending review, Supabase Auth Rate Limits; chỉ thêm rate limiter/CAPTCHA có log khi lưu lượng thật sự cần.
- Khi sửa schema, chỉ dùng schema `vivu`; kiểm tra migration trên project dev và project prod bằng targeted test và build.
- Auto-approve phải do trigger server-side quyết định từ `feedback_settings`: user chỉ insert `pending`, switch admin chỉ ảnh hưởng bản ghi mới và không thay đổi nội dung cũ.
- Bộ lọc auto-approve chạy ở frontend bằng luật local nhẹ. Kết quả nghi ngờ vẫn ở `pending` kèm `moderation_reasons`; trigger tin mảng client gửi và chỉ tự duyệt khi mảng rỗng. Đây là kiểm duyệt UX/spam được chấp nhận, không phải cơ chế bảo mật; không tự `rejected`, xóa nội dung hoặc gọi API third-party.
- Nguồn từ ngữ tiếng Việt cho moderation là `bad-words-filter/vi.json`. Không hardcode thêm danh sách tương đương trong code hoặc giữ bản sao TXT cùng dữ liệu.
