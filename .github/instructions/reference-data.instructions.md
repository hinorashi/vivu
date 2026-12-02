---
applyTo: "src/places.js,src/village-layout.js,src/tour-link.js,src/place-graph.js,src/graph-page.js,src/map.js,graph.html,index.html,lang-sen.geo.json,assets/place-links.json,assets/place-graph.json,assets/panoramas.json,assets/starglobal-scenes.json,scripts/import-*.mjs,scripts/build-place-graph.mjs,test/place-graph.test.js,test/map.test.js,test/models.test.js"
---

# Địa điểm và nguồn tham chiếu

## Định danh và độ chắc chắn

- Tên hiển thị dùng địa danh tự nhiên, ví dụ “Hồ sen cạnh giếng Cốc”; để `node57`/scene ID trong metadata và link nguồn, không đưa vào tên địa điểm.
- Giữ ID ổn định. Phân biệt GPS **điểm chụp**, ghim ảnh và tâm công trình; không ghép địa điểm chỉ bằng tên kỹ thuật hoặc khoảng cách GPS.
- [README](../../README.md#knowledge-graph-nguồn-tham-chiếu) mô tả schema, nguồn và độ chắc chắn. `depicts`, `nearby`, `appearance_reference` có nghĩa khác nhau; đi chung node tour không chứng minh cùng địa điểm hoặc có lối đi thực địa.

## Ghi chú địa điểm trên giao diện

- `place.note` là lời giới thiệu cho khách tham quan, không phải nhật ký triển khai: mỗi địa điểm có tối thiểu 3 câu ngắn về nét thú vị, trải nghiệm hoặc cách thưởng thức cảnh.
- Viết tiếng Việt có dấu, giọng vui vẻ, hóm hỉnh nhưng ôn hòa; câu đơn giản, súc tích, gần gũi và gắn kết cộng đồng.
- ID nội bộ, node/scene, tên nhà cung cấp tour, dữ liệu OSM, kích thước, vật liệu, thuật toán, footprint và chi tiết dựng mô hình thuộc metadata hoặc evidence, không đưa vào lời giới thiệu.
- Thông tin chưa xác minh, chưa có tên chính thức hoặc chỉ là phỏng dựng vẫn phải nói thẳng cho người xem bằng cách diễn đạt tự nhiên.
- Đặt cảnh báo dùng chung về minh họa và lối đi thực địa trong “Lời tựa”; không lặp cảnh báo đó ở từng `place.note`.
- Khi thêm hoặc đổi ghi chú, kiểm thử phải xác nhận mọi `place.note` có ít nhất 3 câu và không chứa thuật ngữ triển khai.

## Hai tour 360°

- [VR360 / Pano2VR](https://vr360.com.vn/projects/ditich-langkimlien-vr360/): `pano.xml` có GPS từng điểm chụp; `altitude = -3048` là ảnh mặt đất, giá trị dương là drone, không phải tọa độ công trình.
- Mở link VR360 qua `openTour` trong [tour-link.js](../../src/tour-link.js). Nút bắt đầu mở `node66` và skin có thể xoá hash; helper giữ tab `vivu-vr360`, lần bấm sau gửi `#nodeNN,vivuK` mới để kích hoạt `hashchange`. Không mô tả lần mở đầu là bảo đảm đến đúng node.
- [StarGlobal / krpano](https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/): deep-link `?startscene=<name>`. Đọc danh mục đang hoạt động qua `krpano.get('scene[i].name|title|lat|lng')` trong browser; XML thô có thể còn scene đã gỡ. Sơ đồ tham khảo: `starglobal/xml/ban-do-cum-di-tich-lang-sen_rev02.jpg` trên tour.
- Xem nhiều hướng/góc mặt đất để xác minh hình khối và vật liệu; chỉ lưu metadata/liên kết theo quy tắc nguồn trong [AGENTS.md](../../AGENTS.md).

## Import và sinh graph

- `node scripts/import-osm.mjs <map.osm.json>` làm mới GeoJSON; `node scripts/import-panoramas.mjs` làm mới metadata GPS VR360. Kiểm tra diff dữ liệu sau import.
- Sửa [place-links.json](../../assets/place-links.json), danh mục [places.js](../../src/places.js) hoặc metadata nguồn; [place-graph.json](../../assets/place-graph.json) là kết quả sinh, không biên tập trực tiếp.
- Khi sửa danh mục/ánh xạ/metadata/mặt bằng có ảnh hưởng graph: chạy `npm run graph:build`, `npm run graph:check` và `node --test test/place-graph.test.js`; lưu dữ liệu nguồn và kết quả sinh trong cùng thay đổi.
- Giữ evidence, nguồn và độ chắc chắn cho ánh xạ mới; thông tin suy đoán phải được phản ánh trong ghi chú người dùng, không chỉ trong graph.
