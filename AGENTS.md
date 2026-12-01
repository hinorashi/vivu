# Hướng dẫn cho agent — Vi Vu Làng Sen

Ứng dụng Three.js tham quan Khu di tích Kim Liên (Làng Sen, Nghệ An): chế độ toàn cảnh, đi bộ, bay; nền ảnh vệ tinh + OSM. Chi tiết nguồn dữ liệu, giấy phép và cấu trúc: [README.md](README.md).

## Ngôn ngữ

- Tài liệu cho người đọc (README, docs, ghi chú trong UI): **tiếng Việt** có dấu đầy đủ.
- Instruction cho agent và hội thoại với người dùng: **tiếng Việt**.
- Định danh, lệnh, đường dẫn, mã nguồn giữ nguyên dạng gốc (thường là tiếng Anh).

## Lệnh

- `npm run dev` — dev server Vite (`http://localhost:5173/`).
- `npm test` — `node --test` (thư mục `test/`).
- `npm run build` — build production (cảnh báo bundle > 500 KB là đã biết).
- `node scripts/import-osm.mjs <map.osm.json>` — làm mới `lang-sen.geo.json`.
- `node scripts/import-panoramas.mjs` — làm mới `assets/panoramas.json` (GPS điểm chụp VR360).
- `npm run blender -- --check` — kiểm tra Blender (tìm qua biến `BLENDER`, `C:\Program Files\Blender Foundation\Blender *` hoặc PATH) và xuất thử một GLB.
- `npm run blender -- <model.blend> assets/<ten>-vN.glb` — xuất mesh của `.blend` thành GLB (mét, +Y lên, không Draco); từ chối ghi đè tệp đã có.

Không thêm dependency, test runner hay công cụ build khi chưa cần thiết.

## Hệ toạ độ và cấu trúc

- Gốc `[105.5554976, 18.6747468]`; +X đông, +Z nam, 1 unit = 1 m. Dùng `project`/`unproject` trong `src/map.js`.
- `src/models/*` — factory mô hình: dựng trong hệ local (đáy Y=0, mặt tiền hướng +Z, đơn vị mét), trả về `THREE.Group`, không biết toạ độ thế giới.
- `src/heritage.js`, `src/village-layout.js`, `src/places.js` — bố trí mô hình vào footprint/toạ độ, điểm đến và điểm đứng.
- `src/map.js` — footprint dùng chung cho cả nền và va chạm đi bộ; mọi vật cản mới phải đi qua đây.

## Thư viện mô hình 3D

- Mô hình đã dựng là tài sản tái sử dụng: **không xoá hay ghi đè** factory/style cũ.
- Khi đổi thiết kế, tạo style/variant mới (vd. `memorial-v2` hoặc factory mới), nhúng vào cảnh bằng cách chuyển bố trí sang bản mới; bản cũ vẫn dựng được.
- Mỗi style/factory cần ít nhất một test render qua interface công khai (`test/models.test.js`, `test/map.test.js`).
- Model dựng trong Blender: lưu `.blend` nguồn cạnh GLB nếu được phép chia sẻ, xuất bằng `npm run blender`, nạp qua `src/heritage-assets.js` và thêm thành variant mới.
- Quy trình phục dựng địa điểm (neo tọa độ, gom bằng chứng, chọn procedural/Blender/AI, kiểm tra va chạm, xác minh): skill [`web-3d-reconstruction`](.agents/skills/web-3d-reconstruction/SKILL.md).

## Nguồn tham khảo

- Ảnh báo, Google Maps và tour 360 chỉ để **quan sát**; không tải ảnh/tile của họ vào repo hay nhúng vào sản phẩm, chỉ gắn link ra nguồn.
- Tour VR360 (Pano2VR): `https://vr360.com.vn/projects/ditich-langkimlien-vr360/` — `pano.xml` có GPS từng điểm chụp; `altitude` = -3048 là ảnh mặt đất (vị trí đáng tin), giá trị dương là vị trí drone (không phải vị trí công trình). Deep-link: `#nodeNN`, nhưng nút “Bắt đầu tham quan” luôn mở `node66` và skin tự `replaceState` hash. Mở link qua `openTour` (`src/tour-link.js`): giữ một tab tên `vivu-vr360`, lần bấm sau gán hash mới `#nodeNN,vivuK` để `hashchange` nhảy đúng node.
- Tour StarGlobal (krpano): `https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/` — đọc danh sách scene qua `krpano.get('scene[i].name|title|lat|lng')` trong browser; có sơ đồ `starglobal/xml/ban-do-cum-di-tich-lang-sen_rev02.jpg`. Deep-link: `?startscene=<name>`.
- Dùng Playwright MCP để xem ảnh 360 làm mẫu hình khối/vật liệu; ảnh chụp màn hình là tệp tạm, xoá sau khi dùng.
- Asset nhị phân chỉ nhận CC0/CC-BY và phải ghi nguồn trong README.
- Vị trí, công năng hoặc hình dáng suy đoán phải ghi “phỏng dựng”/“minh họa” trong ghi chú điểm đến.

## Git

Không commit/push khi người dùng chưa yêu cầu.
