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

export function normalizeVisitActivity(data) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new TypeError('Không có dữ liệu thời gian hoạt động.');
  return {
    activeSessions: count(row.active_sessions),
    totalActiveSeconds: count(row.total_active_seconds),
    averageActiveSeconds: decimal(row.average_active_seconds, 'Thời gian hoạt động trung bình'),
    visitedSessions: count(row.visited_sessions),
    averageVisitedPlaces: decimal(row.average_visited_places, 'Số địa điểm trung bình')
  };
}

export function normalizeVisitFeatures(data = []) {
  return data.map(row => ({
    feature: String(row.feature ?? ''),
    usageCount: count(row.usage_count)
  })).sort((a, b) =>
    Number(b.usageCount - a.usageCount) ||
    a.feature.localeCompare(b.feature)
  );
}

export function normalizeVisitPlaces(data = []) {
  return data.map(row => ({
    placeId: String(row.place_id ?? ''),
    sessionCount: count(row.session_count)
  })).sort((a, b) =>
    Number(b.sessionCount - a.sessionCount) ||
    a.placeId.localeCompare(b.placeId)
  );
}

export function normalizeGuideQuizStats(data) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new TypeError('Không có dữ liệu giải đố hướng dẫn viên.');
  return {
    totalAttempts: count(row.total_attempts),
    completedAttempts: count(row.completed_attempts),
    averageCorrect: decimal(row.average_correct, 'Tỷ lệ trả lời đúng'),
    perfectAttempts: count(row.perfect_attempts)
  };
}

export function normalizeGuideQuizAttempts(data = []) {
  return data.map(row => ({
    questionCount: Number(row.question_count),
    correctCount: Number(row.correct_count),
    startedAt: String(row.started_at ?? ''),
    completedAt: row.completed_at ? String(row.completed_at) : null
  })).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function normalizeSenQuestionUsers(data = []) {
  return data.map(row => ({
    userId: String(row.user_id ?? ''),
    displayName: String(row.display_name ?? 'Thành viên Vi Vu'),
    email: row.email ? String(row.email) : '',
    questionCount: count(row.question_count),
    recentQuestionCount: count(row.recent_question_count),
    lastAskedAt: String(row.last_asked_at ?? '')
  })).sort((a, b) =>
    Number(b.recentQuestionCount - a.recentQuestionCount) ||
    Number(b.questionCount - a.questionCount) ||
    b.lastAskedAt.localeCompare(a.lastAskedAt)
  );
}

const llmNumber = value => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

// Rows come from admin_llm_usage (day × kind × provider × model); `today` is a YYYY-MM-DD in Asia/Ho_Chi_Minh.
export function summarizeLlmUsage(data = [], today = '') {
  const totals = { calls: 0, failures: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, todayCostUsd: 0, unpricedCalls: 0 };
  const groups = new Map();
  for (const row of data) {
    const item = {
      calls: llmNumber(row.call_count),
      failures: llmNumber(row.failure_count),
      inputTokens: llmNumber(row.input_tokens),
      outputTokens: llmNumber(row.output_tokens),
      costUsd: llmNumber(row.cost_usd),
      unpricedCalls: llmNumber(row.unpriced_call_count)
    };
    const key = `${row.provider}\u0000${row.model}\u0000${row.kind}`;
    const group = groups.get(key) ?? {
      provider: String(row.provider ?? ''),
      model: String(row.model ?? ''),
      kind: String(row.kind ?? ''),
      calls: 0, failures: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, unpricedCalls: 0,
      lastCalledAt: ''
    };
    for (const field of Object.keys(item)) {
      group[field] += item[field];
      totals[field] += item[field];
    }
    if (String(row.day) === today) totals.todayCostUsd += item.costUsd;
    const last = String(row.last_called_at ?? '');
    if (last > group.lastCalledAt) group.lastCalledAt = last;
    groups.set(key, group);
  }
  const rows = [...groups.values()].sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls);
  return { totals, rows };
}

const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
export const formatUsd = value => usdFormatter.format(llmNumber(value));

export function visitCounterAutoCloseDelay(rawSeconds) {
  if (rawSeconds === undefined || rawSeconds === null || String(rawSeconds).trim() === '') return 3000;
  const seconds = Number(rawSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error('VITE_VISIT_COUNTER_AUTO_CLOSE_SECONDS phải là số giây lớn hơn 0.');
  }
  return seconds * 1000;
}

function decimal(value, label) {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new RangeError(`${label} không thể âm hoặc không hợp lệ.`);
  }
  return parsed;
}

export function normalizeTourStats(data) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new TypeError('Không có dữ liệu thống kê chuyến tham quan.');
  return {
    totalSessions: count(row.total_sessions),
    totalDistanceMeters: decimal(row.total_distance_meters, 'Tổng quãng đường'),
    averageDurationSeconds: decimal(row.average_duration_seconds, 'Thời gian trung bình'),
    averageDistanceMeters: decimal(row.average_distance_meters, 'Quãng đường trung bình'),
    walkingSessions: count(row.walking_sessions),
    flyingSessions: count(row.flying_sessions),
    anonymousSessions: count(row.anonymous_sessions)
  };
}

export function normalizeTourSeries(data = []) {
  return [...data]
    .map(row => ({
      day: String(row.day),
      sessions: count(row.sessions),
      distanceMeters: decimal(row.distance_meters, 'Quãng đường theo ngày')
    }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export function normalizeTourUsers(data = []) {
  return [...data]
    .map(row => ({
      participantId: String(row.participant_id ?? ''),
      userId: row.user_id || null,
      visitorId: row.visitor_id || null,
      displayName: String(row.display_name ?? 'Du khách Làng Sen'),
      email: row.email ? String(row.email) : '',
      authenticated: row.is_authenticated === true,
      totalSessions: count(row.total_sessions),
      totalDurationSeconds: decimal(row.total_duration_seconds, 'Tổng thời gian người vi vu'),
      totalDistanceMeters: decimal(row.total_distance_meters, 'Tổng quãng đường người vi vu'),
      walkingSessions: count(row.walking_sessions),
      flyingSessions: count(row.flying_sessions),
      anonymousSessions: count(row.anonymous_sessions),
      lastSeenAt: String(row.last_seen_at ?? '')
    }))
    .sort((a, b) =>
      b.totalDistanceMeters - a.totalDistanceMeters ||
      b.lastSeenAt.localeCompare(a.lastSeenAt)
    );
}
