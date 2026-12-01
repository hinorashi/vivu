import satelliteUrl from '../assets/sentinel.png';

const names = {
  A: 'A · Pin nhanh',
  B: 'B · Lớp góp ý',
  C: 'C · Nhật ký cộng đồng'
};
const samples = [
  { x: 49, y: 43, title: 'Cổng phụ đang thiếu', body: 'Có một lối vào nhỏ bên phải bến xe, chưa thấy trong bản đồ 3D.', author: 'Người dùng ẩn danh', kind: 'Chưa dựng', color: 'orange' },
  { x: 35, y: 66, title: 'Xác nhận vị trí giếng', body: 'Nên đối chiếu lại khoảng cách giữa giếng và bờ ao.', author: 'Minh Anh', kind: 'Cần xác minh', color: 'blue' },
  { x: 64, y: 58, title: 'Thêm biển chỉ dẫn', body: 'Có biển hướng đến nhà lưu niệm ở khúc đường này.', author: 'Hoài Nam', kind: 'Bổ sung', color: 'green' }
];
const root = document.querySelector('#prototype-root');
const params = new URLSearchParams(location.search);
let variant = ['A', 'B', 'C'].includes(params.get('variant')) ? params.get('variant') : 'A';
let selected = 0;
let drafting = false;

function shell(content, variantName) {
  return `
    <header class="app-header">
      <a class="brand" href="./"><img src="./lotus.svg" alt=""><span>Vi Vu · Làng Sen</span></a>
      <div class="header-actions"><button type="button" class="soft">Đổi lớp bản đồ</button><button type="button" class="primary" data-action="compose">＋ Góp ý trực tiếp</button></div>
    </header>
    <main class="prototype-page ${variantName.toLowerCase()}">
      ${content}
    </main>
  `;
}

function mapMarkup({ compact = false, pins = true } = {}) {
  return `
    <section class="map-surface ${compact ? 'compact' : ''}" aria-label="Bản đồ góp ý">
      <img class="satellite" src="${satelliteUrl}" alt="Ảnh vệ tinh khu di tích Kim Liên">
      <div class="map-vignette"></div>
      <div class="map-label label-a">Nhà bái đường</div>
      <div class="map-label label-b">Cổng tam quan</div>
      <div class="map-label label-c">Hồ phun nước</div>
      ${pins ? samples.map((item, index) => `
        <button type="button" class="feedback-pin ${item.color} ${index === selected ? 'selected' : ''}" style="--x:${item.x}%;--y:${item.y}%" data-pin="${index}" aria-label="${item.title}">
          <span>${index + 1}</span>
        </button>
      `).join('') : ''}
      <div class="map-key">
        <span><i class="orange"></i> Chưa dựng</span>
        <span><i class="blue"></i> Cần xác minh</span>
        <span><i class="green"></i> Bổ sung</span>
      </div>
      <div class="map-tools">
        <button type="button" data-action="locate" aria-label="Về khu di tích">⌖</button>
        <button type="button" data-action="zoom-in" aria-label="Phóng to">＋</button>
        <button type="button" data-action="zoom-out" aria-label="Thu nhỏ">−</button>
      </div>
    </section>
  `;
}

function composer({ place = 'Vị trí vừa chọn', expanded = false } = {}) {
  return `
    <section class="composer ${expanded ? 'expanded' : ''}" aria-label="Gửi góp ý">
      <div class="composer-top"><span class="avatar">V</span><div><strong>Góp ý tại ${place}</strong><small>Google · Công khai sau duyệt</small></div><button type="button" data-action="close">×</button></div>
      <textarea rows="${expanded ? 4 : 2}" placeholder="Bạn nhìn thấy gì ở vị trí này? Nên bổ sung hoặc sửa phần nào?"></textarea>
      <div class="suggestions"><button type="button">Thiếu địa điểm</button><button type="button">Sai vị trí</button><button type="button">Sai mô hình</button><button type="button">Nguồn tham khảo</button></div>
      <div class="composer-actions"><label><input type="checkbox"> Ẩn danh</label><button type="button" class="private">Gửi riêng</button><button type="button" class="primary" data-action="send">Gửi góp ý</button></div>
    </section>
  `;
}

function card(item, index, active = false) {
  return `
    <article class="thread-card ${active ? 'active' : ''}" data-card="${index}">
      <div class="thread-meta"><span class="kind ${item.color}">${item.kind}</span><span>2 giờ trước</span></div>
      <h2>${item.title}</h2>
      <p>${item.body}</p>
      <footer><span class="avatar small">${item.author === 'Người dùng ẩn danh' ? 'Ẩ' : item.author[0]}</span><span>${item.author}</span><button type="button">Trả lời · 2</button></footer>
    </article>
  `;
}

