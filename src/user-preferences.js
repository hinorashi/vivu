import {
  defaultLabelPreferences,
  normalizeLabelPreferences,
  parseLabelPreferences
} from './overlay-labels.js';

export const defaultUserPreferences = Object.freeze({
  layer: 'satellite',
  autoRotate: true,
  music: true,
  sceneMotion: true,
  labels: defaultLabelPreferences
});

export function normalizeUserPreferences(value) {
  const preferences = value && typeof value === 'object' ? value : {};
  return Object.freeze({
    layer: preferences.layer === 'plan' ? 'plan' : defaultUserPreferences.layer,
    autoRotate: typeof preferences.autoRotate === 'boolean'
      ? preferences.autoRotate
      : defaultUserPreferences.autoRotate,
    music: typeof preferences.music === 'boolean'
      ? preferences.music
      : defaultUserPreferences.music,
    sceneMotion: typeof preferences.sceneMotion === 'boolean'
      ? preferences.sceneMotion
      : defaultUserPreferences.sceneMotion,
    labels: normalizeLabelPreferences(preferences.labels ?? preferences)
  });
}

export function userPreferencesFromStorage({
  preferencesRaw,
  labelPreferencesRaw,
  musicRaw
}) {
  let aggregateError = null;
  let aggregate = {};
  if (preferencesRaw) {
    try {
      aggregate = JSON.parse(preferencesRaw);
    } catch (error) {
      aggregateError = error;
    }
  }
  const legacyLabels = parseLabelPreferences(labelPreferencesRaw);
  return {
    preferences: normalizeUserPreferences({
      ...aggregate,
      labels: aggregate.labels ?? legacyLabels.preferences,
      music: typeof aggregate.music === 'boolean'
        ? aggregate.music
        : musicRaw !== 'false'
    }),
    error: aggregateError || legacyLabels.error
  };
}
