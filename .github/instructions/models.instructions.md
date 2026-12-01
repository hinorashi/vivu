---
applyTo: "src/models/**/*.js,src/heritage.js,src/heritage-assets.js,src/village-layout.js,scripts/blender.mjs,scripts/*.py,assets/**/*.glb,test/models.test.js"
---

# Mô hình và bố trí cảnh

## Hợp đồng mô hình

- Factory trong [src/models/](../../src/models/) dựng trong hệ local: đáy Y=0, mặt tiền +Z, +Y lên, đơn vị mét; trả về `THREE.Group` và không biết tọa độ thế giới.
- Giữ factory/style cũ dựng được. Đổi thiết kế bằng style/variant hoặc factory mới, rồi chuyển bố trí sang mẫu mới; giữ test của mẫu cũ.
- Đặt tọa độ/hướng trong [village-layout.js](../../src/village-layout.js) và lớp bố trí [heritage.js](../../src/heritage.js), không nhúng vị trí thế giới vào factory.
- Gốc địa lý `[105.5554976, 18.6747468]`, +X đông, +Z nam; dùng `project`/`unproject` của [map.js](../../src/map.js).
- Tái sử dụng mẫu cây/người/đồ trang trí, gom geometry hoặc instancing theo mẫu/vật liệu khi lặp nhiều đối tượng. Giữ biến thiên có seed để cảnh bất quy tắc nhưng tái lập được.
- Mặt lát hiện hành là gạch/đá **ngà sáng**; không biến bụi bẩn hoặc vùng tối trong ảnh tham khảo thành màu nền tối. Giữ style `classic` khi bổ sung thiết kế mới.

## Blender và asset

- `npm run blender -- --check` kiểm tra Blender và xuất thử GLB; script tìm qua biến `BLENDER`, thư mục cài đặt Windows hoặc PATH.
- `npm run blender -- <model.blend> assets/<ten>-vN.glb` xuất mét, +Y lên, không Draco, từ chối ghi đè.
- Lưu `.blend` cạnh GLB nếu được phép chia sẻ, nạp qua [heritage-assets.js](../../src/heritage-assets.js) và đăng ký variant mới.

## Kiểm chứng

- Mỗi style/factory mới có test dựng qua interface công khai trong [models.test.js](../../test/models.test.js) hoặc [map.test.js](../../test/map.test.js); kiểm tra kích thước, cửa/bậc hoặc va chạm khi liên quan.
- Chạy `node --test test/models.test.js test/map.test.js`, rồi `npm run build` khi sửa mô hình.
- Khi có GLB, xem trong trình duyệt với asset thật: fixture hình học của Node test có thể không phát hiện cửa bị mesh nhập khẩu che kín.
- Thêm vật cản hoặc thay footprint phải đồng bộ [hướng dẫn đường đi](walking-motion.instructions.md); thêm bằng chứng/địa điểm theo [hướng dẫn nguồn](reference-data.instructions.md).
