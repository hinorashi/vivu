export const labelPreferencesKey = 'vivu-label-preferences';

export const defaultLabelPreferences = Object.freeze({
  places: false,
  feedback: true,
  visitors: true
});

export function normalizeLabelPreferences(value) {
  const preferences = value && typeof value === 'object' ? value : {};
  return Object.freeze({
    places: typeof preferences.places === 'boolean' ? preferences.places : defaultLabelPreferences.places,
    feedback: typeof preferences.feedback === 'boolean' ? preferences.feedback : defaultLabelPreferences.feedback,
    visitors: typeof preferences.visitors === 'boolean' ? preferences.visitors : defaultLabelPreferences.visitors
  });
}

export function parseLabelPreferences(raw) {
  if (!raw) return { preferences: { ...defaultLabelPreferences }, error: null };
  try {
    return { preferences: normalizeLabelPreferences(JSON.parse(raw)), error: null };
  } catch (error) {
    return { preferences: { ...defaultLabelPreferences }, error };
  }
}

export function placeLabelsVisible({ enabled, wide, mode }) {
  return enabled && !wide && ['overview', 'walk', 'fly'].includes(mode);
}
