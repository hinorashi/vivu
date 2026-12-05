---
name: poly-pizza-import
description: Download, inspect, optimize, integrate, credit and verify Poly Pizza GLB characters or vehicles in Vi Vu. Use for Poly Pizza links, CC0/CC-BY asset imports, skinned character clips, root-motion bugs or replacing 3D models.
---

# Poly Pizza import cho Vi Vu

## Quy trình

1. **Cổng giấy phép**
   - Ghi title, creator, Poly Pizza URL và license trước khi tải.
   - Chỉ nhận `CC0` hoặc `CC-BY`; CC-BY phải credit trong `README.md`.
   - Giữ bản GLB nguồn cạnh bản runtime; tên file dùng slug tác giả/tên asset.
   - Done khi source và credit đã xác định được duy nhất.

2. **Tải và kiểm tra**
   - Lấy GLB từ meta `twitter:player`/`src` của trang Poly Pizza.
   - Chạy `npx @gltf-transform/cli inspect <file> --format csv` và `validate <file>`.
   - Ghi bbox, animation, triangle/vertex, texture và extension.
   - Done khi validate không có error và kích thước/extension đã hiểu.

3. **Nhân vật skinned**
   - Giữ clip locomotion in-place: `Idle`, `Walk`, `Run`, `Run_Back`, `Run_Left`, `Run_Right`; clip thiếu được fallback về `Walk` hoặc `Idle`.
   - Chạy `npm run asset:locomotion -- source.glb assets/name-opt.glb`.
   - `scripts/prepare-skinned-glb.mjs` chặn root-motion trên `Body/Hips/Root/Pelvis`; runtime còn `selectLocomotionAnimations()` làm lớp kiểm tra thứ hai.
   - Dùng `SkeletonUtils.clone` và một `AnimationMixer` cho mỗi actor.
   - Không nén skinned GLB nếu Meshopt/quantize làm sai local transform hoặc bbox; ưu tiên hierarchy đúng hơn dung lượng.
   - Done khi chỉ còn clip locomotion cần dùng, mọi clip đều không có root-motion và actor đứng trên `Y=0`.

4. **Nhân vật tĩnh**
   - Không gọi `createImportedPerson()` hoặc `npm run asset:locomotion` khi GLB không có animation.
   - Tối ưu hình học như asset tĩnh và đăng ký qua `createImportedStaticPerson()`.
   - Actor phải có tọa độ đứng cố định, không có `route`; giữ nguyên asset nguồn trong `assets/` nếu chỉ ẩn một nhân vật khỏi cảnh.
   - Kiểm tra thumbnail và browser để xác nhận phụ kiện/vũ khí phù hợp bối cảnh.
   - Done khi nhân vật đúng tỷ lệ, không “trượt” trên tuyến và file bị ẩn không bị xóa.

5. **Xe hoặc cảnh vật tĩnh**
   - Chạy `npx @gltf-transform/cli optimize source.glb output.glb --compress meshopt --texture-compress webp --texture-size 1024`.
   - Nếu texture lớn, kiểm tra lại `inspect`; giảm kích thước texture có kiểm chứng.
   - Scale theo footprint variant ở `src/models/vehicles.js`, không đổi `vehicleSizes` chỉ để làm hình vừa.
   - Done khi runtime dùng Meshopt, bbox hợp lý theo mét và file đủ nhẹ.

6. **Tích hợp**
   - Nạp asset tăng dần qua `src/heritage-assets.js`.
   - Chuẩn hóa/clone qua `src/models/imported-assets.js`.
   - Nhân vật gắn actor ID trong `src/people-layout.js`; xe gắn variant trong `src/village-layout.js`.
   - Xe chạy vẫn đi qua `src/parking.js` và hệ avoidance; chỉ đổi geometry model.
   - Done khi không đặt tọa độ thế giới trong factory và không bỏ qua collision/footprint.

7. **Kiểm chứng và công bố**
   - Chạy test nhỏ nhất, tối thiểu `node --test test/models.test.js test/people.test.js test/map.test.js`.
   - Chạy `npm run build`.
   - Mở browser từ điểm nhìn gần, kiểm tra hướng mặt, animation, xe đỗ/xe chạy, network 200 và console sạch.
   - Nếu đổi tập asset cache, tăng `CACHE_VERSION` trong `public/sw.js`.
   - Cập nhật `README.md`, `KNOWLEDGE.md`, `CHANGELOG.md`, `changelog.html`.
   - Dọn mọi output thử, clip và screenshot tạm.
   - Done khi source, runtime, credit, test và browser smoke test đều hoàn tất.

## Bài học chính

Root-motion là lỗi tái diễn nguy hiểm: một clip đi bộ có thể dịch `Hips` vài mét rồi loop bật ngược dù actor route vẫn đúng. Chọn clip theo đo khoảng cách, không chỉ theo tên. Với skinned asset, transform đúng quan trọng hơn thêm nén geometry.
