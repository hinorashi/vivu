import { heritagePins, meanPoint, origin, project, unproject } from './map.js';
import { centerSite, fountainSite, lotusSite, onAxis, sacHouse, stadiumSite, wellSite, westParkingSite } from './village-layout.js';

const vr360 = 'https://vr360.com.vn/projects/ditich-langkimlien-vr360/';
const tour = node => `${vr360}#${node}`;
const vrNote = 'Nhận diện theo tọa độ ảnh 360° của VR360; kiến trúc phỏng dựng từ ảnh, kích thước và chi tiết là ước tính.';
const houseNote = 'Vị trí theo tọa độ ảnh 360° của VR360 và sơ đồ cụm di tích StarGlobal; OSM chưa có dấu nhà. Nhà phỏng dựng, kích thước và hướng là ước tính.';
const refinedServiceNote = 'Tên tạm theo vị trí; sẽ cập nhật khi có tên chính thức. Kiến trúc theo footprint OSM và ngữ cảnh tour 360°, công năng chưa xác minh.';
const confirmedServiceNote = 'Tên địa điểm đã được xác nhận. Kiến trúc theo footprint OSM và ngữ cảnh tour 360°; kích thước chi tiết là minh họa.';

const places = [
  { id: 'way/241936043', name: 'Nhà trưng bày trung tâm', eye: onAxis(21), tour360: tour('node9'),
    note: 'OSM ghi nhầm là nhà cụ Phó bảng; ảnh 360° node9 nằm trong mặt bằng này. ' + vrNote },
  { id: 'way/428165586', name: 'Nhà trưng bày số 1', eye: onAxis(23, -12), tour360: tour('node41'), note: vrNote },
  { id: 'way/428165582', name: 'Nhà trưng bày số 2', eye: onAxis(23, 12), tour360: tour('node46'), note: vrNote },
  { id: centerSite.flowerBed.id, name: 'Sân chính · bồn hoa, cột cờ', position: unproject(centerSite.flowerBed.center),
    eye: centerSite.flowerBed.eye, tour360: tour('node60'),
    note: vrNote+' Sân lát giữ các bồn cây OSM; cây đa sân chính có model riêng theo node62: thân chạc, cành ngang, rễ buông, cột chống và bồn vuông bó đá, viền cây cắt thấp. Không phải cây đa sân vận động node176. Chậu lớn, cây đại, hoa giấy và đèn cầu tham khảo node60/62; kích thước, trang trí và vị trí từng chi tiết là ước tính. Lư hương và hai bậc tam cấp phụ chưa xác minh ngoài thực địa. Giữ lối đi vòng hai bên bồn cây.' },
  { id: centerSite.gate.id, name: 'Cổng tam quan', position: unproject(centerSite.gate.center),
    eye: centerSite.gate.eye, tour360: tour('node54'),
    note: vrNote+' Cổng đá, cửa mở và tường chia ô tham khảo node54. Tường bên và phía sau là phỏng dựng quanh cụm tưởng niệm, không phải ranh giới toàn khu di tích; chừa lối ngang và đường OSM. Cây, đồ trang trí và nội dung bảng là minh họa.' },
  { id: sacHouse.id, name: 'Nhà cụ Nguyễn Sinh Sắc · phỏng dựng', eye: [-160, -128], tour360: tour('node24'),
    source: 'https://dulichnamdan.nghean.gov.vn/vi/nhacunguyensinhsac',
    note: 'Đặt theo ảnh 360° bên trong nhà (node27); OSM chưa có dấu nhà. Nhà năm gian minh họa, vị trí sai số vài chục mét.' },
  { id: 'way/428481683', name: 'Cụm ao phía đông', eye: [44, -20] },
  { id: 'way/428480330', name: 'Lối hàng cây', eye: [-178, 72] },
  { id: 'ao-sen', name: 'Ao sen · góc ảnh', position: [105.5546, 18.6742], target: [-112, 73],
    photoUrl: 'https://maps.app.goo.gl/4wQ4gyhwBeeghNCP7', tour360: tour('node57') },
  { id: lotusSite.id, name: 'Hồ sen cạnh giếng Cốc', eye: lotusSite.eye, target: lotusSite.center, tour360: tour('node57'),
    note: 'Hai hồ theo mặt bằng OSM cạnh vị trí chụp node57. Lan can xanh kiểu tre giằng chéo, thùng rác xanh nắp vàng và lối đi rợp cây tham khảo ảnh 360°. Sen, lá nổi/lá cao, nụ và gương được tăng mật độ để minh họa mùa sen; không suy ra mật độ hoặc mùa hoa từ ảnh. Thảm cỏ, ghế đá, cây và vị trí từng tiện ích là phỏng dựng, không phải kiểm kê thực địa. Giữ nguyên ghim ảnh Google Maps riêng.' },
  { id: 'nha-tuong-niem', name: 'Nhà tưởng niệm · góc ảnh', position: [105.555484, 18.675311], target: [-5, -85],
    photoUrl: 'https://maps.app.goo.gl/PazvvMdET4MSbN766' },
  { id: 'way/428165580', name: 'Nhà tưởng niệm Chủ tịch Hồ Chí Minh', eye: [-1, -63], tour360: tour('node47'),
    note: 'Ảnh 360° bên trong (node49, node50) nằm trong mặt bằng OSM này. ' + vrNote },
  { id: wellSite.id, name: 'Giếng Cốc · phỏng dựng', eye: wellSite.eye, tour360: tour('node4'),
    source: 'https://baonghean.vn/gieng-coc-noi-gan-bo-nhung-ky-niem-thoi-nien-thieu-cua-bac-10273945.html',
    note: 'Vị trí theo tọa độ ảnh 360° node4–5 và sơ đồ StarGlobal (cạnh ao, gần nhà cụ Sắc); hình lòng chảo tham khảo ảnh Báo Nghệ An, kích thước và mực nước là ước tính.' },
  { id: 'way/428165589', name: 'Dãy hàng lưu niệm · minh họa', eye: [-169,73], tour360: tour('node51'),
    note: 'Gian hàng và mặt hàng minh họa trên các dấu nhà OSM; chưa xác minh công năng từng nhà.' },
  { id: 'way/428165577', name: 'Phòng tiếp khách và hội trường', eye: [-39.5,37.5],
    tour360: tour('node56'), tourRelation: 'nearby',
    note: 'Mặt bằng theo OSM; khối nhà, cửa kính và hiên tiếp khách phỏng dựng từ cảnh VR360 node55–56. Kích thước chi tiết và bố trí bên trong là minh họa.' },
  { id: 'way/428165579', name: 'Khu dịch vụ cạnh bãi xe', eye: [-184.5,44],
    tour360: tour('node80'), tourRelation: 'nearby', note: confirmedServiceNote },
  { id: 'way/428165581', name: 'Nhà vệ sinh phía tây', eye: [-196,34.5],
    tour360: tour('node67'), tourRelation: 'nearby', note: confirmedServiceNote },
  { id: westParkingSite.id, name: 'Bãi gửi xe phía tây', eye: westParkingSite.eye,
    target: westParkingSite.center, tour360: tour('node67'), tourRelation: 'nearby',
    note: 'Mặt bãi theo footprint OpenStreetMap. Xe vào/ra theo vòng khép kín qua các đoạn OSM way/428481030, way/428481341, way/428481082 và đường cong way/428480895; góc cua được làm mượt để ô tô quay theo làn. Hai dải cây ở giữa bãi, gồm một hàng hẹp/thưa và một băng rộng/rậm, tham khảo góc StarGlobal trên cao “Khu vực cổng ra vào 3”. Xe giữ khoảng cách tối thiểu 3 m và tránh nhau, xe đỗ, đảo cỏ, cây. Bề mặt là bê tông liền khối, không lát gạch. Xe khách 29 chỗ, xe khách 9 chỗ, xe con, vạch đỗ, chủng loại cây và mật độ hoạt cảnh là phục dựng minh họa, không phải kiểm kê hiện trạng.' },
  { id: 'way/428165583', name: 'Công trình cạnh đường vào phía đông · tên tạm', eye: [-66.5,113.5],
    tour360: tour('node3'), tourRelation: 'nearby', note: refinedServiceNote },
  { id: 'way/428165585', name: 'Quầy gần hồ phun nước · tên tạm', eye: [-79.5,106.5],
    tour360: tour('node158'), tourRelation: 'nearby', note: refinedServiceNote },
  { id: 'way/428165587', name: 'Nhà vệ sinh phía đông', eye: [-55.5,124],
    tour360: tour('node3'), tourRelation: 'nearby', note: confirmedServiceNote },
  { id: 'way/428165591', name: 'Quầy sát hồ phun nước · tên tạm', eye: [-92,98],
    tour360: tour('node158'), tourRelation: 'nearby', note: refinedServiceNote },
  { id: 'way/428165592', name: 'Công trình phụ phía đông nhà lưu niệm Lào · tên tạm', eye: [25,145],
    tour360: tour('node164'), tourRelation: 'nearby', note: refinedServiceNote },
  { id: 'way/428165595', name: 'Nhà dịch vụ bên đường vào · tên tạm', eye: [-24,145],
    tour360: tour('node67'), tourRelation: 'nearby', note: refinedServiceNote },
  { id: 'dinh-lang-sen', name: 'Đình làng Sen', position: heritagePins.dinh, eye: [29, -72],
    source: 'https://dulichnamdan.nghean.gov.vn/vi/dinhlangsen' },
  { id: 'nha-tho-nguyen-sinh', name: 'Nhà thờ họ Nguyễn Sinh', position: heritagePins.nhatho, eye: [-144, -257], tour360: tour('node33'),
    source: 'https://dulichnamdan.nghean.gov.vn/vi/nhathonguyensinh' },
  { id: 'model/nha-ong-tieng', name: 'Nhà ông Hoàng Xuân Tiệng · phỏng dựng', eye: [-86, -140], tour360: tour('node19'), note: houseNote },
  { id: 'model/nha-ong-danh-khai', name: 'Nhà ông Nguyễn Danh Khai · phỏng dựng', eye: [-155, -86], tour360: tour('node23'), note: houseNote },
  { id: 'model/nha-ong-hoang-my', name: 'Nhà ông Vương Hoàng Mỹ · phỏng dựng', eye: [-158, -55], tour360: tour('node32'), note: houseNote },
  { id: 'model/lo-ren-co-dien', name: 'Lò rèn Cố Điền · phỏng dựng', eye: [-63, -100], tour360: tour('node7'), note: houseNote },
  { id: 'model/nha-cu-nham', name: 'Nhà cụ Nguyễn Sinh Nhậm · phỏng dựng', eye: [34, -150], tour360: tour('node12'), note: houseNote },
  { id: 'model/nha-thay-vuong-thuc-quy', name: 'Nhà thầy Vương Thúc Quý · phỏng dựng', eye: [-311, -38], tour360: tour('node14'), note: houseNote },
  { id: 'way/428165593', name: 'Nhà lưu niệm của nước CHDCND Lào · phỏng dựng', eye: [5, 95], tour360: tour('node164'), note: vrNote },
  { id: 'cay-da', name: 'Cây đa · sân vận động làng Sen', position: unproject(stadiumSite.banyan), eye: [-262, -312], tour360: tour('node176'),
    note: 'Thân nhiều gân, rễ bạnh, rễ buông, tán rộng và bia trong bồn tròn tham khảo VR360 node176; vị trí, kích thước và nội dung biển là phỏng dựng. Sân bóng theo node177, kích thước ước tính.' },
  { id: 'model/den-lang-sen', name: 'Đền làng Sen · phỏng dựng', eye: [-230, -370], tour360: tour('node178'), note: houseNote },
  { id: fountainSite.id, name: 'Hồ phun nước', position: unproject(fountainSite.center), eye: fountainSite.eye, tour360: tour('node158'),
    note: 'Mặt bằng theo OSM; hoa sen bốn cánh và lan can theo VR360 node66, node158. Sen nhiều lớp cánh, nụ, gương và lá có gân là minh họa. Cây, hoa tham khảo các góc cổng ra vào 1, 8, 9, 10 của StarGlobal; chủng loại, vị trí từng cây và độ sâu hồ là phỏng dựng.' },
  { id: 'way/446762236', name: 'Nhà văn hóa Kim Liên', eye: [373, 395], labelHeight: 8,
    note: 'OSM chỉ đánh dấu khuôn viên; hình dáng và vị trí tòa nhà là phỏng dựng.' },
  { id: 'lang-sen', name: 'Làng Sen Quê Bác', position: origin, eye: [0, 16],
    mapsUrl: 'https://maps.app.goo.gl/6HNV7NbQZ4jLYAFt6', note: 'Ghim địa danh Làng Sen được chia sẻ trên Google Maps.' },
  { id: 'nut-re-ql46', name: 'Nút rẽ Quốc lộ 46', position: [105.5651961,18.6849095], eye: [1013,-1121],
    note: 'Nút nối Quốc lộ 46 với đường vào khu di tích, theo OSM.' },
  { id: 'bai-xe', name: 'Bãi xe Làng Sen', position: [105.5553694,18.673063], eye: [-15,178], target: [-8,202], tour360: tour('node67'),
    note: 'Điểm kết thúc tuyến màu cam. Từ đây có thể đi bộ vào cụm tham quan.' }
];

