const groups = {
  guests: [
    'Khách Ghé Làng Sen',
    'Du Khách Say Nắng',
    'Du Khách Dạo Chơi',
    'Du Khách Bình Yên',
    'Bạn Sen Đồng Hành',
    'Bạn Nhỏ Đi Lạc',
    'Tôi Bị Lạc',
    'Khách Nhỏ Vi Vu',
    'Người Qua Quê Bác',
    'Bạn Ghé Thăm',
    'Khách Vui Vẻ'
  ],
  travel: [
    'Chân Trời Mới',
    'Ba Lô Phương Xa',
    'Cần Người Dẫn Đường',
    'Cần Người Bao Ăn',
    'Cần Người Mời Nước',
    'Dấu Chân Vi Vu',
    'Chuyến Đi Nhỏ',
    'Hành Trang Gọn Gàng',
    'Bản Đồ Trong Tay',
    'Bước Chân Tù Mù',
    'Người Săn Nắng',
    'Người Mê Đường Quê',
    'Dạo Phố Bình Yên',
    'Chiếc Ô Xanh',
    'Cà Phê Dọc Đường',
    'Túi Mây Lang Thang'
  ],
  faraway: [
    'Người Từ Phương Xa',
    'Lữ Khách Phương Xa',
    'Khách Đường Xa',
    'Bước Chân Lạc Lối',
    'Bàn Chân Không Mỏi',
    'Gió Từ Đảo Xa',
    'Mây Trên Lối Cũ',
    'Nắng Sau Chân Đồi',
    'Dặm Đường Gió Mát',
    'Quán Nhỏ Ven Đường',
    'Người Về Từ Xa',
    'Khách Từ Miền Nam',
    'Bạn Từ Miền Xa',
    'Tiếng Vẫy Phương Xa',
    'Bước Chân Xa Nhà'
  ],
  lotus: [
    'Sen Hồng Phương Xa',
    'Cánh Sen Vi Vu',
    'Cánh Sen Lấm Bùn',
    'Bông Sen Dạo Chơi',
    'Hương Sen Ngày Mới',
    'Sen Trắng Trong Nắng',
    'Hạt Sen Lữ Hành',
    'Hạt Sen Bị Mốc',
    'Mầm Sen Tò Mò',
    'Ánh Sen Trên Nước',
    'Gió Qua Hồ Sen',
    'Lá Sen Che Nắng',
    'Nụ Sen Về Quê',
    'Sen Nhỏ Thong Dong',
    'Đóa Sen Phương Xa'
  ]
};

export const visitorNameGroups = Object.freeze(
  Object.fromEntries(
    Object.entries(groups).map(([theme, names]) => [theme, Object.freeze([...names])])
  )
);

export const visitorNames = Object.freeze(
  Object.values(visitorNameGroups).flat()
);

const legacyVisitorNamePattern = /^Du khách [0-9a-f]{4}$/iu;

export function isLegacyRandomVisitorName(value) {
  return legacyVisitorNamePattern.test(String(value ?? '').trim());
}

export function randomVisitorName(previous = '', random = Math.random) {
  if (!visitorNames.length) {
    throw new Error('Danh sách tên du khách chưa được cấu hình.');
  }
  const candidates = visitorNames.filter(name => name !== String(previous ?? '').trim());
  const pool = candidates.length ? candidates : visitorNames;
  const roll = Number(random());
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
    throw new RangeError('Hàm chọn ngẫu nhiên tên du khách phải trả về số từ 0 đến dưới 1.');
  }
  return pool[Math.floor(roll * pool.length)];
}
