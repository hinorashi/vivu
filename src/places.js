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
    note: 'Giữa sân là bồn hoa, cột cờ và cây đa mát rượi — góc lý tưởng để hóng gió, nghỉ chân rồi từ từ khám phá tiếp.' },
  { id: centerSite.gate.id, name: 'Cổng tam quan', position: unproject(centerSite.gate.center),
    eye: centerSite.gate.eye, tour360: tour('node54'),
    note: 'Cổng tam quan mở ra ba lối vào, như một lời chào rộng rãi dành cho mọi người. Nét uy nghi của đá và màu đỏ của cánh cửa tạo nên dấu ấn dễ nhớ ngay từ lối vào. Bạn hãy chậm lại một nhịp để ngắm nhìn kiến trúc và khung cảnh quanh sân.' },
  { id: sacHouse.id, name: 'Nhà cụ Nguyễn Sinh Sắc · phỏng dựng', eye: [-160, -128], tour360: tour('node24'),
    source: 'https://dulichnamdan.nghean.gov.vn/vi/nhacunguyensinhsac',
    note: 'Nhà cụ Nguyễn Sinh Sắc mang dáng vẻ giản dị, gần gũi của một ngôi nhà làng Việt. Không gian năm gian gợi nhịp sống ấm cúng và những sinh hoạt quen thuộc quanh bếp, hiên nhà. Đây là nơi để bạn ghé lại một chút, cảm nhận nếp sống xưa của Làng Sen.' },
  { id: 'way/428481683', name: 'Cụm ao phía đông', eye: [44, -20] },
  { id: 'way/428480330', name: 'Lối hàng cây', eye: [-178, 72] },
  { id: 'ao-sen', name: 'Ao sen · góc ảnh', position: [105.5546, 18.6742], target: [-112, 73],
    photoUrl: 'https://maps.app.goo.gl/4wQ4gyhwBeeghNCP7', tour360: tour('node57') },
  { id: lotusSite.id, name: 'Hồ sen cạnh giếng Cốc', eye: lotusSite.eye, target: lotusSite.center, tour360: tour('node57'),
    note: 'Men theo lối đi rợp bóng, bạn sẽ gặp hồ sen, hàng lan can xanh và hoa lá làm mặt nước thêm rộn ràng. Cảnh sen ở đây khoe sắc theo kiểu “mùa đẹp nhất”; ngoài đời, khung cảnh sẽ đổi theo mùa.' },
  { id: 'nha-tuong-niem', name: 'Nhà tưởng niệm · góc ảnh', position: [105.555484, 18.675311], target: [-5, -85],
    photoUrl: 'https://maps.app.goo.gl/PazvvMdET4MSbN766' },
  { id: 'way/428165580', name: 'Nhà tưởng niệm Chủ tịch Hồ Chí Minh', eye: [-1, -63], tour360: tour('node47'),
    note: 'Ảnh 360° bên trong (node49, node50) nằm trong mặt bằng OSM này. ' + vrNote },
  { id: wellSite.id, name: 'Giếng Cốc · phỏng dựng', eye: wellSite.eye, tour360: tour('node4'),
    source: 'https://baonghean.vn/gieng-coc-noi-gan-bo-nhung-ky-niem-thoi-nien-thieu-cua-bac-10273945.html',
    note: 'Giếng Cốc là một góc nhỏ, bình dị nhưng gắn với nhiều ký ức thời niên thiếu ở Làng Sen. Vành giếng tròn và khoảng nước lặng tạo cảm giác mát mẻ giữa khung cảnh quê. Hãy dừng lại vài phút để nhìn ngôi làng từ một nơi từng gần gũi với đời sống hằng ngày.' },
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
    note: 'Bãi gửi xe phía tây rộng rãi, điểm khởi đầu tiện lợi cho một vòng dạo quanh Làng Sen. Các dải cây mang lại khoảng xanh dễ chịu trước khi lên đường.' },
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
    note: 'Cây đa bên sân vận động nổi bật với thân nhiều gân, rễ buông và tán lá rộng. Dưới bóng cây là góc nghỉ mát quen thuộc, nơi ai qua cũng muốn đứng lại ngắm một chút. Từ đây, bạn vừa thấy nhịp sống hôm nay vừa cảm nhận vẻ xanh lâu năm của làng.' },
  { id: 'model/den-lang-sen', name: 'Đền làng Sen · phỏng dựng', eye: [-230, -370], tour360: tour('node178'), note: houseNote },
  { id: fountainSite.id, name: 'Hồ phun nước', position: unproject(fountainSite.center), eye: fountainSite.eye, tour360: tour('node158'),
    note: 'Hồ phun nước là góc vui mắt với tia nước, hoa sen và những mảng cây xanh quanh bờ. Mặt nước mở ra khung cảnh nhẹ nhàng giữa khu di tích, thích hợp để dừng chân hóng gió. Hãy thử đổi góc nhìn từ xa đến gần để cảm nhận hồ “thay áo” theo từng khung hình.' },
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
    return { ...place, position, eye, anchor, target: place.target ?? anchor, labelHeight, mapsUrl, source, note };
  });
}