export function readPlaces(map) {
  return places.map(place => {
    let position = place.position, labelHeight = place.labelHeight ?? 2, source = place.source, note = place.note;
    if (!position) {
      const f = map.features.find(f => f.id === place.id);
      if (!f) throw new Error(`Thiếu đối tượng OSM cho ${place.name}.`);
      const points = f.kind === 'trees' ? f.points : f.points[0].slice(0, -1);
      position = unproject(meanPoint(points));
      if (f.kind === 'building') labelHeight = 6.5;
      if (/^(node|way|relation)\//.test(f.id)) source ??= `https://www.openstreetmap.org/${f.id}`;
      note ??= 'Điểm cảnh quan theo mặt bằng OpenStreetMap.';
    } else if (place.photoUrl) {
      note = 'Ghim ảnh, không phải tâm công trình. Hướng nhìn minh họa.';
    } else if (source) {
      note ??= 'Ghim từ Cổng du lịch Nam Đàn. Kiến trúc phỏng dựng từ ảnh, kích thước và hướng là ước tính.';
    }

    const anchor = project(position), eye = place.eye ?? anchor;
    if (!map.canWalk(...eye)) throw new Error(`Điểm đứng tại ${place.name} không nằm trên đất trống.`);
    const [lon, lat] = position;
    const mapsUrl = place.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(7)},${lon.toFixed(7)}`;
    if(place.id!=='nut-re-ql46'&&!place.photoUrl)note+=' Mặt lát, vỉa hè và các nhánh tiếp cận bổ sung là phỏng dựng, không phải chỉ dẫn lối đi thực địa.';
    return { ...place, position, eye, anchor, target: place.target ?? anchor, labelHeight, mapsUrl, source, note };
  });
}
