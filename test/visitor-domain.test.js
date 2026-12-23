import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatVisitCount,
  normalizeGuideQuizAttempts,
  normalizeGuideQuizStats,
  normalizeSenQuestionUsers,
  normalizeTourSeries,
  normalizeTourStats,
  normalizeTourUsers,
  normalizeVisitActivity,
  normalizeVisitFeatures,
  normalizeVisitPlaces,
  normalizeVisitSeries,
  normalizeVisitStats,
  visitCounterAutoCloseDelay
} from '../src/visitor-domain.js';

test('visit counters preserve bigint totals and normalize RPC rows', () => {
  assert.deepEqual(normalizeVisitStats([{
    today_visits: '17',
    total_visits: '9007199254740993',
    unique_visitors: '42'
  }]), {
    todayVisits: 17n,
    totalVisits: 9007199254740993n,
    uniqueVisitors: 42n
  });

  test('tour stats normalize postgres bigint and numeric RPC values', () => {
    assert.deepEqual(normalizeTourStats([{
      total_sessions: '9007199254740993',
      total_distance_meters: '1234.5',
      average_duration_seconds: '45.2',
      average_distance_meters: '321.4',
      walking_sessions: '8',
      flying_sessions: '5',
      anonymous_sessions: '7'
    }]), {
      totalSessions: 9007199254740993n,
      totalDistanceMeters: 1234.5,
      averageDurationSeconds: 45.2,
      averageDistanceMeters: 321.4,
      walkingSessions: 8n,
      flyingSessions: 5n,
      anonymousSessions: 7n
    });
    assert.deepEqual(normalizeTourSeries([
      { day: '2026-12-03', sessions: 2, distance_meters: '500.25' }
    ]), [{ day: '2026-12-03', sessions: 2n, distanceMeters: 500.25 }]);
  });
  assert.match(formatVisitCount(12840n), /12[.\s]840/);
});

test('visit series sorts days and rejects negative counts', () => {
  assert.deepEqual(normalizeVisitSeries([
    { day: '2026-12-03', visits: 5 },
    { day: '2026-12-02', visits: '3' }
  ]), [
    { day: '2026-12-02', visits: 3n },
    { day: '2026-12-03', visits: 5n }
  ]);
  assert.throws(
    () => normalizeVisitStats({ today_visits: -1, total_visits: 0, unique_visitors: 0 }),
    /không thể âm/
  );
});

test('visit activity normalizes aggregate usage without exposing sessions', () => {
  assert.deepEqual(normalizeVisitActivity([{
    active_sessions: '4',
    total_active_seconds: '315',
    average_active_seconds: '78.75',
    visited_sessions: '3',
    average_visited_places: '2.50'
  }]), {
    activeSessions: 4n,
    totalActiveSeconds: 315n,
    averageActiveSeconds: 78.75,
    visitedSessions: 3n,
    averageVisitedPlaces: 2.5
  });
  assert.deepEqual(normalizeVisitFeatures([
    { feature: 'walk', usage_count: '3' },
    { feature: 'feedback', usage_count: '8' }
  ]), [
    { feature: 'feedback', usageCount: 8n },
    { feature: 'walk', usageCount: 3n }
  ]);
  assert.deepEqual(normalizeVisitPlaces([
    { place_id: 'way/1', session_count: '2' },
    { place_id: 'way/2', session_count: '5' }
  ]), [
    { placeId: 'way/2', sessionCount: 5n },
    { placeId: 'way/1', sessionCount: 2n }
  ]);
});

test('guide quiz analytics normalize aggregate scores and attempt history', () => {
  assert.deepEqual(normalizeGuideQuizStats([{
    total_attempts: '5',
    completed_attempts: '4',
    average_correct: '0.70',
    perfect_attempts: '2'
  }]), {
    totalAttempts: 5n,
    completedAttempts: 4n,
    averageCorrect: 0.7,
    perfectAttempts: 2n
  });
  assert.deepEqual(normalizeGuideQuizAttempts([
    {
      question_count: 5,
      correct_count: 3,
      started_at: '2026-12-23T03:00:00Z',
      completed_at: null
    },
    {
      question_count: 5,
      correct_count: 5,
      started_at: '2026-12-23T04:00:00Z',
      completed_at: '2026-12-23T04:01:00Z'
    }
  ]), [
    {
      questionCount: 5,
      correctCount: 5,
      startedAt: '2026-12-23T04:00:00Z',
      completedAt: '2026-12-23T04:01:00Z'
    },
    {
      questionCount: 5,
      correctCount: 3,
      startedAt: '2026-12-23T03:00:00Z',
      completedAt: null
    }
  ]);
});

test('Sen analytics normalize per-user question totals without question text', () => {
  assert.deepEqual(normalizeSenQuestionUsers([
    {
      user_id: 'user-1',
      display_name: 'An',
      email: 'an@example.com',
      question_count: '12',
      recent_question_count: '3',
      last_asked_at: '2026-12-23T03:00:00Z'
    },
    {
      user_id: 'user-2',
      display_name: 'Bình',
      email: null,
      question_count: '4',
      recent_question_count: '4',
      last_asked_at: '2026-12-23T04:00:00Z'
    }
  ]), [
    {
      userId: 'user-2',
      displayName: 'Bình',
      email: '',
      questionCount: 4n,
      recentQuestionCount: 4n,
      lastAskedAt: '2026-12-23T04:00:00Z'
    },
    {
      userId: 'user-1',
      displayName: 'An',
      email: 'an@example.com',
      questionCount: 12n,
      recentQuestionCount: 3n,
      lastAskedAt: '2026-12-23T03:00:00Z'
    }
  ]);
});

test('tour users retain authenticated and guest movement totals', () => {
  const rows = normalizeTourUsers([
    {
      participant_id: 'guest-1',
      user_id: null,
      visitor_id: 'visitor-1',
      display_name: 'Khách Sen',
      email: null,
      is_authenticated: false,
      total_sessions: '3',
      total_duration_seconds: '420.5',
      total_distance_meters: '1250.25',
      walking_sessions: '2',
      flying_sessions: '1',
      anonymous_sessions: '3',
      last_seen_at: '2026-12-04T02:00:00Z'
    },
    {
      participant_id: 'user-1',
      user_id: 'user-1',
      visitor_id: 'visitor-2',
      display_name: 'Lan',
      email: 'lan@example.com',
      is_authenticated: true,
      total_sessions: '1',
      total_duration_seconds: '60',
      total_distance_meters: '500',
      walking_sessions: '1',
      flying_sessions: '0',
      anonymous_sessions: '0',
      last_seen_at: '2026-12-03T02:00:00Z'
    }
  ]);
  assert.equal(rows[0].displayName, 'Khách Sen');
  assert.equal(rows[0].authenticated, false);
  assert.equal(rows[0].totalSessions, 3n);
  assert.equal(rows[0].totalDistanceMeters, 1250.25);
  assert.equal(rows[1].email, 'lan@example.com');
  assert.equal(rows[1].authenticated, true);
});

test('visit counter auto-close delay validates configurable seconds', () => {
  assert.equal(visitCounterAutoCloseDelay(), 3000);
  assert.equal(visitCounterAutoCloseDelay('1.5'), 1500);
  assert.throws(() => visitCounterAutoCloseDelay('0'), /lớn hơn 0/);
  assert.throws(() => visitCounterAutoCloseDelay('sớm'), /lớn hơn 0/);
});
