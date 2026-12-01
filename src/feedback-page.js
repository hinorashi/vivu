import dataUrl from '../lang-sen.geo.json?url';
import satelliteUrl from '../assets/sentinel.png';
import graphData from '../assets/place-graph.json';
import {
  FeedbackValidationError,
  feedbackScopes,
  publicFeedbackTarget,
  validateFeedback
} from './feedback-domain.js';

const $ = selector => document.querySelector(selector);
const form = $('#feedback-form');
const config = {
  apiUrl: import.meta.env.VITE_FEEDBACK_API_URL?.trim() ?? '',
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '',
  facebookAppId: import.meta.env.VITE_FACEBOOK_APP_ID?.trim() ?? ''
};
const state = { identity: null, map: null, places: [] };
const params = new URLSearchParams(location.search);

const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function loadScript(src, id) {
  if (document.getElementById(id)) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Không tải được ${src}.`));
    document.head.append(script);
  });
}

function decodeJwt(token) {
  try {
    const base64 = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    return JSON.parse(decodeURIComponent(atob(base64).split('').map(char =>
      `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')));
  } catch {
    return {};
  }
}

function setIdentity(identity) {
  state.identity = identity;
  $('#signed-in').hidden = !identity;
  $('#auth-actions').hidden = Boolean(identity);
  $('#login-status').textContent = identity
    ? `Đã xác thực bằng ${identity.provider === 'google' ? 'Google' : 'Facebook'}.`
    : 'Chọn một tài khoản Google hoặc Facebook.';
  if (identity) $('#signed-in-name').textContent = identity.name || 'Tài khoản đã xác thực';
  $('#submit-feedback').disabled = !identity;
  $('#submit-feedback').textContent = identity ? 'Gửi phản hồi' : 'Đăng nhập để gửi phản hồi';
}

async function initialiseAuth() {
  if (config.googleClientId) {
    try {
      await loadScript('https://accounts.google.com/gsi/client', 'google-identity-script');
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: response => {
          const profile = decodeJwt(response.credential);
          setIdentity({
            provider: 'google',
            token: response.credential,
            name: profile.name || 'Tài khoản Google'
          });
        }
      });
      window.google.accounts.id.renderButton($('#google-login'), {
        theme: 'outline',
        size: 'medium',
        shape: 'rectangular',
        text: 'signin_with',
        locale: 'vi'
      });
    } catch (error) {
      console.error(error);
      $('#google-login').textContent = 'Google đăng nhập không khả dụng.';
    }
  } else {
    $('#google-login').innerHTML = '<button class="social" type="button" disabled>Google chưa cấu hình</button>';
  }

  const facebook = $('#facebook-login');
  if (!config.facebookAppId) {
    facebook.disabled = true;
    facebook.textContent = 'Facebook chưa cấu hình';
    return;
  }
  await loadScript('https://connect.facebook.net/vi_VN/sdk.js', 'facebook-sdk-script');
  window.FB.init({ appId: config.facebookAppId, cookie: false, xfbml: false, version: 'v24.0' });
  facebook.onclick = () => {
    window.FB.login(response => {
      if (response.status !== 'connected') return;
      window.FB.api('/me', { fields: 'name,email' }, profile => {
        setIdentity({
          provider: 'facebook',
          token: response.authResponse.accessToken,
          name: profile.name || 'Tài khoản Facebook'
        });
      });
    }, { scope: 'public_profile,email' });
  };
}

async function loadMap() {
  const mapResult = fetch(dataUrl).then(async response => {
    if (!response.ok) throw new Error(`Không tải được dữ liệu bản đồ (${response.status}).`);
    return response.json();
  });
  const imageResult = new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Không tải được ảnh vệ tinh.'));
    image.src = satelliteUrl;
  });
  const [data, image] = await Promise.all([mapResult, imageResult]);
  const [west, south, east, north] = data.bbox;
  state.map = { west, south, east, north };
  state.places = graphData.nodes
    .filter(node => node.provider === 'vivu' && node.kind === 'place')
    .map(node => ({ id: node.placeId, name: node.label }));

  const placeSelect = $('#place');
  placeSelect.replaceChildren(new Option('Chọn một địa điểm…', ''));
  for (const place of state.places) placeSelect.add(new Option(place.name, place.id));
  const selectedPlace = params.get('place');
  if (state.places.some(place => place.id === selectedPlace)) placeSelect.value = selectedPlace;

  const canvas = $('#location-map');
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  $('#map-loading').hidden = true;

  const initialLatitude = Number(params.get('lat'));
  const initialLongitude = Number(params.get('lon'));
  if (Number.isFinite(initialLatitude) && Number.isFinite(initialLongitude)
    && params.has('lat') && params.has('lon')) {
    setLocation(initialLongitude, initialLatitude);
  } else {
    setLocation((west + east) / 2, (south + north) / 2);
  }
}

