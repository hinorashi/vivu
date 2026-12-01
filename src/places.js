import { heritagePins, meanPoint, origin, project, unproject } from './map.js';
import { centerSite, onAxis, sacHouse, wellSite } from './village-layout.js';

const vr360 = 'https://vr360.com.vn/projects/ditich-langkimlien-vr360/';
const tour = node => `${vr360}#${node}`;
const vrNote = 'Nhận diện theo tọa độ ảnh 360° của VR360; kiến trúc phỏng dựng từ ảnh, kích thước và chi tiết là ước tính.';

const places = [
  { id: 'way/241936043', name: 'Nhà bái đường', eye: onAxis(21), tour360: tour('node9'),
    note: 'OSM ghi nhầm là nhà cụ Phó bảng; ảnh 360° node9 nằm trong mặt bằng này. ' + vrNote },
  { id: 'way/428165586', name: 'Nhà trưng bày số 1', eye: onAxis(23, -12), tour360: tour('node41'), note: vrNote },
  { id: 'way/428165582', name: 'Nhà trưng bày số 2', eye: onAxis(23, 12), tour360: tour('node46'), note: vrNote },
  { id: centerSite.flowerBed.id, name: 'Sân chính · bồn hoa, cột cờ', position: unproject(centerSite.flowerBed.center),
    eye: centerSite.flowerBed.eye, tour360: tour('node60'), note: vrNote },
  { id: centerSite.gate.id, name: 'Cổng tam quan', position: unproject(centerSite.gate.center),
    eye: centerSite.gate.eye, tour360: tour('node54'), note: vrNote },
  { id: sacHouse.id, name: 'Nhà cụ Nguyễn Sinh Sắc · phỏng dựng', eye: [-160, -128], tour360: tour('node24'),
    source: 'https://dulichnamdan.nghean.gov.vn/vi/nhacunguyensinhsac',
    note: 'Đặt theo ảnh 360° bên trong nhà (node27); OSM chưa có dấu nhà. Nhà năm gian minh họa, vị trí sai số vài chục mét.' },
  { id: 'way/428481683', name: 'Cụm ao phía đông', eye: [44, -20] },
  { id: 'way/428480330', name: 'Lối hàng cây', eye: [-178, 72] },
  { id: 'ao-sen', name: 'Ao sen · góc ảnh', position: [105.5546, 18.6742], target: [-112, 73],
    photoUrl: 'https://maps.app.goo.gl/4wQ4gyhwBeeghNCP7' },
  { id: 'nha-tuong-niem', name: 'Nhà tưởng niệm · góc ảnh', position: [105.555484, 18.675311], target: [-5, -85],
    photoUrl: 'https://maps.app.goo.gl/PazvvMdET4MSbN766' },
  { id: 'way/428165580', name: 'Nhà tưởng niệm · phỏng dựng', eye: [-1, -63], tour360: tour('node47'),
    note: 'Ảnh 360° bên trong (node49, node50) nằm trong mặt bằng OSM này. ' + vrNote },
  { id: wellSite.id, name: 'Giếng Cốc · phỏng dựng', eye: wellSite.eye,
    source: 'https://baonghean.vn/gieng-coc-noi-gan-bo-nhung-ky-niem-thoi-nien-thieu-cua-bac-10273945.html',
    note: 'Hình lòng chảo tham khảo ảnh Báo Nghệ An; tọa độ và mực nước là ước tính, chưa xác minh.' },
  { id: 'way/428165589', name: 'Dãy hàng lưu niệm · minh họa', eye: [-169,73],
    note: 'Gian hàng và mặt hàng minh họa trên các dấu nhà OSM; chưa xác minh công năng từng nhà.' },
  { id: 'dinh-lang-sen', name: 'Đình làng Sen', position: heritagePins.dinh, eye: [29, -72],
    source: 'https://dulichnamdan.nghean.gov.vn/vi/dinhlangsen' },
  { id: 'nha-tho-nguyen-sinh', name: 'Nhà thờ họ Nguyễn Sinh', position: heritagePins.nhatho, eye: [-144, -257],
    source: 'https://dulichnamdan.nghean.gov.vn/vi/nhathonguyensinh' },
  { id: 'way/446762236', name: 'Nhà văn hóa Kim Liên', eye: [373, 395], labelHeight: 8,
    note: 'OSM chỉ đánh dấu khuôn viên; hình dáng và vị trí tòa nhà là phỏng dựng.' },
  { id: 'lang-sen', name: 'Làng Sen Quê Bác', position: origin, eye: [0, 16],
    mapsUrl: 'https://maps.app.goo.gl/6HNV7NbQZ4jLYAFt6', note: 'Ghim địa danh Làng Sen được chia sẻ trên Google Maps.' },
  { id: 'nut-re-ql46', name: 'Nút rẽ Quốc lộ 46', position: [105.5651961,18.6849095], eye: [1013,-1121],
    note: 'Nút nối Quốc lộ 46 với đường vào khu di tích, theo OSM.' },
  { id: 'bai-xe', name: 'Bãi xe Làng Sen', position: [105.5553694,18.673063], eye: [-15,178], target: [-8,202],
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
