# Kiến thức chung

Tài liệu này lưu các kiến thức bền vững, đã kiểm chứng của dự án để agent tra cứu và tái sử dụng giữa các phiên làm việc.

## Mục lục

- [Cấu trúc trang Vite và trang tài liệu](#cấu-trúc-trang-vite-và-trang-tài-liệu)
- [SEO và URL triển khai](#seo-và-url-triển-khai)
- [Nhạc nền bản đồ](#nhạc-nền-bản-đồ)
- [Mô hình 3D và asset](#mô-hình-3d-và-asset)
  - [Hợp đồng module mô hình](#hợp-đồng-module-mô-hình)
  - [Blender và pipeline asset](#blender-và-pipeline-asset)
- [OpenStreetMap và graph nguồn tham chiếu](#openstreetmap-và-graph-nguồn-tham-chiếu)
  - [Phạm vi của hai nguồn dữ liệu](#phạm-vi-của-hai-nguồn-dữ-liệu)
  - [Tra cứu trực tiếp trên OpenStreetMap](#tra-cứu-trực-tiếp-trên-openstreetmap)
  - [Đưa OSM feature vào graph](#đưa-osm-feature-vào-graph)
- [Dữ liệu vệ tinh và tán cây](#dữ-liệu-vệ-tinh-và-tán-cây)
- [Lối đi cụm ba nếp nhà, hồ sen và Giếng Cốc](#lối-đi-cụm-ba-nếp-nhà-hồ-sen-và-giếng-cốc)
- [Live Editor và tệp chỉnh cảnh](#live-editor-và-tệp-chỉnh-cảnh)
- [Góp ý cộng đồng trên bản đồ 3D](#góp-ý-cộng-đồng-trên-bản-đồ-3d)
  - [Kiến trúc và ranh giới](#kiến-trúc-và-ranh-giới)
  - [Mô hình dữ liệu và ý nghĩa trạng thái](#mô-hình-dữ-liệu-và-ý-nghĩa-trạng-thái)
  - [Danh tính và ẩn danh](#danh-tính-và-ẩn-danh)
  - [Phạm vi feedback và UI bản đồ](#phạm-vi-feedback-và-ui-bản-đồ)
  - [Admin moderation](#admin-moderation)
  - [An toàn và validation](#an-toàn-và-validation)
  - [Kiểm chứng khi sửa feedback](#kiểm-chứng-khi-sửa-feedback)
- [Phím tắt bản đồ](#phím-tắt-bản-đồ)
- [Sơ đồ vị trí](#sơ-đồ-vị-trí)
- [Trò chuyện chung](#trò-chuyện-chung)
- [Kho tư liệu Quê Bác, @Sen và hướng dẫn viên](#kho-tư-liệu-quê-bác-sen-và-hướng-dẫn-viên)
- [Vi vu online và thống kê di chuyển](#vi-vu-online-và-thống-kê-di-chuyển)
  - [Thống kê truy cập trang](#thống-kê-truy-cập-trang)
    - [Cách hoạt động](#cách-hoạt-động)
    - [Ý nghĩa các chỉ số](#ý-nghĩa-các-chỉ-số)
    - [Hạn chế quan trọng](#hạn-chế-quan-trọng)
  - [Phiên Vi Vu và thống kê di chuyển](#phiên-vi-vu-và-thống-kê-di-chuyển)
- [Hoạt cảnh giao thông và tránh va chạm](#hoạt-cảnh-giao-thông-và-tránh-va-chạm)
  - [Phạm vi](#phạm-vi)
  - [Mô hình thành phần](#mô-hình-thành-phần)
  - [Hợp đồng actor](#hợp-đồng-actor)
  - [Bất biến](#bất-biến)
  - [Máy trạng thái có hẹn giờ](#máy-trạng-thái-có-hẹn-giờ)
  - [Phân loại xung đột và ưu tiên](#phân-loại-xung-đột-và-ưu-tiên)
  - [Chọn đường né](#chọn-đường-né)
  - [Vượt](#vượt)
  - [Liên kết nhiều hệ](#liên-kết-nhiều-hệ)
  - [Cạm bẫy đã kiểm chứng](#cạm-bẫy-đã-kiểm-chứng)
  - [Kiểm chứng khi sửa chuyển động](#kiểm-chứng-khi-sửa-chuyển-động)

## Cấu trúc trang Vite và trang tài liệu

- Vite ở chế độ multi-page: mỗi HTML gốc là một entry build, khai báo trong [vite.config.js](./vite.config.js). Không chuyển các trang tài liệu sang SPA vì các URL `privacy.html` và `terms.html` đã được cấu hình ở OAuth/provider.
- Header và footer chung của `privacy.html`, `terms.html`, `data-deletion.html`, `changelog.html` được chèn qua [scripts/vite-page-shell.mjs](./scripts/vite-page-shell.mjs) bằng hook `transformIndexHtml`.
- Các HTML tài liệu giữ hai marker `vivu:page-header` và `vivu:page-footer`. Khi thêm một trang vào shell, phải khai báo đường dẫn trong helper, giữ marker, gắn class `document-page` và thêm trang vào Vite build input.
- Topbar dùng `position: sticky`; [src/legal.css](./src/legal.css) cũng đặt `scroll-padding-top` và chiều cao bù trên mobile để nội dung/anchor không bị topbar che.
- Trang bản đồ là canvas toàn viewport: [index.html](./index.html) dùng `viewport-fit=cover`, còn [src/style.css](./src/style.css) khóa grid `body` vào `100dvh`, chặn tràn/scroll ngang và bù `env(safe-area-inset-*)` cho header/footer. Không đổi chiều rộng bằng `position: fixed` hay khóa pinch zoom vì sẽ làm hỏng khả năng phóng to và tính lại camera.

## SEO và URL triển khai

- [scripts/vite-seo.mjs](./scripts/vite-seo.mjs) là nguồn chuẩn cho title, description, canonical, Open Graph, Twitter Card, JSON-LD, `robots.txt` và `sitemap.xml`. Plugin chạy trong build nên URL không bị hardcode riêng trong từng HTML.
- `VITE_SITE_URL` xác định origin/path production và phải kết thúc bằng `/`. Giá trị mặc định hiện tại là `https://hinorashi.github.io/vivu/`; khi bật custom domain thì workflow dùng `https://namdan.net/` thay cho prefix GitHub Pages.
- Trang bản đồ và các trang tài liệu công khai có canonical và metadata riêng. Trang quản trị, graph nguồn quản trị và redirect graph luôn `noindex, nofollow, noarchive` và bị loại khỏi sitemap.
- `robots.txt` và `sitemap.xml` được sinh ở root của artifact Pages. Khi deploy dạng project site, crawler chỉ tra `robots.txt` ở origin `hinorashi.github.io`, không phải `/vivu/`; vì vậy trang riêng tư không được dựa vào robots và phải giữ thẻ `noindex`. Khi chuyển `namdan.net` thành custom domain, file root mới kiểm soát được origin đúng cách.
- Ảnh Open Graph dùng bản `assets/app-icon-1024.png` được plugin phát hành thành `app-icon-1024.png`; không đưa lại binary vào `public/` hoặc hardcode đường dẫn domain.

## Nhạc nền bản đồ

- Danh sách và trạng thái phát nhạc nằm trong [src/background-music.js](./src/background-music.js). [src/main.js](./src/main.js) dùng `import.meta.glob` quét đệ quy thư mục `music/`, nên thêm/xóa/đổi tên file audio không cần sửa source code; build cần chạy lại để cập nhật asset phát hành.
- Nhạc nền bật mặc định và lưu lựa chọn bật/tắt trong `localStorage`. Khi Toàn cảnh bắt đầu tự xoay sau `VITE_OVERVIEW_AUTO_ROTATE_IDLE_SECONDS`, `playAutomatically()` cũng được gọi để dùng cùng khoảng chờ; `Pause` chủ động không bị lần tự xoay sau ghi đè.
- Audio được import bằng `?url` để Vite phát hành thành asset có hash. Nhãn bài hát giữ nguyên tên file trên disk, gồm cả phần mở rộng; thư mục trống vẫn để app chạy bình thường và chỉ vô hiệu nút Nhạc nền.
- Service Worker cache-first gồm các định dạng audio đang quét. Trình duyệt có thể tải audio bằng request `Range` và nhận `206 Partial Content`; response loại này không được ghi vào Cache API vì chỉ response đầy đủ `200` mới được cache. Khi đổi tập asset hoặc chiến lược cache phải tăng `CACHE_VERSION` trong [public/sw.js](./public/sw.js).

## Mô hình 3D và asset

### Hợp đồng module mô hình

- Factory trong `src/models/` không chứa tọa độ Làng Sen. Chúng nhận tham số hình học rồi trả `THREE.Group` theo mét: nền ở `Y=0`, mặt trước hướng `+Z`, có thể đặt, xoay, scale hoặc `clone(true)` để tái sử dụng.
- `src/heritage.js` và `src/village-layout.js` sở hữu tọa độ, hướng, biến thể và cách sắp cảnh; `src/models/` chỉ sở hữu hình học. Va chạm được khai báo riêng trong `src/map.js`, `src/house-access.js` hoặc layout tương ứng; thêm mesh vào scene không tự sinh vật cản.
- Builder trong `src/models/builder.js` gộp hình học theo màu/material để giảm draw call. Khi clone, chỉ `dispose()` geometry/material ở nơi sở hữu tài nguyên gốc; không dispose tài nguyên vẫn được nhiều bản sao dùng chung.
- Khi sửa mẫu đã dùng trong cảnh, ưu tiên thêm biến thể mới thay vì thay hình dạng hoặc xóa mẫu cũ không có migration rõ ràng. [test/models.test.js](./test/models.test.js) là hợp đồng smoke test chung cho factory, đảo ao, miệng giếng, UV và luồng dựng cảnh.

| Nhóm | Module chính | Ranh giới trách nhiệm |
|---|---|---|
| Nhà và cửa | `src/models/buildings.js`, `src/house-access.js` | Hình học công trình và hành lang/cửa có thể đi qua |
| Người | `src/models/people.js`, `src/people-layout.js`, `src/people.js` | Hình người, pose, tuyến, instancing và hoạt cảnh |
| Xe | `src/models/vehicles.js`, `src/parking.js` | Geometry xe, mặt bằng bãi, tuyến và hoạt cảnh hai bãi |
| Nước/cây/cảnh quan | `src/models/water.js`, `src/models/lotus.js`, `src/models/scenery.js`, `src/models/*-garden.js` | Hình học thủ tục, asset dùng chung và footprint cảnh quan |
| Tích hợp | `src/heritage.js`, `src/village-layout.js`, `src/map.js` | Biến thể, vị trí thực, hướng nhìn, collision và dữ liệu tham quan |

### Blender và pipeline asset

- Chạy `npm run blender -- --check` trước khi dựng/export. Lệnh tìm executable qua `BLENDER`, đường dẫn Blender trên Windows rồi `PATH`.
- Blender dùng mét: 1 unit = 1 m, đáy ở `Z=0`, mặt tiền hướng `-Y` để sau khi exporter đổi trục thành `+Z` trong Three.js. Áp dụng scale/rotation trước export.
- `npm run blender -- model.blend assets/ten-mau-v1.glb` gọi [scripts/blender-export.py](./scripts/blender-export.py), áp modifier và bỏ camera/đèn. File GLB đã tồn tại không bị ghi đè; biến đổi thiết kế dùng tên phiên bản mới.
- Asset runtime ưu tiên GLB đã tối ưu và texture WebP. Asset meshopt bắt buộc qua `MeshoptDecoder`; kiểm tra với `inspect`, `validate` và smoke test browser trước khi thay bản đang phục vụ. Giữ bản gốc cạnh bản tối ưu để tái tạo và bảo toàn giấy phép.
- GLB tải ngoài dự án chỉ dùng giấy phép CC0/CC-BY và phải ghi tác giả, URL, giấy phép trong README. [src/heritage-assets.js](./src/heritage-assets.js) sở hữu bước tải và báo lỗi; [src/models/imported-assets.js](./src/models/imported-assets.js) chuẩn hóa tỷ lệ, pivot, vật liệu và clone. Model tĩnh dùng clone thường; model skinned phải dùng `SkeletonUtils.clone` và một `AnimationMixer` riêng. Nhân vật tĩnh phải gắn vào actor không có route qua `createImportedStaticPerson()`, không được đi tuyến để tránh hiện tượng model đứng yên nhưng “trượt”.
- Clip nhân vật phải là locomotion in-place; root vị trí luôn thuộc hệ route/avoidance hoặc người điều khiển. `selectLocomotionAnimations()` kiểm tra root-motion trên `Body/Hips/Root/Pelvis` cho `Idle`, `Walk`, `Run`, `Run_Back`, `Run_Left`, `Run_Right`; clip thiếu vẫn fallback an toàn về `Walk`/`Idle`.
- `createImportedPerson()` giữ các action trong một controller và cross-fade theo trạng thái. NPC tuyến chỉ chuyển `Idle`/`Walk`; avatar Vi Vu chuyển đủ `Idle/Walk/Run/Run_Back/Run_Left/Run_Right` và đồng bộ trạng thái đó qua Presence. Model procedural vẫn dùng `posePerson()`, tăng gait/stride khi chạy mà không cần rig hay GLB mới.
- Quy trình nhập model Poly Pizza được tập trung trong skill [.agents/skills/poly-pizza-import/SKILL.md](./.agents/skills/poly-pizza-import/SKILL.md). Với rigged character, `npm run asset:locomotion -- source.glb output.glb` dùng [scripts/prepare-skinned-glb.mjs](./scripts/prepare-skinned-glb.mjs) để giữ clip locomotion, đo root-motion và prune buffer/animation thừa trước khi đăng ký actor.
- Bước skeleton-first của [src/landscape-skeleton.js](./src/landscape-skeleton.js) phải dựng nền, cây và footprint ngay frame đầu. Chi tiết trong [src/landscape.js](./src/landscape.js) được import động và dựng tăng dần, không đưa factory asset lớn về import khởi động.
- Ảnh tham khảo không cung cấp chiều sâu hoặc tỷ lệ đầy đủ. Khi phục dựng từ nhiều ảnh, chỉ dùng nguồn được phép, giữ các góc chồng lấn đủ để khớp, đo ít nhất một kích thước độc lập và kiểm tra phần khuất trong Blender. Mặt nước/lá chuyển động khó khớp ảnh; ưu tiên đo đường bờ và dùng ảnh để đối chiếu thực vật.

## OpenStreetMap và graph nguồn tham chiếu

### Phạm vi của hai nguồn dữ liệu

- [lang-sen.geo.json](./lang-sen.geo.json) là snapshot OpenStreetMap trong vùng dự án. Nó chứa các feature OSM như đường, nhà, mặt nước, cây và bề mặt; chỉ một phần trong đó được dùng làm địa điểm Vi Vu.
- [assets/place-graph.json](./assets/place-graph.json) không phải chỉ mục của toàn bộ GeoJSON. Graph chỉ gồm:
  - địa điểm được khai báo trong [src/places.js](./src/places.js);
  - toàn bộ điểm chụp VR360 và scene StarGlobal trong catalog;
  - các ánh xạ biên tập từ [assets/place-links.json](./assets/place-links.json);
  - quan hệ `part_of` nối điểm chụp với tour.
- Vì vậy, một OSM feature có thể nằm trong GeoJSON nhưng không có node trong graph.
- Các node địa điểm Vi Vu dùng OSM ID ở dạng `vivu:<osmId>`; chẳng hạn `way/428165586` trong danh mục trở thành node `vivu:way/428165586`.

### Tra cứu trực tiếp trên OpenStreetMap

Feature đã có ID OSM có thể mở trực tiếp theo dạng:

- node: `https://www.openstreetmap.org/node/<id>`
- way: `https://www.openstreetmap.org/way/<id>`
- relation: `https://www.openstreetmap.org/relation/<id>`

Ví dụ đã kiểm chứng: `way/428165577` có trong snapshot OSM với kiểu `building`, và mở được tại <https://www.openstreetmap.org/way/428165577>. Hiện đối tượng này chưa được khai báo trong danh mục địa điểm nên chưa có node trong graph nguồn.

### Đưa OSM feature vào graph

1. Đảm bảo feature tồn tại trong [lang-sen.geo.json](./lang-sen.geo.json).
2. Khai báo địa điểm tương ứng trong [src/places.js](./src/places.js), giữ ID OSM ổn định dạng `node/...`, `way/...` hoặc `relation/...`.
3. Khi có nguồn tour liên quan, thêm ánh xạ có bằng chứng vào [assets/place-links.json](./assets/place-links.json).
4. Sinh và kiểm tra graph bằng `npm run graph:build`, `npm run graph:check` và `node --test test/place-graph.test.js`.
5. Không sửa trực tiếp [assets/place-graph.json](./assets/place-graph.json); đây là kết quả sinh.

ID hoặc vị trí OSM không tự xác nhận công năng, hình dáng hoặc đường đi thực địa. Nếu thông tin chưa được đối chiếu, ghi rõ trong bằng chứng và mức chắc chắn.

Để tái tạo snapshot OSM, lưu response của Map API vào một file JSON rồi chạy `node scripts/import-osm.mjs <đường-dẫn-tệp>`. Import giữ hình học, tên, số hiệu, chiều đường và thuộc tính hiển thị, bỏ thông tin tài khoản người đóng góp. Kiểm tra diff `lang-sen.geo.json` và chạy test import/graph liên quan.

Graph trong `assets/place-graph.json` là dữ liệu sinh, không phải nguồn biên tập. `place-links.json` giữ ánh xạ có bằng chứng; mỗi edge phân biệt `depicts`, `nearby`, `appearance_reference` và `part_of`. Chỉ quan hệ `depicts` thể hiện điểm nguồn mô tả địa điểm; `nearby` không chứng minh cùng công trình, `appearance_reference` chỉ tham khảo hình dáng và `part_of` chỉ cho biết scene thuộc tour.

Module graph xác minh ID, đầu quan hệ, GPS và deep-link. Khi chỉnh catalog/metadata/ánh xạ, chạy `npm run graph:build`, `npm run graph:check` và test graph. Với dữ liệu tour:

- VR360 được cập nhật qua importer metadata, không tải ảnh/tile vào repo;
- StarGlobal lấy catalog scene đang hoạt động từ client tour, không dùng XML thô có scene đã gỡ;
- GPS panorama là điểm chụp, không tự động thành tâm công trình hoặc photo pin;
- commit cùng lúc nguồn biên tập và `place-graph.json` đã sinh.

VR360 dùng `node scripts/import-panoramas.mjs` để đọc `pano.xml` và sinh `assets/panoramas.json`; ảnh drone có `aerial` dùng tọa độ máy bay, không phải tâm công trình. Khi làm mới StarGlobal, đợi client tour tải xong, đọc trực tiếp `scene.count` và `scene[i].{name,title,lat,lng}` từ krpano trong tab tour, chỉ lấy scene đang hoạt động, rồi lưu JSON metadata vào `assets/starglobal-scenes.json`. Không copy ảnh/tile; kiểm tra diff trước khi chạy `npm run graph:build`.

Graph dùng JSON thay SQLite/WAL vì ứng dụng được phục vụ tĩnh, catalog nhỏ và cần diff/review trong Git; không thêm database runtime hoặc dependency chỉ để truy vấn. `assets/place-graph.json` có `version`, `nodes`, `edges` và thứ tự sinh ổn định. Node dùng ID ổn định `vivu:*`, `vr360:*`, `starglobal:*`, `tour:*`; edge giữ `sourceFile`, `sourceLocator`, `evidence` để truy vết.

| Khái niệm | Ý nghĩa |
|---|---|
| `confirmed` / `approximate` / `unverified` | Mức chắc chắn của ánh xạ |
| `EXTRACTED` / `INFERRED` | Cách tạo quan hệ, độc lập với mức chắc chắn |
| `depicts` | Nguồn mô tả địa điểm |
| `nearby` | Nguồn cùng khu vực, không chứng minh cùng công trình |
| `appearance_reference` | Chỉ tham khảo hình dáng |
| `part_of` | Scene/điểm chụp thuộc tour |
| `photo_pin` | Ghim nguồn ảnh, không phải tâm công trình |

## Dữ liệu vệ tinh và tán cây

- Ảnh nền lấy từ Sentinel-2C L2A, cảnh/ô `S2C_T48QWF_20260407T034116_L2A`, crop cục bộ `189 × 178` pixel ở độ phân giải gốc 10 m. Lớp SCL 20 m trong vùng chỉ gặp lớp 4, 5 và 6; không có lớp mây/bóng mây. Ảnh được chiếu về WGS84, bắc ở trên, khớp bốn mép GeoJSON và không tăng nét bằng AI.
- Canopy Height Map từ Meta/WRI 2024 dùng ô `132210310`, khoảng 1,1 m/pixel tại Kim Liên. Bản trích giữ tọa độ và chiều cao đỉnh tán; chỉ nhận điểm từ 3 m, lọc khoảng cách và `NDVI >= 0,32` từ B04/B08 của cùng cảnh Sentinel.
- Khi dựng cảnh, bỏ thân/tán rơi vào nhà, ao, sân lát, bãi xe, đường hoặc quá gần cây OSM. Hai nguồn không cùng thời điểm nên dữ liệu là ước tính, không phải kiểm kê hiện trạng.
- [scripts/import-satellite.py](./scripts/import-satellite.py) tải GeoTIFF công khai, kiểm tra mây/độ phủ và xuất `assets/sentinel.png` cùng `assets/canopy.json`. Bước tái tạo cần Python và mạng; runtime không gọi nguồn bên ngoài.

## Lối đi cụm ba nếp nhà, hồ sen và Giếng Cốc

- Thứ tự theo trục bắc–nam đã đối chiếu bằng GPS panorama: Hồ sen (`node57`) → nhà ông Vương Hoàng Mỹ (`node32`) → nhà ông Nguyễn Danh Khai (`node23`) → nhà cụ Nguyễn Sinh Sắc (`node24–27`); Giếng Cốc nằm ở phía đông của đoạn giữa cụm, gần `node4–5`.
- Các góc StarGlobal cho thấy lối thực địa là ngõ đất/đất gạch đỏ hẹp, cong nhẹ, có khe cổng và hàng rào tre/bụi hai bên; không mô hình chúng như ba trục bê tông thẳng.
- Ảnh trên cao do người dùng cung cấp xác nhận nhóm nhà không quay theo trục 0°: sân và nhà Nguyễn Danh Khai/Vương Hoàng Mỹ xoay theo hướng từ nhà tới điểm chụp sân, lần lượt gần 24,5° và 28,1°; nhà cụ Nguyễn Sinh Sắc gần 56,4° theo `node26`. Các đoạn rào, cây bếp và biển phải xoay cùng khối, không chỉ xoay mái nhà.
- Mặt nước hồ và footprint nhà/giếng vẫn là nguồn hình học chính; GPS panorama là vị trí đứng và điểm định hướng sân, không phải tâm công trình.
- Chi tiết đoạn rào, loài cây, biển và bề rộng ngõ là minh họa; layout tập trung tại `src/village-layout.js`, collision tại `src/map.js`, bề mặt lối tại `src/walkways.js`.
- [src/walkways.js](./src/walkways.js) cung cấp mặt bằng có `contains(x, z)` để phân biệt vùng đứng được; [src/models/paving.js](./src/models/paving.js) dựng hình học vật liệu từ cùng dữ liệu. Test flood-fill lấy lưới 0,5 m, kiểm tra bán kính 0,3 m ở tâm và tám hướng từ bãi xe tới điểm đứng/ghế bằng `node --test test/walkways.test.js`.
- Lối camera/nhân vật hiện dùng tuyến dựng sẵn, không có navmesh hay tìm đường động. [src/people-layout.js](./src/people-layout.js) phải kiểm tra lượt đi, lượt về và vòng quay đầu; người điều khiển vẫn được đi trên đất/cỏ trống, không bị ép chỉ trên mặt lát.
- Import OSM giữ thêm `surface`, `width`, `sidewalk`, `access`, `foot`; feature cấm đi bộ hoặc quyền truy cập riêng không tự được thêm vào mạng tham quan. Cảnh dùng chung mặt lát thay vì chồng nhiều `createPavedPath` cũ.

## Live Editor và tệp chỉnh cảnh

- Nguồn chân lý duy nhất là [src/scene-edits.js](./src/scene-edits.js): module JS có object JSON thuần (`version`, `hidden`, `transforms`, `roads`, `shapes`, `paths`, `areas`, `trees`, `objects`, `movers`), do [src/scene-edits-domain.js](./src/scene-edits-domain.js) validate/serialize. Editor chỉ ghi tệp này, không sửa HTML/CSS/JS khác, để diff gọn và review được.
- `Reset` chỉ thay `state.edits` bằng bản `state.saved.edits` đã đọc từ đĩa, không ghi file. Reset hỏi xác nhận qua toast, đưa toàn bộ trạng thái trước reset vào một mục Undo duy nhất và gọi `buildScene()` khi việc khôi phục làm thay đổi lớp nền hoặc cần hiện lại nhà đã ẩn lúc dựng.
- Ranh giới an toàn: `npm run editor` ([scripts/scene-editor.mjs](./scripts/scene-editor.mjs)) đặt `VIVU_SCENE_EDITOR=1` và bind `127.0.0.1`. Plugin [scripts/vite-scene-editor.mjs](./scripts/vite-scene-editor.mjs) có `apply: 'serve'`; `/editor.html` và `/__vivu-editor/scene-edits` trả 404 nếu thiếu biến môi trường. `PUT` cần header `X-Vivu-Editor: 1`, JSON, origin + địa chỉ loopback, và `baseHash` khớp sha256 tệp hiện tại (lệch trả 409); ghi nguyên tử qua tệp tạm + rename. `editor.html` không nằm trong input build.
- Áp dụng ở hai lớp:
  - `readMap(data, { edits })` ([src/map.js](./src/map.js)) áp `hidden`, `transforms`, `roads`, `paths` và footprint của `objects` vào features **trước** khi dựng collision, walkways và mặt đường. Mọi nhà kiểu `building` (OSM, `model/*`, nhà làng) đều vẽ từ features nên ẩn/dời chỉ cần qua bước này.
  - [src/scene-edits-runtime.js](./src/scene-edits-runtime.js) dựng vật thể/mover từ [src/scene-catalog.js](./src/scene-catalog.js), cập nhật mover mỗi frame, cấp `collisionActors()` cho hệ tránh va chạm và ẩn/dời root layout (cây, đồ trang trí, xe đỗ) qua `applyExisting` khi `completeLandscape` gọi `onRootsAdded`. Root có `featureDriven(name)` đúng (nhà đã được `readMap` dời sẵn) chỉ nhận phần chênh `retransformPose(gốc, bakedTransforms, transforms)`: trang chính có chênh bằng không nên không dời hai lần; editor đổi `transforms` khi kéo gizmo nên xem trước được ngay mà không dựng lại.
- Editor gọi `completeLandscape(..., { separateBuildings: true })` để mỗi nhà chung (OSM/làng) thành một `T.Group` tên `feature.id` (geometry ở tọa độ thế giới, root tại gốc) thay vì gộp; trang chính vẫn gộp để tiết kiệm draw call. Nhà ẩn lúc dựng không có mesh, nên bỏ ẩn sẽ tự dựng lại (hẹn 350 ms).
- `houseEntrances` gốc nằm ở [src/house-access.js](./src/house-access.js); `readMap` trả `map.houseEntrances = editHouseEntrances(...)` (bỏ nhà ẩn, transform `center/eye/yaw` và nhân kích thước theo `scale`). `heightAt`, walkways và people-layout phải đọc `map.houseEntrances ?? houseEntrances`, không đọc thẳng hằng gốc.
- Lỗi `readPlaces` về điểm đứng gắn `error.point`/`error.placeId`; editor dùng chúng (hoặc id `way|node|relation|model/...` trong thông báo) để bay tới và cắm ghim. Hàm tìm kiếm, đọc tọa độ (mét hoặc WGS84 quanh Nghệ An) và trạng thái chạm đất (sai số 0,03 m) là hàm thuần trong [src/editor/editor-helpers.js](./src/editor/editor-helpers.js).
- `main.js` chỉ `import()` runtime khi tệp chỉnh cảnh không rỗng, nên bản không chỉnh sửa không tốn thêm bundle khởi động.
- Mover đi theo polyline với `loop` = `pingpong | loop | once`, `pause`, `offset`; tư thế tính bằng `moverPose` thuần để test được. Tuyến không tự tìm đường: nút **Kiểm tra** lấy mẫu dọc tuyến, người phải nằm trong walkways/`canWalk`, xe phải qua `canOccupy`.
- Lối (road) khác tuyến (route): lối là feature của lớp nền (`roads` sửa lối OSM, `paths` thêm lối, có `width`), thay đổi mặt đất, walkways và va chạm; tuyến là `movers[].points`, chỉ là đường chạy hoạt cảnh của một mover. Lớp nền còn gồm `areas` (vùng mới: cỏ, nước, sân, bãi xe, khuôn viên) và `shapes` (ghi đè outer ring của vùng hoặc nhà gốc theo id); `applySceneEdits` áp cả hai trước khi dựng. Bùng binh chỉ là một `path` khép vòng cộng một `area` cỏ ở tâm.
- Chế độ 2D ([src/editor/map2d.js](./src/editor/map2d.js)) vẽ features trên canvas riêng phủ lên canvas 3D (không `display:none` canvas 3D), trải phẳng mô hình thành bao lồi footprint và cây thành chấm từ ma trận `tree-trunks`. Mặt đất vẽ lại ngay khi sửa, nhưng ao 3D và tán cây suy luận theo lối chỉ đổi khi dựng lại cảnh: editor so `baseSignature` (`roads`, `paths`, `areas`, `shapes`, `trees`, cây đã nhổ) với bản đã dựng và tự `buildScene()` khi về 3D.
- Editor có ba chế độ tách biệt (`state.mode`): `object` (3D, Catalog), `landscape` (luôn 2D, công cụ lớp nền) và `route` (danh sách mover, 2D hoặc 3D). `fitsMode`/`modeFor` quyết định loại lựa chọn thuộc chế độ nào; tìm kiếm và lỗi Kiểm tra gọi `select(..., { switchMode: true })`. Tắt **Lớp phủ Vi Vu** (chỉ ở `landscape`) vẽ `baseMap.features` có id `node|way|relation/*` cùng cây OSM, bỏ footprint mô hình, vật thể và tuyến.
- `shapeEditable` cho phép `edits.shapes` sửa outer ring của cả vùng và `building` chưa dời/xoay/co giãn (`transforms`) và chưa ẩn. Hai cách biến đổi cố ý không chồng lên nhau: khi đã có `shapes[id]`, gizmo 3D và inspector khóa transform; khi có `transforms[id]`, footprint 2D không có handle cho tới khi bấm **Bỏ dời**. `applySceneEditsToFeatures` đã áp `shape` trước `transform`, nhưng UI không tạo trường hợp đồng thời để tránh sai tâm xoay và khó đọc diff.
- Feature layout dựng từ một root cố định có `landscapeShape = rect|circle`; [src/map.js](./src/map.js) gắn marker cho bãi cỏ bãi xe/lotus, lan can, fence, xe đỗ, cây cố định, cây đa và sân vận động. Marker không đi vào `scene-edits.js`: chỉ nói editor rằng outer ring đủ để dựng lại root. [src/heritage.js](./src/heritage.js) đọc ring đã qua `applySceneEditsToFeatures`, lấy center/yaw/kích thước/bán kính bằng `readRingRectangle`/`readRingCircle`, rồi tạo lại factory hoặc scale root. [src/parking.js](./src/parking.js) cũng đọc pose xe đỗ/medians/tree từ feature để avoidance không còn giữ vị trí cũ.
- Không gắn `landscapeShape` cho footprint OSM tree trunk, xe lưu động hoặc block nội bộ vì chúng không sở hữu root riêng. Ô cây/xe màu be trong 2D là collision footprint, không phải mô hình ẩn. Bấm loại collision-only này hiện giải thích hoặc chuyển sang chế độ Vật thể nếu có root; không bao giờ sửa footprint riêng, tránh desync giữa render và va chạm.
- `handleItems` ở chế độ 2D phân loại ring bằng các hàm thuần `shapePrimitive`/`resizeRingEdge`/`resizeRectangleCorner`: chữ nhật có vertex + cạnh + move/scale/rotate, hình tròn chỉ có tâm + bán kính, đa giác phức tạp giữ vertex/cạnh. `Ctrl` bỏ snap, `Shift` giữ tỉ lệ hoặc xoay chụm 15°, `Alt` resize cạnh đối xứng. Drag live giữ ảnh chụp `original` trong context nên rotate/scale không tích luỹ sai.
- Cây cảnh quan chung là OSM `natural=tree` + tán suy luận `assets/canopy.json`, đọc bằng hàm thuần `readLandscapeTrees(map, crowns, …)` ([src/landscape-trees.js](./src/landscape-trees.js)). Id ổn định: `node/...` cho OSM, `canopy/<chỉ số crown>` cho tán. Nhổ cây = thêm `landscapeTreeHideId(id)` (`model/tree-trunk/<id>`) vào `hidden`; cây nhổ vẫn tính là đã có chỗ nên không làm tán khác mọc thay. Cây trồng thêm nằm ở `edits.trees` (`edit/tree/*`, `position`, `height` 2–30 m, `variant` = `round|broad|slim`) và thành vật cản thân cây. Không có “dời” cây gốc: editor nhổ cây gốc và thêm một `edits.trees` cùng vị trí, chiều cao, dáng tán trong một commit. Chọn dáng trong Thuộc tính dùng cùng luồng này. `tree-trunks.userData.treeIds` giữ id theo instance để Kiểm tra trỏ tới đúng cây.
- `checkBaseLayer` trong Kiểm tra: vùng/ranh giới tự cắt và nước mới/đã sửa đè lên nhà là lỗi; lối mới/đã sửa cắt nước hay nhà, đầu lối cụt và vòng lối không nối mạng đường là cảnh báo. Hình học 2D (`segmentIntersection`, `ringSelfIntersection`, `polylineRingCrossing`, `roundaboutShapes`, `convexHull`) là hàm thuần trong [src/editor/editor-helpers.js](./src/editor/editor-helpers.js).
- **Kiểm tra** đo mặt đáy (đỉnh mesh thế giới, InstancedMesh theo từng instance) của mọi root có tên chứa `/` trong scene/`landscape-skeleton` cùng root của vật/mover đang sửa. Luật nằm trong `groundIssue`/`sceneGroup` ([src/editor/editor-helpers.js](./src/editor/editor-helpers.js)): lún là lỗi với mọi nhóm, trừ khi tâm vật nằm trong feature `water` (giếng `model/gieng-coc`, hồ phun nước); lơ lửng chỉ cảnh báo với Nhà cửa/Cây cối/Xe cộ/Con người. Mô hình bố trí sẵn đoán nhóm theo feature `building` hoặc id; mẫu Catalog có phần chìm khai báo `submerged: true` và được so theo `elevation` (Bám đất giữ cao độ 0). Cây OSM/tán suy luận là `InstancedMesh` `tree-trunks` + `tree-crowns` ([src/landscape-skeleton.js](./src/landscape-skeleton.js)): Kiểm tra đo đáy từng instance của `tree-trunks` theo luật Cây cối (lỗi trỏ tới tọa độ thân, tối đa 10 dòng mỗi loại), không đo `tree-crowns` vì tán cố ý nằm cao.
- Bất biến khi sửa: không ẩn feature mà `readPlaces` cần (editor chặn lưu khi `readPlaces`/`readArrival`/`readParkingPath`/`readWalkways` ném lỗi); thêm mẫu Catalog phải dựng được bằng factory sẵn có và cây chỉ khai báo footprint thân.
- Kiểm chứng: `node --test test/scene-edits.test.js test/map.test.js test/walkways.test.js`, rồi mở editor, lưu một thay đổi và mở trang chính ở dev để xem console.

## Góp ý cộng đồng trên bản đồ 3D

### Kiến trúc và ranh giới

- Frontend trên GitHub Pages kết nối trực tiếp Supabase; không có backend runtime riêng.
- `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` là dữ liệu công khai. Mọi an toàn phụ thuộc vào `GRANT`, RLS, trigger và các policy server-side.
- Dev và production đều dùng schema ứng dụng `vivu`; hai môi trường được cách ly bằng hai Supabase project riêng, bao gồm `auth.users`, session, Storage, OAuth, rate limit và cấu hình Auth.
- Lệnh `npm run db:copy:prod-to-dev` copy dữ liệu ứng dụng từ schema `vivu` của project prod sang schema `vivu` của project dev. `SUPABASE_DB_URL` và secret dev chỉ đặt trong `.env.*.local` hoặc terminal; user prod thiếu ở dev được thay bằng tài khoản giả lập không copy mật khẩu/token. Copy dùng transaction, bỏ bản ghi trùng và kiểm tra khóa ngoại trước khi commit.
- Auth production bật Leaked Password Protection, mật khẩu tối thiểu 8 ký tự và giới hạn tốc độ phù hợp; đây là cấu hình hosted trong Dashboard, không được kiểm soát hoàn toàn bởi `supabase/config.jsonc` local.
- `admins` là allowlist quyền quản trị, không dùng `profiles.is_admin` và không ghi cờ quyền vào OAuth metadata.
- Schema tùy biến không tự bảo đảm quyền truy cập cho `service_role`: migration phải cấp `USAGE` trên schema và quyền tối thiểu trên `admins` để script `admin:grant:*` dùng secret key qua Data API.
- `profiles` lưu tên hiển thị và bí danh tái sử dụng; chỉ tài khoản hiện tại hoặc admin được đọc. Luồng public không join `profiles` để tránh lộ tên thật của nội dung ẩn danh.
- Không đưa `service_role`/`SUPABASE_SECRET_KEY`, OAuth secret, database password hoặc secret backend vào `VITE_*`, bundle hoặc GitHub Variables. `SUPABASE_SECRET_KEY` chỉ dùng với Data API, không thay thế database password khi Supabase CLI áp migration.
- Cập nhật schema bằng migration trong `supabase/migrations/` và `npm run db:push:dev` / `npm run db:push:prod`; không sửa schema hosted riêng qua SQL Editor. Workflow đặt `ENABLE_SUPABASE_MIGRATIONS=true` trong file deploy và chỉ dry-run rồi áp migration production qua Session pooler IPv4 khi diff push chạm `supabase/migrations/`; nếu không có thay đổi migration thì job được bỏ qua nhưng GitHub Pages vẫn deploy sau build. Database password chỉ nằm trong GitHub Actions secrets.

### Mô hình dữ liệu và ý nghĩa trạng thái

Góp ý `feedback` và bình luận `feedback_comments` dùng hai trục độc lập:

1. `visibility` chỉ áp dụng cho feedback: `public` hoặc `private`.
2. `status` biểu thị vòng đời kiểm duyệt/xử lý.
3. `deleted_at` biểu thị soft delete và được giữ trong audit.

| Status | Góp ý | Bình luận | Hiển thị công khai |
|---|---|---|---|
| `pending` | Chờ duyệt | Chờ duyệt | Không |
| `approved` | Đã duyệt, chưa xử lý | Đã duyệt | Có nếu feedback là `public`, chưa xóa |
| `resolved` | Đã xử lý | Không dùng | Có nếu feedback là `public`, chưa xóa |
| `rejected` | Admin chủ động ẩn | Admin chủ động ẩn | Không |

`pending` **không phải** “đang ẩn”. Cả `pending` và `rejected` đều không public, nhưng filter/nhãn trong admin phải phân biệt:

- **Chờ duyệt** lọc `pending` của feedback hoặc comment con.
- **Đang ẩn** lọc `rejected` của feedback hoặc comment con.
- Cùng thread thỏa nhiều filter khi vừa có nội dung pending vừa có nội dung rejected.
- “Đang xử lý” không phải label cần hiển thị ở form user cho `approved`; user chỉ cần thấy nhãn `Chờ kiểm duyệt` cho bài của mình và nhãn `Đã xử lý` cho nội dung resolved.

RLS cho public chỉ đọc feedback `visibility = 'public'` có status `approved/resolved` và comment `approved` thuộc thread public đã duyệt. User tạo feedback/comment luôn phải dùng `auth.uid()` làm `author_id` và bắt đầu ở `pending`.

Tự duyệt được cấu hình riêng theo schema trong bảng singleton `feedback_settings`:

- Giá trị mặc định `auto_approve = false`; chỉ admin đọc cấu hình và gọi RPC `set_feedback_auto_approve(boolean)`.
- User vẫn chỉ insert `pending`. Trigger `AFTER INSERT` server-side mới chuyển bài hoặc comment mới sang `approved` khi switch đang bật; client không thể ghi trực tiếp `approved` để bỏ qua RLS.
- Trigger chỉ chạy cho bản ghi mới từ tài khoản đã đăng nhập. Bật/tắt không cập nhật nội dung cũ.
- Khi auto-approve bật, frontend gửi `moderation_reasons` cùng bản ghi. Trigger Supabase tin mảng này theo lựa chọn hiện tại và tự duyệt khi mảng rỗng; nội dung nghi ngờ giữ `pending`.
- Bộ lọc local chỉ dùng luật/regex JavaScript, không dependency, API hay gửi dữ liệu ra bên ngoài. Từ điển tiếng Việt duy nhất ở `bad-words-filter/vi.json`; các định dạng TXT trùng đã loại bỏ. Tín hiệu còn lại là link/quảng cáo và chuỗi vô nghĩa.
- Tín hiệu moderation không phải án phạt: không tự đổi sang `rejected`, không xóa và không có quyết định ngữ nghĩa tự động. Human-in-the-loop là admin duyệt/ẩn/xóa sau khi đọc nội dung.
- `moderation_reasons` là tín hiệu do frontend gửi theo lựa chọn hiện tại. RLS vẫn yêu cầu insert bắt đầu bằng `pending`; request trực tiếp có thể bỏ qua bộ lọc local, đây là rủi ro spam được chấp nhận, không phải cơ chế chống tấn công.
- `feedback_settings` cùng trigger/RPC chỉ được cài trong schema `vivu`; `public` không chứa bảng nghiệp vụ của ứng dụng.
- Redirect URL trong project production chỉ gồm origin HTTPS và đường dẫn thật của ứng dụng. `localhost`, `127.0.0.1`, IP LAN và wildcard dành cho project dev/local, không để trong allowlist production.

### Danh tính và ẩn danh

- Nội dung không ẩn danh chỉ hiện `profiles.display_name`; bảng `feedback`/`feedback_comments` chỉ lưu `author_id`, không lộ email trong UI góp ý/bình luận.
- Tên mặc định của profile lấy từ provider theo thứ tự Việt Nam: ưu tiên `family_name/last_name + given_name/first_name`, sau đó `full_name/name`, cuối cùng mới dùng phần trước `@` của email.
- User đổi tên hoặc bí danh trong Hồ sơ Vi Vu thì toàn bộ feedback/comment đã có dùng giá trị profile mới. Không lưu snapshot tên, email hoặc bí danh trong bảng nội dung.
- Nếu có bí danh, nhãn public là `<bí danh> (ẩn danh)`. Nếu profile hiện tại bỏ bí danh, nhãn quay về `Người dùng ẩn danh`.
- Dashboard kiểm duyệt feedback dùng cùng nhãn tên/bí danh như giao diện public; email tài khoản không đi kèm nhãn góp ý hoặc bình luận.
- `public_profile_names(uuid[])` là SECURITY DEFINER giới hạn, chỉ trả `id/display_name/anonymous_name` và tối đa 500 UUID mỗi lần. Hàm không đọc `auth.users.email`; luồng public dùng RPC, dashboard admin chỉ join trực tiếp `profiles` dưới RLS quản trị.
- Trigger auth user chỉ ghi `display_name` khi profile mới được tạo. OAuth update không được ghi đè tên tùy chỉnh.

### Phạm vi feedback và UI bản đồ

Ba scope là:

- `system`: góp ý tổng thể.
- `place`: góp ý địa điểm Vi Vu đã chọn, gắn `place_id`.
- `location`: tọa độ được chọn trực tiếp trên scene 3D.

Quy ước tương tác:

- Nút góp ý của địa điểm đang chọn chỉ mở form cho `place_id`; không bắt user ghim tọa độ lại.
- “Ghim góp ý trên bản đồ” có cả trong menu góp ý và nút nhanh bên phải cụm chế độ tham quan. Chế độ này luôn về Toàn cảnh, vẫn cho xoay camera, kéo/pan (hai ngón hoặc chuột phải) và chỉ chạm đơn không di chuyển mới chọn tọa độ trong bounds của map; kéo/thả phải không tạo ghim.
- Khi bắt đầu ghim, không hiện pin cursor mặc định giữa bản đồ. Chạm chọn tọa độ sẽ đặt pin tạm làm tâm selected location cho camera, nảy theo chu kỳ `VITE_FEEDBACK_PIN_BOUNCE_SECONDS` (mặc định 2, `0` để tắt) và không thuộc layer nhãn bền vững. Mobile chờ hiệu ứng rồi mở form; desktop mở form ngay nhưng pin vẫn tiếp tục nảy trên cảnh. Đóng form hay đổi địa điểm phải xóa pin tạm; timer phải hủy nếu đổi mode/đóng mode ghim.
- Pin tạm chỉ tồn tại trước khi gửi. Sau submit, preview được thay bằng marker bền vững của feedback đã tạo. Marker đi theo vòng đời và quyền xem của feedback: `pending` chỉ author thấy; `approved/resolved` công khai cho mọi người, còn bản riêng tư chỉ author thấy; `rejected` hoặc `deleted_at` làm marker biến mất. Khi form ghim mở trên mobile, pin nằm dưới sheet và không đè nội dung; trên desktop pin vẫn hiện trên bản đồ và tiếp tục nảy dù con trỏ rời canvas.
- Khi form đang nhập, WASD/camera shortcut phải bỏ qua input, textarea, select và `contenteditable`.
- Click ngoài panel đóng panel và hủy draft; click trong panel hoặc trigger mở panel không bị đóng.
- Đổi địa điểm đang chọn sẽ đóng panel để không che cảnh mới.
- Bấm feedback location trong feed focus camera tới tọa độ; feedback place focus địa điểm; feedback system không đổi camera.
- Bài `pending` của chính user được hợp nhất vào feed để user nhìn thấy trạng thái `Chờ kiểm duyệt`, nhưng không tạo marker công khai.
- Marker unresolved dùng màu cam từ token `--status-pending`; chỉ group mà mọi item đã `resolved` mới dùng màu xanh từ `--status-resolved`.
- Card resolved có nền xanh nhạt, tick trong vòng tròn ở phía phải. Label scope `tọa độ/địa điểm` dùng tông tím xám riêng có border, không tái dùng màu trạng thái.
- Form hiển thị thứ tự: tiêu đề → scope/type/status → nội dung → author + ngày; có số bình luận.
- Detail thread không lặp tiêu đề trong section highlight. Tiêu đề nằm ở header, phần còn lại là metadata, nội dung và bình luận.
- Sau OAuth, `sessionStorage` lưu view/draft để mở lại đúng form; đăng xuất nằm trong dialog Hồ sơ Vi Vu, không phụ thuộc hover ở topbar và không lặp trong form góp ý.

### Admin moderation

- Góp ý và bình luận quản lý trong cùng một giao diện thread, không tách tab.
- Switch **Tự duyệt nội dung mới** là cấu hình toàn cục cho cả feedback/comment trong schema đang dùng. Khi tắt, luồng mới về `pending`; khi bật, luồng sạch theo kiểm tra frontend được trigger chuyển sang `approved`, còn luồng có `moderation_reasons` vẫn ở `pending`.
- Hàng chờ ưu tiên thread có feedback/comment `pending`, sau đó feedback `approved` chờ xử lý.
- Filter chip không dùng dropdown:
  - `Ẩn danh`: feedback hoặc comment con có `is_anonymous`.
  - `Chờ duyệt`: feedback hoặc comment con `pending`.
  - `Đang ẩn`: feedback hoặc comment con `rejected`.
- Sort click/reclick asc/desc cho ưu tiên chờ duyệt, chờ xử lý, thời gian tạo và số bình luận. Mặc định descending.
- Phân trang hiện tại là client-side, 10 thread/trang trên tối đa 300 feedback/comment gần nhất. Khi dữ liệu vượt ngưỡng này, chuyển sang cursor/server pagination thay vì âm thầm thiếu thread cũ.
- Action của feedback nằm cùng góc phải: checkbox “Đã xử lý”, switch Hiện/Ẩn, Xóa, collapse.
- Action của comment cũng ở góc trên phải: switch Hiện/Ẩn và Xóa.
- Thread có bình luận pending tự mở; không có thì tự thu gọn. Có thêm nút Mở tất cả/Thu gọn tất cả.
- Switch Hiện/Ẩn chỉ đổi `approved/resolved ↔ rejected`. Pending phải được duyệt bằng switch sang trạng thái hiện; checkbox “Đã xử lý” chỉ đổi `approved ↔ resolved`.
- `deleted_at` là soft delete; không dùng status `rejected` thay cho xóa và không gộp “ẩn” với `deleted`.
- UI dùng SVG outline cục bộ, không thêm Font Awesome/Flaticon/CDN hay dependency icon chỉ cho dashboard.

### An toàn và validation

- Giới hạn feedback: tiêu đề 3–120 ký tự, chi tiết 10–3000 ký tự.
- Bình luận: 2–2000 ký tự.
- Bí danh: 1–60 ký tự.
- Giữ cùng nguồn hằng số ở frontend cho HTML `minlength/maxlength` và validator; database phải có check constraint tương ứng.
- Text dài trong card, heading, author/email và admin comment phải có `min-width: 0` và `overflow-wrap: anywhere`.
- Không có cooldown ghi trong trigger nghiệp vụ. Chống spam dựa trên OAuth, RLS, pending/review và Supabase Auth Rate Limits; nếu lưu lượng tăng thì thêm CAPTCHA/Edge Function/rate limiter có log, không đặt giới hạn giây cứng vào bảng.
- Bộ lọc từ khóa chỉ là tín hiệu client; RLS + GRANT + moderation state mới là ranh giới bảo mật.

### Kiểm chứng khi sửa feedback

1. Chạy `node --test test/feedback.test.js test/admin-domain.test.js`.
2. Chạy `npm run build` khi sửa UI hoặc module.
3. Với thay đổi schema/RLS, kiểm tra migration chỉ trong schema `vivu`; chạy dry-run/push đúng project dev/prod trước khi test live.
4. Với chế độ tự duyệt, kiểm tra cả hai chiều trên dev/prod: tắt → feedback/comment mới vào `pending`; bật → nội dung bình thường vào `approved`, nội dung bị gắn cờ vào `pending`; xác nhận bản ghi cũ không đổi và user không thể insert trực tiếp `approved`.
5. Với thay đổi bản đồ/panel, kiểm tra browser ở desktop và mobile: login, pending riêng, approved, resolved, anonymous, click ngoài, camera focus, typing không làm map di chuyển, marker/camera, Realtime.

## Phím tắt bản đồ

- Phím tắt toàn cục của bản đồ, gồm `M` bật/tắt sơ đồ, `F` mở góp ý, `C` mở chat và các phím di chuyển `WASD`/mũi tên/`Q`/`E`/`Shift`, được khai báo và gắn sự kiện tập trung trong [src/keyboard-shortcuts.js](./src/keyboard-shortcuts.js).
- Thành phần giao diện vẫn sở hữu hành động tương ứng; registry chỉ điều phối phím, tránh trùng lắng nghe `window.keydown`. Phím nhanh bị bỏ qua khi đang nhập trong `input`, `textarea`, `select` hoặc `contenteditable`; `Escape` vẫn được xử lý để đóng lớp giao diện đang mở.
- `M/F/C` cũng khai báo `aria-keyshortcuts` và tooltip tại nút tương ứng để người dùng bàn phím nhận biết cách mở nhanh.

## Sơ đồ vị trí

- Sơ đồ nhỏ và dialog phóng to dùng chung phép chiếu, màu và marker trong [src/minimap.js](./src/minimap.js). Marker “Bạn/điểm xem” là mũi hướng; người khác dùng tròn đỏ khi Đi bộ và hình thoi xanh khi Bay, vì vậy không vẽ hai lớp marker trùng nhau tại vị trí của chính mình.
- Với người ngoài viewport đang quan sát, marker được kẹp vào cạnh trong của sơ đồ và kèm mũi chỉ hướng thay vì biến mất. Dialog hỗ trợ wheel, nút +/−, kéo một ngón/chuột và pinch hai ngón; mức 100% giữ view fit toàn khu trước khi chuyển sang crop khi zoom.
- Màu marker sơ đồ (`--minimap-self/walk/fly/edge`) và icon điều khiển được quản lý cùng token/theme giao diện chung; không hardcode màu riêng trong CSS widget.
- La bàn có khung và label góc cố định; label hiển thị `0°` hoặc góc dương/âm so với phương bắc, còn chỉ kim quay theo góc ngược hướng camera. Bấm la bàn sẽ xoay về bắc nhưng giữ nguyên tâm, độ cao và khoảng cách hiện tại.

## Trò chuyện chung

- Chat tái sử dụng Supabase client/Auth của lớp góp ý nhưng có vòng đời riêng, không phụ thuộc phiên Đi bộ/Bay hay public lobby. Đăng nhập và mở trang là tham gia; đóng khung không rời. Khách chưa đăng nhập vẫn kết nối chế độ xem công khai, nhận tin mới và badge nhưng không tạo membership.
- Bảng tin chỉ lưu `user_id`, nội dung và loại `message/join/leave`, không lưu snapshot tên/email. RPC lịch sử chỉ trả tên hiển thị hiện tại của hồ sơ, không email/bí danh; chế độ Vi Vu ẩn danh không áp dụng cho chat. Xóa tài khoản cascade cả tin và phiên chat.
- Mốc đọc thành viên là thời điểm tham gia trừ khoảng lịch sử do DB cấu hình; trong lượt hiện tại tiếp tục đọc tin mới. Khách chỉ được xem cửa sổ lùi liên tục theo cùng số phút qua RPC/RLS `anon`. Các tab đang hoạt động cùng tài khoản/phiên Auth chia sẻ mốc thành viên sớm nhất. Khoảng lịch sử là quyền xem, không phải TTL xóa dữ liệu.
- `.env.*` dùng `CHAT_HISTORY_MINUTES`; lệnh `db:push:dev/prod` kiểm tra giá trị và cập nhật singleton server sau migration thành công, không cập nhật khi dry-run. Frontend lấy thông báo từ kết quả tham gia thay vì tự tin cấu hình client.
- Mỗi tab có membership riêng gắn với tài khoản và JWT `session_id`. Server tuần tự hóa thay đổi membership, chỉ ghi tham gia đầu tiên/rời cuối cùng của mỗi tài khoản. Heartbeat giữ lease; `pagehide` gửi leave bằng keepalive. Phiên mất mạng/đóng đột ngột được chốt sau khi lease hết hạn khi có thao tác chat tiếp theo (heartbeat hoặc tham gia mới), không cần tin vào Presence do client tự khai.
- Mention dùng `mentions jsonb` trên từng tin, chỉ lưu `user_id` cùng khoảng `start/length` theo số ký tự Unicode; không lưu snapshot tên. `global_chat_members(session_id)` chỉ trả thành viên có lease chat còn hạn, không trả người gửi, không trả tên hồ sơ nặng khác `display_name`. `@Sen` luôn là gợi ý đặc biệt; tên hồ sơ `Sen` không được đưa vào danh sách thành viên để tránh trùng nghĩa.
- RPC `global_chat_send` kiểm tra membership JWT, nội dung tại từng khoảng mention, overlap và lease của người được nhắc ngay tại DB. Người đã rời không thể được mention dù client giữ danh sách cũ. Frontend chỉ hiển thị menu như Facebook; ranh giới bảo mật và danh tính không nằm ở UI.
- Chỉ bảng tin nằm trong publication Realtime; session/settings không đọc trực tiếp qua Data API. `anon` được grant SELECT tin qua RLS để nhận Realtime và chỉ thấy cửa sổ công khai gần đây; không được ghi. Hàm đặc quyền nằm trong schema `private` không expose, kiểm tra tài khoản thật; các RPC trong `vivu` là `SECURITY INVOKER`. Tin ghi qua RPC có mã idempotency, sự kiện hệ thống chỉ do server tạo.
- Chủ tin xóa tin của mình, quản trị viên trong allowlist `vivu.admins` xóa tin bất kỳ qua `global_chat_delete`; DB kiểm tra membership JWT hiện tại, loại tin, chủ sở hữu và quyền admin. Nút xóa frontend chỉ là UX, không phải ranh giới bảo mật. Tin bị xóa vật lý khỏi bảng và sự kiện `DELETE` Realtime gỡ tin khỏi mọi client.

## Kho tư liệu Quê Bác, @Sen và hướng dẫn viên

Một kho tư liệu đã kiểm duyệt phục vụ chung bot chat và NPC; LLM chỉ diễn đạt lại, không phải nguồn sự thật. Nghiên cứu nền: [docs/research/rag-que-bac.md](./docs/research/rag-que-bac.md). Thao tác vận hành: [SETUP.md](./SETUP.md#trợ-lý-tư-liệu-sen-và-hướng-dẫn-viên).

```mermaid
flowchart LR
  JSON["assets/knowledge/*.json<br/>private/knowledge/quiz.json<br/>bản nháp"] -->|knowledge:seed, on conflict do nothing| KA[(vivu.knowledge_articles<br/>vivu.knowledge_quiz)]
  Admin[admin.html?view=knowledge] -->|sửa · duyệt, RLS admin| KA
  Admin -->|thêm · sửa · xóa từng câu, RLS admin| LF[(vivu.knowledge_local_facts)]
  KA -->|knowledge_guide_content · knowledge_quiz_check| NPC[Hướng dẫn viên<br/>Nghe kể · Giải đố]
  Chat[Tin có @Sen] -->|functions.invoke| EF[Edge Function chat-bot]
  EF -->|kho nhỏ: mọi bài approved · kho lớn: knowledge_search| KA
  EF -->|câu bản địa, cùng corpus/tìm kiếm| LF
  Notes[(knowledge_bot_notes)] -->|ghi chú admin vào systemInstruction| EF
  EF -->|generateContent + google_search| Gemini[Gemini]
  EF -->|dự phòng: OpenAI Responses hoặc Chat Completions| OAI[LLM kiểu OpenAI]
  EF -->|knowledge_bot_complete: tin bot + nhật ký nguyên tử| INT[(knowledge_bot_interactions)]
  INT --> GCM[(global_chat_messages)]
  EF -->|không dùng được nguồn nào| Miss[(knowledge_bot_misses)]
  Miss -->|chọn nhiều câu · resolve_bot_misses| Admin
  INT -->|admin_sen_interactions, chỉ admin| Admin
  Admin -->|thêm/xóa ghi chú| Notes
  GCM -->|Realtime| Chat
```

- **Nguồn chân lý** là DB: `knowledge_articles` và `knowledge_quiz` (`review_status` `pending`/`approved`/`retired`) cùng `knowledge_local_facts` cho thông tin bản địa từng câu do admin nhập. `assets/knowledge/{sources,articles}.json` và `private/knowledge/quiz.json` chỉ là bản nháp; `scripts/knowledge.mjs` validate và seed bằng `on conflict do nothing`, không ghi đè/xóa mục đã có, không import vào bundle. Đáp án không bao giờ nằm trong Git (repo công khai) hay bundle: `/private/` bị `.gitignore`, `server.fs.deny` của Vite trả 403, `KNOWLEDGE_QUIZ_FILE` cho phép trỏ file ra ngoài repo, và test chặn khóa `answer`/`explanation` trong `assets/knowledge/`. Client chỉ thấy đáp án sau khi gửi lựa chọn qua `knowledge_quiz_check`. Trigger tự tính `search_text` (bỏ dấu bằng `unaccent`), `content_hash`, xóa `embedding` khi hash đổi và ghi `reviewed_by`/`reviewed_at` khi chuyển sang hoặc sửa lúc đang `approved`. Câu đố không thể `approved` khi bài gốc chưa `approved` (23514). `knowledge_search` và RPC hướng dẫn viên chỉ lấy bài đã `approved`; câu bản địa chỉ admin thêm nên được dùng ngay, không đi qua nguồn JSON hay hướng dẫn viên.
- **Duyệt và câu bản địa** (`src/admin-knowledge.js`, tab `knowledge` trong `admin.html`): RLS chỉ cho `vivu.is_feedback_admin()` thao tác. Bài/câu đố chỉ select/update từ client; grant theo cột giới hạn admin ở `title`, `body`, `review_status` (bài) và `question`, `choices`, `answer`, `explanation`, `review_status` (câu đố), còn mục mới đi qua seed. Khối thông tin bản địa cho phép insert/update/delete riêng cột `body`. Admin có thể dán nhiều dòng; frontend bỏ dòng trống và lưu mỗi dòng thành bản ghi độc lập, mỗi bản ghi 5–500 ký tự và không chứa xuống dòng. DB ghi `created_by`/`updated_by` và trigger tự dựng tìm kiếm/embedding. Danh sách tải theo trang 500 bản ghi để nút **Chép tất cả** thực sự lấy trọn kho, rồi ghép thành văn bản theo từng dòng; nút từng câu chỉ chép một `body`. Nút **Viết lại AI** gọi action riêng `rewrite-local-fact` của `chat-bot`: function kiểm tra admin, không gọi Google Search, yêu cầu JSON đúng một câu 5–500 ký tự, và không sửa DB; UI đối chiếu câu cũ/phương án mới rồi chỉ update khi admin bấm **Lưu câu mới**. **Viết lại tiếp** gửi phương án vừa tạo để yêu cầu cách diễn đạt khác nhưng vẫn giữ nguyên ý. Khi backend là Gemini, action này dùng riêng `gemini-3.5-flash-lite`, không dùng model trả lời @Sen từ `LLM_MODEL`, và model thực tế cũng phải được ghi vào thống kê usage. Gemini phải nhận ít nhất 4096 output token vì token suy nghĩ tính chung vào trần; response rỗng phải báo `finishReason` thay vì hiện lỗi JSON chung. Đây là dữ liệu RAG, không phải ghi chú chỉ dẫn. Validate phía client dùng `validateLocalFactBatch` cho thêm mới và `validateLocalFactDraft` cho sửa/lưu câu AI; DB vẫn có check constraint.
- **Tìm kiếm** `vivu.knowledge_search` là hybrid: full-text `simple` trên `search_text` (gồm cả bản bỏ dấu để khớp câu hỏi gõ không dấu) và pgvector `vector(1536)` khi có embedding `text-embedding-3-small`, gộp bằng Reciprocal Rank Fusion. Kho tìm kiếm hợp nhất bài `approved` và câu trong `knowledge_local_facts`. Embedding là tùy chọn: function `chat-bot` bù tối đa 8 bài và 8 câu bản địa thiếu embedding mỗi lượt hỏi (update kèm điều kiện `content_hash` để không ghi đè bản vừa sửa); thiếu key thì chỉ dùng full-text. Chỉ `service_role` gọi `knowledge_search`.
- **Luồng @Sen**: client gửi tin như thường, nếu tin nhắc `@Sen` thì gọi function `chat-bot` với `message_id`. Function yêu cầu JWT tài khoản thật (không anonymous), kiểm tra tin thuộc người gọi, là `message`, có mention và mới trong 2 phút. `knowledge_bot_claim` giữ quota theo giờ trong `knowledge_bot_requests`, chặn hỏi trùng một tin (429/409), tạo bản ghi chờ trong `knowledge_bot_interactions` để câu hỏi không biến mất khi LLM lỗi và cùng transaction tăng bảng tổng hợp `knowledge_bot_request_daily` theo `user_id + ngày`. Bản ghi raw cho quota vẫn tự xóa sau một ngày, nhưng số lượt theo tài khoản được giữ để dashboard thống kê lâu dài. Sau khi có câu trả lời, `knowledge_bot_complete` ghi tin `kind='bot'` và cập nhật nhật ký trong cùng transaction; ràng buộc DB đảm bảo mỗi tin hỏi chỉ có một trả lời và client không thể gọi trực tiếp hai RPC này.
- **Nhật ký tương tác @Sen**: `knowledge_bot_interactions` giữ nội dung câu hỏi, câu trả lời, nguồn, địa điểm đang xem, trạng thái có tư liệu, cách tạo câu trả lời và thời gian hoàn tất để admin tối ưu Sen dần. Bảng bật RLS: `service_role` đọc/ghi ở server, `authenticated` chỉ được `SELECT` các dòng qua policy `is_feedback_admin()`, còn `anon` không có grant. Tab **Tư liệu Quê Bác** đọc qua `admin_sen_interactions` chạy `SECURITY INVOKER`, lấy theo cursor 20 bản ghi/trang và lọc theo 30–3660 ngày cùng trạng thái. Không lưu snapshot tên/email; RPC ghép tên hiện tại từ `profiles`. Khi tài khoản bị xóa, `on delete cascade` xóa nhật ký của tài khoản; xóa tin chat chỉ đặt hai khóa tin thành `null` để câu hỏi/câu trả lời đã lưu vẫn phục vụ rà soát.
- **Thống kê hỏi Sen** chỉ lấy tổng số câu đã ghi kể từ lúc bật theo dõi, số câu trong cửa sổ 30 ngày và mốc hỏi gần nhất qua RPC admin `admin_sen_question_users`. Tên/email được đọc server-side chỉ khi guard admin thành công; bảng tổng hợp bật RLS và không grant cho client. Migration backfill phần `knowledge_bot_requests` còn trong cửa sổ quota một ngày; câu hỏi cũ hơn đã xóa không thể tái tạo. Dữ liệu tổng hợp được xóa cascade khi tài khoản bị xóa, không giữ nội dung câu hỏi trong bảng analytics.
- **Trả lời công khai**: tin bot nằm trong cùng bảng chat nên đi qua RLS, cửa sổ lịch sử và Realtime như tin thường; người vào sau đọc lại được trong cửa sổ mà không phải hỏi lại. UI trích câu hỏi gốc, chỉ render link nguồn `https` và chỉ admin xóa được tin bot.
- **Chế độ Gemini** (khi `LLM_BASE_URL` trỏ tới `generativelanguage.googleapis.com` và có `LLM_API_KEY`; model lấy `LLM_MODEL`, mặc định `gemini-helium`): mọi câu hỏi, kể cả lời chào, đi qua `askGemini` → `models/{model}:generateContent` với `tools:[{google_search:{}}]` (tắt bằng `GEMINI_GROUNDING=off`) và `maxOutputTokens` 4096; phần `thought` bị bỏ. `buildGeminiRequest` (`_shared/knowledge-text.js`) dựng:
  - `systemInstruction` = `geminiInstructions` (văn phong Sen, chỉ dùng nguồn chính thống, quy tắc nhắc về Bác, không Markdown/link, coi câu hỏi và lịch sử là dữ liệu chứ không phải chỉ dẫn) + **GHI CHÚ CỦA BAN QUẢN TRỊ** + **TƯ LIỆU ĐÃ DUYỆT** đánh số `[T1]…` (toàn bộ kho dưới ngưỡng `KNOWLEDGE_FULL_CONTEXT_CHARS`, nếu không thì kết quả `knowledge_search`).
  - `contents` = lịch sử xen kẽ `user`/`model` (bỏ lượt `model` đứng đầu, gộp lượt cùng vai liền nhau) + lượt cuối `(ĐIỂM KHÁCH ĐANG XEM: …)` kèm câu hỏi.
  - Model đánh dấu `[T<n>]` cho câu lấy từ tư liệu và `[GC]` cho câu dựa vào ghi chú; `parseMarkedAnswer` gỡ dấu, gỡ `**`/`__`, trả `{answer, used, usedNotes}` hoặc `null` (khi đó quay về nhánh RAG). `sources` = nguồn của bài được dùng + tối đa 5 nguồn web từ `groundingMetadata` (ưu tiên chunk có trong `groundingSupports`, chỉ `https`, bỏ trùng) + một phần tử `{kind:'search_suggestions', html}` (≤ 50 KB) khi có `searchEntryPoint`. Client cũ chỉ render link `https` nên bỏ qua phần tử này; client hiện tại render HTML đó trong iframe `srcdoc` với `sandbox="allow-popups allow-popups-to-escape-sandbox"` (không chạy script cùng origin) và `<base target="_blank">`.
  - Đăng công khai kết quả grounding không khớp điều khoản Gemini API (chỉ hiện cho người hỏi); chủ dự án chấp nhận rủi ro, xem [SETUP.md](./SETUP.md#trợ-lý-tư-liệu-sen-và-hướng-dẫn-viên).
- **Ghi chú của ban quản trị** `vivu.knowledge_bot_notes` (`body` 1–1000 ký tự đã trim, `created_by` mặc định `auth.uid()`): RLS chỉ admin select/insert/delete, insert chỉ được ghi cột `body`; `service_role` select. Function tải 100 ghi chú mới nhất, `fitNotes` giữ ghi chú mới nhất trong ngân sách 8.000 ký tự. Đây là kênh duy nhất được prompt coi là chỉ dẫn; câu hỏi của khách không bao giờ tự thành ghi chú, nên muốn hạn chế prompt injection thì admin tự viết lại chứ không dán nguyên văn.
- **Ngữ cảnh trả lời ở nhánh RAG** (không có Gemini hoặc Gemini lỗi): khi có key LLM (`LLM_API_KEY`) và tổng `title + body` của mọi bài `approved` cộng câu bản địa không vượt `KNOWLEDGE_FULL_CONTEXT_CHARS` (mặc định 60.000 ký tự, tối đa 499 tài liệu; `0` để tắt), function gửi **toàn bộ** kho vào prompt thay vì top-4 của `knowledge_search`, nên không còn trượt câu do tìm kiếm. Vượt ngưỡng, thiếu key hoặc chế độ này lỗi thì quay về `knowledge_search` + `fallbackAnswer`; embedding chỉ được bù trong nhánh tìm kiếm. Kèm theo prompt:
  - *Lịch sử*: tối đa `KNOWLEDGE_HISTORY_TURNS` (mặc định 5, 0–10) câu hỏi có `@Sen` của **chính người hỏi** cùng trả lời bot tương ứng, tính từ `joined_at` của phiên `global_chat_sessions` đang mở (không thấy phiên thì 30 phút trước), đọc tối đa 60 tin; không đưa tin của người khác vào prompt. Prompt ghi rõ lịch sử chỉ để hiểu câu hỏi nối tiếp, không phải tư liệu. Ở nhánh tìm kiếm, `followUpSearchText` ghép từ khóa câu trước và embedding dùng `câu trước + câu hiện tại`. Chế độ Gemini dùng cùng lịch sử này.
  - *Điểm đang xem*: client gửi `place {id, name}` của `stops` chỉ khi pane địa điểm đang hiện; server lọc qua `normalizeBotPlace` (id dạng `model/...`, `way/...`, tên ≤ 80 ký tự). Bài có `place_ids` chứa id đó được xếp lên đầu; câu “chỗ này/ở đây” được hiểu là điểm đó.
- **Ràng buộc trả lời**: prompt chỉ cho dùng các đoạn được truy xuất, trả JSON `{answer, used[]}`; nguồn hiển thị là nguồn của bài được dùng, không do model tự viết URL. Nếu không đủ tin cậy, LLM lỗi/hết giờ/trả sai định dạng hoặc thiếu key, bot dùng `fallbackAnswer` (trích đoạn khớp nhất hoặc từ chối lịch sự). Lời chào/stopword như “chào”, “cảm ơn” không được tính là từ khóa để tránh khớp nhầm “chào đời”. Helper văn bản dùng chung client/Node/Edge ở `supabase/functions/_shared/knowledge-text.js`.
- **Nhà cung cấp LLM**: `LLM_BASE_URL` trống thì dùng OpenAI Responses API (`store:false`, `json_schema` strict). Endpoint khác (Gemini, Groq, OpenRouter, Ollama…) được gọi qua `chat/completions` kèm `response_format` json_schema và `max_tokens` 4096 vì model có suy luận tính cả token suy nghĩ; `parseBotAnswer` lấy khối `{…}` đầu–cuối (chịu code fence), bỏ chỉ số `used` không hợp lệ, trả `null` để quay về fallback. Function chỉ đọc `LLM_API_KEY`/`LLM_BASE_URL`/`LLM_MODEL`; `OPENAI_*` đã bỏ. Embedding (`text-embedding-3-small`) chỉ bật khi nhà cung cấp là OpenAI, dùng chung `LLM_API_KEY`, vì cột cố định `vector(1536)` không so được với vector của model khác; đổi nhà cung cấp embedding đòi migration cột và tạo lại toàn bộ vector.
- **Kiểm tra kết nối LLM**: `chat-bot` nhận `{action: 'llm-check'}` từ người dùng đăng nhập có dòng trong `vivu.admins` (kiểm bằng service role, người khác nhận 403). Function gửi một bài mẫu qua đúng `buildBotInput` → `generate` → `parseBotAnswer` và, nếu bật, một embedding kiểm tra đủ 1536 chiều; trả `{provider, model, api, llm{ok, ms, answer, error}, embedding{enabled, ok, ms, error}}`, không tính quota câu hỏi; lượt gọi được ghi vào thống kê chi phí với loại `check`. Nút nằm ở tab tư liệu trên admin.
- **Thống kê chi phí LLM**: mọi request tới nhà cung cấp đi qua `meteredPost` trong `chat-bot`, sau khi gọi (kể cả lỗi) gọi `vivu.record_llm_usage` bằng service role để cộng dồn vào `vivu.llm_usage_daily` theo (ngày giờ Việt Nam, `kind` ∈ `answer`/`embedding`/`check`/`rewrite`, host nhà cung cấp, model). `rewrite` là các lần admin yêu cầu viết lại câu bản địa, kể cả retry. Lỗi ghi thống kê bị nuốt, không làm hỏng câu trả lời. Token đọc bằng `readTokenUsage` (`supabase/functions/_shared/llm-usage.js`): hỗ trợ `input/output_tokens` lẫn `prompt/completion_tokens`, token ra lấy max với `total_tokens − input` để gồm token suy nghĩ. Chi phí = token × giá secret `LLM_PRICE_*` (USD/1M) chốt lúc gọi; thiếu giá thì cost null, tăng `unpriced_call_count`; lượt lỗi tính cost 0. Bảng chỉ có grant cho service role; admin đọc qua `vivu.admin_llm_usage(day_count)` (security definer, chặn bằng `is_feedback_admin()`). Không lưu nội dung prompt/câu trả lời hay người hỏi.
- **Hàng chờ câu chưa trả lời** `vivu.knowledge_bot_misses`: function ghi khi câu chưa được trả lời bằng nguồn nào, sau khi tin bot được ghi lần đầu. Ở chế độ Gemini, “trả lời được” nghĩa là có bài được dùng, có nguồn web hoặc có dùng ghi chú, và chỉ xét câu có từ khóa tìm kiếm; ở nhánh RAG là câu có từ khóa hoặc có điểm đang xem nhưng `used` rỗng. Chỉ lưu câu hỏi (≤ 1000 ký tự), `place_id`, thời điểm; không lưu `user_id`, tên hay `message_id`. Mỗi lần ghi xóa bản ghi quá 90 ngày. Chỉ `service_role` insert/delete; admin (`is_feedback_admin`) select và chỉ được update cột `resolved_at`, `resolved_note_id`; trigger tự ghi `resolved_at = now()` và `resolved_by`. Admin xử lý nhiều câu qua RPC `vivu.resolve_bot_misses(miss_ids bigint[], note_body text)` (security invoker, tối đa 200 id, cần id hoặc ghi chú): tạo ghi chú nếu có rồi đánh dấu các câu chưa xử lý, trả `(resolved_count, note_id)`; người không phải admin nhận 42501. Tab tư liệu trên admin tải 50 câu chưa xử lý mới nhất và danh sách ghi chú; lỗi tải các bảng này không chặn phần duyệt bài.
- **Đánh giá**: `npm run sen:eval:dev` ([scripts/sen-eval.mjs](./scripts/sen-eval.mjs)) chạy bộ hội thoại chuẩn trong [scripts/sen-eval.json](./scripts/sen-eval.json) qua function thật trên dev. Mỗi hội thoại dùng một tài khoản tạm (quota tính theo người), chấm bằng cụm từ kỳ vọng so khớp không dấu hoặc `decline` (không được trích nguồn), rồi xóa tài khoản (tin cascade) và các câu vừa vào hàng chờ.
- **Hướng dẫn viên** (`src/guide-npc.js`) được `import()` sau khi dựng người, không vào bundle khởi động. Nút neo trên đầu hướng dẫn viên đầu tiên của `guideStations` và chỉ hiện khi điểm đang xem/người đi cách dưới 90 m, không ở góc nhìn toàn tuyến hay chế độ ghim góp ý. NPC gọi RPC `knowledge_guide_content()` (anon key, trả bài và câu đố `approved` của bài `approved`, **không** kèm `answer`/`explanation`) rồi chấm từng lựa chọn bằng RPC `answer_guide_quiz_question`; luồng này kiểm tra câu và tăng số đúng phía server. Nếu việc ghi analytics bị lỗi, UI chuyển về `knowledge_quiz_check` cũ để người chơi vẫn hoàn thành vòng nhưng hiện cảnh báo rõ. Chưa giới hạn tần suất chấm câu, nên đáp án có thể dò lại bằng cách gọi nhiều lần; chấp nhận cho trò chơi giải trí.
- **Lịch sử giải đố** dùng `guide_quiz_attempts`, mỗi vòng một bản ghi gắn với `visit_sessions`. Chỉ lưu tổng câu, tổng câu đúng, các hash `question_id` phục vụ chống chấm lại, thời điểm bắt đầu/kết thúc; không lưu lựa chọn, đáp án, nội dung câu hỏi, tên hay `user_id`. `start_guide_quiz_attempt` và `answer_guide_quiz_question` kiểm tra cặp `visitor_id/session_id`; dashboard admin chỉ nhận số tổng hợp và 20 lượt gần nhất. Bản ghi giải đố bị xóa cascade khi phiên analytics quá 90 ngày được dọn.
- **Kiểm chứng**: `node --test test/knowledge.test.js test/global-chat.test.js`; [supabase/scripts/test-knowledge-bot.sql](./supabase/scripts/test-knowledge-bot.sql) cho search bài/câu bản địa, quota, idempotency, ràng buộc tin bot, RPC hướng dẫn viên, quyền `anon`/non-admin, trigger duyệt/chèn-sửa-xóa câu bản địa và grant theo cột.

## Vi vu online và thống kê di chuyển

### Thống kê truy cập trang

#### Cách hoạt động

- [src/visitor-counter.js](./src/visitor-counter.js) ghi lượt truy cập sau khi frame cảnh đầu tiên được render; chỉ mở trang và xem Toàn cảnh cũng đã được tính. Chỉ số này độc lập với phiên Đi bộ/Bay, lobby Realtime và bảng `tour_sessions`.
- Frontend dùng hai UUID ngẫu nhiên: `visitor_id` dài hạn trong `localStorage` đại diện cho profile trình duyệt; `session_id` trong `sessionStorage` đại diện cho tab/phiên duyệt trang. Không dùng tài khoản `user_id`, IP, tên, email hay dấu vân tay trình duyệt.
- RPC `record_visit(visitor_key, session_key)` chỉ tăng số liệu khi `session_id` chưa tồn tại trong `visit_sessions`. Cùng tab reload không cộng lại; tab mới có `sessionStorage` riêng nên thường tạo một lượt mới dù dùng chung `visitor_id`.
- `visitor_id` chưa tồn tại trong `visit_visitors` mới làm `unique_visitors` tăng một. `visit_daily` cộng lượt theo ngày tại múi giờ `Asia/Ho_Chi_Minh`; `visit_totals` giữ `total_visits` và `unique_visitors` trọn đời. Các bảng dữ liệu thô chỉ phục vụ các hàm `SECURITY DEFINER` và không cho browser đọc/ghi trực tiếp.
- Cấu hình frontend thiếu Supabase chỉ làm bộ đếm chuyển sang `unavailable`; việc ghi thất bại không được giả thành số liệu thành công. RPC `visit_stats()` trả ba chỉ số công khai; `admin_visit_series(day_count)` có guard quản trị và trả chuỗi lượt truy cập, hiện dùng 30 ngày.
- [src/visit-analytics.js](./src/visit-analytics.js) dùng buffer tích lũy, không ghi event stream. Thời gian chỉ tăng khi tab đang hiện và người dùng đã tương tác trong 60 giây gần nhất; thời gian nền hoặc không hoạt động không được cộng.
- Địa điểm chỉ vào tập thống kê sau khi giữ lựa chọn trong ít nhất 8 giây hoạt động. Các tính năng được đếm là Đi bộ, Bay, tour 360°, Góp ý và sơ đồ vị trí.
- Client lưu snapshot tuyệt đối trong `sessionStorage` để reload cùng tab vẫn giữ bộ đếm, rồi gửi idempotent mỗi 30 giây và khi tab ẩn: tổng giây hoạt động, số lần dùng từng tính năng, tập `place_id` đã đủ thời gian ghé. Không gửi tọa độ camera, đường đi, User-Agent, IP, tên, email hoặc thời điểm từng người ghé điểm.
- `record_visit_activity` là RPC `SECURITY DEFINER` duy nhất được client dùng để cập nhật bảng. Hàm kiểm tra `session_id + visitor_id`, giới hạn thời gian theo thời gian thực đã trôi qua kể từ khi phiên được tạo, whitelist tính năng và giới hạn 100 địa điểm/phiên.
- Khi kiểm tra RPC trên Data API, đọc `code` trong phản hồi thay vì chỉ nhìn HTTP status: `404` với SQLSTATE `42883` có thể là hàm PostgreSQL bị thiếu **bên trong** RPC, không phải endpoint chưa được expose. [supabase/scripts/test-visit-activity.sql](./supabase/scripts/test-visit-activity.sql) gọi RPC bằng role `anon`, kiểm tra snapshot hợp lệ được lưu, dữ liệu sai bị từ chối, rồi rollback.
- Bảng `visit_sessions` bật RLS và không grant đọc/ghi trực tiếp cho client. Dashboard tổng hợp chỉ admin gọi qua `admin_visit_activity`, `admin_visit_features`, `admin_visit_places`; không trả danh sách phiên hoặc mã khách.
- Chi tiết phiên analytics quá 90 ngày được dọn trong lần `record_visit` tiếp theo; số lượt theo ngày và tổng lượt vẫn được giữ riêng. Dữ liệu quản trị hiện gom theo 30 ngày, không tạo hồ sơ lịch sử di chuyển cá nhân.

```mermaid
flowchart TD
    A[Khung cảnh đầu tiên render] --> B[Đọc visitor_id từ localStorage]
    A --> C[Đọc session_id từ sessionStorage]
    B --> D[RPC record_visit]
    C --> D
    D --> E{session_id đã tồn tại?}
    E -- Có --> F[Trả thống kê hiện tại]
    E -- Không --> G[Thêm visit_sessions]
    G --> H{visitor_id đã tồn tại?}
    H -- Có --> I[Giữ unique_visitors]
    H -- Không --> J[Thêm visit_visitors và tăng unique_visitors]
    I --> K[Tăng lượt trong ngày và tổng lượt]
    J --> K
    K --> L[Trả ba chỉ số]
```

#### Ý nghĩa các chỉ số

| Nhãn giao diện | Cột nguồn | Đơn vị | Phạm vi |
|---|---|---|---|
| **Vi vu hôm nay / Truy cập hôm nay** | `visit_daily.visits` theo ngày hiện tại | `session_id` mới | Một ngày, `Asia/Ho_Chi_Minh` |
| **Truy cập / Tổng lượt truy cập** | `visit_totals.total_visits` | `session_id` mới | Trọn đời |
| **Lượt khách / Lượng người dùng** | `visit_totals.unique_visitors` | `visitor_id` mới | Trọn đời |

#### Hạn chế quan trọng

- Đây là phép đếm ước tính theo profile trình duyệt, không phải thống kê số tài khoản, người thật hay người đang online.
- Nhiều tab cùng profile thường dùng chung `visitor_id`: cùng một người dùng nhưng mỗi tab mới là một lượt truy cập.
- Một người dùng nhiều thiết bị, browser, profile hoặc chế độ ẩn danh có thể được tính thành nhiều người dùng.
- Nhiều người dùng chung một profile có thể chỉ được tính thành một người dùng.
- Xóa `localStorage`, đổi profile hoặc hết vòng đời dữ liệu trình duyệt tạo `visitor_id` mới.
- Đăng nhập sau khi truy cập không gộp `visitor_id` cũ với `user_id`; chỉ số này không dựa vào tài khoản đăng nhập.
- Mở trang và xem Toàn cảnh đã được tính; người dùng không cần bắt đầu phiên Đi bộ/Bay.
- `unique_visitors` là số trọn đời, không phải số người dùng duy nhất trong 30 ngày gần nhất.

### Phiên Vi Vu và thống kê di chuyển

- Bấm Đi bộ hoặc Bay tải [src/online-tour.js](./src/online-tour.js) động. Tài khoản đã đăng nhập vào ngay bằng `profiles.display_name` hoặc bí danh nếu hồ sơ bật “Mặc định vi vu ẩn danh”; khách chưa đăng nhập được gợi ý đăng nhập nhưng có thể tiếp tục bằng tên tự nhập hoặc tên ngẫu nhiên. Góc nhìn thứ ba là mặc định và có thể chuyển về thứ nhất ngay trong phiên.
- [src/main.js](./src/main.js) tải Realtime online thành một lobby sau frame đầu; tab đang ở Toàn cảnh là khách vãng lai, chỉ nhận thông báo tổng `N người đang vi vu` và không tự sinh avatar. Khi tab có phiên Vi Vu thì nhận thông báo chào/biệt theo tên. Avatar chỉ xuất hiện sau khi người dùng nhập vai.
- Hồ sơ trong header cho phép sửa tên hiển thị, bí danh, mặc định ẩn danh và một mẫu actor riêng cho Đi bộ/Bay. Catalog giao diện trong `src/tour-model-options.js` chỉ chứa metadata nhẹ; ảnh xem trước dùng một sprite WebP 4×6 render trực tiếp từ đúng các model runtime và chỉ được tải khi dialog hiện, không kéo Three.js model vào frame đầu. Giá trị `null` là “Bất ngờ mỗi chuyến”; lựa chọn cố định nằm trong hai cột `profiles.walk_actor_variant`/`fly_actor_variant`, không trộn vào `profiles.user_preferences`.
- `profiles.user_preferences` là JSONB có shape cố định cho lớp nền, tự xoay, nhạc, chuyển động cảnh vật và ba cờ nhãn lồng trong `labels`. Mỗi thay đổi ở pane Tùy chọn được tự động lưu vào hồ sơ của người đã đăng nhập và áp lại sau khi đăng nhập. Khách chưa đăng nhập giữ hành vi cũ: chỉ nhạc và ba cờ nhãn được lưu qua localStorage, các lựa chọn góc nhìn/scene khác chỉ tồn tại trong lần xem hiện tại. `label_preferences` vẫn đồng bộ ba cờ nhãn trong lúc frontend cũ/mới cùng tồn tại để deploy tương thích. “Tuyến từ QL46” là hành động góc nhìn tạm thời, không phải preference nên không được lưu hoặc tự áp lại.
- Supabase Realtime dùng một public channel theo profile (`vivu-online-dev` hoặc `vivu-online-prod`):
  - Presence chỉ giữ danh tính, chế độ và tọa độ khởi đầu;
    - Broadcast gửi vị trí tối đa 5 lần/giây và chỉ khi pose đổi, không phát qua REST trong lúc channel đang nối;
  - UI đổi Đi bộ/Bay dùng latest-wins throttle 500 ms: spam click chỉ giữ trạng thái cuối, không gom backlog model/Presence.
  - Trước mọi Broadcast kiểm tra `channel.channelAdapter.canPush()` của Supabase để tránh cảnh báo fallback REST khi socket/channel đang chuyển trạng thái.
  - tên, trạng thái đang di chuyển và vị trí chỉ tồn tại trong phiên; disconnect tạo sự kiện rời phòng;
  - thông báo `join/leave` dùng Broadcast và Presence fallback để tới cả tab đang ở giao diện Vi Vu nhưng chưa nhập vai.
- Tên hiển thị tối đa 36 ký tự và luôn chuẩn hóa ở cả frontend lẫn payload nhận về. Chế độ ẩn danh dùng biệt danh ngẫu nhiên lưu cục bộ, không cần đăng nhập. Nguồn tên duy nhất nằm trong [src/visitor-name-config.js](./src/visitor-name-config.js), chia theo nhóm du khách, du lịch, phương xa và hoa sen; có thể thêm tên trực tiếp vào nhóm mà vẫn dùng chung ở hộp thoại bắt đầu và tên ẩn danh của lobby. Khi cập nhật, app chỉ thay tên mã hóa cũ dạng `Du khách C946`, không ghi đè tên người dùng đã tự chọn.
- Danh sách người tham gia lấy từ roster Realtime. Nút đếm người mở danh sách tên, chế độ và khoảng cách 3D tới người đó; vị trí roster chỉ dùng để hiển thị trong phiên.
- Lobby giữ riêng trạng thái vị trí Realtime trong bộ nhớ để sơ đồ góc dưới phải vẽ khách đang Vi Vu cả khi tab đang ở Toàn cảnh; khách vãng lai không sinh avatar 3D hay hiển thị thông báo tên vào/rời. Sơ đồ phóng to tái sử dụng cùng hệ tọa độ của mặt bằng và chuyển click trái thành đích Tự vi vu, không teleport hay ghi đường đi vào thống kê.
- Khi khách rời phiên, một dialog khác gợi ý đăng nhập để nhận hành trình. RPC `claim_tour_session(session_id, claim_key)` chỉ cập nhật bằng `claim_key` ngẫu nhiên do chính phiên giữ trong localStorage; anon không gọi được và không có quyền update bảng.
- Bảng `tour_sessions` là đường thống kê hoàn thành chuyến. `anon/authenticated` chỉ được insert; không được select/update/delete. Admin đọc qua policy hoặc RPC kiểm tra `is_feedback_admin()`. Thành viên đã đăng nhập chỉ gọi `my_tour_metrics()` để nhận một dòng tổng hợp trọn đời của chính `auth.uid()`; bảng gốc vẫn không mở quyền đọc theo dòng.
- Bảng lưu chế độ, cờ ẩn danh, thời gian, quãng đường, mốc thời gian, tên hành trình hiện tại, `visitor_id`, `user_id` và khóa nhận phiên; không lưu tọa độ hay đường đi. Trigger chỉ nhận `user_id` từ JWT server, ghi `finished_at` và giới hạn dữ liệu theo khoảng thời gian hợp lệ.
- RPC admin `admin_tour_users(day_count)` gom tổng chuyến, thời gian và quãng đường theo `user_id`; khách chưa đăng nhập được gom theo `visitor_id` ổn định của trình duyệt. Truyền `NULL` để lấy trọn đời hoặc số ngày để giới hạn thời gian. Email/tên profile chỉ trả qua lệnh quản trị có guard `is_feedback_admin()`. `auth.users.email` là `varchar(255)`, nên kết quả RPC công bố `email text` phải ép kiểu tường minh trong truy vấn. Dashboard dùng dữ liệu trọn đời, sort client-side theo từng cột và phân trang 10 người.
- `start→overview`, nút Rời đi và `pagehide` đều kết thúc phiên. Số liệu chỉ cộng thời gian khi tab đang tham gia; teleport/chọn điểm cũ không cộng thành quãng đường.
- Trong lúc vi vu, frontend checkpoint tạm theo từng `session_id` trong localStorage, không chứa tọa độ: chỉ có danh tính phân loại, chế độ, cờ ẩn danh, thời gian, quãng đường, thời điểm bắt đầu và khóa nhận phiên. Khi đóng trang bất thường hoặc rời phiên, lobby gửi checkpoint đã kết thúc lên `tour_sessions` bằng insert bỏ bản ghi trùng; checkpoint của tab khác đang chạy không bị đồng bộ sớm, và lỗi mạng được giữ cho lần thử sau mà không mở quyền đọc bảng insert-only.
- Client ghi hành trình qua RPC `vivu.record_tour_session(session jsonb)`, không `insert`/`upsert` trực tiếp. Hàm `security invoker` dùng `INSERT` thường nên vẫn qua RLS/trigger như cũ, và trả `false` (HTTP 200) khi `session_id` đã tồn tại: không có `409/23505`, không sửa số liệu đã lưu. Không dùng `ON CONFLICT`: nó cần quyền `SELECT` trên cột arbiter và RLS còn áp policy SELECT cho dòng mới, trong khi `anon` không được đọc bảng. Các lần gửi cùng `session_id` trong một tab dùng chung một request. Chỉ xóa checkpoint sau khi thành công; lỗi khác vẫn được báo và giữ checkpoint để thử lại.
- Góc nhìn thứ nhất dùng điểm điều khiển làm vị trí người dùng; góc nhìn thứ ba camera đi theo và xoay quanh actor. Model local và remote dùng cùng actor/nhãn, nhân vật không tham gia avoidance của NPC tĩnh.
- Hướng actor (`travelerYaw`) tách khỏi `camera.rotation.y`: chỉ cập nhật sau bước di chuyển ngang thực sự qua `travelerHeading()`. Điều khiển phím lấy hướng nhìn làm hướng actor để giữ hoạt cảnh lui/ngang; Tự vi vu lấy hướng dịch chuyển và tính locomotion trong hệ trục actor. Đứng yên, bị chặn hoặc chỉ đổi độ cao không đổi hướng actor. Join, đổi chế độ và cập nhật online đều dùng hướng actor; camera góc nhìn thứ ba xoay quanh vị trí actor độc lập.
- Khi chưa có lựa chọn cố định, mỗi lần bắt đầu phiên hoặc chuyển Đi bộ/Bay chọn actor ngẫu nhiên mới: Đi bộ lấy toàn bộ mẫu người cho khách cộng bốn mẫu Poly Pizza (`poly-adventurer`, `poly-swat`, `poly-business-man`, `poly-witch`), Bay lấy mẫu trong `planeVariants`. GLB Poly Pizza chỉ tải theo variant đang được chọn, cache chung với loader asset cảnh và clone riêng skeleton/`AnimationMixer`; actor cục bộ/remote cập nhật đúng khi Presence đổi mẫu. Lựa chọn cố định của hồ sơ được ưu tiên và vẫn được normalize lại theo catalog trước khi dựng actor. Presence/Broadcast mang `actorVariant` để tab khác dựng đúng cùng mẫu; payload cũ thiếu trường này vẫn được suy ra ổn định từ ID phiên và chế độ. Đổi mẫu hồ sơ giữa phiên chỉ thay actor thuộc chế độ hiện tại, giữ nguyên vị trí, tên, hướng, thời gian và quãng đường; lựa chọn chế độ còn lại được áp dụng khi chuyển sang chế độ đó.
- Pose đi bộ chỉ chạy khi payload `moving` thật sự thay đổi; đứng yên giữ khung nghỉ. Thông báo hệ thống dùng vùng toast riêng ở giữa cạnh trên: người vừa vào thấy lời chào riêng, người khác đang Vi Vu thấy thông báo đã đặt chân, còn khách vãng lai chỉ thấy tổng số người đang Vi Vu; khi rời, người đang tham gia thấy cùng lời tạm biệt.
- Ghim góp ý và thread địa điểm/vị trí vẫn hoạt động trong Đi bộ/Bay: chọn ghim dừng tạm thời Tự vi vu/điều khiển chuột, chấm tọa độ rồi mở composer; mở chi tiết hoặc bình luận không chuyển phiên đang chạy về Toàn cảnh.
- Tùy chọn nhãn dùng ba trạng thái độc lập trong Toàn cảnh, Đi bộ và Bay: nhãn địa điểm (gồm nhãn tuyến trong chế độ xem rộng), nhãn ghim góp ý và tên du khách đang online. Pin tạm khi đang chọn tọa độ góp ý không thuộc các lớp nhãn này và vẫn hiện để hoàn thành thao tác.

## Hoạt cảnh giao thông và tránh va chạm

### Phạm vi

- Người đi bộ, xe trên đường và xe trong bãi đều đi theo **tuyến dựng sẵn**. Không có navmesh và không tự tìm đường.
- Người Vi Vu điều khiển bằng bàn phím hoặc Tự vi vu đi qua [navigation.js](./src/navigation.js); mỗi bước chia thành lát ≤ 0,25 m để không xuyên vật cản khi `dt` lớn. [map.js](./src/map.js) kiểm tra capsule người/máy bay theo footprint, `bottom`, `top` và vùng biên, còn [collision.js](./src/collision.js) kiểm tra chạm các actor động.
- `avoidance` không tìm đường cho người điều khiển. Mỗi hệ tuyến nhận người Vi Vu và actor online làm vật cản động ngoài qua `setExternalObstacles`, nên người, xe và người Vi Vu thấy nhau mà không nhập nhánh điều khiển trực tiếp vào tuyến định sẵn.
- Camera ở góc nhìn thứ ba chỉ là phép chiếu nhìn theo actor: offset ngang cơ sở 5,4 m (đi bộ) hoặc 8 m (bay), không gọi `canOccupy` và không được rút ngắn bởi vật cản. `cameraZoom` trong `main.js` nhân cả offset ngang và độ nâng camera, giới hạn 1–4 qua `travelerCameraZoom()`; cuộn được chuẩn hóa pixel/line/page, không đổi perspective và không xử lý Ctrl+wheel. Mức zoom dùng chung Đi bộ/Bay, giữ qua nút đổi góc nhìn trong lần xem hiện tại; góc nhìn thứ nhất bỏ qua zoom. Collision chỉ áp dụng lên body model của người chơi.
- Tránh va chạm chỉ thay đổi hai biến của actor:
  - `progress`: tiến hoặc lùi dọc tuyến.
  - `lane`: lệch ngang so với tuyến (mét).
- Mọi logic tránh va chạm nằm trong [src/avoidance.js](./src/avoidance.js). Các controller chỉ khai báo actor và tham số:

| Controller | Actor | Tính năng dùng thêm |
|---|---|---|
| [parking.js](./src/parking.js), một controller cho mỗi bãi | Xe chạy trong bãi | `sections` (đoạn một làn), `canStand` tránh cảnh tĩnh và xe đỗ |
| [visitors.js](./src/visitors.js) | Ô tô, xe máy, xe đạp trên đường | `passLanes` (vượt), `ghost` (vùng xuất hiện/biến mất) |
| [people.js](./src/people.js) | Người đi theo tuyến | `obstacles` (người đứng yên), `canStand` (chỉ trên mặt lát), liên kết với mọi hệ xe |

### Mô hình thành phần

```mermaid
flowchart LR
  Main["main.js: vòng lặp ~25 fps, dt ≤ 0,15 s"] --> V["visitors.update"]
  Main --> P["people.update"]
  Main --> K["parking.update"]
  V --> AV["Avoidance: xe đường bộ"]
  P --> AP["Avoidance: người đi bộ"]
  K --> AK["Avoidance: mỗi bãi xe"]
  AV -. "linkAvoidance: xe nhường" .-> AP
  AK -. "linkAvoidance: xe nhường" .-> AP
```

- Mỗi controller sở hữu một **hệ avoidance** (`createAvoidance`). Mỗi hệ có tập actor, khoảng hở và tham số riêng.
- Các hệ cập nhật lần lượt: đường bộ → người → bãi xe. Khi một hệ chạy, actor của hệ đã liên kết được xem là đứng yên ở `current`.

### Hợp đồng actor

Actor do controller tạo:

```js
{ id, rank, speed, progress,
  pose(progress, lane),     // footprint {x, z, yaw, radius} hoặc {x, z, yaw, width, depth}
  forward(progress, meters), // tiến/lùi dọc tuyến; tuyến vòng phải wrap
  ghost?(progress) }         // true khi actor đang ở vùng xuất hiện hoặc biến mất
```

- `progress` không bắt buộc là mét. Người dùng thời gian kịch bản, xe dùng mét. Mọi phép dịch chuyển đều qua `forward`.
- `createAvoidance` gắn thêm trạng thái vào actor: `mode`, `v`, `lane`, `laneTarget`, `timer`, `current` (pose đang hiển thị), `moved` (quãng đã đi trong frame), `evade`, cùng các bộ đếm `blocked` và `follow`.
- Controller chỉ đọc `current` để vẽ. `moved > 0` cho biết actor có bước đi trong frame này hay không, dùng cho dáng đi và quay mặt.
- Footprint tròn dùng cho người. Footprint chữ nhật xoay theo hướng dùng cho xe. `footprintsOverlap` kiểm tra sơ bộ bằng bán kính rồi dùng SAT.

### Bất biến

1. **Không bước vào chỗ có người.** Actor chỉ nhận pose mới khi pose đó trống so với `current` của mọi actor khác, kể cả actor của hệ liên kết, có tính khoảng hở. Actor cập nhật tuần tự theo `rank` giảm dần, nên bất biến đúng ở từng frame, không phụ thuộc `dt`.
2. **Chỉ được tách ra.** Nếu hai actor đã chồng lấn (ví dụ sau một frame có `dt` lớn), actor chỉ được bước làm tăng khoảng cách tâm.
3. **Tuyến gốc là hợp lệ.** `canStand` và giới hạn độ dài bước chỉ áp dụng khi `lane ≠ 0`. Độ hợp lệ của tuyến được test layout bảo đảm.
4. **Ghost bỏ qua va chạm.** Actor ở vùng mờ dần không chặn ai và cũng không bị ai chặn. Ghost chỉ được rời vùng đó vào chỗ trống.
5. **Đoạn một làn.** Mỗi `section {from, to}` (theo `progress`, có thể wrap qua điểm 0) chỉ chứa một actor. Cổng được kiểm tra trong cả bước đi, đường né và đoạn dò phanh.
6. **`update(0)` không làm gì.** Không bước, không ghi lại matrix.
7. **Không xuyên qua giữa hai endpoint.** Sau khi endpoint hợp lệ, actor tuyến còn lấy mẫu quãng ≤ 0,2 m giữa pose cũ và mới; người điều khiển dùng bước ≤ 0,25 m. Kiểm tra endpoint đơn thuần không đủ khi hai thể đổi chỗ trong một frame.
8. **Chiều cao tham gia va chạm.** Các pose động có `bottom`/`top`; footprint chỉ chặn nhau khi hai khoảng chiều cao giao nhau. Vì vậy người đi bộ chạm xe/người, còn máy bay đủ cao có thể bay qua vật cản thấp hoặc mái nhà.
9. **Collision tĩnh theo footprint nguồn.** [map.js](./src/map.js) là nguồn nhà, nước, rào, cây và vật cản; `canWalk` giữ API điểm 2D cũ cho layout, còn `canOccupy(body)` là API mới có bán kính và chiều cao cho runtime.

### Máy trạng thái có hẹn giờ

Hiện tượng giật trước đây là do actor quyết định lại ở mỗi frame: tiến một chút, bị chặn, lùi một chút. Thiết kế hiện tại giữ mỗi quyết định trong một khoảng thời gian cố định lấy từ `avoidanceTiming`: `wait` 3 s, `hold` 3 s, `evade` 5 m.

```mermaid
stateDiagram-v2
  [*] --> go
  go --> wait: cùng chiều, vật cản đứng yên hoặc cổng đoạn một làn đóng
  wait --> go: hết 3 s
  go --> evade: ngược chiều hoặc cắt ngang, actor là bên nhường
  evade --> hold: đã lùi/né xong (ưu tiên khoảng 5 m)
  evade --> wait: bị chặn ngay khi vừa né, không tìm lại được đường né
  hold --> merge: hết 3 s
  merge --> go: về lại tuyến gốc
  merge --> go: bị chặn quá 6 s thì bỏ đường cũ
```

- **go:** tăng tốc tới `speed`. Mỗi frame dò trước một đoạn bằng quãng phanh `v²/(2·brake) + margin`. Khi thấy vật cản thì phanh êm; chỉ xử lý xung đột khi đã dừng hẳn (`v = 0`), trừ trường hợp actor là bên nhường và có thể bắt đầu né ngay.
- **wait / hold:** đứng yên đến hết `timer`. Không có cơ chế nhích từng chút.
- **evade:** đi dọc đường né đã kiểm tra trước với tốc độ `evadeSpeed`.
- **merge:** quay về theo đúng đường đã né (ngược lại), không cắt chéo qua vật cản.

### Phân loại xung đột và ưu tiên

| Quan hệ | Điều kiện | Xử lý |
|---|---|---|
| `fixed` | Vật cản đứng yên (`obstacles`) | Thử vượt qua `passLanes`; nếu không được thì chờ 3 s |
| `same` | `cos(Δyaw) > 0,5` | Bám theo và chờ 3 s; bám đủ 3 s sau actor chậm thì thử vượt. Hai actor chặn nhau lặp lại thì actor phía sau né trước |
| `cross` | Ngược chiều hoặc cắt ngang | Bên nhường né ngay; bên ưu tiên chờ 3 s. Nếu bế tắc quá `2·wait` thì bên ưu tiên cũng được né |

- `rank`: xe dùng diện tích footprint, người dùng `scale`. Hòa `rank` thì actor khai báo trước được ưu tiên.
- Giữa hai hệ khác nhau, hệ được đánh dấu `yields` luôn là bên nhường. Hiện tại mọi hệ xe đều nhường người đi bộ.
- Nếu đối phương đang `evade`, `hold` hoặc `merge`, actor chỉ chờ, không leo thang, để hai bên không cùng lùi.
- Bộ đếm `blocked` cộng cả thời gian `wait` của mỗi lần chờ. Nhờ đó bên ưu tiên cũng có lúc nhường, tránh bế tắc vô hạn.

### Chọn đường né

- `evadeOptions` là danh sách `[retreat, lane]` theo thứ tự ưu tiên. Lựa chọn đầu tiên nên là lùi/né khoảng 5 m; các lựa chọn gần hơn chỉ là phương án dự phòng.
- `evasionTrack` lấy mẫu đường né với bước ≤ 0,4 m. Mỗi mẫu phải trống, đứng được (`canStand`), không đi qua cổng đang đóng và không có bước nhảy ngang lớn. Bước thật đầu tiên rất nhỏ nên được kiểm tra riêng, vì quy tắc “chỉ được tách ra” có thể chặn nó.
- Ở chế độ chặt (`blocked ≤ 2·wait`), không nhận điểm né nằm trong `sweep` mét sắp tới trên tuyến của đối phương, vì đối phương sẽ đi qua đúng chỗ đó. Sau bế tắc lâu thì chấp nhận mọi điểm né trống.
- Nếu bị chặn ngay khi vừa né (đi được < 0,5 m), actor tìm lại đường né một lần. Nếu vẫn không được, actor chuyển sang `wait` thay vì giữ `hold`; nếu giữ `hold`, bên kia sẽ chờ mãi một khoảng trống không bao giờ mở ra.

### Vượt

- Actor bám sau một actor cùng chiều chậm hơn `0,8·speed` sẽ tích lũy `follow`. Khi `follow ≥ wait`, `tryPass` quét làn vượt trên đoạn `quãng phanh + margin + overtakeLook + 2·reach`; cả đoạn phải trống và đứng được.
- Actor quay về làn 0 khi `scan` trên làn 0, qua đoạn phía trước tương đương, không gặp vật cản. Việc đổi làn được giới hạn bởi `laneSpeed`.

### Liên kết nhiều hệ

- `linkAvoidance(bênNhường, bênƯuTiên, clearance)` gọi `meet` ở cả hai phía. Mỗi hệ giữ `neighbors` gồm danh sách actor, khoảng hở chung và cờ `yields`.
- `blocker` kiểm tra actor trong hệ, vật cản cố định, rồi actor của các hệ láng giềng. Cả hai phía cùng kiểm tra khoảng hở, nên bất biến số 1 vẫn đúng qua ranh giới hệ.
- Actor láng giềng đứng yên trong lúc hệ hiện tại chạy. Vì vậy mỗi `step` chỉ dựng **một lưới không gian ô 8 m** cho chúng, và mỗi truy vấn chỉ xét các ô trong phạm vi `reach + clearance·√2`. Nếu duyệt toàn bộ actor thay vì dùng lưới, hệ xe đường bộ chậm khoảng 3 lần.
- Thêm một hệ xe mới thì phải đưa `avoidance` của hệ đó vào `createPeople(scene, map, { traffic: [...] })` trong [main.js](./src/main.js). Khoảng hở người–xe là `pedestrianVehicleClearance`.

### Cạm bẫy đã kiểm chứng

- **Kiểm tra sơ bộ bằng bán kính phải cộng `clearance·√2`.** Khoảng hở SAT tính theo từng trục, nên ở góc hình chữ nhật nó phình tới √2 lần. Bỏ phần này thì xe lớn có thể đâm nhau ở góc.
- **Tuyến polyline cộng làn lệch.** Tiếp tuyến lấy ở đúng một điểm sẽ nhảy tại đỉnh polyline, khiến pose lệch làn bị bước nhảy lớn. Lấy tiếp tuyến theo dây cung ±2 m quanh điểm.
- **Đoạn một làn dùng chung cho cả vào và ra** (ví dụ bãi phía tây) gây đối đầu không có chỗ né. Phải khai báo `singleLane` thay vì trông vào việc né.
- **Người đứng yên trên tuyến** là vật cản vĩnh viễn. Người đi bộ sẽ chờ liên tục, nên layout phải đặt người đứng ngoài tuyến đi.
- **`dt > 1` của người đi bộ** (từ test hoặc khi tab quay lại) nhảy thẳng theo kịch bản thời gian và bỏ qua avoidance. Nếu mô phỏng bước lớn như thế, actor sẽ xuyên qua nhau rồi phải tách ra dần.
- Thời gian dừng lâu nhất do avoidance gây ra nên chỉ là bội số nhỏ của 3 s. Giá trị lớn hơn nhiều thường cho thấy vòng nhường lặp, ví dụ một bên `hold` trong khi bên kia `wait`.

### Kiểm chứng khi sửa chuyển động

1. Unit test hành vi ở [test/avoidance.test.js](./test/avoidance.test.js): chờ 3 s khi cùng chiều, lùi 5 m rồi giữ 3 s khi ngược chiều, xe nhường người qua liên kết hệ.
2. Mô phỏng dài ở [test/people.test.js](./test/people.test.js) và [test/map.test.js](./test/map.test.js): chạy đúng thứ tự cập nhật của `main.js` với `dt = 1/25`. Kiểm tra:
   - không chồng lấn, kể cả giữa người và xe;
   - không lệch làn ra khỏi mặt lát;
   - có ít nhất một lần chạm trán thật;
   - không actor nào dừng quá ngưỡng.
3. Khi đổi tham số, chạy thêm thủ công một lượt mô phỏng 10 phút ở cả `dt = 1/25` và `dt = 0,1`. Quan sát trong trình duyệt ở các giao cắt: lối nhà Nhâm và nhà thờ họ cắt đường, cổng bãi Làng Sen.