function renderA() {
  root.innerHTML = shell(`
    <div class="A-wrap">
      ${mapMarkup()}
      <aside class="pin-preview">
        <div class="preview-handle"></div>
        <div class="preview-title"><span class="preview-number">${selected + 1}</span><div><small>Góp ý trên bản đồ</small><h1>${samples[selected].title}</h1></div></div>
        <p>${samples[selected].body}</p>
        <div class="preview-meta"><span>${samples[selected].author}</span><span>Đang chờ 1 nguồn đối chiếu</span></div>
        <button type="button" class="primary wide" data-action="reply">Mở thảo luận</button>
      </aside>
      ${drafting ? composer({ place: 'điểm vừa chọn' }) : ''}
      <div class="hint-chip">Bấm vào bản đồ để thả một ghim góp ý</div>
    </div>
  `, 'A');
}

function renderB() {
  root.innerHTML = shell(`
    <div class="B-wrap">
      <aside class="layer-panel">
        <div class="eyebrow">LỚP THÔNG TIN</div>
        <h1>Góp ý là một lớp của bản đồ</h1>
        <p>Giữ ngữ cảnh địa lý luôn hiện; dùng bộ lọc để đọc đúng nhóm vấn đề.</p>
        <div class="layer-list">
          <label><input type="checkbox" checked><span><i class="orange"></i>Địa điểm chưa dựng</span><b>12</b></label>
          <label><input type="checkbox" checked><span><i class="blue"></i>Cần xác minh</span><b>8</b></label>
          <label><input type="checkbox" checked><span><i class="green"></i>Đề xuất cải tiến</span><b>21</b></label>
          <label><input type="checkbox"><span><i class="gray"></i>Đã hoàn tất</span><b>34</b></label>
        </div>
        <div class="mini-activity"><strong>Hoạt động gần đây</strong><p>Minh Anh đã thêm một nguồn cho “Giếng Cốc”.</p><p>Admin đã duyệt “Cổng phụ đang thiếu”.</p></div>
      </aside>
      <div class="layer-map-wrap">
        ${mapMarkup()}
        ${drafting ? composer({ place: 'tọa độ 18.6750, 105.5560', expanded: true }) : `<div class="layer-instruction"><b>Chế độ duyệt lớp góp ý</b><span>Bấm ghim để đọc · Bấm ô trống để thêm</span></div>`}
      </div>
    </div>
  `, 'B');
}

function renderC() {
  root.innerHTML = shell(`
    <div class="C-wrap">
      ${mapMarkup({ compact: true })}
      <aside class="journal">
        <div class="journal-heading">
          <div><div class="eyebrow">NHẬT KÝ CỘNG ĐỒNG</div><h1>Cùng kiểm chứng Làng Sen</h1></div>
          <button type="button" data-action="compose">＋ Thêm ghim</button>
        </div>
        <div class="journal-tabs"><button class="active" type="button">Gần đây</button><button type="button">Theo tôi</button><button type="button">Đang theo dõi</button></div>
        <div class="thread-list">${samples.map((item, index) => card(item, index, index === selected)).join('')}</div>
      </aside>
      ${drafting ? composer({ place: 'góp ý mới', expanded: true }) : ''}
    </div>
  `, 'C');
}

function render() {
  document.body.dataset.variant = variant;
  if (variant === 'A') renderA();
  if (variant === 'B') renderB();
  if (variant === 'C') renderC();
  document.querySelector('#prototype-label').textContent = names[variant];
  document.querySelector('#prototype-label').href = `?variant=${variant}`;
  bind();
}

function bind() {
  root.querySelectorAll('[data-pin]').forEach(pin => {
    pin.onclick = () => { selected = Number(pin.dataset.pin); drafting = false; render(); };
  });
  root.querySelectorAll('[data-card]').forEach(item => {
    item.onclick = event => {
      if (event.target.closest('button')) return;
      selected = Number(item.dataset.card); render();
    };
  });
  root.querySelectorAll('[data-action="compose"],[data-action="reply"]').forEach(button => {
    button.onclick = () => { drafting = true; render(); };
  });
  root.querySelectorAll('[data-action="close"]').forEach(button => {
    button.onclick = () => { drafting = false; render(); };
  });
  root.querySelectorAll('[data-action="send"]').forEach(button => {
    button.onclick = () => {
      drafting = false;
      window.alert('Prototype: chưa gửi dữ liệu. Trong sản phẩm, bước này sẽ yêu cầu đăng nhập và đưa vào hàng duyệt.');
      render();
    };
  });
  const map = root.querySelector('.map-surface');
  map.onclick = event => {
    if (event.target.closest('button')) return;
    drafting = true;
    selected = Math.min(samples.length - 1, Math.max(0, selected));
    render();
  };
}

document.querySelectorAll('.prototype-switcher button').forEach(button => {
  button.onclick = () => {
    const keys = Object.keys(names), current = keys.indexOf(variant);
    variant = keys[(current + Number(button.dataset.step) + keys.length) % keys.length];
    history.replaceState(null, '', `?variant=${variant}`);
    render();
  };
});
window.addEventListener('keydown', event => {
  if (event.target.matches('input,textarea,[contenteditable]')) return;
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  document.querySelector(`[data-step="${event.key === 'ArrowLeft' ? -1 : 1}"]`).click();
});
render();
