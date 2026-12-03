# Nhật ký thay đổi

Trang này ghi các thay đổi đáng chú ý đối với người dùng và người vận hành Vi Vu. Định dạng tuân theo [Keep a Changelog 1.1.0](https://keepachangelog.com/vi/1.1.0/).

Các mốc phiên bản được dựng lại theo ngày phát triển; `0.1.0` và `0.2.0` chưa có Git tag tương ứng.

## [Unreleased] — 0.3.0 đang phát triển

Ngày cập nhật: 03/12/2026 (GMT+7).

### Added

- Thêm bãi xe, xe khách, ô tô, xe máy và xe đạp theo tuyến minh họa, cùng các điều phối lộ trình, quỹ đạo, điểm đỗ và khoảng cách an toàn.
- Thêm bộ đếm lượt truy cập, số người dùng ước tính và chuỗi thống kê 30 ngày cho quản trị viên; bộ đếm dùng UUID ngẫu nhiên riêng cho khách và phiên, không gắn với tài khoản OAuth.
- Thêm bộ lọc nội dung tiếng Việt và lý do kiểm duyệt để phát hiện nội dung đáng nghi; nội dung bị gắn cờ được giữ ở trạng thái chờ duyệt thay vì tự công bố.
- Bổ sung nhóm nhà vườn phỏng dựng cho các địa điểm Nguyễn Sinh Sắc, Nguyễn Danh Khai và Vương Hoàng Mỹ, gồm lối đất đỏ, rào, tre, cây cau, bụi rậm, cổng và biển dẫn đường.
- Thêm nút **Ẩn toàn bộ nhãn** trong Tùy chọn để nhìn cảnh 3D không bị che bởi nhãn địa điểm, nhãn tuyến và ghim góp ý; có thể bật lại cùng lúc.
- Thêm nút **Ghim góp ý** cạnh cụm chế độ tham quan. Người dùng đăng nhập có thể chọn trực tiếp một tọa độ trên cảnh, chạm pin trước khi mở form và đổi thời lượng hiệu ứng bằng cấu hình `VITE_FEEDBACK_PIN_BOUNCE_SECONDS`.
- Thêm lệnh `npm run db:copy:prod-to-dev` để sao chép dữ liệu production sang dev an toàn hơn: hỗ trợ chạy thử, xác nhận trước khi ghi, kiểm tra khóa ngoại và tùy chọn đồng bộ bản ghi đã tồn tại.

### Changed

- Khi bật chế độ Tự vi vu, **Q/E** và **R** cho phép đổi điểm đến hoặc chọn ngẫu nhiên điểm mới mà không làm mất chế độ tham quan hiện tại.
- Chế độ Toàn cảnh có thể tự xoay quanh địa điểm sau khoảng thời gian không thao tác; thao tác vào bản đồ sẽ tạm dừng vòng xoay, và người dùng có thể bật/tắt trong Tùy chọn.
- Người đi bộ và các phương tiện trên lộ trình dùng chung cơ chế tránh va chạm: chờ ổn định, nhường đường, lùi hoặc né làn thay vì giật từng khung hình; xe nhường người tại các giao cắt.
- Điều chỉnh hướng footprint và bố cục cảnh quanh ba nếp nhà theo góc đối chiếu VR360/StarGlobal, với lối vào hẹp, đường rẽ và sân vườn có hướng nhất quán hơn.
- Góp ý ở trạng thái chờ duyệt chỉ hiện marker cho chính tác giả; góp ý riêng tư cũng chỉ giữ marker cho tác giả. Marker công khai, trạng thái xử lý, nội dung xóa hoặc bị từ chối được đồng bộ theo thời gian thực.
- Thêm phân biệt rõ dữ liệu hiển thị công khai và dữ liệu bị lọc trong kiểm tra khi đồng bộ feedback từ production sang dev.
- Tách hướng dẫn Supabase, OAuth và cấu hình môi trường khỏi README để gom vào nguồn thiết lập tập trung, đồng thời giữ profile `dev` và `prod` sử dụng schema riêng.

### Fixed

- Sửa trường hợp marker góp ý chưa duyệt hoặc riêng tư có thể xuất hiện cho người không có quyền xem; pin bị ẩn ngay khi nội dung bị xóa, từ chối hoặc không còn đủ điều kiện hiển thị.
- Sửa chuyển động xe tại đoạn vào/ra dùng chung một làn để chỉ một xe đi qua, giảm tình trạng đứng khóa hoặc nhập tuyến lặp lại liên tục.

### Security

- Siết quyền truy cập hồ sơ, bảng quản trị, feedback và bình luận bằng GRANT/RLS phù hợp với `anon`, `authenticated` và admin; chỉ tài khoản đã xác thực mới gọi các hàm quản trị cần thiết.
- Cấp riêng quyền tối thiểu cho `service_role` trên hai schema `vivu_dev` và `vivu_prod` để công cụ quản lý admin hoạt động mà không mở rộng quyền dư thừa cho người dùng.

## [0.2.0] — 02/12/2026

### Added

- Thêm trang quản trị cho kiểm duyệt góp ý, bình luận, nội dung gắn cờ và nhật ký trạng thái; đồng thời cung cấp dashboard graph quản trị và công cụ cấp/quản lý quyền admin.
- Thêm đăng nhập OAuth theo cấu hình môi trường, hỗ trợ bật/tắt từng nhà cung cấp và giữ giao diện góp ý ẩn khi không có provider nào được bật.
- Thêm thông báo `toast` thống nhất cho thành công, cảnh báo, lỗi và xác nhận trong giao diện người dùng lẫn quản trị.
- Thêm trang Điều khoản sử dụng và mở rộng chính sách quyền riêng tư để mô tả góp ý, bình luận cùng dữ liệu đăng nhập.
- Thêm profile cấu hình dev/production riêng cho Supabase, quy trình áp migration qua CLI và lệnh giải phóng đúng port đang bị process khác chiếm.
- Thêm Service Worker cho bản production và cơ chế tải chi tiết cảnh tăng dần sau khung cảnh nền đầu tiên, ưu tiên asset WebP/GLB tối ưu để giảm chặn khi mở ứng dụng.

### Changed

- Giao diện góp ý chuyển thành panel tích hợp trong cảnh 3D, hỗ trợ thảo luận, trạng thái kiểm duyệt, nội dung riêng tư/công khai, ẩn danh và bình luận.
- Cấu hình Supabase dùng schema `vivu_dev` hoặc `vivu_prod` theo đúng profile Vite; liên kết OAuth và Redirect URL được tách biệt cho môi trường phát triển và production.
- Quản trị hỗ trợ tự duyệt nội dung sạch, giới hạn gửi, tên nhà cung cấp, email liên hệ admin và phân biệt rõ nội dung đang chờ, đã duyệt, đã xử lý, đã từ chối hoặc đã xóa.
- Tái thiết kế thanh điều khiển và các trang quản trị/graph theo hệ nút dùng chung, đồng thời cải thiện bố cục mobile.
- Hoạt cảnh dựng cảnh đổi sang hiệu ứng tăng trưởng mượt với khả năng nhường khung hình và tôn trọng thiết lập giảm chuyển động của hệ thống.

### Fixed

- Sửa các trường hợp đăng nhập, thông báo và panel góp ý làm lệch bố cục hoặc giữ trạng thái cũ sau khi đóng/mở.
- Sửa luồng kiểm tra quyền truy cập trang admin để chặn người không phải admin và hiển thị đúng trạng thái đăng nhập.
- Sửa vấn đề tải asset nặng trước khi khung cảnh nền sẵn sàng; môi trường development không còn đăng ký Service Worker production.

### Security

- Tách quyền đọc/ghi feedback, bình luận, hồ sơ, admin và hàm kiểm tra quyền bằng Row Level Security và migration riêng cho từng schema.
- Bỏ cơ chế cooldown phía ứng dụng, chuyển giới hạn gửi và quyền duyệt sang chính sách dữ liệu phía Supabase.

## [0.1.0] — 01/12/2026

### Added

- Dựng bản đồ 3D đầu tiên cho Khu di tích Kim Liên với nền ảnh vệ tinh Sentinel, dữ liệu OSM, tán cây, nhà cửa, hồ, sân và tuyến vào khu di tích.
- Thêm ba chế độ tham quan **Toàn cảnh**, **Đi bộ** và **Bay**, cùng điều hướng bằng chuột, cảm ứng, WASD/phím mũi tên và danh sách điểm đến.
- Thêm tuyến đường từ Quốc lộ 46 tới bãi xe, các lối đi nội bộ, sơ đồ thu nhỏ và khả năng chuyển giữa nền vệ tinh và sơ đồ.
- Thêm người tham quan, hướng dẫn viên, lực lượng an ninh, xe, cờ, mặt nước, đài phun và tùy chọn dừng/bật toàn bộ chuyển động cảnh.
- Phỏng dựng các điểm nổi bật gồm Giếng Cốc, cụm nhà Làng Sen, hồ sen, sân chính, cổng, đền, nhà tưởng niệm, các khu vườn và công trình phụ trợ.
- Thêm liên kết Google Maps, tour VR360, nguồn đối chiếu, dữ liệu StarGlobal và knowledge graph nối điểm đến với nguồn tham khảo.
- Thêm trang graph công khai để khám phá địa điểm, nguồn, góc ảnh, quan hệ và mức độ chắc chắn của dữ liệu.
- Thêm góp ý cộng đồng trong cảnh 3D, hệ thống duyệt/từ chối, ghim theo địa điểm hoặc tọa độ, bình luận và dashboard quản trị cơ bản.
- Thêm trang quyền riêng tư và quy trình yêu cầu xóa dữ liệu, cùng app icon và cấu hình deploy GitHub Pages.

### Changed

- Mặt đường, cây, cỏ, hàng rào và công trình được chia thành module mô hình tái sử dụng; cảnh chỉ hiển thị các phần phỏng dựng kèm nhãn mức độ chắc chắn phù hợp.
- Lộ trình đi bộ cắt bỏ nhà, ao, bồn cây, tường và vật cản, đồng thời kết nối bãi xe với các cụm điểm đến chính.

### Security

- Giới hạn góp ý công khai chỉ hiển thị sau khi duyệt; nội dung riêng tư được lưu cho tác giả và quản trị viên, kèm chính sách xóa dữ liệu tài khoản.

