---
 applyTo: "**/*.html,src/**/*.js,src/**/*.css"
---

# Nút và hành động giao diện

- Dùng lớp nền `ui-button` cho nút và link đóng vai trò nút. Giữ cấu trúc SVG icon + nhãn khi hành động có thể nhận biết bằng cả hai.
- Chọn một biến thể màu: `ui-button--primary` cho hành động chính, `ui-button--secondary` cho hành động phụ có viền, `ui-button--ghost` cho hành động nhẹ trên header/footer, `ui-button--danger` cho hành động xóa hoặc hủy dữ liệu.
- Dùng `ui-button--small` trong thanh trạng thái hoặc vùng chật; `ui-button--icon` chỉ cho control đủ rõ khi không có nhãn và phải có `aria-label`.
- Dùng `ui-button--minimized` cho nhóm hành động phụ trong pane mobile cần ưu tiên diện tích nội dung. Giữ icon + nhãn; không dùng modifier này cho hành động chính của form hoặc nút xác nhận.
- Dùng icon trong sprite SVG của trang, kích thước đồng bộ qua `.ui-button svg`; không thêm bộ icon hoặc framework UI chỉ để tạo nút.
- Giữ trạng thái hover, active, focus-visible và disabled từ hệ `ui-button`. Màu riêng phải đặt bằng biến `--button-bg`, `--button-color`, `--button-border`.
- Kiểm tra nút ở desktop và mobile, bảo đảm nhãn không bị cắt, vùng bấm không tràn và link điều hướng vẫn dùng thẻ `<a>`.
