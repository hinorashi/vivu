# Vi Vu · Làng Sen

Bản tham quan Three.js của Làng Sen (xã Kim Liên, Nghệ An). Ghim [Làng Sen Quê Bác](https://maps.app.goo.gl/6HNV7NbQZ4jLYAFt6) xác định gốc tọa độ **18.6747468° B, 105.5554976° Đ**. Bản dựng kết hợp ảnh vệ tinh, bản đồ chiều cao tán cây và mặt bằng OSM trên khoảng **1,89 × 1,78 km**, gồm cả nút rẽ từ Quốc lộ 46; không dùng ảnh nền hoặc mô hình của Google.

## Mục lục

- [Chạy](#chạy)
  - [Phím tắt tham quan](#phím-tắt-tham-quan)
  - [Live Editor](#live-editor)
- [Trò chuyện chung](#trò-chuyện-chung)
- [Hỏi tư liệu Quê Bác](#hỏi-tư-liệu-quê-bác)
- [Thống kê lượt truy cập](#thống-kê-lượt-truy-cập)
  - [Cách hoạt động](#cách-hoạt-động)
  - [Ý nghĩa các chỉ số](#ý-nghĩa-các-chỉ-số)
  - [Hạn chế quan trọng](#hạn-chế-quan-trọng)
- [Góp ý trực tiếp trong cảnh 3D](#góp-ý-trực-tiếp-trong-cảnh-3d)
  - [Đăng nhập và dữ liệu trực tuyến](#đăng-nhập-và-dữ-liệu-trực-tuyến)
  - [Kiểm duyệt](#kiểm-duyệt)
- [Tham quan](#tham-quan)
  - [Phục dựng từ ảnh thực địa](#phục-dựng-từ-ảnh-thực-địa)
    - [Mặt đường và mạng đi bộ](#mặt-đường-và-mạng-đi-bộ)
    - [Công trình và cảnh quan](#công-trình-và-cảnh-quan)
  - [Tra cứu nguồn tham khảo](#tra-cứu-nguồn-tham-khảo)
- [Nguồn và độ chính xác](#nguồn-và-độ-chính-xác)
  - [Tour 360° tham khảo](#tour-360-tham-khảo)
  - [Ảnh vệ tinh và cây](#ảnh-vệ-tinh-và-cây)

## Chạy

Cần Node.js 22.12+ và trình duyệt hỗ trợ WebGL 2.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in trên terminal. `npm test` chạy kiểm thử; `npm run build` tạo bản phục vụ tĩnh; `npm run preview` xem bản đã build. Khi chỉ tham quan, ứng dụng không cần API key hay truy vấn dữ liệu bản đồ bên ngoài.

Nếu một port đang bị process khác chiếm, truyền số port cần giải phóng:

```sh
npm run port:kill -- 5173
```

Script chỉ dừng process đang listen chính xác port đó.

Nhà phát triển cần đọc quy ước build, cấu trúc trang, tài nguyên 3D và kiểm chứng trong [KNOWLEDGE.md](./KNOWLEDGE.md). Thiết lập Supabase, OAuth, CI và môi trường nằm riêng trong [SETUP.md](./SETUP.md).

### Phím tắt tham quan

- **Q / E**: địa điểm trước / sau khi ở Toàn cảnh hoặc Đi bộ; đến cuối danh sách sẽ quay vòng.
- Trong chế độ **Bay**, **Q / E** vẫn là hạ thấp / bay lên.
- **R**: nhảy ngẫu nhiên đến một địa điểm khác, giữ nguyên chế độ tham quan.
- **Esc hoặc chuột phải**: khi đang khóa/rê chuột để nhìn quanh, thoát chế độ nhìn này trước; bấm lần nữa sẽ về Toàn cảnh.
- **Chế độ Tự vi vu:** tên gọi cho thao tác click/chạm điểm đến rồi tự di chuyển và tùy ý nhìn quanh.
- **Sơ đồ vị trí:** bấm khung ở góc dưới bên phải để phóng to toàn khu di tích. Vị trí khách đang Vi Vu được cập nhật kể cả khi bạn xem Toàn cảnh; click/chạm trái một điểm trống để Đi bộ hoặc tiếp tục Tự vi vu tới đó. Đóng sơ đồ bằng **Esc**, nút **Đóng** hoặc bấm ra ngoài khung.
- Giữ phím đổi điểm không gây nhảy liên tục. Phím tắt không chạy khi nhập liệu, chọn trong danh sách, dùng tổ hợp Alt/Ctrl/Meta hoặc mở Lời mở đầu.

### Live Editor

Công cụ chỉnh cảnh ngay trên bản đồ 3D, **chỉ chạy trên máy bạn**:

```sh
npm run editor
```

Lệnh mở `http://127.0.0.1:5173/editor.html`. Server chỉ nghe ở loopback; bản `npm run dev` thường và bản build không có trang này lẫn API ghi file.

Bạn có thể:

- **Ba chế độ trên thanh trên cùng**, mỗi chế độ có cột công cụ riêng bên trái:
  - **Vật thể** (**V**): cảnh 3D, cột trái là Catalog; chọn và chỉnh nhà, cây, đồ trang trí, xe, người.
  - **Cảnh quan** (**L**): bản đồ 2D, cột trái là bộ vẽ lớp nền (lối đi, vùng, bùng binh, cây cảnh quan) và nút **Lớp phủ Vi Vu**.
  - **Tuyến đường** (**M**): cột trái là danh sách xe/người có tuyến; nút **Xem 2D / Xem 3D** đổi góc nhìn.
  - Tìm kiếm hay bấm lỗi Kiểm tra sẽ tự chuyển sang đúng chế độ của vật đó.
- **Đặt vật thể từ Catalog**: nhà, cây, đồ trang trí, xe, người. Dời, xoay, co giãn bằng gizmo (**W / E / R**) hoặc nhập số; bật **Bắt lưới** (**G**) để bước 0,5 m / 15°.
- **Biết vật đã chạm đất chưa**: khi chọn vật, vòng tròn dưới chân và chip ở thanh trạng thái báo **Chạm đất** (xanh), **Lơ lửng** (cam) hoặc **Lún** (đỏ). Bật **Bám đất** (**B**) để đáy vật luôn chạm đất khi kéo; nút **Hạ xuống đất** sửa nhanh vật đang lơ lửng.
- **Thanh trạng thái hai phần**: bên trái là trạng thái chung của bản đồ (đồng bộ source, số thay đổi); bên phải là vật đang chọn hoặc ghim: tên, chip chạm đất và tọa độ `x · z` kèm GPS. Bấm tọa độ để mở vị trí trên Google Maps. Cạnh id trong **Thuộc tính** có nút chép nhanh.
- **Vẽ cảnh quan trên bản đồ 2D** (chế độ **Cảnh quan**): cảnh 3D được trải phẳng như Google Maps (nhà, mô hình thành bóng; cây thành chấm tròn; bật **Vệ tinh** nếu cần). Trên bản đồ 2D bạn sửa lớp nền ngay trên OSM:
  - **Lối đi** (**P**): chọn loại lối (lối đi bộ, đường làng…), bấm từng điểm, **Enter** hoặc bấm đúp để xong. Lối đi bộ, đường mòn, đường nội bộ… tự thành đường đi được trong chế độ Đi bộ.
  - **Vùng** (**A**): bãi cỏ/vườn, ao/hồ, sân lát, bãi xe, khuôn viên. Bấm từng góc rồi bấm lại điểm đầu hoặc **Enter** để khép vùng.
  - **Bùng binh** (**O**): bấm tâm rồi bấm bán kính; tạo một lối khép vòng kèm đảo cỏ ở giữa.
  - **Sửa footprint nhà**: bấm nhà để thấy polygon. Nhà chữ nhật có tay nắm cạnh, góc, núm dời/scale/xoay; kéo cạnh để rộng hẹp, không phải lần lượt nhấc từng góc. Nhà đa giác giữ các đỉnh để sửa chính xác. Chỉ sửa footprint khi nhà chưa bị dời/xoay/co giãn trong chế độ Vật thể; hai kiểu biến đổi không chồng lên nhau.
  - **Đối tượng bố trí sẵn cũng vào Cảnh quan được**: tìm hoặc bấm `model/lotus-lawn/*`, bãi cỏ bãi xe, hàng rào/lan can, `model/san-van-dong`, xe đang đỗ, cây cảnh cố định, cây đa sân tưởng niệm và `model/cay-da`. Kéo footprint là mô hình 3D tương ứng được dựng lại cùng kích thước/vị trí khi về 3D, không chỉ đổi riêng hình va chạm.
  - **Hình tròn và hình chữ nhật**: hình gần tròn hiện núm tâm và bán kính thay cho hàng chục đỉnh. Hình chữ nhật giữ góc vuông khi kéo cạnh/góc; đa giác bất thường vẫn kéo từng cạnh hoặc góc.
  - **Phím thao tác nhanh**: **Shift + kéo góc** giữ tỉ lệ hình chữ nhật; **Alt + kéo cạnh** thay đổi đối xứng quanh tâm; **Shift + kéo núm xoay** chụm từng 15°; giữ **Ctrl** để bỏ bắt lưới và kéo chính xác hơn. **Shift + bấm** vẫn chèn góc cho đa giác phức tạp.
  - **Cây cảnh quan** (**C**): chọn cỡ và dáng tán (tròn, rộng, thon cao) rồi bấm để trồng. Cây sinh sẵn từ OSM hoặc ảnh vệ tinh (không nằm trong danh sách vật thể) bấm vào là chọn được: **Nhổ cây** để bỏ, **Trồng lại**, **Dời cây này**, hoặc đổi loại/dáng tán ngay trong **Thuộc tính**; cây cũ sẽ được nhổ và thay bằng bản editable tại chỗ.
  - **Sửa ranh giới vùng gốc** (vườn, ao, sân…): chọn rồi kéo nút tròn/cạnh; nút **Khôi phục footprint gốc** để quay lại bản OSM.
  - **Lớp phủ Vi Vu**: tắt để xem dữ liệu OSM gốc (chưa có lối, vùng, cây, mô hình Vi Vu thêm) và so với bản đang vẽ; bật lại để tiếp tục sửa.
  - Mặt đất đổi ngay; ao 3D, footprint nhà và cây cảnh quan được dựng lại khi về 3D.
- **Phân biệt footprint thật và footprint nội bộ**: hình be/đậm dưới mô hình là vùng va chạm chứ không phải khối 3D thứ hai. Nếu nó có root mô hình cố định thì sửa được trong Cảnh quan; nếu chỉ là footprint cây OSM sinh hàng loạt, cột/chi tiết hở hay chặn giao thông nội bộ thì không cho kéo riêng để tránh việc model và collision lệch nhau. Chọn tán cây để quản lý cây, hoặc chuyển sang **Vật thể** để dùng gizmo của mô hình.
- **Sửa lối có sẵn**: chọn lối rồi kéo nút tròn, **Shift + bấm** để chèn điểm, **Delete** để xóa điểm, hoặc ẩn hẳn.
- **Ẩn, dời, xoay nhà/cây gốc** bằng gizmo như vật mới và thấy kết quả ngay. Khung vàng là vị trí mới, nét mờ là chỗ cũ. Nhà có lối vào trong nhà cũng dời được: cửa, sàn và lối dẫn vào đi theo nhà.
- **Tạo xe và người di chuyển**: đặt từ Catalog là có sẵn một tuyến ngắn; chọn kiểu đi rồi quay lại, vòng khép kín hoặc đi một lần; chỉnh tốc độ, thời gian nghỉ, lệch giờ. **Space** để xem thử. Chế độ **Tuyến đường** (**M**) liệt kê mọi xe/người có tuyến: chọn, vẽ lại, đảo chiều. Tuyến chỉ là đường chạy hoạt cảnh, không đổi chỗ khách đi được.
- **Tìm và bay tới**: bấm **/** hoặc **Ctrl + K**, gõ tên có dấu hay không dấu, id như `model/nha-thay-vuong-thuc-quy`, tọa độ mét `x, z` hoặc GPS `18.67, 105.55`. Mũi tên lên/xuống để xem lướt, **Enter** để chọn.
- **Kiểm tra** trước khi lưu: phát hiện điểm đến bị hỏng, tuyến xuyên nhà, lối đi không đi được, vật nằm ngoài bản đồ. Với lớp nền: vùng/footprint tự cắt hay ao đè lên nhà là lỗi; footprint nhà mới chồng nhà khác, không còn ôm lối vào, hoặc đè mặt nước là lỗi; nhà mở qua lối, lối cắt nước/nhà, đầu lối còn cụt hoặc vòng lối chưa nối là cảnh báo. Bấm vào lỗi để bay tới chỗ hỏng, có ghim xanh đánh dấu.
- **Kiểm tra chạm đất** quét mọi mô hình trong cảnh, kể cả vật/người/xe vừa thêm chưa lưu: vật **lún** dưới đất là lỗi (chặn lưu), trừ vật chìm trong vùng nước như giếng, hồ; vật **lơ lửng** chỉ cảnh báo với nhà cửa, cây cối, xe cộ, con người (đồ trang trí được phép treo cao). Cây OSM sinh hàng loạt được đo theo gốc thân từng cây, không tính tán. Người/xe đang đi được dung sai 0,1 m cho dáng bước.
- **Xem diff** rồi **Lưu vào source** (**Ctrl + S**). Hoàn tác/làm lại bằng **Ctrl + Z / Ctrl + Y**. Nút **Reset** bỏ toàn bộ thay đổi chưa lưu và quay về đúng bản trong `src/scene-edits.js`; lần reset cũng là một bước hoàn tác nên vẫn lấy lại được nếu bấm nhầm.

Di chuyển bản đồ:

| Thao tác | Kiểu bản đồ (mặc định) | Kiểu quỹ đạo |
| --- | --- | --- |
| Kéo chuột trái | Dời bản đồ | Xoay quanh tâm |
| Kéo chuột phải hoặc Shift/Ctrl + kéo trái | Xoay góc nhìn | Dời bản đồ |
| Lăn chuột | Zoom về phía con trỏ | Zoom về phía con trỏ |

Phím dùng chung: mũi tên dời (thêm **Shift** để xoay), **+ / −** zoom, **T** nhìn từ trên, **N** quay về hướng Bắc, **Home** xem toàn khu, **F** tới vật đang chọn, bấm đúp để bay tới điểm đó, **V / L / M** đổi chế độ Vật thể / Cảnh quan / Tuyến đường (**2 / 3** cũng chuyển sang Cảnh quan / Vật thể; trong Tuyến đường thì đổi bản đồ 2D / cảnh 3D). Trên bản đồ 2D: kéo để dời, lăn chuột để zoom. Các nút góc nhìn nằm ở mép trên khung cảnh; lựa chọn kiểu chuột được nhớ cho lần sau.

Mọi chỉnh sửa được ghi vào một tệp duy nhất `src/scene-edits.js`, không cần database. Tệp này đi cùng mã nguồn: commit lên là bản build mang theo. Trang chính đang mở ở chế độ dev sẽ tự tải lại sau khi lưu.

Giới hạn cần biết:

- Nhà vừa bỏ ẩn sẽ được dựng lại tự động sau chốc lát (nhà ẩn lúc dựng không có trong cảnh).
- Không ẩn được nhà đang là điểm đến trong tour; editor sẽ báo trước.
- Dời nhà có lối vào trong nhà xong nên bấm **Kiểm tra** để chắc lối dẫn còn nối với đường đi bộ.
- Địa hình hiện là mặt phẳng, chưa chỉnh được cao độ.

## Trò chuyện chung

Nút bong bóng nhỏ ở mép phải mở **Chuyện trò Làng Sen**, dùng được trên điện thoại và máy tính. Tài khoản đăng nhập tự tham gia khi vào trang, kể cả ở Toàn cảnh; đóng khung chỉ ẩn giao diện, không rời phòng. Khách chưa đăng nhập được xem tin trong cửa sổ gần đây và nhận báo hiệu khi có tin mới, nhưng cần đăng nhập để gửi tin.

Bạn mặc định có thể xem tối đa **30 phút trước lúc vào**, cộng tin mới trong lượt hiện tại. Khách vãng lai dùng cửa sổ lịch sử lùi liên tục theo cùng khoảng thời gian. Tên người gửi lấy từ hồ sơ, không hiện email và không dùng chế độ ẩn danh của phiên tham quan. Mỗi tin tối đa 1.000 ký tự. Trên PC và điện thoại, Enter gửi, Shift + Enter xuống dòng; khung đóng sẽ hiện số tin chưa đọc. Gõ `@` để hiện danh sách thành viên đang ở trong phòng cùng **@Sen**, dùng ↑/↓ và Enter hoặc bấm để chọn. Tên được mention sẽ nổi bật trong tin; người được nhắc nhận thông báo trong ứng dụng. Người gửi được xóa tin của mình, quản trị viên được xóa mọi tin nhắn.

Khách chưa đăng nhập vẫn xem được phần tin nhắn công khai nhưng cần đăng nhập để gửi tin. Thời hạn lịch sử và cách vận hành được quản trị trong [SETUP.md](./SETUP.md#trò-chuyện-chung).

## Hỏi tư liệu Quê Bác

**Hỏi @Sen trong chat:** gõ `@Sen` kèm câu hỏi, ví dụ “@Sen giếng Cốc ở đâu?”. Sen chỉ trả lời từ kho tư liệu đã duyệt, trích lại câu hỏi và kèm link nguồn. Câu trả lời hiện công khai trong chat, nên người vào sau vẫn đọc được trong khoảng lịch sử, không cần hỏi lại. Câu nào ngoài tư liệu, Sen sẽ nói thật là chưa biết. Cần đăng nhập để hỏi; mỗi người được hỏi vài câu mỗi giờ.

**Gặp hướng dẫn viên:** khi xem hoặc đi gần khu nhà trưng bày và sân chính, bấm nút **Hỏi hướng dẫn viên** nổi trên nhóm khách đang nghe thuyết minh. Mục **Nghe kể** kể từng chuyện ngắn kèm nguồn; mục **Giải đố** có vòng 5 câu trắc nghiệm, chọn xong là biết đúng sai và lời giải. Hướng dẫn viên là nhân vật minh họa, không cần đăng nhập nhưng cần mạng để tải chuyện và chấm đáp án.

Tư liệu được tóm tắt từ [Bảo tàng Hồ Chí Minh](https://baotanghochiminh.vn/khu-di-tich-kim-lien-xa-kim-lien-huyen-nam-dan-tinh-nghe-an.htm), [Cổng Thông tin điện tử Chính phủ](https://chinhphu.vn/chu-tich-ho-chi-minh-68380), [Cổng thông tin du lịch Nghệ An](https://visitnghean.gov.vn/tin-tuc/khu-di-tich-quoc-gia-kim-lien) và [Báo Nghệ An](https://baonghean.vn/gioi-thieu-ve-khu-di-tich-kim-lien-10273883.html). AI chỉ giúp soạn nháp và diễn đạt; mỗi bài phải được người duyệt đối chiếu nguồn trên trang quản trị trước khi hiện công khai. Khi các nguồn ghi khác nhau, tư liệu nêu cả hai. Giờ mở cửa và lịch lễ hội có thể thay đổi, nên kiểm tra lại trước khi đi. Câu hỏi gửi `@Sen` được chuyển tới OpenAI để diễn đạt câu trả lời; đừng gửi thông tin cá nhân.

## Thống kê lượt truy cập

### Cách hoạt động

Khi cảnh 3D đầu tiên xuất hiện, Vi Vu nhớ ngẫu nhiên một dấu hiệu cho trình duyệt và một dấu hiệu riêng cho tab đang mở. Tải lại trong cùng tab không làm tăng lượt truy cập; mở tab mới thường được tính là một lượt mới nhưng vẫn thuộc cùng trình duyệt.

Một lượt mới làm tăng chỉ số hôm nay và tổng lượt truy cập. Một trình duyệt chưa từng ghi nhận sẽ làm tăng **Lượng người dùng**. Việc mở trang và xem **Toàn cảnh** đã được tính; không cần bắt đầu phiên **Đi bộ** hoặc **Bay**.

Chi tiết triển khai, bảng dữ liệu và luồng xử lý được lưu trong [KNOWLEDGE.md](./KNOWLEDGE.md#thống-kê-truy-cập-trang).

### Ý nghĩa các chỉ số

| Chỉ số | Ý nghĩa |
|---|---|
| **Vi vu hôm nay / Truy cập hôm nay** | Số lượt mở trang được ghi lần đầu trong ngày theo giờ Việt Nam |
| **Truy cập / Tổng lượt truy cập** | Tổng số lượt mở trang khác nhau từ trước đến nay |
| **Lượt khách / Lượng người dùng** | Số trình duyệt khác nhau từ trước đến nay, là chỉ số ước tính |

### Hạn chế quan trọng

- **Lượng người dùng** không phải số tài khoản, số người thật hay số người đang online.
- Nhiều tab cùng trình duyệt vẫn là một người dùng nhưng có thể tạo nhiều lượt truy cập.
- Cùng một người dùng nhiều thiết bị, browser, profile hoặc chế độ ẩn danh có thể được tính nhiều lần.
- Nhiều người cùng dùng một profile trình duyệt có thể chỉ được tính thành một người dùng.
- Xóa dữ liệu trình duyệt hoặc đổi profile có thể tạo một ID người dùng mới.
- Đăng nhập không gộp ID trình duyệt cũ với tài khoản.
- **Lượng người dùng** là số trọn đời. Chuỗi 30 ngày trong dashboard chỉ thể hiện lượt truy cập, không phải người dùng duy nhất.
- Thống kê không lưu IP, tên, email, vị trí hay đường đi tham quan.

## Góp ý trực tiếp trong cảnh 3D

Trên điện thoại và máy tính, danh sách địa điểm luôn hiện trên bản đồ. **Chi tiết** mặc định mở trên màn hình rộng và thu gọn trên điện thoại; bạn vẫn có thể đóng/mở bảng. Bảng chứa mô tả, Google Maps/360° và **Nguồn đối chiếu**. **Tùy chọn** gom lớp nền, tuyến từ QL46, tự xoay camera, nhạc nền và chuyển động cảnh vật. Camera Toàn cảnh bắt đầu tự xoay sau một lúc không thao tác; chỉ cần chạm, kéo hoặc điều khiển bản đồ để tạm dừng. Nhạc nền nhớ lựa chọn bật/tắt của trình duyệt và có nút chuyển bài, phát/tạm dừng.

Góp ý là một lớp tương tác ngay trên bản đồ. Khách chưa đăng nhập có thể đọc nội dung đã duyệt; bạn đăng nhập để gửi góp ý hoặc trả lời thảo luận.

1. Chọn **Góp ý** để đọc trao đổi chung hoặc bấm **Góp ý địa điểm này** để phản hồi về điểm đang xem.
2. Dùng **Ghim góp ý trên bản đồ** khi muốn chọn trực tiếp một tọa độ. Kéo để xoay vẫn được; một cú chạm chọn mới tạo ghim.
3. Chọn loại góp ý, nhập nội dung rồi quyết định công khai hay riêng tư. Bạn có thể chọn ẩn danh và dùng bí danh trong hồ sơ.
4. Nội dung mới có thể chờ kiểm duyệt. Bạn vẫn thấy bài của mình; người khác chỉ thấy sau khi bài được duyệt.
5. Khi bài đã được xử lý, trạng thái và màu hiển thị sẽ được cập nhật trên bản đồ.

Góp ý công khai đang chờ duyệt, riêng tư hoặc đã bị ẩn không xuất hiện với người khác. Nội dung xóa chỉ biến khỏi giao diện công khai; quản trị viên vẫn có thể tra cứu theo quy định kiểm duyệt. Chi tiết trạng thái nằm trong [KNOWLEDGE.md](./KNOWLEDGE.md#mô-hình-dữ-liệu-và-ý-nghĩa-trạng-thái).

### Đăng nhập và dữ liệu trực tuyến

Khách chưa đăng nhập vẫn tham quan và đọc các nội dung công khai. Khi muốn gửi góp ý, trò chuyện, nhận lịch sử hành trình hoặc dùng chức năng thành viên, bạn đăng nhập bằng nhà cung cấp đang bật. Tên hiển thị lấy từ hồ sơ Vi Vu và có thể chỉnh trong ứng dụng. Thành viên cũng có thể xem ảnh từng mẫu rồi chọn riêng nhân vật cho **Đi bộ** và máy bay cho **Bay**, hoặc để Vi Vu bất ngờ lựa chọn ở mỗi chuyến. Catalog gồm cả các nhân vật Poly Pizza đang có trong cảnh và chúng tham gia cùng danh sách lựa chọn ngẫu nhiên.

Góp ý gửi đi có thể ở trạng thái riêng tư, công khai hoặc chờ kiểm duyệt. Nội dung chưa duyệt và nội dung riêng tư không xuất hiện công khai. Khi xóa tài khoản, quy trình xóa dữ liệu được mô tả tại [data-deletion.html](./data-deletion.html).

Cách cấu hình Supabase, OAuth, secret, CI và môi trường nằm trong [SETUP.md](./SETUP.md). Cơ chế quyền truy cập, trạng thái và kiểm chứng kỹ thuật nằm trong [KNOWLEDGE.md](./KNOWLEDGE.md#góp-ý-cộng-đồng-trên-bản-đồ-3d).

### Kiểm duyệt

[Trang quản trị](./admin.html) cho phép theo dõi góp ý, bình luận và số liệu tổng hợp. Quản trị viên có thể duyệt, ẩn, đánh dấu đã xử lý hoặc xóa nội dung, đồng thời lọc nội dung chờ duyệt, đang ẩn hoặc ẩn danh.

Người dùng và quản trị viên nên phân biệt rõ **Chờ duyệt**, **Đã duyệt**, **Đã xử lý** và **Đang ẩn**. Cơ chế server, luật tự duyệt và checklist vận hành nằm trong [KNOWLEDGE.md](./KNOWLEDGE.md#admin-moderation).

## Tham quan

- **Toàn cảnh:** dùng WASD hoặc phím mũi tên để di chuyển theo hướng nhìn (giữ Shift để đi nhanh), kéo để xoay, cuộn hoặc chụm hai ngón để thu phóng. Các phím cũng hoạt động khi xem toàn tuyến. Chọn nhãn trên bản đồ để ngắm một địa điểm, rồi bấm **Đi bộ** hoặc **Bay** để xuất phát tại đó. Bấm **Toàn cảnh** để lấy lại khung hình chung.
- **Đi bộ / Tự vi vu:** click/chạm một điểm trên mặt đất để tự đi tới đó theo đoạn thẳng; nếu vật cản chắn đường, chức năng dừng để chọn đích gần hơn. Đích trong vòng 30 m dùng neo mặt đất giản dị; ngoài 30 m dùng neo nổi để vẫn nhìn thấy từ xa. Trên PC, click cũng khóa chuột và rê chuột để nhìn quanh bằng chấm ngọc trắng trong vòng kính xanh; Esc hoặc chuột phải thả chuột. Khi trình duyệt không cho khóa, vẫn có thể rê chuột trong bản đồ rồi dùng Esc hoặc chuột phải để thoát. WASD hoặc phím mũi tên tiếp tục điều khiển thủ công; nút **Chạy nhanh** hoặc Shift tăng gấp đôi tốc độ. Tầm mắt cao 1,65 m; nhân vật và xe được nhường nhau, người không xuyên nhà, cây, người khác, xe, ao hoặc ra ngoài vùng bản đồ.
- **Bay:** click/chạm để tự bay ngang tới điểm chọn; luôn dùng neo nổi vì cần nhận diện rõ điểm đích từ trên cao. E để lên, Q để xuống. Nút **Bay nhanh** và Shift tăng gấp đôi tốc độ. Máy bay va chạm theo thể tích thực tế: bay dưới mái nhà, xuyên tán cây gần sát thân hoặc chạm nhân vật khác sẽ bị chặn; bay đủ cao vẫn vượt qua cảnh vật. Có thể đổi qua lại giữa bay và đi bộ; nếu hạ xuống ao hoặc nhà, ứng dụng tìm đất trống lân cận.
- **Nhìn quanh khi Đi bộ / Bay:** kéo hoặc rê chuột chỉ xoay camera, không xoay nhân vật/máy bay khi đứng yên. Góc nhìn thứ ba cho phép ngắm mẫu từ nhiều phía. Khi di chuyển bằng phím, hướng nhân vật theo hướng nhìn; Tự vi vu giữ hướng về đích dù bạn nhìn quanh. Bay lên/xuống tại chỗ giữ nguyên hướng máy bay.
- **Thu phóng góc nhìn thứ ba:** cuộn xuống để nhìn xa hơn, cuộn lên để lại gần. Khoảng gần nhất giữ nguyên như trước (5,4 m khi Đi bộ, 8 m khi Bay); khoảng xa nhất gấp bốn lần. Cuộn chuột không tự chuyển góc nhìn: muốn nhìn qua mắt nhân vật, bấm **Góc nhìn thứ nhất**. Khi quay lại góc nhìn thứ ba, mức zoom vừa chọn vẫn được giữ trong lần xem hiện tại.
- Trên màn hình cảm ứng, chạm để tới điểm, vuốt để nhìn và dùng cụm phím điều hướng, kể cả nút tăng/giảm độ cao khi bay. Sơ đồ nhỏ luôn hướng bắc; mũi tên chỉ hướng nhìn. Ở chế độ toàn cảnh, nó đánh dấu tâm quan sát.
- **Nền → Vệ tinh / Sơ đồ:** thay lớp nền mà không làm đổi vị trí người xem. Lớp vệ tinh mặc định giữ các nét đường, sân và ao OSM để vẫn đọc được ở tầm mắt.
- **Điểm đến:** ngoài các điểm di tích, cảnh quan và góc ảnh, có thể đến ngay **Cổng tam quan**, **Sân chính · bồn hoa, cột cờ**, **Nhà bái đường**, **Nhà trưng bày số 1/2**, **Nhà tưởng niệm · phỏng dựng**, **Giếng Cốc · phỏng dựng**, **Dãy hàng lưu niệm · minh họa**, các nhà trong cụm Làng Sen (xem mục *Tour 360° tham khảo*), **Cây đa · sân vận động**, **Đền làng Sen**, **Hồ phun nước**, **Nút rẽ Quốc lộ 46**, **Bãi xe Làng Sen** hoặc **Bãi gửi xe phía tây**. Chọn nhãn hoặc chọn từ danh sách, kể cả khi điểm nằm ngoài khung nhìn. Chọn góc ảnh từ danh sách sẽ đưa người xem tới ghim ở chế độ đi bộ; điểm phỏng dựng nhà tưởng niệm dùng dấu nhà OSM và vị trí đứng gần góc ảnh.
- **Tuyến từ QL46:** xem toàn bộ đường màu cam (~1,99 km, tính cả đoạn đầu trên quốc lộ) từ [QL.46](https://www.openstreetmap.org/way/52674269), rẽ tại [nút giao](https://www.openstreetmap.org/node/2495059885), qua [đường vào](https://www.openstreetmap.org/way/426084616) và vòng xuyến tới bãi xe. Bấm lại để về làng. Nhãn “Đường vào khu di tích” mô tả chức năng, không phải tên hành chính. Bản đồ không xác định ranh giới khu di tích.
- **Chuyển động cảnh vật:** mặc định **bật chuyển động**. Bấm **Cảnh vật tĩnh** để đóng băng đồng thời người, xe, cờ, mặt nước và vòi phun; bấm **Bật chuyển động** để tiếp tục từ trạng thái đang dừng, không nhảy theo thời gian đã tạm dừng. Có thể chọn cảnh tĩnh khi cần giảm chuyển động. Khi ẩn tab hoặc mở hộp thuyết minh, hoạt cảnh cũng tạm dừng.
- **Xe tham quan:** ô tô, xe máy và xe đạp đi trên các tuyến minh họa quanh làng và bãi xe. Một `CAR Model` CC-BY chạy quanh tuyến đường vòng khu di tích; các xe giữ khoảng cách, chờ hoặc nhường người đi bộ khi cần. Số lượng, chủng loại và bố trí chỉ là mô phỏng, không phải kiểm kê hiện trạng.
- **Bãi xe Làng Sen:** có khu đỗ và vòng chạy minh họa theo mặt bằng tham chiếu. Hàng cây, ô đỗ, vị trí chờ và mật độ xe được đơn giản hóa để cảnh luôn thông thoáng.
- **Người tham quan:** nhân vật minh họa đi bộ, đứng nghe giới thiệu, nghỉ ngơi, chụp ảnh và ra vào một số nhà mở. Phần lớn được dựng thủ công; bốn nhân vật GLB CC0/CC-BY có hoạt cảnh đứng yên, đi bộ, chạy và chạy theo bốn hướng. Avatar Vi Vu cũng chuyển sang animation chạy khi tăng tốc, còn nhân vật gặp vật cản sẽ chuyển sang đứng nghỉ. Tuyến đi, số lượng, trang phục và hoạt cảnh là phục dựng trải nghiệm, không đại diện cá nhân, nhân sự hay mật độ khách thực tế.
- **Mở Google Maps / Mở ảnh gốc:** mở liên kết tham chiếu của địa điểm đang xem. Vi Vu chỉ mở liên kết khi bạn bấm; ảnh hoặc bản đồ của bên cung cấp không được nhúng trực tiếp vào cảnh.
- **Nguồn vị trí:** [Đình làng Sen](https://dulichnamdan.nghean.gov.vn/vi/dinhlangsen) và [Nhà thờ họ Nguyễn Sinh](https://dulichnamdan.nghean.gov.vn/vi/nhathonguyensinh) dùng tọa độ công bố trên Cổng du lịch Nam Đàn. Đây là ghim tham quan, không phải ranh giới kiến trúc đã đo. Nhà văn hóa Kim Liên đánh dấu [khuôn viên theo OSM](https://www.openstreetmap.org/way/446762236); vị trí, kích thước và hình dáng nhà trong khuôn viên là ước tính, chưa xác minh từ ảnh thực địa. Nhà cụ Nguyễn Sinh Sắc ([cổng du lịch](https://dulichnamdan.nghean.gov.vn/vi/nhacunguyensinhsac)) được đặt theo tọa độ ảnh 360° bên trong nhà của VR360, vì OSM chưa có dấu nhà; sai số có thể vài chục mét.

### Phục dựng từ ảnh thực địa

#### Mặt đường và mạng đi bộ

Trong phạm vi mô hình cụm **Làng Sen** (không phải toàn bộ các cụm di tích Kim Liên ngoài bản đồ), đường OSM, sân chính, bãi xe và các nhánh tiếp cận được dựng bằng mặt lát có chi tiết ở tầm mắt:

- Đá/gạch **ngà sáng**, mạch nhỏ và xếp so le cho sân, cổng, lối đi bộ và vỉa hè; bê tông chia ô cho đường nội bộ, lối ven hồ và sân nhà văn hóa. Đường xe chạy chính giữ màu nhựa, không lát gạch toàn bộ lòng đường.
- Lối ven hai hồ sen rộng minh họa 2,2 m, các khoảng lát trước sáu ghế đá và nhánh nối ra đường chung; cỏ được chừa khỏi phần lát. Vỉa hè 1,5 m trên một số đường bao, đường phía bắc và gần vòng xuyến là **phỏng dựng**, không suy diễn mọi tuyến đường đều có vỉa hè.
- Rà soát kết nối từ bãi xe tới **36 điểm đến**, gồm cổng–sân–các nhà tưởng niệm/trưng bày, hội trường, các điểm dịch vụ và vệ sinh, hồ phun nước, hồ sen–giếng Cốc, các nếp nhà, đình, nhà thờ, cây đa–sân vận động, đền và nhà văn hóa. Hai ghim góc ảnh và nút QL46 không phải đích bắt buộc của mạng nội bộ. Nhánh tới nhà cụ Nhậm và cụm dịch vụ phía tây đi vòng mặt bằng nhà, không xuyên nhà; điểm đứng hội trường tránh bồn cây. Các nhánh dịch vụ là phỏng dựng, không xác nhận lối đi thực địa.
- Mặt lát đi vòng nhà, nước, bồn cây, tường, tiện ích và thân cây; không phủ lên các đảo hoặc khoảng trống có trong bản đồ. Các cây hoặc bụi minh họa không che lối đã dành cho người tham quan.

Vị trí đường/sân gốc theo OSM, tham khảo bề mặt bê tông ở [hồ sen](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node57) và đá lát sáng ở [cổng tam quan](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node54), [sân chính](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node60). **Bề rộng, nhánh nối thiếu trong OSM, vỉa hè, khoảng nghỉ và vật liệu chưa xác minh là ước tính/minh họa**, không phải khảo sát hoặc hướng dẫn tham quan thực địa. Không sử dụng ảnh tour làm texture.

Hệ thống ưu tiên đường đã dựng và kiểm tra khả năng đi qua, nhưng không phải chỉ dẫn đường thực địa. Nhân vật và xe đi theo tuyến minh họa; mạng lối không có khả năng tự tìm đường mới. Chi tiết geometry, collision và kiểm thử nằm trong [KNOWLEDGE.md](./KNOWLEDGE.md#lối-đi-cụm-ba-nếp-nhà-hồ-sen-và-giếng-cốc).

#### Công trình và cảnh quan

Nhà năm gian, mái tranh, phên tre và nhà ngang tham khảo [ảnh Báo Nghệ An](https://baonghean.vn/binh-yen-nhung-nep-nha-tranh-noi-que-bac-10198832.html). Nhà tưởng niệm tham khảo mái ngói hai tầng, cột gỗ, bậc đá và chậu cây trong [ảnh Toplist Nghệ An](https://toplistnghean.vn/du-lich/nha-tuong-niem-chu-tich-ho-chi-minh) và [Bảo tàng Hồ Chí Minh](https://baotanghochiminh.vn/le-ky-niem-60-nam-bac-ho-ve-tham-que-lan-thu-hai-va-khanh-thanh-nha-tuong-niem-chu-tich-ho-chi-minh.htm). Đình và nhà thờ tham khảo ảnh ở [Đình làng Sen](https://dulichnamdan.nghean.gov.vn/vi/dinhlangsen), [Nhà thờ họ Nguyễn Sinh](https://dulichnamdan.nghean.gov.vn/vi/nhathonguyensinh) và [Kim Lien Monuments Park, Liftold / CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:Kim_Lien_Monuments_Park.JPG). Ảnh chỉ được xem để tham khảo, không nhúng vào ứng dụng.

Cụm khu tưởng niệm được nhận diện lại bằng tọa độ các ảnh 360° mặt đất của [VR360](https://vr360.com.vn/projects/ditich-langkimlien-vr360/) (xem mục *Tour 360° tham khảo*): [way 241936043](https://www.openstreetmap.org/way/241936043) — OSM ghi là nhà cụ Phó bảng — thực ra chứa ảnh **Nhà bái đường**; [way 428165580](https://www.openstreetmap.org/way/428165580) chứa ảnh bên trong **Nhà tưởng niệm**; [way 428165586](https://www.openstreetmap.org/way/428165586) và [way 428165582](https://www.openstreetmap.org/way/428165582) là **Nhà trưng bày số 1, 2**. Cổng tam quan, bồn hoa “LÀNG SEN QUÊ BÁC”, cột cờ và hàng cây cảnh được đặt trên trục sân suy ra từ các mặt bằng và ảnh này; kiến trúc phỏng dựng theo ảnh flycam và ảnh mặt đất của tour. Hướng hiên, tỉ lệ, bố trí, chi tiết khuất và nhà văn hóa đều có phần suy đoán; không dùng bản đồ này để khảo sát di tích.

Đợt bổ sung cảnh quan:

- **Giếng Cốc:** tham khảo [ảnh và mô tả Báo Nghệ An, 12/06/2024](https://baonghean.vn/gieng-coc-noi-gan-bo-nhung-ky-niem-thoi-nien-thieu-cua-bac-10273945.html): lòng chảo rộng hơn 8 m, bờ đá và lối bậc xuống nước. Mô hình có lòng giếng thấp hơn mặt đất, mặt nước và bậc đá; vị trí đặt theo ảnh 360° VR360 node4–5 (cạnh ao, gần nhà cụ Sắc), **độ sâu hiển thị và mực nước chưa xác minh**. Vùng miệng được khoét khỏi nền và chặn đi bộ để không có mặt đất xuyên giếng.
- **Nếp nhà và cây:** thêm một nhà tranh ba gian minh họa trên dấu nhà OSM chưa tên, cau lá xẻ và bụi tre có đốt, dựa trên không khí sân vườn trong [ảnh các nếp nhà Làng Sen](https://baonghean.vn/binh-yen-nhung-nep-nha-tranh-noi-que-bac-10198832.html). Bài có cả ảnh Hoàng Trù; không chuyển tọa độ hoặc nhận dạng nhà ở Hoàng Trù thành nhà ở Làng Sen. Vị trí các cây bổ sung là trang trí, không phải kiểm kê thực địa; vẫn giữ cây OSM và tránh thêm đỉnh tán suy luận trùng cây trang trí.
- **Hàng lưu niệm:** tái sử dụng một mẫu gian hàng cho năm dấu nhà cạnh bãi xe phía tây, thêm quầy, mái che, nón, chậu, sách và biển tên chung. [Visit Nghệ An](https://visitnghean.gov.vn/tin-tuc/dau-an-lang-sen-qua-luu-niem-goi-nho-bac-ho-va-que-huong) cung cấp bối cảnh về quà lưu niệm, **không xác thực kiến trúc quầy hay công năng từng dấu nhà**. Đây không phải tên hoặc quảng cáo cho cửa hàng có thật.
- **Ao:** mặt nước và gợn nước theo các đường bờ OSM, tôn trọng đảo/lỗ trong đa giác. Hai ao `way/428166830` và `way/428166826` có cụm lá, thân và hoa sen minh họa. Không suy ra mùa hoa hay mật độ sen từ ảnh Sentinel‑2.
- **Hồ sen cạnh giếng Cốc:** điểm đến riêng theo GPS ảnh mặt đất [VR360 node57](https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node57), giữa hai hồ [OSM 428481681](https://www.openstreetmap.org/way/428481681) và [428481677](https://www.openstreetmap.org/way/428481677), không phải hồ phun nước hay ghim ảnh Google Maps cũ. Bổ sung hơn 3.000 lá nổi/lá cao, hơn 500 hoa nở/nụ/gương, lan can xanh kiểu tre giằng chéo quanh hồ phía bắc, sáu ghế đá, bốn thùng rác xanh nắp vàng, 16 cây cao thấp và chín thảm cỏ có cọng cỏ 3D, gồm dải cỏ men bờ. Bờ hồ, lan can, thùng rác và cây rợp bóng được đối chiếu qua nhiều hướng node57; mật độ sen, ghế, cây, thảm cỏ và vị trí từng tiện ích là **phỏng dựng/minh họa**, không suy ra mùa hoa hoặc số lượng cây thật. Chừa lối đi giữa hai hồ, không phủ cỏ lên mặt nước, nhà hoặc đường OSM.
- **Cụm lối đi ba nếp nhà, hồ sen và Giếng Cốc:** ba nhánh nối hồ, Giếng Cốc và các nếp nhà được đối chiếu bằng ảnh mặt đất. Góc trên cao cho thấy nhóm nhà xoay theo lối đi và ngõ thực địa hẹp, cong, rẽ qua khoảng cổng, hai bên có tre, cau, bụi rậm và hàng rào. Vị trí từng cây, chiều dài rào, độ rộng lối và biển giới thiệu vẫn là **ước tính/minh họa**, không xác nhận ranh giới thực địa.
- **Ẩn nhãn để đối chiếu hình:** mở **Tùy chọn → Ẩn toàn bộ nhãn** để tắt đồng thời nhãn địa điểm, nhãn tuyến và marker góp ý; cảnh 3D, biển vật lý và các control tham quan vẫn giữ nguyên.

Mô hình công trình chủ yếu được dựng bằng hình học Three.js; các tài nguyên chung sau được đóng gói cục bộ, không phải bản quét di tích:

- [Bamboo Fence Panel](https://poly.pizza/m/dVwByrifEmj), Jarlan Perez, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): dùng làm phên, đã đổi màu và tỷ lệ.
- [Large Pot](https://poly.pizza/m/svKwC59PIO), Isa Lousberg, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): dùng làm chậu cây, đã đổi tỷ lệ.
- [Adventurer](https://poly.pizza/m/5EGWBMpuXq), Quaternius, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): một khách minh họa trên tuyến vào cổng, giữ sáu clip locomotion đã xác minh là chuyển động tại chỗ.
- [SWAT](https://poly.pizza/m/Btfn3G5Xv4), Quaternius, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): mẫu nhân viên bảo vệ minh họa, giữ sáu clip locomotion đã xác minh là chuyển động tại chỗ.
- [Hooded Adventurer](https://poly.pizza/m/y9KWOVG21R), Quaternius, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): bản nguồn được giữ trong thư viện asset nhưng không hiển thị trong cảnh vì mẫu có kiếm.
- [Business Man](https://poly.pizza/m/JFrLIKqvCH), Quaternius, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): thay Hooded Adventurer trên tuyến vào cổng, giữ sáu clip locomotion tại chỗ và không mang vũ khí.
- [Witch](https://poly.pizza/m/QBEOV9ZUT8), Quaternius, **Creative Commons Attribution**: nhân vật minh họa trên sân chính, đã giữ sáu clip locomotion tại chỗ.
- [Car](https://poly.pizza/m/Cz6yDaUcM9), Quaternius, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): biến thể sedan đang đỗ tại bãi xe, đã tối ưu kích thước và nén Meshopt.
- [SUV](https://poly.pizza/m/xsMtZhBkxL), Quaternius, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): biến thể SUV đang đỗ tại bãi xe, đã nén Meshopt.
- [Sports Car](https://poly.pizza/m/Gzj704DXdr), Quaternius, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): biến thể xe thể thao đang đỗ và chạy trong bãi, đã nén Meshopt.
- [CAR Model](https://poly.pizza/m/5zUWP5UsLg-), Ignition Labs, **Creative Commons Attribution**: một bản chạy vòng đường bộ quanh khu di tích và một bản đỗ trong bãi; đã đổi tỷ lệ, chuyển texture sang WebP và nén Meshopt.
- [Taxi](https://poly.pizza/m/x43lOScTpN), Quaternius, [CC0](https://creativecommons.org/publicdomain/zero/1.0/): biến thể taxi đang đỗ và chạy trong bãi, đã nén Meshopt.
- Vật liệu Poly Haven, [CC0](https://polyhaven.com/license): [Thatch Roof Angled](https://polyhaven.com/a/thatch_roof_angled) của Dimitrios Savva và Rob Tuytel; [Bamboo Wall 03](https://polyhaven.com/a/bamboo_wall_03) và [Clay Roof Tiles](https://polyhaven.com/a/clay_roof_tiles) của Amal Kumar.

Một ảnh chia sẻ có ích để đối chiếu kiểu mái, cửa và vật liệu; nó không cung cấp chiều sâu, tỷ lệ tuyệt đối hay mặt sau bị khuất. Vi Vu chỉ liên kết tới ảnh Google Maps, không trích ảnh, Street View hay lưới 3D của Google để tái tạo công trình. Nếu tác giả cho phép sử dụng, lấy **ảnh gốc trực tiếp từ tác giả** theo phạm vi quyền đã thống nhất.

### Tra cứu nguồn tham khảo

Từ trang quản trị, mở **Graph nguồn** để tra tên điểm, nguồn, mức chắc chắn và các góc tour liên quan. Tại trang chi tiết của một địa điểm, bạn cũng có thể mở mục **Nguồn đối chiếu** để xem bằng chứng đã dùng cho điểm đó.

Graph không xác nhận hai địa điểm là cùng một nơi hay có đường đi nối nhau chỉ vì cùng dùng một tour. Các mức chắc chắn và quan hệ được hiển thị để phân biệt dữ liệu đã đối chiếu với dữ liệu chỉ mang tính minh họa.

Cách biên tập dữ liệu, sinh graph và mở rộng mô hình 3D nằm trong [KNOWLEDGE.md](./KNOWLEDGE.md#openstreetmap-và-graph-nguồn-tham-chiếu).

## Nguồn và độ chính xác

[Dữ liệu GeoJSON](./lang-sen.geo.json): © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), theo giấy phép [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bản trích lấy ngày 01/12/2026 từ OSM và giữ hình học, tên, số hiệu cùng các thuộc tính cần cho bản đồ, không lưu thông tin tài khoản người đóng góp.

Mỗi đơn vị trong cảnh tương ứng một mét. Đường, ao, mảng vườn, bãi đỗ, sân đi bộ (kể cả vòng trong), hàng cây và mặt bằng nhà lấy từ OSM. Bề rộng đường, hình mái và chiều cao nhà là minh họa. Nền phẳng; vùng trống không có nghĩa là ngoài thực địa không có công trình. Tên các nhà trong cụm tưởng niệm đối chiếu với tọa độ ảnh 360° VR360, không theo nhãn OSM.

### Tour 360° tham khảo

Hai tour công khai được dùng để **quan sát và gắn liên kết**, không tải ảnh/tile vào repo:

- [VR360 – Di tích Kim Liên](https://vr360.com.vn/projects/ditich-langkimlien-vr360/) (Pano2VR): cung cấp góc mặt đất và flycam. Điểm có cờ ảnh trên cao dùng vị trí máy bay, không phải tâm công trình. Tour bắt đầu từ flycam sau nút “Bắt đầu tham quan”; bấm nút đó rồi bấm lại **Tới điểm này trong tab 360°** ở Vi Vu để chuyển tới điểm đã chọn.
- [StarGlobal Smart Heritage 3D](https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/) (krpano): xem sơ đồ quy hoạch, góc flycam và ảnh mặt đất quanh hồ/lối vào; danh mục metadata và ánh xạ được theo dõi trong graph nêu trên.

Tọa độ VR360 là ước lượng, lệch 10–40 m giữa các ảnh cùng một nhà; dùng để nhận diện dấu nhà OSM, không dùng làm số đo.

**Cụm di tích Làng Sen** dựng thêm theo góc ảnh mặt đất VR360 và đối chiếu sơ đồ StarGlobal: các nếp nhà, lò rèn, nhà lưu niệm Lào, cây đa, sân vận động, đền làng Sen, vòi phun và Giếng Cốc. Nhiều công trình chưa có dấu OSM riêng; mặt bằng, kích thước, hướng và một số vị trí vẫn là **phỏng dựng**.

### Ảnh vệ tinh và cây

- **Mặt đất:** ảnh Sentinel‑2C L2A ngày 07/04/2026, độ phân giải gốc 10 m, được cắt và căn theo phạm vi bản đồ. [Ảnh màu cắt](./assets/sentinel.png) chỉ là lớp nền tham khảo: không đủ chi tiết để nhận dạng lá sen, mái hiên hoặc từng thân cây và không được làm nét bằng AI. *Contains modified Copernicus Sentinel data (2026).* [Điều khoản Copernicus](https://dataspace.copernicus.eu/terms-and-conditions).
- **Cây:** Meta and World Resources Institute (WRI), 2024, cung cấp [High Resolution Canopy Height Maps](https://registry.opendata.aws/dataforgood-fb-forests/) theo CC BY 4.0. Đây là **ước tính chiều cao tán**, không phải ảnh Maxar dùng làm texture hay kiểm kê cây thực địa. Hai nguồn ảnh được lấy ở thời điểm khác nhau nên tâm tán, chiều cao và số lượng biểu tượng chỉ mang tính minh họa.
