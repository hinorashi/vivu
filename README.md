# Vi Vu · Làng Sen

Bản tham quan Three.js của Làng Sen (xã Kim Liên, Nghệ An). Ghim [Làng Sen Quê Bác](https://maps.app.goo.gl/6HNV7NbQZ4jLYAFt6) xác định gốc tọa độ **18.6747468° B, 105.5554976° Đ**. Bản dựng kết hợp ảnh vệ tinh, bản đồ chiều cao tán cây và mặt bằng OSM trên khoảng **970 × 945 m**; không dùng ảnh nền hoặc mô hình của Google.

## Chạy

Cần Node.js 22.12+ và trình duyệt hỗ trợ WebGL 2.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in trên terminal. `npm test` kiểm tra phép chiếu và vị trí đi bộ; `npm run build` xuất trang tĩnh vào `dist`; `npm run preview` phục vụ bản đã build. Dữ liệu và thư viện được đóng gói cùng ứng dụng, không cần API key, CDN hay truy vấn bản đồ lúc tham quan.

## Tham quan

- **Toàn cảnh:** kéo để xoay, cuộn hoặc chụm hai ngón để thu phóng. Chọn nhãn trên bản đồ để ngắm một địa điểm, rồi bấm **Đi bộ** hoặc **Bay** để xuất phát tại đó. Bấm **Toàn cảnh** để lấy lại khung hình chung.
- **Đi bộ:** WASD hoặc phím mũi tên để di chuyển, kéo để nhìn quanh, Shift đi nhanh. Tầm mắt cao 1,65 m; không đi xuyên nhà, xuống ao hoặc ra ngoài vùng bản đồ.
- **Bay:** di chuyển ngang như đi bộ, E để lên, Q để xuống. Có thể đổi qua lại giữa bay và đi bộ; nếu hạ xuống ao hoặc nhà, ứng dụng tìm đất trống lân cận. Esc trở về toàn cảnh.
- Trên màn hình cảm ứng, vuốt để nhìn và dùng cụm phím điều hướng, kể cả nút tăng/giảm độ cao khi bay. Sơ đồ nhỏ luôn hướng bắc; mũi tên chỉ hướng nhìn. Ở chế độ toàn cảnh, nó đánh dấu tâm quan sát.
- **Nền → Vệ tinh / Sơ đồ:** thay lớp nền mà không làm đổi vị trí người xem. Lớp vệ tinh mặc định giữ các nét đường, sân và ao OSM để vẫn đọc được ở tầm mắt.
- **Điểm đến:** 9 điểm gồm Nhà cụ Nguyễn Sinh Sắc, Cụm ao phía đông, Lối hàng cây, Ao sen (góc ảnh), Nhà tưởng niệm (góc ảnh), Đình làng Sen, Nhà thờ họ Nguyễn Sinh, Nhà văn hóa Kim Liên và Làng Sen Quê Bác. Chọn nhãn trong cảnh hoặc chọn từ danh sách, kể cả khi điểm nằm ngoài khung nhìn. Chọn góc ảnh từ danh sách sẽ đưa người xem tới vị trí chụp ở chế độ đi bộ.
- **Mở Google Maps** mở liên kết địa điểm đã biết hoặc ghim tọa độ của điểm được chọn, không phải tọa độ camera. **Mở ảnh gốc** là liên kết riêng tới [Ao sen](https://maps.app.goo.gl/4wQ4gyhwBeeghNCP7) hoặc [Nhà tưởng niệm](https://maps.app.goo.gl/PazvvMdET4MSbN766). Chỉ mở Google khi người xem bấm liên kết; không cần khóa API. Để thêm liên kết chia sẻ chính thức cho một điểm, đặt `mapsUrl` trong [danh mục điểm đến](./src/places.js); `photoUrl` chỉ dành cho ảnh.
- **Nguồn vị trí:** [Đình làng Sen](https://dulichnamdan.nghean.gov.vn/vi/dinhlangsen) và [Nhà thờ họ Nguyễn Sinh](https://dulichnamdan.nghean.gov.vn/vi/nhathonguyensinh) dùng tọa độ công bố trên Cổng du lịch Nam Đàn. Đây là ghim tham quan, không phải ranh giới kiến trúc đã đo. Nhà văn hóa Kim Liên đánh dấu [khuôn viên theo OSM](https://www.openstreetmap.org/way/446762236). Với Nhà cụ Nguyễn Sinh Sắc, ghim [cổng du lịch](https://dulichnamdan.nghean.gov.vn/vi/nhacunguyensinhsac) và dấu nhà OSM chưa trùng nhau; Vi Vu giữ dấu OSM và ghi rõ cần xác minh.

### Phục dựng từ ảnh thực địa

Một ảnh chia sẻ có ích để đối chiếu kiểu mái, cửa và vật liệu; nó không cung cấp chiều sâu, tỷ lệ tuyệt đối hay mặt sau bị khuất. Vi Vu chỉ liên kết tới ảnh Google Maps, không trích ảnh, Street View hay lưới 3D của Google để tái tạo công trình. Nếu tác giả cho phép sử dụng, lấy **ảnh gốc trực tiếp từ tác giả** theo phạm vi quyền đã thống nhất.

Để làm mô hình sát thực hơn, chụp nhiều góc quanh cùng một công trình (khi được phép), giữ các phần kề nhau chồng lấn khoảng 70–80% và đo ít nhất một kích thước thật để đặt tỷ lệ. Dùng [COLMAP](https://colmap.github.io/tutorial.html) hoặc Meshroom để khớp ảnh và dựng lưới, kiểm tra lại kích thước độc lập, sửa các phần khuất trong Blender, rồi xuất GLB theo mét cho Three.js. Với ao sen, mặt nước phản chiếu và lá chuyển động khó khớp ảnh; nên đo đường bờ, dùng ảnh để đối chiếu thực vật thay vì coi mặt nước là một vật thể tĩnh.

## Nguồn và độ chính xác

[Dữ liệu GeoJSON](./lang-sen.geo.json): © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), theo giấy phép [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bản trích lấy ngày 01/12/2026 (giờ Việt Nam) từ [OSM Map API](https://api.openstreetmap.org/api/0.6/map.json?bbox=105.5509,18.6705,105.5601,18.6790). Để tạo lại, lưu kết quả API dưới dạng JSON rồi chạy `node scripts/import-osm.mjs <đường-dẫn-tệp>`. Bộ chuyển đổi giữ hình học và các thuộc tính cần để hiển thị, bỏ thông tin tài khoản người đóng góp.

Mỗi đơn vị trong cảnh tương ứng một mét. Đường, ao, mảng vườn, bãi đỗ, sân đi bộ (kể cả vòng trong), hàng cây và mặt bằng nhà lấy từ OSM. Bề rộng đường, hình mái và chiều cao nhà là minh họa. Nền phẳng; vùng trống không có nghĩa là ngoài thực địa không có công trình. Tọa độ và tên **nhà cụ Nguyễn Sinh Sắc** theo [way 241936043](https://www.openstreetmap.org/way/241936043), có ghi chú cần xác minh vị trí.

### Ảnh vệ tinh và cây

- **Mặt đất:** [Sentinel‑2C L2A, 07/04/2026, ô 48QWF](https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a/items/S2C_T48QWF_20260407T034116_L2A). [Ảnh màu cắt](./assets/sentinel.png) có 97 × 95 pixel, độ phân giải gốc 10 m; không đủ để nhận dạng lá sen, mái hiên hoặc từng thân cây. Kiểm tra lớp SCL (20 m) trong vùng trích, chỉ gặp lớp 4 và 5, không gặp lớp mây/bóng mây. Ảnh được chiếu lại về WGS84, bắc ở trên, khớp bốn mép GeoJSON, không làm nét bằng AI. *Contains modified Copernicus Sentinel data (2026).* [Điều khoản Copernicus](https://dataspace.copernicus.eu/terms-and-conditions).
- **Cây:** Meta and World Resources Institute (WRI), 2024, [High Resolution Canopy Height Maps](https://registry.opendata.aws/dataforgood-fb-forests/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source imagery for CHM © 2016 Maxar. Truy cập 01/12/2026. Đây là dữ liệu **ước tính chiều cao**, không phải ảnh Maxar dùng làm texture. [Bản trích đã xử lý](./assets/canopy.json) giữ tọa độ và chiều cao các đỉnh tán từ ô `132210310` (~1,1 m/pixel tại Kim Liên). Các đỉnh từ 3 m trở lên được lọc theo khoảng cách và NDVI ≥ 0,32 từ B04/B08 của cảnh Sentinel. Khi dựng 3D, bỏ thân cây nằm trong nhà, ao, sân lát, bãi xe, đường hoặc quá gần cây đã vẽ trên OSM. Hai nguồn không cùng thời điểm; tâm tán, chiều cao và số lượng biểu tượng không phải số đo hay kiểm kê thực địa.
- **Tái tạo dữ liệu:** chạy `uv run scripts/import-satellite.py` từ thư mục dự án. Script đọc theo vùng từ các GeoTIFF công khai, kiểm tra độ phủ và lớp mây rồi xuất hai tài nguyên cục bộ. Chỉ bước tạo lại cần Python và Internet; chạy ứng dụng không cần hai thứ này ngoài việc phục vụ trang cục bộ.
