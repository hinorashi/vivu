# Nhật ký thay đổi

Trang này ghi các thay đổi đáng chú ý đối với người dùng và người vận hành Vi Vu. Định dạng tuân theo [Keep a Changelog 1.1.0](https://keepachangelog.com/vi/1.1.0/).

## [Unreleased]

**Ghi nhận trong ngày:** 03/12/2026, từ 11:00 đến 17:59 (GMT+7).
**Phiên bản mã hiện tại:** `0.1.0` đang phát triển.

### Added

- Bổ sung nhóm nhà vườn phỏng dựng cho các địa điểm Nguyễn Sinh Sắc, Nguyễn Danh Khai và Vương Hoàng Mỹ, gồm lối đất đỏ, rào, tre, cây cau, bụi rậm, cổng và biển dẫn đường.
- Thêm nút **Ẩn toàn bộ nhãn** trong Tùy chọn để nhìn cảnh 3D không bị che bởi nhãn địa điểm, nhãn tuyến và ghim góp ý; có thể bật lại cùng lúc.
- Thêm nút **Ghim góp ý** cạnh cụm chế độ tham quan. Người dùng đăng nhập có thể chọn trực tiếp một tọa độ trên cảnh, chạm pin trước khi mở form và đổi thời lượng hiệu ứng bằng cấu hình `VITE_FEEDBACK_PIN_BOUNCE_SECONDS`.
- Thêm lệnh `npm run db:copy:prod-to-dev` để sao chép dữ liệu production sang dev an toàn hơn: hỗ trợ chạy thử, xác nhận trước khi ghi, kiểm tra khóa ngoại và tùy chọn đồng bộ bản ghi đã tồn tại.

### Changed

- Người đi bộ và các phương tiện trên lộ trình dùng chung cơ chế tránh va chạm: chờ ổn định, nhường đường, lùi hoặc né làn thay vì giật từng khung hình; xe nhường người tại các giao cắt.
- Điều chỉnh hướng footprint và bố cục cảnh quanh ba nếp nhà theo góc đối chiếu VR360/StarGlobal, với lối vào hẹp, đường rẽ và sân vườn có hướng nhất quán hơn.
- Góp ý ở trạng thái chờ duyệt chỉ hiện marker cho chính tác giả; góp ý riêng tư cũng chỉ giữ marker cho tác giả. Marker công khai, trạng thái xử lý, nội dung xóa hoặc bị từ chối được đồng bộ theo thời gian thực.
- Thêm phân biệt rõ dữ liệu hiển thị công khai và dữ liệu bị lọc trong kiểm tra khi đồng bộ feedback từ production sang dev.

### Fixed

- Sửa trường hợp marker góp ý chưa duyệt hoặc riêng tư có thể xuất hiện cho người không có quyền xem; pin bị ẩn ngay khi nội dung bị xóa, từ chối hoặc không còn đủ điều kiện hiển thị.
- Sửa chuyển động xe tại đoạn vào/ra dùng chung một làn để chỉ một xe đi qua, giảm tình trạng đứng khóa hoặc nhập tuyến lặp lại liên tục.

### Security

- Siết quyền truy cập hồ sơ, bảng quản trị, feedback và bình luận bằng GRANT/RLS phù hợp với `anon`, `authenticated` và admin; chỉ tài khoản đã xác thực mới gọi các hàm quản trị cần thiết.
- Cấp riêng quyền tối thiểu cho `service_role` trên hai schema `vivu_dev` và `vivu_prod` để công cụ quản lý admin hoạt động mà không mở rộng quyền dư thừa cho người dùng.

