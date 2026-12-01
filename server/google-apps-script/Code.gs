const FEEDBACK_SHEET = 'Feedback';
const HEADERS = [
  'ID', 'Created at', 'Scope', 'Visibility', 'Status', 'Title', 'Content',
  'Place ID', 'Latitude', 'Longitude', 'Provider', 'Subject ID', 'Name',
  'Email', 'Anonymous', 'Moderation'
];
const DEFAULT_BLOCKED_TERMS = [
  'đụ má', 'đm', 'đéo', 'cái lồn', 'clgt', 'dmm',
  'ngu ngốc', 'đồ ngốc', 'vô liêm sỉ'
];

function setupFeedbackSheet() {
  const sheet = getSheet_();
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  sheet.setFrozenRows(1);
  sheet.getRange('E:E').setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(['pending', 'approved', 'rejected', 'received'], true)
      .build()
  );
  sheet.autoResizeColumns(1, HEADERS.length);
  sheet.setColumnWidths(6, 2, 280);
  sheet.toast('Đã tạo Sheet phản hồi. Duyệt công khai bằng cột Status.');
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Vi Vu Feedback')
    .addItem('Chuẩn bị bảng phản hồi', 'setupFeedbackSheet')
    .addToUi();
}

function doGet(event) {
  try {
    if (event.parameter.action !== 'list') return publicResponse_(event, { success: true, service: 'vivu-feedback' });
    const rows = getApprovedRows_(event.parameter.scope, event.parameter.target);
    return publicResponse_(event, { success: true, items: rows });
  } catch (error) {
    return publicResponse_(event, { success: false, message: publicError_(error), status: 500 });
  }
}

function doPost(event) {
  try {
    const payload = JSON.parse(event.postData.contents || '{}');
    if (payload.website) throw new Error('Phản hồi không hợp lệ.');
    if (payload.action !== 'create') throw new Error('Hành động không hợp lệ.');

    const feedback = validatePayload_(payload);
    const identity = verifyIdentity_(payload.provider, payload.token);
    enforceRateLimit_(payload.provider, identity.subject);

    const moderation = moderateText_(feedback.title + '\n' + feedback.content);
    let status = feedback.visibility === 'private' ? 'received'
      : autoApproveEnabled_() && !moderation.flagged ? 'approved' : 'pending';
    const id = Utilities.getUuid();
    const row = [
      id,
      new Date().toISOString(),
      feedback.scope,
      feedback.visibility,
      status,
      feedback.title,
      feedback.content,
      feedback.placeId,
      feedback.latitude,
      feedback.longitude,
      identity.provider,
      identity.subject,
      identity.name,
      identity.email,
      feedback.anonymous,
      moderation.flagged ? moderation.reasons.join(', ') : ''
    ];

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      getSheet_().appendRow(row);
    } finally {
      lock.releaseLock();
    }
    return respond_({ success: true, id, status });
  } catch (error) {
    console.error(error);
    return respond_({ success: false, message: publicError_(error) }, 400);
  }
}

function validatePayload_(payload) {
  const scope = String(payload.scope || '');
  const visibility = String(payload.visibility || '');
  const title = String(payload.title || '').trim();
  const content = String(payload.content || '').trim();
  if (!['system', 'place', 'location'].includes(scope)) throw new Error('Loại phản hồi không hợp lệ.');
  if (!['public', 'private'].includes(visibility)) throw new Error('Cách gửi không hợp lệ.');
  if (title.length < 3 || title.length > 120) throw new Error('Tiêu đề phải có từ 3 đến 120 ký tự.');
  if (content.length < 10 || content.length > 3000) throw new Error('Nội dung phải có từ 10 đến 3000 ký tự.');

  const placeId = scope === 'place' ? String(payload.placeId || '').trim() : '';
  if (scope === 'place' && !placeId) throw new Error('Chưa chọn địa điểm.');
  const latitude = scope === 'location' ? Number(payload.latitude) : '';
  const longitude = scope === 'location' ? Number(payload.longitude) : '';
  if (scope === 'location' && (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < 18.66 || latitude > 18.70
    || longitude < 105.54 || longitude > 105.58)) {
    throw new Error('Vị trí nằm ngoài phạm vi bản đồ Vi Vu.');
  }
  return { scope, visibility, title, content, placeId, latitude, longitude, anonymous: payload.anonymous === true };
}

function verifyIdentity_(provider, token) {
  if (!token) throw new Error('Thiếu thông tin đăng nhập.');
  if (provider === 'google') return verifyGoogle_(token);
  if (provider === 'facebook') return verifyFacebook_(token);
  throw new Error('Nhà cung cấp đăng nhập không hợp lệ.');
}

function verifyGoogle_(token) {
  const clientId = property_('GOOGLE_CLIENT_ID');
  const response = UrlFetchApp.fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token),
    { muteHttpExceptions: true }
  );
  const profile = parseJson_(response, 'Xác thực Google thất bại.');
  const now = Math.floor(Date.now() / 1000);
  if (profile.aud !== clientId || Number(profile.exp) <= now
    || !['accounts.google.com', 'https://accounts.google.com'].includes(profile.iss)) {
    throw new Error('Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn.');
  }
  return {
    provider: 'google',
    subject: String(profile.sub),
    name: String(profile.name || 'Người dùng Google'),
    email: String(profile.email || '')
  };
}

