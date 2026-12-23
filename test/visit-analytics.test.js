import test from 'node:test';
import assert from 'node:assert/strict';
import { createVisitActivityBuffer } from '../src/visit-analytics.js';

test('visit activity counts only visible time before the idle cutoff', () => {
  let time = 0;
  const activity = createVisitActivityBuffer({ now: () => time });

  time = 59_000;
  assert.equal(activity.snapshot().activeSeconds, 59);
  time = 120_000;
  assert.equal(activity.snapshot().activeSeconds, 60);

  activity.interact();
  time = 125_500;
  assert.equal(activity.snapshot().activeSeconds, 65);
});

test('visit activity pauses in background tabs', () => {
  let time = 0;
  const activity = createVisitActivityBuffer({ now: () => time });

  time = 10_000;
  activity.setVisible(false);
  time = 70_000;
  activity.setVisible(true);
  time = 75_000;

  assert.equal(activity.snapshot().activeSeconds, 15);
});

test('places qualify once they remain selected for active dwell time', () => {
  let time = 0;
  const activity = createVisitActivityBuffer({ now: () => time });

  activity.selectPlace('way/241936043');
  time = 7_999;
  assert.deepEqual(activity.snapshot().visitedPlaceIds, []);
  time = 8_000;
  assert.deepEqual(activity.snapshot().visitedPlaceIds, ['way/241936043']);

  activity.selectPlace('model/ho-phun-nuoc');
  time = 10_000;
  activity.setVisible(false);
  time = 100_000;
  activity.setVisible(true);
  time = 106_000;
  assert.deepEqual(activity.snapshot().visitedPlaceIds, [
    'way/241936043',
    'model/ho-phun-nuoc'
  ]);
});

test('visit activity snapshots aggregate feature use and reject unknown data', () => {
  let time = 0;
  const activity = createVisitActivityBuffer({ now: () => time });

  activity.feature('walk');
  activity.feature('walk');
  activity.feature('tour360');
  time = 2_900;
  const first = activity.snapshot();
  first.featureCounts.walk = 99;
  assert.deepEqual(activity.snapshot(), {
    activeSeconds: 2,
    featureCounts: { walk: 2, tour360: 1 },
    visitedPlaceIds: []
  });
  assert.throws(() => activity.feature('camera-move'), /không hỗ trợ/);
  assert.throws(() => activity.selectPlace('<script>'), /không hợp lệ/);
});

test('visit activity resumes absolute counters after a tab reload', () => {
  let time = 20_000;
  const activity = createVisitActivityBuffer({
    now: () => time,
    initialSnapshot: {
      activeSeconds: 30,
      featureCounts: { walk: 2, feedback: 1, invalid: 99 },
      visitedPlaceIds: ['way/241936043', '<invalid>']
    }
  });

  activity.feature('walk');
  time = 22_500;
  assert.deepEqual(activity.snapshot(), {
    activeSeconds: 32,
    featureCounts: { walk: 3, feedback: 1 },
    visitedPlaceIds: ['way/241936043']
  });
});