function setLocation(longitude, latitude) {
  $('#latitude').value = String(latitude);
  $('#longitude').value = String(longitude);
  $('#location-output').textContent = `${latitude.toFixed(6)}° B · ${longitude.toFixed(6)}° Đ`;
  if (!state.map) return;
  const pin = $('#location-pin');
  pin.style.left = `${(longitude - state.map.west) / (state.map.east - state.map.west) * 100}%`;
  pin.style.top = `${(state.map.north - latitude) / (state.map.north - state.map.south) * 100}%`;
  pin.hidden = false;
}

function selectedScope() {
  return form.elements.scope.value;
}

function scopeLabel(scope) {
  return feedbackScopes.find(item => item.id === scope)?.label ?? 'Phản hồi';
}

function updateScope() {
  const scope = selectedScope();
  $('#place-fields').hidden = scope !== 'place';
  $('#location-fields').hidden = scope !== 'location';
  $('#place').required = scope === 'place';
  const selectedPlace = state.places.find(place => place.id === $('#place').value);
  $('#feed-context').textContent = scope === 'place' && selectedPlace
    ? `Phản hồi đã duyệt về ${selectedPlace.name}.`
    : scope === 'place'
      ? 'Phản hồi đã duyệt về các địa điểm Vi Vu.'
      : scope === 'location'
        ? 'Phản hồi đã duyệt về các vị trí cần bổ sung trên bản đồ.'
        : 'Phản hồi đã duyệt về toàn hệ thống.';
  loadPublicFeedback();
}

async function loadPublicFeedback() {
  const list = $('#public-list');
  if (!config.apiUrl) {
    list.replaceChildren(element(
      'p',
      'Chưa cấu hình dịch vụ phản hồi. Quản trị viên cần thiết lập Google Apps Script theo hướng dẫn trong README.',
      'config-warning'
    ));
    return;
  }
  list.replaceChildren(element('p', 'Đang tải…', 'empty'));
  const query = new URLSearchParams({ action: 'list', scope: selectedScope() });
  if (selectedScope() === 'place' && $('#place').value) query.set('target', $('#place').value);
  try {
    const result = await requestJsonp(`${config.apiUrl}?${query}`);
    if (!result.success) throw new Error(result.message || `Lỗi ${result.status || 'không xác định'}`);
    renderFeedback(result.items ?? []);
  } catch (error) {
    console.error(error);
    list.replaceChildren(element('p', `Không tải được phản hồi công khai: ${error.message}`, 'error'));
  }
}

