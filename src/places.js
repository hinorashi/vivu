import { heritagePins, meanPoint, origin, project, unproject } from './map.js';
import { centerSite, fountainSite, langSenParkingSite, lotusSite, onAxis, sacHouse, stadiumSite, wellSite, westParkingSite } from './village-layout.js';

const vr360 = 'https://vr360.com.vn/projects/ditich-langkimlien-vr360/';
const tour = node => `${vr360}#${node}`;

const places = [
  { id: 'way/241936043', name: 'Nhà trưng bày trung tâm', eye: onAxis(21), tour360: tour('node9'),
    note: 'Nhà trưng bày trung tâm là điểm mở đầu để tìm hiểu khu di tích Kim Liên một cách mạch lạc. Các câu chuyện và hiện vật giúp nối quãng thời gian làng quê xưa với nhịp sống hôm nay. Bạn có thể ghé đây lấy bối cảnh trước khi tiếp tục dạo quanh.' },
  { id: 'way/428165586', name: 'Nhà trưng bày số 1', eye: onAxis(23, -12), tour360: tour('node41'),
    note: 'Nhà trưng bày số 1 nằm trong cụm không gian tưởng niệm, gần trục dạo chính của khu. Căn nhà dành chỗ cho những tư liệu, hình ảnh và câu chuyện cần được ghi lại cho thế hệ sau. Hãy dành thời gian xem chậm để mỗi chi tiết đều có dịp kể câu chuyện của mình.' },
  { id: 'way/428165582', name: 'Nhà trưng bày số 2', eye: onAxis(23, 12), tour360: tour('node46'),
    note: 'Nhà trưng bày số 2 bổ sung một góc nhìn nữa cho hành trình khám phá khu tưởng niệm. Không gian yên tĩnh, vừa phải, rất hợp để dừng lại sau khi đi ngoài sân. Từ đây, bạn có thể nhìn ngược ra cảnh cây xanh và nối tiếp chuyến tham quan.' },
  { id: centerSite.flowerBed.id, name: 'Sân chính · bồn hoa, cột cờ', position: unproject(centerSite.flowerBed.center),
    eye: centerSite.flowerBed.eye, tour360: tour('node60'),
    note: 'Giữa sân là bồn hoa, cột cờ và cây đa mát rượi. Đây là góc lý tưởng để hóng gió, nghỉ chân rồi từ từ khám phá tiếp. Nhìn quanh một vòng, bạn sẽ thấy các khu tưởng niệm được nối với nhau khá gần gũi và thoáng đãng.' },
  { id: centerSite.gate.id, name: 'Cổng tam quan', position: unproject(centerSite.gate.center),
    eye: centerSite.gate.eye, tour360: tour('node54'),
    note: 'Cổng tam quan mở ra ba lối vào, như một lời chào rộng rãi dành cho mọi người. Nét uy nghi của đá và màu đỏ của cánh cửa tạo nên dấu ấn dễ nhớ ngay từ lối vào. Bạn hãy chậm lại một nhịp để ngắm nhìn kiến trúc và khung cảnh quanh sân.' },
  { id: sacHouse.id, name: 'Nhà cụ Nguyễn Sinh Sắc · phỏng dựng', eye: sacHouse.eye, tour360: tour('node24'),
    source: 'https://dulichnamdan.nghean.gov.vn/vi/nhacunguyensinhsac',
    note: 'Nhà cụ Nguyễn Sinh Sắc mang dáng vẻ giản dị, gần gũi của một ngôi nhà làng Việt. Không gian năm gian gợi nhịp sống ấm cúng và những sinh hoạt quen thuộc quanh bếp, hiên nhà. Đây là nơi để bạn ghé lại một chút, cảm nhận nếp sống xưa của Làng Sen.' },
  { id: 'way/428481683', name: 'Cụm ao phía đông', eye: [44, -20],
    note: 'Cụm ao phía đông mang lại một khoảng trời nước giữa quần thể cây và kiến trúc. Bờ ao chạy mềm mại, làm cảnh vật bớt góc cạnh và thêm phần yên bình. Đây là chỗ dễ chịu để đổi nhịp mắt sau một đoạn đi bộ.' },
  { id: 'way/428480330', name: 'Lối hàng cây', eye: [-178, 72],
    note: 'Lối hàng cây dẫn bước tham quan qua những mảng bóng mát xen nắng. Tiếng gió qua tán cây và nhịp bước dưới chân tạo cảm giác rất “quê” mà không hề vội. Đi từ từ một chút, bạn sẽ thấy cảnh hai bên thay đổi theo từng đoạn đường.' },
  { id: 'ao-sen', name: 'Ao sen · góc ảnh', position: [105.5546, 18.6742], target: [-112, 73],
    photoUrl: 'https://maps.app.goo.gl/4wQ4gyhwBeeghNCP7', tour360: tour('node57'),
    note: 'Góc ảnh ao sen khoe mặt nước, hàng cây và những khóm sen theo một góc nhìn giàu chiều sâu. Đây là điểm để bạn ngắm cảnh trước khi đổi sang góc nhìn rộng hơn ở hồ bên cạnh. Khi sen đổi mùa, sắc màu nơi này cũng rạng rỡ theo một cách rất riêng.' },
  { id: lotusSite.id, name: 'Hồ sen cạnh giếng Cốc', eye: lotusSite.eye, target: lotusSite.center, tour360: tour('node57'),
    note: 'Men theo lối đi rợp bóng, bạn sẽ gặp hồ sen, hàng lan can xanh và hoa lá làm mặt nước thêm rộn ràng. Cảnh sen trong chuyến tham quan khoe sắc như một mùa hoa đẹp. Ngoài đời, khung cảnh sẽ đổi theo thời tiết và mùa trong năm.' },
  { id: 'nha-tuong-niem', name: 'Nhà tưởng niệm · góc ảnh', position: [105.555484, 18.675311], target: [-5, -85],
    photoUrl: 'https://maps.app.goo.gl/PazvvMdET4MSbN766',
    note: 'Góc ảnh này hướng về không gian trang nghiêm của Nhà tưởng niệm Chủ tịch Hồ Chí Minh. Khung cảnh giúp bạn nhận ra bố cục sân, mái nhà và trục kiến trúc trước khi tới gần. Đây là góc nhìn để ngắm tổng thể, không phải vị trí ngay tại công trình.' },
  { id: 'way/428165580', name: 'Nhà tưởng niệm Chủ tịch Hồ Chí Minh', eye: [-1, -63], tour360: tour('node47'),
    note: 'Nhà tưởng niệm Chủ tịch Hồ Chí Minh là một không gian lặng để nhớ lại cuộc đời và sự nghiệp của Người. Kiến trúc hài hòa với sân vườn, tạo nhịp đi vừa trang nghiêm vừa gần gũi. Ghé chậm một chút, bạn sẽ cảm nhận được sự bình dị phía sau tên tuổi lớn.' },
  { id: wellSite.id, name: 'Giếng Cốc · phỏng dựng', eye: wellSite.eye, tour360: tour('node4'),
    source: 'https://baonghean.vn/gieng-coc-noi-gan-bo-nhung-ky-niem-thoi-nien-thieu-cua-bac-10273945.html',
    note: 'Giếng Cốc là một góc nhỏ, bình dị nhưng gắn với nhiều ký ức thời niên thiếu ở Làng Sen. Vành giếng tròn và khoảng nước lặng tạo cảm giác mát mẻ giữa khung cảnh quê. Hãy dừng lại vài phút để nhìn ngôi làng từ một nơi từng gần gũi với đời sống hằng ngày.' },
  { id: 'way/428165589', name: 'Dãy hàng lưu niệm · minh họa', eye: [-169,73], tour360: tour('node51'),
    note: 'Dãy hàng lưu niệm là nơi bạn có thể tìm một món quà nhỏ mang hương vị Làng Sen. Các gian hàng trong bản tham quan gợi lại một góc mua sắm quen thuộc của khu di tích. Tên hàng và mặt hàng thực tế có thể đổi theo từng thời điểm.' },
  { id: 'way/428165577', name: 'Phòng tiếp khách và hội trường', eye: [-39.5,37.5],
    tour360: tour('node56'), tourRelation: 'nearby',
    note: 'Phòng tiếp khách và hội trường là điểm giao tiếp quen thuộc của khu di tích. Hiên rộng và không gian mở tạo chỗ nghỉ chân thuận tiện giữa chuyến tham quan. Công năng cụ thể của các phòng bên trong có thể khác nhau theo thời điểm sử dụng.' },
  { id: 'way/428165579', name: 'Khu dịch vụ cạnh bãi xe', eye: [-184.5,44],
    tour360: tour('node80'), tourRelation: 'nearby',
    note: 'Khu dịch vụ cạnh bãi xe là điểm tiện ích ngay đầu hành trình. Bạn có thể dùng nơi đây để chuẩn bị, hỏi thông tin hoặc nghỉ một nhịp trước khi đi sâu vào khu tham quan. Một vòng trao đổi nhanh với người trực tại điểm cũng giúp chuyến đi nhẹ nhàng hơn.' },
  { id: 'way/428165581', name: 'Nhà vệ sinh phía tây', eye: [-196,34.5],
    tour360: tour('node67'), tourRelation: 'nearby',
    note: 'Nhà vệ sinh phía tây nằm thuận tiện ở khu gần bãi gửi xe. Đây là điểm dừng nhỏ nhưng hữu ích trước khi bắt đầu hoặc kết thúc chuyến dạo. Khi đến nơi, bạn chỉ cần theo biển dẫn và hỏi người trực nếu cần hỗ trợ.' },
  { id: westParkingSite.id, name: 'Bãi gửi xe phía tây', eye: westParkingSite.eye,
    target: westParkingSite.center, tour360: tour('node67'), tourRelation: 'nearby',
    note: 'Bãi gửi xe phía tây rộng rãi, là điểm khởi đầu tiện lợi cho một vòng dạo quanh Làng Sen. Các dải cây mang lại khoảng xanh dễ chịu trước khi lên đường. Bạn nên ghi nhớ vị trí đỗ xe để lúc về vẫn “tìm đường về nhà” thật nhanh.' },
  { id: 'way/428165583', name: 'Công trình cạnh đường vào phía đông · tên tạm', eye: [-66.5,113.5],
    tour360: tour('node3'), tourRelation: 'nearby',
    note: 'Tên gọi hiện tại là tên gọi tạm theo vị trí của công trình. Nơi này nằm cạnh một nhánh đường vào phía đông nên thuận tiện để định hướng khi vừa tới khu. Tên chính thức và công năng cụ thể sẽ được cập nhật khi có thông tin xác nhận.' },
  { id: 'way/428165585', name: 'Quầy gần hồ phun nước · tên tạm', eye: [-79.5,106.5],
    tour360: tour('node158'), tourRelation: 'nearby',
    note: 'Tên gọi hiện tại là tên gọi tạm theo vị trí của quầy gần hồ. Điểm dừng này dễ nhận biết nhờ nằm bên khu cảnh hồ và cây xanh. Khi ghé thực tế, bạn hãy xem bảng thông tin tại chỗ để biết công năng đang phục vụ.' },
  { id: 'way/428165587', name: 'Nhà vệ sinh phía đông', eye: [-55.5,124],
    tour360: tour('node3'), tourRelation: 'nearby',
    note: 'Nhà vệ sinh phía đông phục vụ nhu cầu tiện ích cho khách tham quan đường bên này. Vị trí gần cổng vào phía đông giúp bạn dễ ghé qua trước hoặc sau chuyến dạo. Hãy theo biển chỉ dẫn tại khu di tích để chọn lối thuận tiện nhất.' },
  { id: 'way/428165591', name: 'Quầy sát hồ phun nước · tên tạm', eye: [-92,98],
    tour360: tour('node158'), tourRelation: 'nearby',
    note: 'Tên gọi hiện tại là tên gọi tạm theo vị trí của quầy cạnh hồ. Không gian này nằm gần lối đi vòng quanh hồ, tạo một điểm nghỉ chân dễ tìm. Công năng của quầy sẽ được giới thiệu rõ hơn khi có tên và thông tin chính thức.' },
  { id: 'way/428165592', name: 'Công trình phụ phía đông nhà lưu niệm Lào · tên tạm', eye: [25,145],
    tour360: tour('node164'), tourRelation: 'nearby',
    note: 'Tên gọi hiện tại là tên gọi tạm theo vị trí của công trình phụ phía đông. Đây là một điểm trong cụm cạnh Nhà lưu niệm của nước CHDCND Lào, giúp bạn định hướng khi đi vòng khu. Tên chính thức và vai trò cụ thể sẽ cần được xác nhận tại địa phương.' },
  { id: 'way/428165595', name: 'Nhà dịch vụ bên đường vào · tên tạm', eye: [-24,145],
    tour360: tour('node67'), tourRelation: 'nearby',
    note: 'Tên gọi hiện tại là tên gọi tạm theo vị trí của nhà dịch vụ bên đường vào. Điểm này nằm trên trục lối vào nên phù hợp để nghỉ chân và định hướng chuyến đi. Công năng thực tế sẽ được cập nhật khi địa điểm có thông tin chính thức.' },
  { id: 'dinh-lang-sen', name: 'Đình làng Sen', position: heritagePins.dinh, eye: [29, -72],
    source: 'https://dulichnamdan.nghean.gov.vn/vi/dinhlangsen',
    note: 'Đình làng Sen là dấu ấn văn hóa cộng đồng quen thuộc trong đời sống làng quê. Sân đình mở ra không gian cho sinh hoạt, giao lưu và những ngày có việc chung của dân làng. Đứng ở đây một lát, bạn sẽ dễ hình dung nhịp quây quần đã gắn kết nhiều thế hệ.' },
  { id: 'nha-tho-nguyen-sinh', name: 'Nhà thờ họ Nguyễn Sinh', position: heritagePins.nhatho, eye: [-144, -257], tour360: tour('node33'),
    source: 'https://dulichnamdan.nghean.gov.vn/vi/nhathonguyensinh',
    note: 'Nhà thờ họ Nguyễn Sinh là nơi lưu giữ cội nguồn và tình nghĩa gia tộc. Kiến trúc truyền thống cùng không gian yên tĩnh tạo nên cảm giác nối dài giữa các thế hệ. Khi tham quan, bạn hãy giữ nhịp bước nhẹ nhàng để cùng tôn trọng ý nghĩa nơi đây.' },
  { id: 'model/nha-ong-tieng', name: 'Nhà ông Hoàng Xuân Tiệng · phỏng dựng', eye: [-86, -140], tour360: tour('node19'),
    note: 'Nhà ông Hoàng Xuân Tiệng mở thêm một lát cắt về đời sống trong làng Sen xưa. Mái nhà, sân và đường ngõ gợi lại vẻ giản dị của những mái ấm thân thuộc. Hình dáng hiện tại là phỏng dựng nên phần thú vị nhất vẫn là câu chuyện sau mái nhà.' },
  { id: 'model/nha-ong-danh-khai', name: 'Nhà ông Nguyễn Danh Khai · phỏng dựng', eye: [-153.38, -89.06], tour360: tour('node23'),
    note: 'Nhà ông Nguyễn Danh Khai nằm trong mạng lưới nhà và ngõ quen thuộc của Làng Sen. Một mái nhà đơn sơ có thể kể rất nhiều chuyện về lao động, tình làng và sinh hoạt hàng ngày. Bạn đang xem bản phỏng dựng, nên hãy ghép cảnh với nguồn tham khảo để tưởng tượng đầy đủ hơn.' },
  { id: 'model/nha-ong-hoang-my', name: 'Nhà ông Vương Hoàng Mỹ · phỏng dựng', eye: [-156.63, -58.83], tour360: tour('node32'),
    note: 'Nhà ông Vương Hoàng Mỹ góp thêm một mái nhà cổ kính vào bức tranh làng quê. Khoảng sân nhỏ trước nhà gợi nhịp sống khi người thân quây quần và chuyện trò gần hiên. Hình dáng nhà đang được phỏng dựng theo tư liệu để bạn dễ đi qua các câu chuyện quanh làng.' },
  { id: 'model/lo-ren-co-dien', name: 'Lò rèn Cố Điền · phỏng dựng', eye: [-63, -100], tour360: tour('node7'),
    note: 'Lò rèn Cố Điền gợi nhớ nghề thủ công từng gắn với sức sống của làng. Bếp lửa, khoảng sân và dụng cụ làm việc khiến ta dễ hình dung nhịp búa vang trong ngày thường. Địa điểm đang được phỏng dựng để giữ cảm giác nghề xưa, không nhằm tái hiện từng chi tiết.' },
  { id: 'model/nha-cu-nham', name: 'Nhà cụ Nguyễn Sinh Nhậm · phỏng dựng', eye: [34, -150], tour360: tour('node12'),
    note: 'Nhà cụ Nguyễn Sinh Nhậm là một mảnh ghép trong câu chuyện về đời sống các gia đình làng Sen. Không gian nhà vườn giản dị giúp ta hiểu vẻ bình yên mà người trong vùng vẫn gìn giữ. Bản hiện tại là phỏng dựng, phù hợp để ghé nhìn tổng thể và tìm hiểu thêm qua nguồn tham khảo.' },
  { id: 'model/nha-thay-vuong-thuc-quy', name: 'Nhà thầy Vương Thúc Quý · phỏng dựng', eye: [-311, -38], tour360: tour('node14'),
    note: 'Nhà thầy Vương Thúc Quý gợi nhắc hình ảnh người thầy trong cộng đồng làng quê. Quãng sân, hiên và mái nhà tạo nên nơi học hỏi gần gũi, giàu tính sinh hoạt. Đây là cảnh phỏng dựng để bạn nhìn rõ vai trò của địa điểm trong không gian Làng Sen.' },
  { id: 'way/428165593', name: 'Nhà lưu niệm của nước CHDCND Lào · phỏng dựng', eye: [5, 95], tour360: tour('node164'),
    note: 'Nhà lưu niệm của nước CHDCND Lào thể hiện tình cảm hữu nghị giữa Việt Nam và Lào. Công trình là một điểm dừng để nhớ về những mối quan hệ thân thiết được vun đắp qua thời gian. Hình dáng hiện tại được phỏng dựng nhằm gợi không gian và vị trí trong khu di tích.' },
  { id: 'cay-da', name: 'Cây đa · sân vận động làng Sen', position: unproject(stadiumSite.banyan), eye: [-262, -312], tour360: tour('node176'),
    note: 'Cây đa bên sân vận động nổi bật với thân nhiều gân, rễ buông và tán lá rộng. Dưới bóng cây là góc nghỉ mát quen thuộc, nơi ai qua cũng muốn đứng lại ngắm một chút. Từ đây, bạn vừa thấy nhịp sống hôm nay vừa cảm nhận vẻ xanh lâu năm của làng.' },
  { id: 'model/den-lang-sen', name: 'Đền làng Sen · phỏng dựng', eye: [-230, -370], tour360: tour('node178'),
    note: 'Đền làng Sen nằm trong không gian gần sân vận động và cây đa, tạo một nhịp dừng yên tĩnh. Đây là điểm gắn với đời sống tín ngưỡng và ký ức cộng đồng của làng. Khung cảnh đang được phỏng dựng nên tốt nhất bạn hãy đối chiếu thêm khi tới thực địa.' },
  { id: fountainSite.id, name: 'Hồ phun nước', position: unproject(fountainSite.center), eye: fountainSite.eye, tour360: tour('node158'),
    note: 'Hồ phun nước là góc vui mắt với tia nước, hoa sen và những mảng cây xanh quanh bờ. Mặt nước mở ra khung cảnh nhẹ nhàng giữa khu di tích, thích hợp để dừng chân hóng gió. Hãy thử đổi góc nhìn từ xa đến gần để cảm nhận hồ “thay áo” theo từng khung hình.' },
  { id: 'way/446762236', name: 'Nhà văn hóa Kim Liên', eye: [373, 395], labelHeight: 8,
    note: 'Nhà văn hóa Kim Liên là nơi góp phần giữ nhịp sinh hoạt chung của cộng đồng. Tòa nhà có thể đón các hoạt động văn hóa, gặp gỡ và chia sẻ những câu chuyện đời sống làng. Hình dáng trong bản tham quan được phỏng dựng từ khuôn viên nên chưa thể hiện mọi chi tiết thực tế.' },
  { id: 'lang-sen', name: 'Làng Sen Quê Bác', position: origin, eye: [0, 16],
    mapsUrl: 'https://maps.app.goo.gl/6HNV7NbQZ4jLYAFt6',
    note: 'Làng Sen là quê hương gắn với tuổi thơ và cuộc đời Chủ tịch Hồ Chí Minh. Ngôi làng hôm nay vẫn giữ nét bình dị với nhà, cây, ao và nhịp sống cộng đồng đan xen. Từ điểm mở đầu này, bạn có thể đi theo nhiều hướng để gặp từng câu chuyện nhỏ của làng.' },
  { id: 'nut-re-ql46', name: 'Nút rẽ Quốc lộ 46', position: [105.5651961,18.6849095], eye: [1013,-1121],
    note: 'Nút rẽ Quốc lộ 46 là điểm nhận diện tuyến vào khu di tích Kim Liên. Từ đây, bạn có thể đổi nhịp từ đường quốc lộ sang lối dẫn về Làng Sen. Khi di chuyển thực tế, hãy quan sát biển báo và tình hình giao thông tại chỗ.' },
  { id: 'bai-xe', name: 'Bãi xe Làng Sen', position: [105.5553694,18.673063],
    eye: langSenParkingSite.eye, target: langSenParkingSite.target, tour360: tour('node67'),
    note: 'Bãi xe Làng Sen thoáng rộng với những dải cây xanh chia khoảng đỗ thành các hàng dễ nhận biết. Từ đây, bạn có thể quan sát nhịp xe ra vào bến rồi bắt đầu chuyến dạo quanh làng. Cây, ô đỗ và mật độ xe trong cảnh được phục dựng minh họa theo góc nhìn tham khảo.' }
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
      note ??= `${place.name} là một điểm dừng trong hành trình khám phá Làng Sen. Bạn có thể quan sát cảnh quanh đó, nghỉ chân và chọn địa điểm kế tiếp trên bản đồ. Khi tới thực địa, hãy theo biển chỉ dẫn để nhận rõ vị trí và đường đi.`;
    } else if (place.photoUrl) {
      note ??= `${place.name} giữ một góc nhìn đặc biệt để bạn làm quen với cảnh vật. Điểm này thiên về góc chụp nên không phải lúc nào cũng nằm ngay tại công trình. Hãy tiếp tục khám phá các địa điểm lân cận để có cái nhìn đầy đủ hơn.`;
    } else if (source) {
      note ??= `${place.name} là một điểm dừng đáng ghé trong không gian Làng Sen. Không gian hiện lên với dáng vẻ quê nhà giản dị, thân thuộc. Bạn hãy dành thời gian quan sát và đọc thêm nguồn tham khảo để hiểu câu chuyện phía sau địa điểm.`;
    }

    const anchor = project(position), eye = place.eye ?? anchor;
    if (!map.canWalk(...eye)) throw Object.assign(new Error(`Điểm đứng tại ${place.name} không nằm trên đất trống.`),
      { point: eye, placeId: place.id });
    const [lon, lat] = position;
    const mapsUrl = place.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(7)},${lon.toFixed(7)}`;
    return { ...place, position, eye, anchor, target: place.target ?? anchor, labelHeight, mapsUrl, source, note };
  });
}
