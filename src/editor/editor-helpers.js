// Hàm thuần cho Live Editor: tìm kiếm tăng dần, đọc tọa độ và trạng thái chạm đất.

export function foldText(text) {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

const number = '(-?\\d+(?:\\.\\d+)?)';
const pair = new RegExp(`^\\s*${number}\\s*(?:[,;]\\s*|\\s+)${number}\\s*$`);

// "x, z" theo mét; "vĩ độ, kinh độ" hoặc "kinh độ, vĩ độ" quanh Nghệ An được nhận là WGS84.
export function parseCoordinates(query) {
  const match = pair.exec(query ?? '');
  if (!match) return null;
  const [a, b] = [Number(match[1]), Number(match[2])];
  const lat = value => value >= 17 && value <= 20, lon = value => value >= 104 && value <= 108;
  if (lat(a) && lon(b)) return { kind: 'lonlat', lonLat: [b, a] };
  if (lon(a) && lat(b)) return { kind: 'lonlat', lonLat: [a, b] };
  return { kind: 'metres', point: [a, b] };
}

// Mọi từ khóa phải khớp; ưu tiên khớp đúng id, đầu id, đầu tên rồi đầu từ.
export function rankSearch(entries, query, limit = 12) {
  const needle = foldText(query).trim();
  const tokens = needle.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const ranked = [];
  for (const entry of entries) {
    const id = foldText(entry.id), label = foldText(entry.label);
    const haystack = `${label} ${id} ${foldText(entry.detail)}`;
    if (!tokens.every(token => haystack.includes(token))) continue;
    const score = id === needle ? 0 : id.startsWith(needle) ? 1 : label.startsWith(needle) ? 2
      : label.split(/[\s/-]+/).some(word => word.startsWith(tokens[0])) ? 3 : 4;
    ranked.push({ entry, score });
  }
  ranked.sort((a, b) => a.score - b.score || a.entry.label.length - b.entry.label.length || a.entry.label.localeCompare(b.entry.label, 'vi'));
  return ranked.slice(0, limit).map(item => item.entry);
}

export function groundContact(bottom, tolerance = .03) {
  if (!Number.isFinite(bottom)) return null;
  if (Math.abs(bottom) <= tolerance) return { tone: 'ok', text: 'Chạm đất' };
  return bottom > 0
    ? { tone: 'float', text: `Lơ lửng ${bottom.toFixed(2)} m` }
    : { tone: 'sink', text: `Lún ${(-bottom).toFixed(2)} m` };
}