function requestJsonp(baseUrl) {
  return new Promise((resolve, reject) => {
    const callback = `vivuFeedbackCallback_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    const separator = baseUrl.includes('?') ? '&' : '?';
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Dịch vụ phản hồi quá thời gian chờ.'));
    }, 15000);
    function cleanup() {
      window.clearTimeout(timeout);
      script.remove();
      delete window[callback];
    }
    window[callback] = result => {
      cleanup();
      resolve(result);
    };
    script.src = `${baseUrl}${separator}prefix=${encodeURIComponent(callback)}`;
    script.onerror = () => {
      cleanup();
      reject(new Error('Không kết nối được Google Apps Script.'));
    };
    document.head.append(script);
  });
}

function renderFeedback(items) {
  const list = $('#public-list');
  list.replaceChildren();
  if (!items.length) {
    list.append(element('p', `Chưa có góp ý ${scopeLabel(selectedScope()).toLocaleLowerCase('vi')} nào được duyệt.`, 'empty'));
    return;
  }
  for (const item of items) {
    const card = element('article', undefined, 'feedback-card');
    if (item.scope === 'place') {
      const place = state.places.find(candidate => candidate.id === item.placeId);
      card.append(element('span', place?.name ?? 'Địa điểm Vi Vu', 'location-tag'));
    } else if (item.scope === 'location') {
      card.append(element('span', `${Number(item.latitude).toFixed(5)}° B · ${Number(item.longitude).toFixed(5)}° Đ`, 'location-tag'));
    }
    card.append(element('h3', item.title), element('p', item.content));
    const footer = element('footer');
    const date = new Date(item.createdAt);
    footer.append(
      element('span', item.displayName || 'Người dùng Vi Vu'),
      element('time', Number.isNaN(date.valueOf()) ? '' : date.toLocaleDateString('vi-VN'))
    );
    card.append(footer);
    list.append(card);
  }
}

function collectFeedback() {
  return validateFeedback({
    scope: selectedScope(),
    visibility: form.elements.visibility.value,
    title: form.elements.title.value,
    content: form.elements.content.value,
    anonymous: form.elements.anonymous.checked,
    placeId: form.elements.placeId.value,
    latitude: form.elements.latitude.value,
    longitude: form.elements.longitude.value
  });
}

form.addEventListener('change', event => {
  if (event.target.name === 'scope') updateScope();
  if (event.target.id === 'place') updateScope();
});
$('#content').addEventListener('input', event => {
  $('#content-count').textContent = `${event.target.value.length} / 3000`;
  $('#content-error').textContent = '';
});
$('#location-map').addEventListener('click', event => {
  if (!state.map) return;
  const rect = event.currentTarget.getBoundingClientRect();
  const longitude = state.map.west
    + (event.clientX - rect.left) / rect.width * (state.map.east - state.map.west);
  const latitude = state.map.north
    - (event.clientY - rect.top) / rect.height * (state.map.north - state.map.south);
  setLocation(longitude, latitude);
});
$('#location-map').tabIndex = 0;
$('#location-map').addEventListener('keydown', event => {
  if (!state.map || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const step = event.shiftKey ? .0001 : .00002;
  let latitude = Number($('#latitude').value);
  let longitude = Number($('#longitude').value);
  if (event.key === 'ArrowUp') latitude += step;
  if (event.key === 'ArrowDown') latitude -= step;
  if (event.key === 'ArrowLeft') longitude -= step;
  if (event.key === 'ArrowRight') longitude += step;
  latitude = Math.min(18.70, Math.max(18.66, latitude));
  longitude = Math.min(105.58, Math.max(105.54, longitude));
  setLocation(longitude, latitude);
});
$('#refresh-feedback').onclick = loadPublicFeedback;

$('#logout').onclick = () => {
  window.google?.accounts.id.disableAutoSelect();
  if (state.identity?.provider === 'facebook') window.FB?.logout(() => {});
  setIdentity(null);
};

form.addEventListener('submit', async event => {
  event.preventDefault();
  $('#form-status').className = 'form-status';
  $('#form-status').textContent = '';
  $('#content-error').textContent = '';
  if (!state.identity) {
    $('#form-status').textContent = 'Hãy đăng nhập trước khi gửi phản hồi.';
    $('#form-status').classList.add('error');
    return;
  }
  if (!config.apiUrl) {
    $('#form-status').textContent = 'Dịch vụ phản hồi chưa được cấu hình. Chưa có dữ liệu nào được gửi đi.';
    $('#form-status').classList.add('error');
    return;
  }

  let feedback;
  try {
    feedback = collectFeedback();
  } catch (error) {
    if (error instanceof FeedbackValidationError && error.field === 'content') {
      $('#content-error').textContent = error.message;
      $('#content').focus();
    } else {
      $('#form-status').textContent = error.message;
      $('#form-status').classList.add('error');
    }
    return;
  }

  $('#submit-feedback').disabled = true;
  $('#submit-feedback').textContent = 'Đang gửi…';
  try {
    const response = await fetch(config.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({
        action: 'create',
        ...feedback,
        target: publicFeedbackTarget(feedback),
        provider: state.identity.provider,
        token: state.identity.token,
        website: $('#website').value
      })
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || `Lỗi ${response.status}`);
    $('#form-status').classList.add('success');
    $('#form-status').textContent = result.status === 'approved'
      ? 'Đã gửi và công khai. Cảm ơn bạn đã đóng góp.'
      : feedback.visibility === 'private'
        ? 'Đã gửi riêng cho quản trị viên. Cảm ơn bạn.'
        : 'Đã gửi. Phản hồi sẽ xuất hiện sau khi quản trị viên duyệt.';
    $('#title').value = '';
    $('#content').value = '';
    $('#content-count').textContent = '0 / 3000';
    loadPublicFeedback();
  } catch (error) {
    console.error(error);
    $('#form-status').classList.add('error');
    $('#form-status').textContent = `Không gửi được phản hồi: ${error.message}`;
  } finally {
    $('#submit-feedback').disabled = !state.identity;
    $('#submit-feedback').textContent = 'Gửi phản hồi';
  }
});

const requestedScope = params.get('scope');
if (feedbackScopes.some(item => item.id === requestedScope)) {
  form.querySelector(`[name="scope"][value="${requestedScope}"]`).checked = true;
}
updateScope();
initialiseAuth().catch(error => {
  console.error(error);
  $('#login-status').textContent = 'Không khởi động được đăng nhập xã hội.';
});
loadMap().then(updateScope).catch(error => {
  console.error(error);
  $('#map-loading').hidden = false;
  $('#map-loading').textContent = `Không tải được bản đồ: ${error.message}`;
  $('#place').replaceChildren(new Option('Không tải được danh sách điểm đến', ''));
});
