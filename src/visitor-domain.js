const countFormatter = new Intl.NumberFormat('vi-VN');

function count(value) {
  if (value === null || value === undefined || value === '') return 0n;
  const parsed = BigInt(String(value));
  if (parsed < 0n) throw new RangeError('Số lượt truy cập không thể âm.');
  return parsed;
}

export function normalizeVisitStats(data) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new TypeError('Không có dữ liệu thống kê lượt truy cập.');
  return {
    todayVisits: count(row.today_visits),
    totalVisits: count(row.total_visits),
    uniqueVisitors: count(row.unique_visitors)
  };
}

export function normalizeVisitSeries(data = []) {
  return [...data]
    .map(row => ({
      day: String(row.day),
      visits: count(row.visits)
    }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export function formatVisitCount(value) {
  return countFormatter.format(count(value));
}
