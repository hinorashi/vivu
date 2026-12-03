---
applyTo: "src/map.js,src/walkways.js,src/house-access.js,src/avoidance.js,src/people.js,src/people-layout.js,src/models/people.js,src/models/buildings.js,src/models/vehicles.js,src/main.js,src/arrival.js,src/visitors.js,src/parking.js,test/avoidance.test.js,test/people.test.js,test/walkways.test.js,test/map.test.js,test/models.test.js"
---

# Đường đi, cửa nhà và chuyển động

## Mặt bằng dùng chung

- [map.js](../../src/map.js) là nguồn footprint/vật cản; [walkways.js](../../src/walkways.js) dùng chung hình học cho mặt lát và kiểm tra lối đi. Đưa vật cản mới vào bản đồ thay vì chỉ render mesh.
- Giữ `feature.points` là footprint nguyên để [heritage.js](../../src/heritage.js) tính vị trí/kích thước/hướng từ bốn góc đầu. Dùng `feature.blocking` riêng cho polygon khoét hành lang/cửa; va chạm và phần loại trừ mặt lát dùng `blocking ?? points`.
- `map.canWalk` cho phép cả đất/cỏ trống; tuyến NPC phải nằm trên `readWalkways(map).contains`, không chỉ vượt qua `canWalk`.
- Tái sử dụng `walkwayApproaches` khi thêm tuyến. Một lối tiếp cận có thể bị vật cản cắt đoạn: kiểm tra toàn đường tâm và khoảng trống cơ thể trước khi chọn.

## Vào/ra nhà

- [house-access.js](../../src/house-access.js) sở hữu kích thước cửa, chuyển tọa độ và cao độ bậc/nền. Đồng bộ hình học, hành lang va chạm, mặt lát, NPC và camera qua helper này.
- Dùng variant cửa mở thật như `thatch-open`; người không được xuyên mặt tiền kín. Camera đi bộ/đáp xuống lấy độ cao từ `map.heightAt`.
- Kiểm tra cả hai chiều, đoạn quay đầu và thời gian dừng bằng `personCycle`/`personPosition`; xét bán kính theo scale lớn nhất trên tuyến, độ liên tục vị trí/hướng và cao độ bậc.
- Đây là tuyến hoạt cảnh định sẵn, không phải navmesh hay tự tìm đường; tránh va chạm chỉ lệch làn/lùi dọc tuyến (xem phần dưới). Ghi rõ lối vào nhà là minh họa, không xác nhận quy định mở cửa thực tế.

## Hoạt cảnh và hiệu năng

- Nút `#traffic` điều khiển **toàn cảnh**, mặc định chuyển động: “Ⅱ Cảnh vật tĩnh” / “▷ Bật chuyển động”; giữ `aria-pressed` đồng bộ.
- Dùng cùng `dt` cho người, xe, cờ, mặt nước và vòi phun. Clock tích lũy thời gian chạy; pause khi tắt chuyển động, tab ẩn hoặc hộp giới thiệu mở. Resume không cộng thời gian đã nghỉ.
- [people.js](../../src/people.js) gom instancing theo vai + variant; giữ người ngồi/chụp ảnh là mẫu gộp. Reset pose walker không bước về trạng thái nghỉ để batch dùng chung không truyền dáng giữa các actor.
- Hoạt cảnh xe dùng footprint chữ nhật xoay theo hướng xe, không chỉ khoảng cách tâm. Với mỗi bãi xe (`westParkingSite`, `langSenParkingSite`), giữ tối thiểu 3 m giữa xe chạy và 0,6 m với xe đỗ/đảo cỏ/cây; kiểm tra cả pose đang rẽ và pose nhập lại làn.
- Xe lớn có ưu tiên cao hơn theo diện tích footprint. Khi gặp nhau trên lộ trình hẹp, xe nhỏ phải lùi/né vào vị trí chờ đã qua kiểm tra va chạm, giữ chỗ cho xe lớn, rồi nhập làn từ từ khi đường thoáng. Không chỉ khóa bước tiến: phải có regression mô phỏng dài chứng minh không deadlock.
- Xe bãi đỗ ([parking.js](../../src/parking.js)), xe đường bộ ([visitors.js](../../src/visitors.js)) và người đi bộ ([people.js](../../src/people.js)) dùng chung [avoidance.js](../../src/avoidance.js): máy trạng thái có hẹn giờ `go → wait 3 s` (cùng chiều) hoặc `evade ≥5 m → hold 3 s → merge` (đối đầu), lấy từ `avoidanceTiming`. Không quyết định lại mỗi frame. Actor chỉ được bước vào pose trống so với `current` của mọi actor khác; nếu đã chồng lấn thì chỉ được tách ra. Đoạn một làn khai báo bằng `sections`/`singleLane` (mỗi lúc một actor).
- Thiết kế, bất biến, máy trạng thái và cạm bẫy của avoidance được ghi trong mục “Hoạt cảnh giao thông và tránh va chạm” của [KNOWLEDGE.md](../../KNOWLEDGE.md). Đọc mục này trước khi sửa, và bổ sung vào đó khi xác minh được kiến thức mới.
- Người và xe là hai hệ avoidance riêng, nối bằng `linkAvoidance(xe, người, pedestrianVehicleClearance)` qua tùy chọn `traffic` của `createPeople`: hai bên thấy actor của nhau như actor đang chuyển động, dùng chung khoảng hở, và xe là bên nhường. Thêm hệ xe mới thì phải đưa vào `traffic` trong [main.js](../../src/main.js). Actor nhường mà không lùi nổi (< 0,5 m) phải tìm lại đường né hoặc chuyển sang `wait`, không được giữ `hold`, để bên kia không chờ mãi.
- Người đứng yên (nghe hướng dẫn, chụp ảnh) là vật cản cố định: không đặt họ trên tuyến đi bộ hẹp, vì người đi bộ không vượt được sẽ chờ mãi. Hiện chưa tránh chéo giữa người đi bộ và xe.
- `update(0)` không ghi lại ma trận. Người chuyển động không đổ bóng vào shadow map tĩnh, tránh lưu bóng vị trí cũ.
- Khi đo ma trận trong browser, dùng đúng instance module Three.js của Vite; import thêm bản raw có thể tạo Three thứ hai và khiến phép đo không tác động cảnh.

## Kiểm chứng

Chọn các test liên quan trong `node --test test/avoidance.test.js test/people.test.js test/walkways.test.js test/map.test.js test/models.test.js`. Với thay đổi xe, mô phỏng đủ dài để vượt ít nhất nhiều chu kỳ qua cùng điểm hẹp; đồng thời kiểm tra không overlap, có ít nhất một lần xe nhỏ nhường và không có cửa sổ dài đứng khóa toàn đoàn. Với thay đổi chuyển động, kiểm tra trình duyệt ở cả chạy → tĩnh → bật lại; với cửa nhà, kiểm tra asset thật và camera đi qua bậc. Chạy `npm run build` khi sửa mã ứng dụng.
