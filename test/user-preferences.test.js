import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultUserPreferences,
  normalizeUserPreferences,
  userPreferencesFromStorage
} from '../src/user-preferences.js';

test('normalizes account preferences and rejects unsupported values', () => {
  assert.deepEqual(normalizeUserPreferences({
    layer: 'imaginary',
    autoRotate: 'no',
    music: false,
    sceneMotion: true,
    labels: {
      places: true,
      feedback: false,
      visitors: 'yes'
    }
  }), {
    layer: 'satellite',
    autoRotate: true,
    music: false,
    sceneMotion: true,
    labels: {
      places: true,
      feedback: false,
      visitors: true
    }
  });
});

test('loads aggregate preferences without losing valid legacy settings', () => {
  const saved = userPreferencesFromStorage({
    preferencesRaw: JSON.stringify({
      layer: 'plan',
      autoRotate: false,
      sceneMotion: false
    }),
    labelPreferencesRaw: JSON.stringify({
      places: true,
      feedback: false,
      visitors: false
    }),
    musicRaw: 'false'
  });

  assert.equal(saved.error, null);
  assert.deepEqual(saved.preferences, {
    layer: 'plan',
    autoRotate: false,
    music: false,
    sceneMotion: false,
    labels: {
      places: true,
      feedback: false,
      visitors: false
    }
  });
});

test('returns defaults and reports malformed local preferences', () => {
  const saved = userPreferencesFromStorage({
    preferencesRaw: '{broken',
    labelPreferencesRaw: null,
    musicRaw: null
  });

  assert.ok(saved.error instanceof SyntaxError);
  assert.deepEqual(saved.preferences, defaultUserPreferences);
});

test('reads legacy flat label preferences from an existing profile', () => {
  assert.deepEqual(normalizeUserPreferences({
    places: true,
    feedback: false,
    visitors: true
  }), {
    ...defaultUserPreferences,
    labels: {
      places: true,
      feedback: false,
      visitors: true
    }
  });
});