function verifyFacebook_(token) {
  const appId = property_('FACEBOOK_APP_ID');
  const appSecret = property_('FACEBOOK_APP_SECRET');
  const debugResponse = UrlFetchApp.fetch(
    'https://graph.facebook.com/debug_token?input_token=' + encodeURIComponent(token)
      + '&access_token=' + encodeURIComponent(appId + '|' + appSecret),
    { muteHttpExceptions: true }
  );
  const debug = parseJson_(debugResponse, 'Xác thực Facebook thất bại.').data;
  const now = Math.floor(Date.now() / 1000);
  if (!debug || !debug.is_valid || String(debug.app_id) !== appId
    || !debug.user_id || (debug.expires_at && Number(debug.expires_at) <= now)) {
    throw new Error('Phiên đăng nhập Facebook không hợp lệ hoặc đã hết hạn.');
  }
  const profileResponse = UrlFetchApp.fetch(
    'https://graph.facebook.com/v24.0/me?fields=id,name,email&access_token=' + encodeURIComponent(token),
    { muteHttpExceptions: true }
  );
  const profile = parseJson_(profileResponse, 'Không đọc được hồ sơ Facebook.');
  if (String(profile.id) !== String(debug.user_id)) throw new Error('Hồ sơ Facebook không khớp.');
  return {
    provider: 'facebook',
    subject: String(profile.id),
    name: String(profile.name || 'Người dùng Facebook'),
    email: String(profile.email || '')
  };
}

function moderateText_(text) {
  const custom = String(PropertiesService.getScriptProperties().getProperty('BLOCKED_TERMS') || '')
    .split(',')
    .map(term => term.trim())
    .filter(Boolean);
  const terms = custom.length ? custom : DEFAULT_BLOCKED_TERMS;
  const normalised = String(text).toLocaleLowerCase('vi');
  const reasons = terms.filter(term => normalised.includes(term.toLocaleLowerCase('vi')));
  return { flagged: reasons.length > 0, reasons };
}

function getApprovedRows_(scope, target) {
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  return values
    .filter(row => row[3] === 'public' && row[4] === 'approved')
    .filter(row => !scope || row[2] === scope)
    .filter(row => !target || row[2] !== 'place' || row[7] === target)
    .reverse()
    .slice(0, 100)
    .map(row => ({
      id: row[0],
      createdAt: row[1] instanceof Date ? row[1].toISOString() : new Date(row[1]).toISOString(),
      scope: row[2],
      title: row[5],
      content: row[6],
      placeId: row[7] || null,
      latitude: row[8] ? Number(row[8]) : null,
      longitude: row[9] ? Number(row[9]) : null,
      displayName: row[14] === true || String(row[14]).toLocaleLowerCase('vi') === 'true'
        ? 'Người dùng ẩn danh'
        : row[12]
    }));
}

function getSheet_() {
  const sheetId = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  const spreadsheet = sheetId ? SpreadsheetApp.openById(sheetId) : SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('Chưa liên kết Google Sheet.');
  return spreadsheet.getSheetByName(FEEDBACK_SHEET) || spreadsheet.insertSheet(FEEDBACK_SHEET);
}

function enforceRateLimit_(provider, subject) {
  const cache = CacheService.getScriptCache();
  const key = 'feedback-' + Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    provider + ':' + subject
  ).map(byte => (byte < 0 ? byte + 256 : byte).toString(16).padStart(2, '0')).join('');
  if (cache.get(key)) throw new Error('Bạn vừa gửi phản hồi. Hãy thử lại sau ít nhất một phút.');
  cache.put(key, '1', 60);
}

function autoApproveEnabled_() {
  return String(PropertiesService.getScriptProperties().getProperty('AUTO_APPROVE') || 'false')
    .toLocaleLowerCase() === 'true';
}

function property_(key) {
  const value = PropertiesService.getScriptProperties().getProperty(key);
  if (!value) throw new Error('Dịch vụ phản hồi chưa cấu hình ' + key + '.');
  return value;
}

function parseJson_(response, message) {
  const json = JSON.parse(response.getContentText() || '{}');
  if (response.getResponseCode() >= 400 || json.error) throw new Error(message);
  return json;
}

function publicError_(error) {
  const message = String(error && error.message || 'Lỗi hệ thống.');
  return /GOOGLE_CLIENT_ID|FACEBOOK_APP_|SHEET_ID|not configured/.test(message)
    ? 'Dịch vụ chưa được quản trị viên cấu hình đầy đủ.'
    : message;
}

function respond_(data, status) {
  if (status && data.success === false) data.status = status;
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function publicResponse_(event, data) {
  const prefix = String(event.parameter.prefix || '');
  if (!prefix) return respond_(data, data.status);
  if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(prefix)) {
    return respond_({ success: false, message: 'JSONP callback không hợp lệ.' }, 400);
  }
  return ContentService
    .createTextOutput(prefix + '(' + JSON.stringify(data) + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}
