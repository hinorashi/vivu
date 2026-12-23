export const visitFeatureKeys = Object.freeze([
  'walk',
  'fly',
  'tour360',
  'feedback',
  'minimap'
]);

const visitFeatureSet = new Set(visitFeatureKeys);
const placeIdPattern = /^[A-Za-z0-9][A-Za-z0-9/_:-]{0,119}$/;

function validPlaceId(placeId) {
  return typeof placeId === 'string' && placeIdPattern.test(placeId);
}

export function createVisitActivityBuffer({
  now = () => performance.now(),
  visible = true,
  idleAfterMs = 60_000,
  placeDwellMs = 8_000,
  initialSnapshot = null
} = {}) {
  let clock = now();
  let activeUntil = clock + idleAfterMs;
  let pageVisible = Boolean(visible);
  let activeMs = Math.min(
    604_800,
    Math.max(0, Math.floor(Number(initialSnapshot?.activeSeconds) || 0))
  ) * 1000;
  let selectedPlace = null;
  let selectedPlaceMs = 0;
  let selectedPlaceQualified = false;
  const featureCounts = new Map(
    visitFeatureKeys
      .map(key => [
        key,
        Math.min(1000, Math.max(0, Math.floor(Number(initialSnapshot?.featureCounts?.[key]) || 0)))
      ])
      .filter(([, count]) => count > 0)
  );
  const visitedPlaceIds = new Set(
    (Array.isArray(initialSnapshot?.visitedPlaceIds) ? initialSnapshot.visitedPlaceIds : [])
      .filter(validPlaceId)
      .slice(0, 100)
  );

  function accrue(nextClock = now()) {
    if (nextClock < clock) {
      clock = nextClock;
      return;
    }
    if (pageVisible) {
      const activeEnd = Math.min(nextClock, activeUntil);
      const elapsed = Math.max(0, activeEnd - clock);
      activeMs = Math.min(604_800_000, activeMs + elapsed);
      if (selectedPlace && !selectedPlaceQualified) {
        selectedPlaceMs += elapsed;
        if (selectedPlaceMs >= placeDwellMs) {
          visitedPlaceIds.add(selectedPlace);
          selectedPlaceQualified = true;
        }
      }
    }
    clock = nextClock;
  }

  function interact() {
    const at = now();
    accrue(at);
    activeUntil = at + idleAfterMs;
  }

  function setVisible(nextVisible) {
    const at = now();
    accrue(at);
    pageVisible = Boolean(nextVisible);
    if (pageVisible) activeUntil = at + idleAfterMs;
  }

  function selectPlace(placeId) {
    accrue();
    if (!validPlaceId(placeId)) {
      throw new TypeError('Mã địa điểm trong thống kê không hợp lệ.');
    }
    selectedPlace = placeId;
    selectedPlaceMs = 0;
    selectedPlaceQualified = visitedPlaceIds.has(placeId);
  }

  function feature(featureKey) {
    if (!visitFeatureSet.has(featureKey)) {
      throw new TypeError(`Loại tính năng thống kê không hỗ trợ: ${featureKey}.`);
    }
    featureCounts.set(featureKey, (featureCounts.get(featureKey) ?? 0) + 1);
  }

  function snapshot() {
    accrue();
    return {
      activeSeconds: Math.floor(activeMs / 1000),
      featureCounts: Object.fromEntries(featureCounts),
      visitedPlaceIds: [...visitedPlaceIds]
    };
  }

  return {
    feature,
    interact,
    selectPlace,
    setVisible,
    snapshot
  };
}
