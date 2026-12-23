import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import dataUrl from '../lang-sen.geo.json?url';
import satelliteUrl from '../assets/sentinel.png';
import { project, readMap, unproject } from './map.js';
import { sceneEdits } from './scene-edits.js';
import { isSceneEditsEmpty, normalizeSceneEdits } from './scene-edits-domain.js';
import { readPlaces } from './places.js';
import { fountainSite } from './village-layout.js';
import { createLandscapeSkeleton } from './landscape-skeleton.js';
import { createSceneGrowth } from './scene-growth.js';
import { readArrival } from './arrival.js';
import { advanceBody, advanceToTarget, locomotionState, movementSpeed, northUpOffset, overviewAutoRotateDelay, panOverview, targetMarkerKind, travelerCameraPosition, travelerCameraZoom, travelerHeading } from './navigation.js';
import { bodyClearOfActors, collisionBody } from './collision.js';
import { wind } from './models/scenery.js';
import { openTour } from './tour-link.js';
import graphData from '../assets/place-graph.json';
import { createPlaceGraph } from './place-graph.js';
import { groupReferences, referenceItem } from './reference-links.js';
import { createFeedbackMap } from './feedback-map.js';
import { installKeyboardShortcuts, shortcutDefinitions } from './keyboard-shortcuts.js';
import { toast } from './toast.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { createVisitTracker, setupVisitCounter, trackVisitCounter } from './visitor-counter.js';
import { visitCounterAutoCloseDelay } from './visitor-domain.js';
import { isLegacyRandomVisitorName, randomVisitorName } from './visitor-name-config.js';
import {
  createMinimapView,
  drawMinimap,
  minimapFitSpan,
  minimapPointContains,
  minimapToWorld
} from './minimap.js';
import {
  backgroundMusicPreferenceKey,
  createBackgroundMusic,
  musicTracksFromAssets
} from './background-music.js';
import {
  labelPreferencesKey,
  placeLabelsVisible as arePlaceLabelsVisible
} from './overlay-labels.js';
import {
  defaultUserPreferences,
  normalizeUserPreferences,
  userPreferencesFromStorage
} from './user-preferences.js';
import {
  createLatestOperation,
  distanceBetweenPositions,
  formatTourAccountMetrics,
  formatTourDistance,
  formatTourDuration,
  nearestTourParticipants,
  onlineRosterLimit,
  normalizeTravelerName
} from './online-tour-domain.js';

const $ = selector => document.querySelector(selector);
const canvas = $('#scene'), status = $('#status'), about = $('#about');
const viewButtons = [...document.querySelectorAll('[data-view]')];
const coordinateMap = $('#coords-map');
const mapPanels = [...document.querySelectorAll('.map-disclosure-toolbar > details')];
const mapDisclosures = $('.map-disclosures');
const mobileLayout = matchMedia('(max-width: 700px)');
const placeDetail = $('#place-detail');
const title = $('.title');
const infoPaneToggle = $('#info-pane-toggle');
const infoPaneToggleIcon = infoPaneToggle.querySelector('use');
const tourGuestNameKey = 'vivu-tour-guest-name';
const tourVisitorKey = 'vivu-tour-visitor-id';
const tourAuthReturnKey = 'vivu-tour-auth-return';
const musicToggle = $('#background-music-toggle');
const musicControls = $('#music-controls');
const musicPlayButton = $('#music-play');
const musicDownloadLink = $('#music-download');
const backgroundMusicAssets = import.meta.glob([
  '../music/**/*.[mM][pP]3',
  '../music/**/*.[oO][gG][gG]',
  '../music/**/*.[wW][aA][vV]',
  '../music/**/*.[mM]4[aA]',
  '../music/**/*.[aA][aA][cC]',
  '../music/**/*.[fF][lL][aA][cC]',
  '../music/**/*.[wW][eE][bB][mM]'
],
  { eager: true, query: '?url', import: 'default' }
);
const backgroundMusicTracks = musicTracksFromAssets(backgroundMusicAssets);

function showMusicState(state) {
  const hasTracks = state.track !== null;
  musicToggle.disabled = !hasTracks;
  musicControls.hidden = !state.enabled;
  musicToggle.setAttribute('aria-pressed', String(state.enabled));
  musicToggle.querySelector('span').textContent = hasTracks
    ? state.enabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'
    : 'Chưa có nhạc nền';
  musicToggle.title = hasTracks
    ? state.enabled
    ? 'Đang bật nhạc nền; có thể phát cùng lúc camera bắt đầu tự xoay'
    : 'Bật nhạc nền và hiện bộ điều khiển'
    : 'Thêm tệp nhạc vào thư mục music rồi build lại trang';
  if (!hasTracks) {
    musicDownloadLink.removeAttribute('href');
    return;
  }
  const playLabel = `${state.playing ? 'Tạm dừng' : 'Phát'} “${state.track.title}”`;
  musicPlayButton.setAttribute('aria-label', playLabel);
  musicPlayButton.setAttribute('aria-pressed', String(state.playing));
  musicPlayButton.title = playLabel;
  musicPlayButton.querySelector('use').setAttribute('href', state.playing ? '#pause-icon' : '#play-icon');
  musicDownloadLink.href = state.track.url;
  musicDownloadLink.download = state.track.filename;
  const downloadLabel = `Tải “${state.track.title}”`;
  musicDownloadLink.setAttribute('aria-label', downloadLabel);
  musicDownloadLink.title = downloadLabel;
  musicControls.setAttribute('aria-label', `Điều khiển nhạc nền: ${state.track.title}`);
}

const backgroundMusic = createBackgroundMusic({
  tracks: backgroundMusicTracks,
  onStateChange: showMusicState,
  onError(error, { track }) {
    console.error(`Không mở được nhạc nền “${track?.title ?? 'không xác định'}”.`, error);
    toast.error('Không phát được bài nhạc này. Thử bài kế hoặc tải lại trang nhé.');
  }
});

let localUserPreferences = { ...defaultUserPreferences };
try {
  const saved = userPreferencesFromStorage({
    labelPreferencesRaw: localStorage.getItem(labelPreferencesKey),
    musicRaw: localStorage.getItem(backgroundMusicPreferenceKey)
  });
  localUserPreferences = saved.preferences;
  if (saved.error) {
    console.warn('Không đọc được tùy chọn đã lưu.', saved.error);
    toast.warning('Tùy chọn đã lưu không hợp lệ. Vi Vu sẽ dùng thiết lập mặc định cho phần bị lỗi.');
  }
} catch (error) {
  console.warn('Không đọc được tùy chọn đã lưu.', error);
  toast.warning('Không đọc được tùy chọn trên thiết bị. Vi Vu sẽ dùng thiết lập mặc định.');
}
let activeUserPreferences = normalizeUserPreferences(localUserPreferences);
let musicEnabled = activeUserPreferences.music;
function persistLocalUserPreferences(preferences) {
  const normalized = normalizeUserPreferences(preferences);
  localUserPreferences = normalizeUserPreferences({
    music: normalized.music,
    labels: normalized.labels
  });
  try {
    localStorage.setItem(labelPreferencesKey, JSON.stringify(localUserPreferences.labels));
    localStorage.setItem(backgroundMusicPreferenceKey, String(localUserPreferences.music));
  } catch (error) {
    console.warn('Không lưu được tùy chọn trên thiết bị.', error);
    toast.error('Không lưu được tùy chọn trên thiết bị.');
  }
}
let persistActiveUserPreferences = persistLocalUserPreferences;
function updateActiveUserPreferences(patch) {
  activeUserPreferences = normalizeUserPreferences({
    ...activeUserPreferences,
    ...patch,
    labels: patch.labels ?? activeUserPreferences.labels
  });
  void persistActiveUserPreferences(activeUserPreferences);
}
backgroundMusic.setEnabled(musicEnabled);

musicToggle.onclick = () => {
  musicEnabled = !musicEnabled;
  backgroundMusic.setEnabled(musicEnabled);
  updateActiveUserPreferences({ music: musicEnabled });
};
musicPlayButton.onclick = () => { void backgroundMusic.togglePlayback(); };
$('#music-previous').onclick = () => { void backgroundMusic.previous(); };
$('#music-next').onclick = () => { void backgroundMusic.next(); };

document.querySelectorAll('[data-app-version]').forEach(element => {
  element.textContent = import.meta.env.VITE_APP_VERSION;
});

const panelResize = new ResizeObserver(() => {
  const summaries = mapPanels.map(panel => panel.querySelector('summary').getBoundingClientRect().bottom);
  const feedbackHeight = $('#place-feedback-link').getBoundingClientRect().height;
  const available = $('.controls').getBoundingClientRect().top - Math.max(...summaries) - feedbackHeight - 20;
  mapDisclosures.style.setProperty('--map-panel-height', `${Math.max(0, available)}px`);
});
[$('.title'), $('.controls'), $('#place-feedback-link'), canvas].forEach(element => panelResize.observe(element));

function closeMapPanels() {
  mapPanels.forEach(panel => { panel.open = false; });
}
function setInfoPaneCollapsed(collapsed) {
  const isCollapsed = mobileLayout.matches && collapsed;
  title.classList.toggle('info-pane-collapsed', isCollapsed);
  infoPaneToggle.setAttribute('aria-expanded', String(!isCollapsed));
  const label = `${isCollapsed ? 'Hiện' : 'Ẩn'} bảng thông tin địa điểm`;
  infoPaneToggle.setAttribute('aria-label', label);
  infoPaneToggle.title = label;
  infoPaneToggleIcon.setAttribute('href', isCollapsed ? '#eye-icon' : '#eye-off-icon');
  if (isCollapsed) closeMapPanels();
}
// Trên điện thoại chỉ mở một nhóm nguồn mỗi lần; màn rộng vẫn mở sẵn mọi nhóm.
function syncReferenceGroups() {
  for (const panel of document.querySelectorAll('#reference-list details')) {
    if (mobileLayout.matches) panel.name = 'reference-group'; else panel.removeAttribute('name');
    panel.open = !mobileLayout.matches;
  }
}
function resetPlaceDetail() {
  closeMapPanels();
  placeDetail.open = !mobileLayout.matches;
  syncReferenceGroups();
  setInfoPaneCollapsed(false);
}
resetPlaceDetail();
mobileLayout.addEventListener('change', resetPlaceDetail);
infoPaneToggle.addEventListener('click', () => {
  setInfoPaneCollapsed(!title.classList.contains('info-pane-collapsed'));
});
mapPanels.forEach(panel => panel.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  panel.open = false;
  panel.querySelector('summary').focus();
}));
canvas.addEventListener('pointerdown', closeMapPanels);

$('#download').href = dataUrl;
$('#info').onclick = () => about.showModal();
about.addEventListener('click',event=>{
  if(event.target!==about) return;
  const {left,right,top,bottom}=about.getBoundingClientRect();
  if(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom) about.close();
});
const clamp = T.MathUtils.clamp;
const overviewIdleDelay = overviewAutoRotateDelay(import.meta.env.VITE_OVERVIEW_AUTO_ROTATE_IDLE_SECONDS);
const overviewIdleDelaySeconds = overviewIdleDelay / 1000;
setupVisitCounter(
  $('#visit-counter'),
  $('#visit-counter-toggle'),
  mobileLayout,
  visitCounterAutoCloseDelay(import.meta.env.VITE_VISIT_COUNTER_AUTO_CLOSE_SECONDS)
);
// Resume on the following frame so the renderer gets a paint between expensive batches.
const yieldFrame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

if(import.meta.env.PROD&&'serviceWorker' in navigator){
  addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js').catch(error=>{
      console.error('Không đăng ký được bộ nhớ đệm ngoại tuyến.',error);
    });
  });
}

async function start() {
  const satellite = new Image();
  satellite.src = satelliteUrl;
  const [res] = await Promise.all([fetch(dataUrl), satellite.decode()]);
  if (!res.ok) throw new Error(`Không tải được dữ liệu bản đồ (${res.status}).`);
  const map = readMap(await res.json(), { edits: sceneEdits });
  const stops = readPlaces(map);
  const fountainOverview = stops.find(stop => stop.id === fountainSite.id);
  const centralExhibition = stops.find(stop => stop.id === 'way/241936043');
  if (!fountainOverview || !centralExhibition) throw new Error('Thiếu điểm nhìn hồ phun nước hoặc nhà trưng bày trung tâm.');
  const graph = createPlaceGraph(graphData), requestedPlace=new URLSearchParams(location.search).get('place');
  const initialStop=requestedPlace===null?stops.indexOf(fountainOverview):stops.findIndex(stop=>stop.id===requestedPlace);
  if (initialStop<0) throw new Error(`Không tìm thấy điểm đến “${requestedPlace}”. Bỏ tham số place để mở bản đồ chung.`);
  const arrival = readArrival(map);
  const scene = new T.Scene();
  scene.background = new T.Color('#d9e3cd');
  scene.fog = new T.Fog('#d9e3cd', 265, 850);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const camera = new T.PerspectiveCamera(54, 1, .12, 12000);
  camera.rotation.order = 'YXZ';
  function setFountainOverview(controls) {
    const target = new T.Vector3(fountainOverview.target[0], 0, fountainOverview.target[1]);
    const offset = new T.Vector3(
      fountainOverview.target[0] - centralExhibition.target[0],
      0,
      fountainOverview.target[1] - centralExhibition.target[1]
    ).setLength(120);
    const scale = clamp(1.05 / camera.aspect, 1, 2);
    offset.multiplyScalar(scale);
    offset.y = 80 * scale;
    camera.position.copy(target).add(offset);
    if (controls) {
      controls.target.copy(target);
      controls.update();
    } else {
      camera.lookAt(target);
    }
  }
  scene.add(new T.HemisphereLight('#fff8e4', '#b8c5a6', 1.65));
  const sun = new T.DirectionalLight('#fff2d6', 1.65);
  sun.position.set(-170, 230, -110); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -245, right: 245, top: 245, bottom: -245, near: 1, far: 640 });
  sun.shadow.camera.updateProjectionMatrix(); sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = .12;
  scene.add(sun);
  const heritageAssetsReady=import('./heritage-assets.js').then(({loadHeritageAssets})=>loadHeritageAssets(renderer,message=>{
    status.textContent=`Đang mở bản đồ · ${message.toLowerCase()}…`;
  }));
  const landscape=createLandscapeSkeleton(scene,renderer,map,satellite,arrival);
  const growth=createSceneGrowth();
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
  camera.aspect=canvas.clientWidth/canvas.clientHeight;
  camera.updateProjectionMatrix();
  setFountainOverview();
  renderer.render(scene,camera);
  const visitTracker = createVisitTracker();
  const visitCounterReady = trackVisitCounter($('#visit-counter'), visitTracker);
  await yieldFrame();
  status.classList.add('compact');
  status.textContent='Đã mở khung cảnh · đang tải chi tiết công trình…';
  let visitors={update(){}},people={update(){}},parkingTraffic={update(){}},guideNpc=null;
  let sceneEditsLayer=null;
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false; orbit.minDistance = 25; orbit.maxDistance = 520;
  orbit.maxPolarAngle = Math.PI * .46;
  orbit.enableDamping = false;
  const mini = $('#mini'), mc = mini.getContext('2d');
  const miniLarge = $('#mini-large'), miniLargeContext = miniLarge.getContext('2d');
  const minimapDialog = $('#minimap-dialog');
  const minimapStyle = getComputedStyle(document.documentElement);
  const minimapTheme = {
    self: minimapStyle.getPropertyValue('--minimap-self').trim(),
    walk: minimapStyle.getPropertyValue('--minimap-walk').trim(),
    fly: minimapStyle.getPropertyValue('--minimap-fly').trim(),
    edge: minimapStyle.getPropertyValue('--minimap-edge').trim(),
    paper: minimapStyle.getPropertyValue('--paper').trim(),
    ink: minimapStyle.getPropertyValue('--ink').trim()
  };
  const buttons = [], anchors = [];
  const keys = new Set(), touch = matchMedia('(pointer:coarse)').matches;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const speedButton = $('#move-speed'), reticle = $('#reticle');
  const perspectiveButton = $('#camera-perspective');
  const tourStatus = $('#tour-session-status');
  const tourMetrics = $('#tour-metrics');
  const tourMetricsSummary = $('#tour-session-metrics');
  const tourMetricsLabel = tourMetricsSummary.querySelector('span');
  const tourAccountMetrics = $('#tour-account-metrics p');
  const tourRoster = $('#tour-roster');
  const tourRosterSummary = $('#tour-online-count');
  const tourRosterList = $('#tour-roster-list');
  const tourStartDialog = $('#tour-start-dialog');
  const tourFinishDialog = $('#tour-finish-dialog');
  const tourGuestNameInput = $('#tour-guest-name');
  let tourMetricsLoading = false;
  const tourRosterLimit = onlineRosterLimit(import.meta.env.VITE_ONLINE_ROSTER_LIMIT);
  const hints = {
    overview: touch ? 'Vuốt để xoay · Chụm để thu phóng' : 'WASD / ↑↓←→ di chuyển · Kéo xoay · Cuộn thu phóng · Q/E đổi điểm · R ngẫu nhiên',
    walk: touch ? 'Tự vi vu · Chạm điểm đến · Vuốt để nhìn · Dùng phím mũi tên' : 'Click điểm đến để Tự vi vu · Kéo trái để nhìn · WASD đi · Shift chạy',
    fly: touch ? 'Tự vi vu · Chạm điểm đến · Vuốt để nhìn · ＋ / − đổi độ cao' : 'Click điểm đến để Tự vi vu · Kéo trái để nhìn · WASD bay · Shift nhanh'
  };
  let mode = 'overview', selected = initialStop, drag = null, dirty = true;
  let sprint = false, autoTarget = null, mouseLook = false;
  let pendingMinimapTarget = null;
  let largeMinimapCenter = {
    x: (map.left + map.right) / 2,
    z: (map.top + map.bottom) / 2
  };
  let largeMinimapZoom = 1;
  let minimapGestureMoved = false;
  const minimapPointers = new Map();
  let tourParticipants = [];
  let cameraPerspective = 'third', onlineTour = null, onlineTourModule = null;
  let cameraZoom = 1;
  let requestModeSafely = null;
  let pendingTourMode = null;
  let guestTourName = localStorage.getItem(tourGuestNameKey) || '';
  if (isLegacyRandomVisitorName(guestTourName)) {
    guestTourName = randomVisitorName(guestTourName);
    localStorage.setItem(tourGuestNameKey, guestTourName);
  }
  let tourVisitorId = localStorage.getItem(tourVisitorKey) || '';
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu.test(tourVisitorId)) {
    tourVisitorId = crypto.randomUUID();
    localStorage.setItem(tourVisitorKey, tourVisitorId);
  }
  let tourIdentity = {
    signedIn: false,
    userId: null,
    accessToken: null,
    refreshToken: null,
    displayName: '',
    anonymousName: '',
    onlineAnonymous: true,
    walkActorVariant: null,
    flyActorVariant: null,
    preferences: activeUserPreferences,
    providers: []
  };
  let preferenceControlsReady = false;
  let pendingUserPreferences = activeUserPreferences;
  const traveler = new T.Vector3();
  let travelerYaw = 0;
  let autoRotateEnabled = activeUserPreferences.autoRotate;
  let autoRotating = false, lastOverviewInteraction = performance.now();
  let pointerWasLocked = false, pointerUnlockedAt = 0;
  let recoveringTour = false;
  const raycaster = new T.Raycaster(), pointer = new T.Vector2();
  const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const floatingMarker = new T.Group();
  const groundMarker = new T.Group();
  const markerMaterial = options => new T.MeshBasicMaterial({
    color: '#f7df9a',
    transparent: true,
    opacity: .9,
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    fog: false,
    blending: T.AdditiveBlending,
    ...options
  });
  const markerRing = (parent, innerRadius, outerRadius, material) => {
    const ring = new T.Mesh(new T.RingGeometry(innerRadius, outerRadius, 48), material);
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 30;
    parent.add(ring);
    return ring;
  };
  const markerCore = markerRing(floatingMarker, .14, .86, markerMaterial({ opacity: .95 }));
  const markerWaveA = markerRing(floatingMarker, 1, 1.12, markerMaterial({ opacity: .8 }));
  const markerWaveB = markerRing(floatingMarker, 1.28, 1.38, markerMaterial({ opacity: .48 }));
  const markerLight = new T.Mesh(
    new T.CylinderGeometry(.045, .2, 5.8, 12, 1, true),
    markerMaterial({ opacity: .13, side: T.DoubleSide })
  );
  markerLight.position.y = 2.9;
  markerLight.renderOrder = 30;
  floatingMarker.add(markerLight);
  const markerBadgeCanvas = document.createElement('canvas');
  markerBadgeCanvas.width = markerBadgeCanvas.height = 128;
  const markerBadgeContext = markerBadgeCanvas.getContext('2d');
  const markerBadgeGlow = markerBadgeContext.createRadialGradient(64, 64, 4, 64, 64, 62);
  markerBadgeGlow.addColorStop(0, '#fff8dc');
  markerBadgeGlow.addColorStop(.2, '#f7d58dcc');
  markerBadgeGlow.addColorStop(.48, '#e8a54855');
  markerBadgeGlow.addColorStop(1, '#e8a54800');
  markerBadgeContext.fillStyle = markerBadgeGlow;
  markerBadgeContext.fillRect(0, 0, 128, 128);
  markerBadgeContext.lineWidth = 5;
  markerBadgeContext.strokeStyle = '#fff4c7';
  markerBadgeContext.shadowColor = '#e2a24c';
  markerBadgeContext.shadowBlur = 10;
  markerBadgeContext.beginPath();
  markerBadgeContext.arc(64, 64, 31, 0, Math.PI * 2);
  markerBadgeContext.stroke();
  markerBadgeContext.fillStyle = '#d98532';
  markerBadgeContext.beginPath();
  markerBadgeContext.arc(64, 64, 18, 0, Math.PI * 2);
  markerBadgeContext.fill();
  markerBadgeContext.fillStyle = '#fff9e8';
  markerBadgeContext.beginPath();
  markerBadgeContext.arc(64, 64, 6, 0, Math.PI * 2);
  markerBadgeContext.fill();
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    markerBadgeContext.beginPath();
    markerBadgeContext.moveTo(64 + Math.cos(angle) * 42, 64 + Math.sin(angle) * 42);
    markerBadgeContext.lineTo(64 + Math.cos(angle) * 49, 64 + Math.sin(angle) * 49);
    markerBadgeContext.stroke();
  }
  const markerBadge = new T.Sprite(new T.SpriteMaterial({
    map: new T.CanvasTexture(markerBadgeCanvas),
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false
  }));
  markerBadge.position.y = 3.8;
  markerBadge.scale.set(2.7, 2.7, 1);
  markerBadge.renderOrder = 31;
  floatingMarker.add(markerBadge);
  floatingMarker.renderOrder = 30;
  floatingMarker.visible = false;
  const groundMaterial = new T.MeshBasicMaterial({
    color: '#f7df9a',
    transparent: true,
    opacity: .88,
    side: T.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: false
  });
  const groundCore = markerRing(groundMarker, .12, .48, groundMaterial);
  const groundWave = markerRing(groundMarker, .58, .7, groundMaterial.clone());
  const groundDot = new T.Mesh(new T.CircleGeometry(.1, 24), groundMaterial.clone());
  groundDot.rotation.x = -Math.PI / 2;
  groundDot.renderOrder = 29;
  groundMarker.add(groundDot);
  groundMarker.renderOrder = 29;
  groundMarker.visible = false;
  scene.add(floatingMarker, groundMarker);
  const feedback = createFeedbackMap({
    canvas,
    camera,
    map,
    stops,
    onHint: text => { $('#hint').textContent = text; },
    onFrame: () => { dirty = true; },
    onOpen: () => visitTracker.feature('feedback'),
    onPickingChange: value => {
      if (value) {
        stopOverviewAutoRotate();
        stopAutoMove();
        exitMouseLook();
        keys.clear();
      }
      orbit.enablePan = value;
      orbit.enabled = mode === 'overview' && !wide;
      orbit.autoRotate = false;
    },
    onFocusFeedback: focusFeedback,
    onSelectLocation: selectFeedbackLocation,
    onIdentityChange: updateTourIdentity
  });
  const localFog=scene.fog, routeButton=$('#arrival-view'), autoRotateButton=$('#auto-rotate'),
    motionButton=$('#traffic'), placeLabelsButton=$('#place-labels-toggle'),
    feedbackLabelsButton=$('#feedback-labels-toggle'), visitorLabelsButton=$('#visitor-labels-toggle');
  let wide=false, moving=activeUserPreferences.sceneMotion,
    placeLabelsVisible=activeUserPreferences.labels.places,
    feedbackLabelsVisible=activeUserPreferences.labels.feedback,
    visitorLabelsVisible=activeUserPreferences.labels.visitors;
  let userPreferenceSaveQueue = Promise.resolve();
  const roadLabels=[...arrival.labels,{text:'Khu di tích Kim Liên · cụm Làng Sen',point:[-100,-92]}].map(({text,point})=>{
    const b=document.createElement('span');b.className='road-label';b.textContent=text;
    $('#road-labels').append(b);return {b,anchor:new T.Vector3(point[0],3,point[1])};
  });
  const routeLength=(arrival.route.length/1000).toLocaleString('vi-VN',{maximumFractionDigits:1});
  routeButton.title=`Xem toàn tuyến ${routeLength} km đến bãi xe`;
  routeButton.disabled=autoRotateButton.disabled=motionButton.disabled=false;
  orbit.autoRotateSpeed = -1.2;
  function showAutoRotateState() {
    autoRotateButton.setAttribute('aria-pressed', String(autoRotateEnabled));
    autoRotateButton.querySelector('span').textContent = autoRotateEnabled ? 'Dừng tự xoay' : 'Bật tự xoay';
    autoRotateButton.title = autoRotateEnabled
      ? `Đã bật: khi đứng yên ${overviewIdleDelaySeconds} giây ở Toàn cảnh, camera sẽ xoay quanh địa điểm đã chọn`
      : `Bật xoay ngược chiều kim đồng hồ quanh địa điểm đã chọn sau ${overviewIdleDelaySeconds} giây không thao tác`;
  }
  function stopOverviewAutoRotate() {
    orbit.autoRotate = false;
    autoRotating = false;
  }
  function noteOverviewInteraction() {
    lastOverviewInteraction = performance.now();
    if (!autoRotating) return;
    stopOverviewAutoRotate();
    updateHint();
  }
  showAutoRotateState();
  autoRotateButton.onclick = () => {
    autoRotateEnabled = !autoRotateEnabled;
    stopOverviewAutoRotate();
    lastOverviewInteraction = performance.now();
    showAutoRotateState();
    updateHint();
    dirty = true;
    updateActiveUserPreferences({ autoRotate: autoRotateEnabled });
  };
  function showMotionState(){
    motionButton.setAttribute('aria-pressed',String(moving));
    motionButton.querySelector('span').textContent=moving?'Cảnh vật tĩnh':'Bật chuyển động';
    motionButton.querySelector('use').setAttribute('href',moving?'#pause-icon':'#play-icon');
    motionButton.title=moving?'Dừng người, xe, cờ, mặt nước và vòi phun':'Bật chuyển động cho người và cảnh vật';
  }
  showMotionState();
  motionButton.onclick=()=>{
    moving=!moving;
    showMotionState();
    dirty=true;
    updateActiveUserPreferences({ sceneMotion: moving });
  };
  function syncLabelButton(button, visible, hideText, showText) {
    button.setAttribute('aria-pressed', String(visible));
    button.querySelector('span').textContent = visible ? hideText : showText;
    button.title = visible ? hideText : showText;
  }
  function syncOverlayLabels(){
    $('#markers').hidden=!arePlaceLabelsVisible({ enabled: placeLabelsVisible, wide, mode });
    $('#road-labels').hidden=!placeLabelsVisible||!wide;
    feedback.setVisible(feedbackLabelsVisible&&!wide);
    onlineTour?.setLabelsVisible(visitorLabelsVisible);
    syncLabelButton(placeLabelsButton, placeLabelsVisible, 'Ẩn nhãn địa điểm', 'Hiện nhãn địa điểm');
    syncLabelButton(feedbackLabelsButton, feedbackLabelsVisible, 'Ẩn nhãn ghim góp ý', 'Hiện nhãn ghim góp ý');
    syncLabelButton(visitorLabelsButton, visitorLabelsVisible, 'Ẩn tên du khách', 'Hiện tên du khách');
  }
  function applyLabelPreferences(value) {
    const preferences = normalizeUserPreferences({ labels: value }).labels;
    placeLabelsVisible = preferences.places;
    feedbackLabelsVisible = preferences.feedback;
    visitorLabelsVisible = preferences.visitors;
    syncOverlayLabels();
    dirty = true;
  }
  function changeLabelPreference(key, visible) {
    if (key === 'places') placeLabelsVisible = visible;
    if (key === 'feedback') feedbackLabelsVisible = visible;
    if (key === 'visitors') visitorLabelsVisible = visible;
    syncOverlayLabels();
    dirty = true;
    updateActiveUserPreferences({
      labels: {
        places: placeLabelsVisible,
        feedback: feedbackLabelsVisible,
        visitors: visitorLabelsVisible
      }
    });
  }
  syncOverlayLabels();
  placeLabelsButton.onclick=()=>{changeLabelPreference('places', !placeLabelsVisible);};
  feedbackLabelsButton.onclick=()=>{changeLabelPreference('feedback', !feedbackLabelsVisible);};
  visitorLabelsButton.onclick=()=>{changeLabelPreference('visitors', !visitorLabelsVisible);};
  function wideState(value){
    wide=value;scene.fog=value?null:localFog;orbit.maxDistance=value?11000:520;
    routeButton.setAttribute('aria-pressed',String(value));
    $('#place-detail').hidden=value;
    syncOverlayLabels();
  }
  function fitArrival(){
    const pts=arrival.route.points.concat(roadLabels.map(({anchor})=>[anchor.x,anchor.z]));
    const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]), west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
    orbit.target.set((east+west)/2,0,(north+south)/2);
    const height=1.28*Math.max((east-west)/camera.aspect,south-north)/(2*Math.tan(camera.fov*Math.PI/360));
    camera.position.copy(orbit.target).add(new T.Vector3(0,height,height*.06)); orbit.update();dirty=true;
  }
  routeButton.onclick=async()=>{
    closeMapPanels();
    const open=!wide;
    if (mode !== 'overview') {
      requestTourExit();
      return;
    }
    else setMode('overview');
    if(open){wideState(true);fitArrival();$('#hint').textContent=`${touch?'Vuốt để xoay':'WASD / mũi tên di chuyển'} · QL46 → bãi xe · ${routeLength} km`;}
    canvas.focus();
  };
  canvas.addEventListener('pointerdown', () => {
    if (wide) setMode('overview');
  });
  window.addEventListener('pointerdown', noteOverviewInteraction, { capture: true });
  window.addEventListener('pointerup', noteOverviewInteraction, { capture: true });
  window.addEventListener('pointercancel', noteOverviewInteraction, { capture: true });
  window.addEventListener('wheel', noteOverviewInteraction, { capture: true, passive: true });
  window.addEventListener('keydown', noteOverviewInteraction, { capture: true });
  window.addEventListener('keyup', noteOverviewInteraction, { capture: true });
  orbit.addEventListener('change', () => { dirty = true; });
  const layer = $('#layer'), placeSelect = $('#place'), photoLink = $('#photo-link'), sourceLink = $('#source-link'), tourLink = $('#tour-link');
  layer.disabled = placeSelect.disabled = false;
  layer.onchange = () => {
    landscape.setSatellite(layer.value === 'satellite');
    dirty = true;
    updateActiveUserPreferences({ layer: layer.value });
  };
  function applyUserPreferences(value) {
    const preferences = normalizeUserPreferences(value);
    activeUserPreferences = preferences;
    autoRotateEnabled = preferences.autoRotate;
    if (!autoRotateEnabled) stopOverviewAutoRotate();
    moving = preferences.sceneMotion;
    musicEnabled = preferences.music;
    layer.value = preferences.layer;
    landscape.setSatellite(preferences.layer === 'satellite');
    backgroundMusic.setEnabled(musicEnabled);
    applyLabelPreferences(preferences.labels);
    showAutoRotateState();
    showMotionState();
    dirty = true;
  }
  persistActiveUserPreferences = preferences => {
    const snapshot = normalizeUserPreferences(preferences);
    if (!tourIdentity.signedIn) {
      persistLocalUserPreferences(snapshot);
      return Promise.resolve();
    }
    userPreferenceSaveQueue = userPreferenceSaveQueue
      .catch(() => {})
      .then(() => feedback.saveUserPreferences(snapshot))
      .catch(error => {
        console.warn('Không lưu được tùy chọn vào hồ sơ.', error);
        toast.error('Không lưu được tùy chọn vào hồ sơ. Vui lòng thử lại.');
      });
    return userPreferenceSaveQueue;
  };
  preferenceControlsReady = true;
  applyUserPreferences(pendingUserPreferences);
  placeSelect.onchange = () => chooseStop(placeSelect.selectedIndex, true);
  tourLink.onclick = event => {
    if (!openTour(tourLink.href)) return;
    visitTracker.feature('tour360');
    event.preventDefault(); tourLink.querySelector('span').textContent = 'Tới điểm này ↗';
  };
  for (const [i, stop] of stops.entries()) {
    anchors.push(new T.Vector3(stop.anchor[0], stop.labelHeight, stop.anchor[1]));
    const number = String(i + 1).padStart(2, '0');
    placeSelect.add(new Option(`${number} · ${stop.name}`, stop.id));
    const b = document.createElement('button'), n = document.createElement('b'), name = document.createElement('span');
    b.className = 'marker'; n.textContent = number; name.textContent = stop.name; b.append(n, name);
    b.setAttribute('aria-label', stop.name);
    b.title = `Xem ${stop.name} từ trên cao`;
    b.onclick = () => chooseStop(i, false);
    $('#markers').append(b); buttons.push(b);
  }
  function setOverview(close) {
    if (!close) {
      setFountainOverview(orbit);
      return;
    }
    const a = anchors[selected];
    orbit.target.set(a.x, 0, a.z);
    const offset = new T.Vector3(45, 70, 72);
    offset.multiplyScalar(clamp(1.05 / camera.aspect, 1, 2));
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
  }
  function showSelection() {
    const stop = stops[selected];
    visitTracker.selectPlace(stop.id);
    placeSelect.value = stop.id;
    $('#maps-link').href = stop.mapsUrl;
    $('#maps-link').setAttribute('aria-label', `Mở trên Google Maps: ${stop.name}`);
    for (const [link, url] of [[photoLink, stop.photoUrl], [sourceLink, stop.source], [tourLink, stop.tour360]]) {
      link.hidden = !url;
      if (url) link.href = url; else link.removeAttribute('href');
    }
    $('#place-note').textContent = stop.note;
    feedback.setSelectedPlace(stop);
    const references=graph.references(stop.id),referenceList=$('#reference-list');
    $('#reference-summary').textContent=`Nguồn đối chiếu · ${references.length} góc / ${new Set(references.map(item=>item.node.provider)).size} tour`;
    referenceList.replaceChildren();
    for (const group of groupReferences(references)) referenceList.append(referenceItem(group));
    syncReferenceGroups();
    if (!references.length) {
      const li=document.createElement('li');li.textContent='Chưa ánh xạ với hai tour. Xem nguồn vị trí riêng của điểm đến.';referenceList.append(li);
    }
    $('#place-detail').hidden = false;
    placeDetail.open = !mobileLayout.matches;
    buttons.forEach((b, i) => b.setAttribute('aria-current', String(i === selected)));
  }
  function chooseStop(i, fromList) {
    closeMapPanels();
    $('#place-references').open = false;
    feedback.dismiss();
    if(wide) void requestModeSafely('overview');
    selected = i;
    showSelection();
    if (fromList && stops[i].photoUrl && mode === 'overview') {
      void requestModeSafely('walk');
      return;
    }
    if (mode === 'overview') setOverview(true); else {
      lookAtStop();
      onlineTour?.teleport(tourActorPosition());
    }
    keys.clear(); dirty = true; canvas.focus();
  }
  function focusFeedback(item) {
    feedback.dismiss();
    if (item.scope === 'place') {
      const index = stops.findIndex(stop => stop.id === item.place_id);
      if (index >= 0) chooseStop(index, false);
      return;
    }
    if (item.scope !== 'location') return;
    if (mode !== 'overview') return;
    wideState(false);
    const [x, z] = project([item.longitude, item.latitude]);
    orbit.target.set(x, 0, z);
    const offset = new T.Vector3(45, 70, 72);
    offset.multiplyScalar(clamp(1.05 / camera.aspect, 1, 2));
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
    $('#place-detail').hidden = true;
    keys.clear();
    dirty = true;
  }
  function selectFeedbackLocation(location) {
    if (mode !== 'overview') {
      dirty = true;
      return;
    }
    const offset = camera.position.clone().sub(orbit.target);
    orbit.target.set(location.x, 0, location.z);
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
    lastOverviewInteraction = performance.now();
    dirty = true;
  }
  function updateTourIdentity(identity) {
    tourIdentity = identity;
    syncTourMetricsButton();
    if (!identity.signedIn) tourMetrics.open = false;
    pendingUserPreferences = normalizeUserPreferences(
      identity.signedIn ? identity.preferences : localUserPreferences
    );
    if (preferenceControlsReady) applyUserPreferences(pendingUserPreferences);
    const current = currentTourIdentity();
    if (onlineTour?.active) {
      void onlineTour.setIdentity(current.name, current.anonymous, {
        walk: current.walkActorVariant,
        fly: current.flyActorVariant
      }).catch(error => {
        console.warn('Không cập nhật được danh tính trong phòng vi vu.', error);
      });
    }
    void resumeTourAuthReturn();
  }
  function syncPerspectiveButton() {
    const active = mode !== 'overview';
    perspectiveButton.hidden = !active;
    perspectiveButton.setAttribute('aria-pressed', String(cameraPerspective === 'third'));
    perspectiveButton.querySelector('span').textContent =
      cameraPerspective === 'third' ? 'Góc nhìn thứ nhất' : 'Góc nhìn thứ ba';
    perspectiveButton.title = cameraPerspective === 'third'
      ? 'Chuyển sang nhìn trực tiếp qua mắt nhân vật · Cuộn chuột để thu phóng ở góc nhìn thứ ba'
      : 'Nhìn nhân vật hoặc máy bay từ phía sau';
  }
  function syncTravelerCamera() {
    if (mode === 'overview') return;
    camera.position.copy(travelerCameraPosition(
      traveler,
      mode,
      cameraPerspective,
      camera.rotation.y,
      cameraZoom
    ));
  }
  function tourActorPosition() {
    return traveler;
  }
  function updateTourRoster(participants) {
    tourParticipants = participants.map(participant => ({
      ...participant,
      position: {
        x: participant.position.x,
        y: participant.position.y,
        z: participant.position.z
      }
    }));
    const self = participants.find(participant => participant.self);
    const visibleParticipants = nearestTourParticipants(participants, self?.position ?? traveler, tourRosterLimit);
    const onlineSummary = self
      ? (participants.length > 1 ? `${participants.length} người đang vi vu` : 'Bạn đang vi vu một mình')
      : (participants.length ? `${participants.length} người đang vi vu` : 'Chưa có ai đang vi vu');
    tourRosterSummary.textContent = onlineSummary;
    $('#minimap-online-count').textContent = participants.length
      ? `${participants.length} người đang vi vu`
      : 'Bấm để phóng to';
    $('#minimap-dialog-summary').textContent = participants.length
      ? `${participants.length} người đang vi vu trên sơ đồ. Bấm một điểm trống để tới đó.`
      : 'Chưa thấy vị trí bạn đồng hành nào; bạn vẫn có thể bấm sơ đồ để bắt đầu Tự vi vu.';
    tourRosterList.replaceChildren();
    for (const participant of visibleParticipants) {
      const item = document.createElement('li');
      const name = document.createElement('strong');
      const detail = document.createElement('span');
      name.textContent = participant.name;
      if (participant.self) {
        detail.textContent = `Bạn · ${participant.mode === 'fly' ? 'đang bay' : 'đang đi bộ'}`;
      } else {
        const distance = self
          ? distanceBetweenPositions(self.position, participant.position)
          : distanceBetweenPositions(traveler, participant.position);
        detail.textContent = `${participant.mode === 'fly' ? 'Đang bay' : 'Đang đi bộ'} · cách ${formatTourDistance(distance)}`;
      }
      item.append(name, detail);
      tourRosterList.append(item);
    }
    if (!participants.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Chưa có ai trong phòng vi vu.';
      tourRosterList.append(empty);
    }
    dirty = true;
  }
  function travelerCollisionBody(x=traveler.x,y=traveler.y,z=traveler.z) {
    return collisionBody(mode,{x,y,z});
  }
  function sceneCollisionActors() {
    return [
      ...(people.collisionActors?.()??[]),
      ...(visitors.collisionActors?.()??[]),
      ...(parkingTraffic.collisionActors?.()??[]),
      ...(sceneEditsLayer?.collisionActors()??[]),
      ...(onlineTour?.collisionActors?.()??[])
    ];
  }
  function externalCollisionActors() {
    return mode==='overview'
      ? []
      : [travelerCollisionBody(),...(onlineTour?.collisionActors?.()??[])];
  }
  function canTravelerOccupy(x,z,y) {
    const candidate=travelerCollisionBody(x,y,z);
    const current=travelerCollisionBody();
    return map.canOccupy(candidate)
      && bodyClearOfActors(candidate,sceneCollisionActors(),current);
  }
  async function ensureOnlineTour() {
    onlineTourModule ??= await import('./online-tour.js');
    if (!onlineTour) {
      onlineTour = onlineTourModule.createOnlineTour({
        scene,
        bounds: map,
        reducedMotion,
        onFrame: () => { dirty = true; },
        onMetrics: snapshot => {
          tourMetricsLabel.textContent =
            `${formatTourDuration(snapshot.seconds)} · ${formatTourDistance(snapshot.distanceMeters)}`;
        },
        onRoster: updateTourRoster
      });
      onlineTour.setPerspective(cameraPerspective);
      onlineTour.setLabelsVisible(visitorLabelsVisible);
    }
    return onlineTour;
  }
  function currentTourIdentity() {
    if (!onlineTourModule) {
      return {
        name: normalizeTravelerName(guestTourName, 'Du khách Làng Sen'),
        anonymous: true,
        userId: null,
        visitorId: tourVisitorId,
        accessToken: null,
        refreshToken: null,
        walkActorVariant: null,
        flyActorVariant: null
      };
    }
    const anonymous = !tourIdentity.signedIn || tourIdentity.onlineAnonymous;
    const name = anonymous
      ? (tourIdentity.signedIn
        ? normalizeTravelerName(tourIdentity.anonymousName, onlineTourModule.anonymousName())
        : normalizeTravelerName(guestTourName, onlineTourModule.anonymousName()))
      : normalizeTravelerName(tourIdentity.displayName, 'Người dùng Vi Vu');
    return {
      name,
      anonymous,
      userId: tourIdentity.userId,
      visitorId: tourVisitorId,
      accessToken: tourIdentity.accessToken,
      refreshToken: tourIdentity.refreshToken,
      walkActorVariant: tourIdentity.walkActorVariant,
      flyActorVariant: tourIdentity.flyActorVariant
    };
  }
  function lookAtStop() {
    const stop = stops[selected];
    if (mode === 'walk') traveler.set(stop.eye[0], map.heightAt(stop.eye[0], stop.eye[1]), stop.eye[1]);
    else traveler.set(stop.eye[0] + 8, 35, stop.eye[1] + 34);
    syncTravelerCamera();
    camera.lookAt(stop.target[0], mode === 'walk' ? traveler.y + 1.65 : 0, stop.target[1]);
    travelerYaw = camera.rotation.y;
  }
  function updateHint() {
    const locked = document.pointerLockElement === canvas;
    $('#hint').textContent = mode === 'overview' && autoRotating
      ? 'Camera đang tự xoay quanh địa điểm đã chọn · Thao tác để dừng'
      : mouseLook
      ? 'Tự vi vu · Rê chuột để nhìn · Click chọn điểm mới · Esc hoặc chuột phải thả'
      : autoTarget
        ? `Tự vi vu · Đang tới đích · ${touch ? 'Chạm điểm khác để đổi hướng' : 'Esc hoặc chuột phải dừng Tự vi vu'}`
        : hints[mode];
    if (!touch && mode !== 'overview' && cameraPerspective === 'third') {
      $('#hint').textContent += ' · Cuộn thu phóng';
    }
    reticle.hidden = !mouseLook;
    document.body.classList.toggle('mouse-look', mouseLook);
    document.body.classList.toggle('pointer-locked', locked);
    document.body.classList.toggle('auto-vi-vu', autoTarget !== null);
  }
  function alignViewNorth() {
    stopOverviewAutoRotate();
    noteOverviewInteraction();
    stopAutoMove();
    exitMouseLook();
    keys.clear();
    if (mode === 'overview') {
      const northOffset = northUpOffset(camera.position.clone().sub(orbit.target));
      camera.position.copy(orbit.target).add(northOffset);
      orbit.update();
    } else {
      camera.rotation.y = 0;
      syncTravelerCamera();
    }
    dirty = true;
  }
  $('#compass').onclick = alignViewNorth;
  function stopAutoMove() {
    autoTarget = null;
    floatingMarker.visible = false;
    groundMarker.visible = false;
    updateHint();
    dirty = true;
  }
  function syncTargetMarker() {
    if (!autoTarget) {
      floatingMarker.visible = false;
      groundMarker.visible = false;
      return;
    }
    const distance = Math.hypot(autoTarget.x - traveler.x, autoTarget.z - traveler.z);
    const kind = targetMarkerKind(mode, distance);
    floatingMarker.visible = kind === 'floating';
    groundMarker.visible = kind === 'ground';
  }
  function syncSpeedButton() {
    speedButton.hidden = mode === 'overview';
    speedButton.setAttribute('aria-pressed', String(sprint));
    speedButton.querySelector('span').textContent = mode === 'fly' ? 'Bay nhanh' : 'Chạy nhanh';
    speedButton.querySelector('use').setAttribute('href', mode === 'fly' ? '#fly-icon' : '#walk-icon');
    speedButton.title = sprint
      ? 'Đang bật tốc độ gấp đôi; bấm để tắt'
      : 'Bật tốc độ gấp đôi; trên PC cũng có thể giữ Shift';
  }
  speedButton.onclick = () => {
    sprint = !sprint;
    syncSpeedButton();
    dirty = true;
  };
  function exitMouseLook() {
    mouseLook = false;
    if (document.pointerLockElement === canvas) {
      pointerUnlockedAt = performance.now();
      document.exitPointerLock();
    }
    updateHint();
  }
  function enterMouseLook() {
    if (touch || !canvas.requestPointerLock) return false;
    mouseLook = true;
    updateHint();
    try {
      const request = canvas.requestPointerLock();
      if (request?.catch) request.catch(error => {
        console.warn('Không khóa được chuột.', error);
        toast.info('Trình duyệt không cho khóa chuột; rê chuột trong bản đồ để nhìn, Esc để thoát.');
      });
      return true;
    } catch (error) {
      console.warn('Không khóa được chuột.', error);
      toast.info('Trình duyệt không cho khóa chuột; rê chuột trong bản đồ để nhìn, Esc để thoát.');
      return false;
    }
  }
  function setAutoTarget(point) {
    if (
      !Number.isFinite(point?.x)
      || !Number.isFinite(point?.z)
      || point.x < map.left + 1 || point.x > map.right - 1
      || point.z < map.top + 1 || point.z > map.bottom - 1
    ) {
      toast.info('Hãy chọn một điểm trên bề mặt bản đồ nhé.');
      return false;
    }
    if (
      mode === 'walk'
      && !canTravelerOccupy(point.x, point.z, map.heightAt(point.x, point.z))
    ) {
      toast.info('Chỗ đó bị nhà hoặc mặt nước che; chọn điểm trên lối trống nhé.');
      return false;
    }
    autoTarget = { x: point.x, z: point.z };
    const markerY = map.heightAt(point.x, point.z) + .05;
    floatingMarker.position.set(point.x, markerY, point.z);
    groundMarker.position.set(point.x, markerY, point.z);
    syncTargetMarker();
    markerCore.scale.setScalar(1);
    markerWaveA.scale.setScalar(1);
    markerWaveB.scale.setScalar(1);
    updateHint();
    dirty = true;
    return true;
  }
  function chooseAutoTarget(event) {
    if (mode === 'overview' || document.body.classList.contains('feedback-picking') || event.button !== 0) return false;
    if (document.pointerLockElement === canvas) pointer.set(0, 0);
    else {
      const bounds = canvas.getBoundingClientRect();
      pointer.set(
        (event.clientX - bounds.left) / bounds.width * 2 - 1,
        -(event.clientY - bounds.top) / bounds.height * 2 + 1
      );
    }
    raycaster.setFromCamera(pointer, camera);
    const point = raycaster.ray.intersectPlane(groundPlane, new T.Vector3());
    return setAutoTarget(point);
  }
  function land() {
    const { x, z } = traveler;
    if (canTravelerOccupy(x,z,map.heightAt(x,z))) {
      traveler.y = map.heightAt(x,z);
      return;
    }
    for (let r = 1; r <= 80; r++) for (let j = 0; j < 16; j++) {
      const a = j * Math.PI / 8, px = x + r * Math.cos(a), pz = z + r * Math.sin(a);
      const y=map.heightAt(px,pz);
      if (canTravelerOccupy(px,pz,y)) { traveler.set(px,y,pz); return; }
    }
    lookAtStop();
  }
  function setMode(next) {
    const prev = mode;
    stopOverviewAutoRotate();
    exitMouseLook();
    stopAutoMove();
    mode = next; document.body.dataset.mode = mode;
    if (prev !== mode && (mode === 'walk' || mode === 'fly')) {
      visitTracker.feature(mode);
    }
    wideState(false);
    orbit.enabled = mode === 'overview';
    orbit.enablePan = feedback.isPicking();
    keys.clear(); drag = null; dirty = true;
    if (mode === 'overview') setOverview(false);
    else if (prev === 'overview') lookAtStop();
    else if (mode === 'walk') { land(); camera.rotation.x = 0; }
    else if (mode === 'fly' && prev !== 'fly') traveler.y = Math.max(8, traveler.y + 8);
    if (mode !== 'overview') {
      if (cameraPerspective === 'third') camera.rotation.x = -.28;
      syncTravelerCamera();
    }
    viewButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === mode)));
    syncSpeedButton();
    syncPerspectiveButton();
    tourStatus.hidden = !onlineTour?.active || mode === 'overview';
    if (mode === 'overview') {
      tourRoster.open = false;
      tourMetrics.open = false;
    }
    updateHint();
    syncOverlayLabels();
  }
  async function requestMode(nextMode) {
    if (nextMode === 'overview') {
      setMode('overview');
      if (onlineTour?.active) await onlineTour.leave();
      return;
    }
    if (!onlineTour?.active) {
      await ensureOnlineTour();
      const identity = currentTourIdentity();
      setMode(nextMode);
      await onlineTour.join({
        ...identity,
        mode: nextMode,
        position: tourActorPosition(),
        yaw: travelerYaw,
        actorVariants: {
          walk: identity.walkActorVariant,
          fly: identity.flyActorVariant
        }
      });
      tourStatus.hidden = false;
    } else {
      setMode(nextMode);
      await onlineTour.setMode(
        nextMode,
        tourActorPosition(),
        travelerYaw,
        nextMode === 'fly'
          ? tourIdentity.flyActorVariant
          : tourIdentity.walkActorVariant
      );
    }
    const mapTarget = pendingMinimapTarget;
    pendingMinimapTarget = null;
    if (mapTarget) setAutoTarget(mapTarget);
    canvas.focus();
  }
  requestModeSafely = createLatestOperation(requestMode, {
    intervalMs: 500,
    onError(error) {
      void recoverTour(error);
    }
  });
  function syncTourMetricsButton() {
    tourMetricsSummary.setAttribute('aria-disabled', String(!tourIdentity.signedIn));
    tourMetricsSummary.setAttribute('aria-busy', String(tourMetricsLoading));
    tourMetricsSummary.tabIndex = tourIdentity.signedIn ? 0 : -1;
    const label = tourIdentity.signedIn
      ? 'Xem tổng hành trình Vi Vu từ trước đến nay'
      : 'Đăng nhập để xem tổng hành trình Vi Vu';
    tourMetricsSummary.setAttribute('aria-label', label);
    tourMetricsSummary.title = label;
  }
  tourMetrics.addEventListener('toggle', async () => {
    if (!tourMetrics.open) return;
    if (!tourIdentity.signedIn || tourMetricsLoading) {
      tourMetrics.open = false;
      return;
    }
    tourRoster.open = false;
    tourMetricsLoading = true;
    tourAccountMetrics.textContent = 'Đang tải…';
    syncTourMetricsButton();
    try {
      const metrics = await feedback.loadMyTourMetrics();
      tourAccountMetrics.textContent = formatTourAccountMetrics(metrics);
    } catch (error) {
      console.error('Không tải được tổng hành trình Vi Vu.', error);
      tourMetrics.open = false;
      toast.error(`Không tải được tổng hành trình: ${supabaseErrorMessage(error)}`);
    } finally {
      tourMetricsLoading = false;
      syncTourMetricsButton();
    }
  });
  tourRoster.addEventListener('toggle', () => {
    if (tourRoster.open) tourMetrics.open = false;
  });
  function saveTourAuthReturn(value) {
    sessionStorage.setItem(tourAuthReturnKey, JSON.stringify(value));
  }
  function randomGuestName(previous = tourGuestNameInput.value || guestTourName) {
    return randomVisitorName(previous);
  }
  function applyGuestName(value) {
    guestTourName = normalizeTravelerName(value, randomGuestName());
    localStorage.setItem(tourGuestNameKey, guestTourName);
    return guestTourName;
  }
  function requestTourStart(nextMode) {
    if (tourIdentity.signedIn || onlineTour?.active) {
      void requestModeSafely(nextMode);
      return;
    }
    pendingTourMode = nextMode;
    tourGuestNameInput.value = guestTourName;
    tourStartDialog.showModal();
  }
  function requestTourExit() {
    if (!onlineTour?.active) {
      setMode('overview');
      return;
    }
    if (tourIdentity.signedIn || onlineTour.session?.userId) {
      void requestModeSafely('overview');
      return;
    }
    tourFinishDialog.showModal();
  }
  async function signInForTour(intent, provider) {
    if (!tourIdentity.providers.includes(provider)) return;
    if (intent === 'start') {
      if (!pendingTourMode) return;
      saveTourAuthReturn({
        intent,
        mode: pendingTourMode,
        target: pendingMinimapTarget
      });
    } else {
      const active = onlineTour?.session;
      if (!active) return;
      saveTourAuthReturn({
        intent,
        sessionId: active.id,
        claimKey: active.claimKey
      });
      onlineTour.checkpoint();
    }
    const accepted = await feedback.signIn(provider, { rememberFeedback: false });
    if (!accepted) sessionStorage.removeItem(tourAuthReturnKey);
  }
  async function resumeTourAuthReturn() {
    const raw = sessionStorage.getItem(tourAuthReturnKey);
    if (!raw || !tourIdentity.signedIn || !requestModeSafely) return;
    let saved;
    try {
      saved = JSON.parse(raw);
    } catch (error) {
      console.warn('Không đọc được trạng thái đăng nhập Vi Vu.', error);
      sessionStorage.removeItem(tourAuthReturnKey);
      return;
    }
    sessionStorage.removeItem(tourAuthReturnKey);
    if (saved.intent === 'start' && ['walk', 'fly'].includes(saved.mode)) {
      pendingTourMode = null;
      tourStartDialog.close();
      if (
        saved.target
        && Number.isFinite(saved.target.x)
        && Number.isFinite(saved.target.z)
      ) pendingMinimapTarget = { x: saved.target.x, z: saved.target.z };
      requestModeSafely(saved.mode);
      return;
    }
    if (saved.intent !== 'claim' || !saved.sessionId || !saved.claimKey) return;
    try {
      const tour = await ensureOnlineTour();
      await tour.connectLobby();
      const claimed = await feedback.claimTourSession(saved.sessionId, saved.claimKey);
      toast[claimed ? 'success' : 'warning'](
        claimed
          ? 'Đã gắn hành trình vừa rồi với tài khoản của bạn.'
          : 'Không nhận được hành trình cũ; thống kê khách vẫn được lưu an toàn.'
      );
    } catch (error) {
      console.error('Không gắn được hành trình với tài khoản.', error);
      toast.warning('Không gắn được hành trình với tài khoản; bản thống kê khách vẫn được giữ.');
    }
  }
  async function recoverTour(error) {
    if (recoveringTour) return;
    recoveringTour = true;
    console.error('Không hoàn tất thao tác vi vu.', error);
    pendingMinimapTarget = null;
    feedback.cancelPick();
    setMode('overview');
    try {
      if (onlineTour?.active) await onlineTour.leave();
    } catch (leaveError) {
      console.warn('Không đóng được phiên vi vu sau lỗi.', leaveError);
    } finally {
      toast.error('Đã đóng phiên vi vu an toàn. Thông tin chuyến đi sẽ được đồng bộ lại khi mạng ổn định.');
      recoveringTour = false;
    }
  }
  viewButtons.forEach(b => b.onclick = () => {
    feedback.cancelPick();
    if (b.dataset.view === 'overview') {
      requestTourExit();
    } else if (mode !== b.dataset.view || mode === 'overview') {
      requestTourStart(b.dataset.view);
    }
  });
  for (const button of document.querySelectorAll('[data-tour-auth]')) {
    button.hidden = !tourIdentity.providers.includes(button.dataset.provider);
    button.onclick = () => void signInForTour(button.dataset.tourAuth, button.dataset.provider);
  }
  $('#tour-start-cancel').onclick = () => {
    pendingTourMode = null;
    pendingMinimapTarget = null;
    tourStartDialog.close();
  };
  $('#tour-random-name').onclick = () => {
    tourGuestNameInput.value = randomGuestName();
    tourGuestNameInput.classList.add('is-random');
  };
  tourGuestNameInput.addEventListener('input', () => {
    tourGuestNameInput.classList.remove('is-random');
  });
  $('#tour-guest-form').onsubmit = event => {
    event.preventDefault();
    if (!pendingTourMode) return;
    applyGuestName(tourGuestNameInput.value);
    const nextMode = pendingTourMode;
    pendingTourMode = null;
    tourStartDialog.close();
    void requestModeSafely(nextMode);
  };
  $('#tour-finish-stay').onclick = () => tourFinishDialog.close();
  $('#tour-finish-guest').onclick = () => {
    tourFinishDialog.close();
    void requestModeSafely('overview');
  };
  for (const dialog of [tourStartDialog, tourFinishDialog]) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (
        event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom
      ) return;
      if (dialog === tourStartDialog) {
        pendingTourMode = null;
        pendingMinimapTarget = null;
      }
      dialog.close();
    });
  }
  tourStartDialog.addEventListener('cancel', () => {
    pendingTourMode = null;
    pendingMinimapTarget = null;
  });
  function resizeLargeMinimap() {
    const rect = miniLarge.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const density = Math.min(devicePixelRatio, 2);
    const width = Math.max(1, Math.round(rect.width * density));
    const height = Math.max(1, Math.round(rect.height * density));
    if (miniLarge.width !== width || miniLarge.height !== height) {
      miniLarge.width = width;
      miniLarge.height = height;
    }
    largeMinimapCenter = clampLargeMinimapCenter(largeMinimapCenter);
    dirty = true;
  }
  function largeMinimapMetrics() {
    const rect = miniLarge.getBoundingClientRect();
    const density = miniLarge.width / Math.max(1, rect.width);
    const padding = 18 * density;
    return {
      padding,
      baseSpan: minimapFitSpan(map, miniLarge.width, miniLarge.height, { padding })
    };
  }
  function clampLargeMinimapCenter(center) {
    if (!miniLarge.clientWidth || !miniLarge.clientHeight) return center;
    const { padding, baseSpan } = largeMinimapMetrics();
    const span = baseSpan / largeMinimapZoom;
    const visibleHeight = span * (miniLarge.height - padding * 2)
      / (miniLarge.width - padding * 2);
    const worldCenterX = (map.left + map.right) / 2;
    const worldCenterZ = (map.top + map.bottom) / 2;
    return {
      x: span >= map.right - map.left
        ? worldCenterX
        : Math.max(map.left + span / 2, Math.min(map.right - span / 2, center.x)),
      z: visibleHeight >= map.bottom - map.top
        ? worldCenterZ
        : Math.max(map.top + visibleHeight / 2, Math.min(map.bottom - visibleHeight / 2, center.z))
    };
  }
  function largeMinimapView() {
    const { padding, baseSpan } = largeMinimapMetrics();
    largeMinimapCenter = clampLargeMinimapCenter(largeMinimapCenter);
    if (largeMinimapZoom === 1) {
      return createMinimapView(map, miniLarge.width, miniLarge.height, { padding });
    }
    return createMinimapView(map, miniLarge.width, miniLarge.height, {
      center: largeMinimapCenter,
      span: baseSpan / largeMinimapZoom,
      padding
    });
  }
  function syncMinimapZoomLabel() {
    $('#minimap-zoom-label').textContent = `${Math.round(largeMinimapZoom * 100)}%`;
    $('#minimap-zoom-out').disabled = largeMinimapZoom <= 1;
    $('#minimap-zoom-in').disabled = largeMinimapZoom >= 8;
  }
  function setLargeMinimapZoom(nextZoom, anchorPoint = null, anchorWorld = null) {
    const previousView = minimapDialog.open ? largeMinimapView() : null;
    const next = Math.max(1, Math.min(8, nextZoom));
    const worldAnchor = anchorWorld ?? (anchorPoint && previousView
      ? minimapToWorld(previousView, anchorPoint)
      : null);
    largeMinimapZoom = next;
    if (anchorPoint && worldAnchor) {
      const nextView = largeMinimapView();
      const movedAnchor = minimapToWorld(nextView, anchorPoint);
      largeMinimapCenter = clampLargeMinimapCenter({
        x: largeMinimapCenter.x + worldAnchor.x - movedAnchor.x,
        z: largeMinimapCenter.z + worldAnchor.z - movedAnchor.z
      });
    }
    syncMinimapZoomLabel();
    dirty = true;
  }
  function resetLargeMinimap() {
    largeMinimapZoom = 1;
    largeMinimapCenter = {
      x: (map.left + map.right) / 2,
      z: (map.top + map.bottom) / 2
    };
    minimapPointers.clear();
    minimapGestureMoved = false;
    syncMinimapZoomLabel();
    dirty = true;
  }
  function minimapCanvasPoint(event) {
    const rect = miniLarge.getBoundingClientRect();
    const density = miniLarge.width / Math.max(1, rect.width);
    return {
      x: (event.clientX - rect.left) * density,
      y: (event.clientY - rect.top) * density
    };
  }
  function showMinimap() {
    visitTracker.feature('minimap');
    feedback.cancelPick();
    stopOverviewAutoRotate();
    stopAutoMove();
    exitMouseLook();
    keys.clear();
    resetLargeMinimap();
    minimapDialog.showModal();
    resizeLargeMinimap();
    requestAnimationFrame(resizeLargeMinimap);
  }
  function toggleMinimap() {
    if (minimapDialog.open) minimapDialog.close();
    else showMinimap();
  }
  $('#minimap-open').onclick = showMinimap;
  $('#minimap-close').onclick = () => minimapDialog.close();
  minimapDialog.addEventListener('click', event => {
    if (event.target !== minimapDialog) return;
    const rect = minimapDialog.getBoundingClientRect();
    if (
      event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom
    ) return;
    minimapDialog.close();
  });
  miniLarge.addEventListener('click', event => {
    if (event.button !== 0 || minimapGestureMoved) {
      minimapGestureMoved = false;
      return;
    }
    const view = largeMinimapView();
    const canvasPoint = minimapCanvasPoint(event);
    if (!minimapPointContains(view, canvasPoint)) return;
    const point = minimapToWorld(view, canvasPoint);
    if (
      point.x < map.left + 1 || point.x > map.right - 1
      || point.z < map.top + 1 || point.z > map.bottom - 1
    ) return;
    if (mode === 'overview') {
      if (!map.canWalk(point.x, point.z)) {
        toast.info('Chỗ đó bị nhà hoặc mặt nước che; chọn điểm trên lối trống nhé.');
        return;
      }
      pendingMinimapTarget = point;
      minimapDialog.close();
      requestTourStart('walk');
      return;
    }
    if (setAutoTarget(point)) minimapDialog.close();
  });
  miniLarge.addEventListener('pointermove', event => {
    const view = largeMinimapView();
    const canvasPoint = minimapCanvasPoint(event);
    if (minimapPointers.has(event.pointerId)) {
      const previous = minimapPointers.get(event.pointerId);
      minimapPointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY
      });
      const points = [...minimapPointers.values()];
      if (points.length === 1) {
        if (largeMinimapZoom === 1) return;
        const deltaX = event.clientX - previous.x;
        const deltaY = event.clientY - previous.y;
        const density = miniLarge.width / Math.max(1, miniLarge.clientWidth);
        minimapGestureMoved ||= Math.hypot(deltaX, deltaY) > 2;
        largeMinimapCenter = clampLargeMinimapCenter({
          x: largeMinimapCenter.x - deltaX * density / view.scale,
          z: largeMinimapCenter.z - deltaY * density / view.scale
        });
      } else if (points.length === 2) {
        const distance = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
        const previousDistance = Number(miniLarge.dataset.pinchDistance);
        if (previousDistance > 0) {
          minimapGestureMoved = true;
          const midpoint = minimapCanvasPoint({
            clientX: (points[0].x + points[1].x) / 2,
            clientY: (points[0].y + points[1].y) / 2
          });
          setLargeMinimapZoom(largeMinimapZoom * distance / previousDistance, midpoint);
        }
        miniLarge.dataset.pinchDistance = String(distance);
      }
      miniLarge.dataset.dragging = 'true';
      dirty = true;
      return;
    }
    const overMap = minimapPointContains(view, {
      x: canvasPoint.x,
      y: canvasPoint.y
    });
    miniLarge.dataset.mapHover = String(overMap);
  });
  miniLarge.addEventListener('pointerleave', () => {
    delete miniLarge.dataset.mapHover;
  });
  miniLarge.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    miniLarge.setPointerCapture(event.pointerId);
    minimapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    minimapGestureMoved = false;
    const points = [...minimapPointers.values()];
    if (points.length === 2) {
      miniLarge.dataset.pinchDistance = String(Math.hypot(
        points[1].x - points[0].x,
        points[1].y - points[0].y
      ));
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    miniLarge.addEventListener(type, event => {
      minimapPointers.delete(event.pointerId);
      if (!minimapPointers.size) delete miniLarge.dataset.pinchDistance;
      delete miniLarge.dataset.dragging;
    });
  }
  miniLarge.addEventListener('wheel', event => {
    event.preventDefault();
    setLargeMinimapZoom(
      largeMinimapZoom * Math.exp(-event.deltaY * .0015),
      minimapCanvasPoint(event)
    );
  }, { passive: false });
  $('#minimap-zoom-in').onclick = () => setLargeMinimapZoom(largeMinimapZoom * 1.5);
  $('#minimap-zoom-out').onclick = () => setLargeMinimapZoom(largeMinimapZoom / 1.5);
  $('#minimap-recenter').onclick = resetLargeMinimap;
  new ResizeObserver(resizeLargeMinimap).observe(miniLarge);
  void resumeTourAuthReturn();
  perspectiveButton.onclick = () => {
    cameraPerspective = cameraPerspective === 'first' ? 'third' : 'first';
    if (cameraPerspective === 'third') camera.rotation.x = -.28;
    onlineTour?.setPerspective(cameraPerspective);
    syncPerspectiveButton();
    updateHint();
    syncTravelerCamera();
    dirty = true;
    canvas.focus();
  };
  canvas.addEventListener('wheel', event => {
    if (mode === 'overview' || cameraPerspective !== 'third' || event.ctrlKey) return;
    event.preventDefault();
    const deltaPixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1);
    cameraZoom = travelerCameraZoom(cameraZoom, deltaPixels);
    syncTravelerCamera();
    dirty = true;
  }, { passive: false });
  $('#tour-leave').onclick = requestTourExit;
  window.addEventListener('pagehide', () => {
    if (!onlineTour?.active) return;
    onlineTour.checkpoint();
    setMode('overview');
    void onlineTour.leave({ announce: false });
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted || mode === 'overview') return;
    setMode('overview');
    void onlineTour?.leave({ announce: false });
  });
  window.addEventListener('error', event => {
    if (!onlineTour?.active || !event.error) return;
    void recoverTour(event.error);
  });
  window.addEventListener('unhandledrejection', event => {
    if (!onlineTour?.active) return;
    void recoverTour(event.reason instanceof Error ? event.reason : new Error(String(event.reason)));
  });
  canvas.addEventListener('pointerdown', e => {
    if (orbit.enabled || feedback.isPicking()) return;
    if (e.button === 2) {
      if (!mouseLook && !autoTarget) return;
      e.preventDefault();
      handleEscape();
      return;
    }
    if (e.button !== 0) return;
    canvas.focus();
    if (!touch && (mouseLook || autoTarget)) {
      if (chooseAutoTarget(e)) enterMouseLook();
      return;
    }
    if (drag !== null) return;
    drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false
    };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (orbit.enabled || feedback.isPicking()) return;
    if (!drag) {
      if (touch || !mouseLook) return;
      camera.rotation.y -= e.movementX * .0035;
      camera.rotation.x = clamp(camera.rotation.x - e.movementY * .0035, -1.48, 1.48);
    } else {
      if (drag.pointerId !== e.pointerId) return;
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) drag.moved = true;
      camera.rotation.y -= (e.clientX - drag.lastX) * .0035;
      camera.rotation.x = clamp(camera.rotation.x - (e.clientY - drag.lastY) * .0035, -1.48, 1.48);
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
    }
    syncTravelerCamera();
    dirty = true;
  });
  canvas.addEventListener('pointerup', e => {
    if (drag?.pointerId !== e.pointerId) return;
    if (!drag.moved && chooseAutoTarget(e) && !touch) enterMouseLook();
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('contextmenu', e => {
    if (!orbit.enabled && (mouseLook || autoTarget)) e.preventDefault();
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (pointerWasLocked && !locked) pointerUnlockedAt = performance.now();
    pointerWasLocked = locked;
    mouseLook = locked;
    updateHint();
  });
  function handleEscape() {
    if (performance.now() - pointerUnlockedAt < 250) return;
    if (mouseLook) exitMouseLook();
    else if (!orbit.enabled) requestTourExit();
  }
  function changePlaceWithKey(code) {
    if (stops.length < 2) return;
    const step = code === 'KeyR'
      ? 1 + Math.floor(Math.random() * (stops.length - 1))
      : code === 'KeyE' ? 1 : -1;
    chooseStop((selected + step + stops.length) % stops.length, false);
  }
  installKeyboardShortcuts({
    heldKeys: keys,
    canHandle(action) {
      const openDialogs = [...document.querySelectorAll('dialog[open]')];
      if (action === 'toggleMinimap') {
        return openDialogs.every(dialog => dialog === minimapDialog);
      }
      return openDialogs.length === 0;
    },
    onAction(action, event) {
      if (action === 'toggleMinimap') {
        toggleMinimap();
      } else if (action === 'openFeedback') {
        if ($('#feedback-panel').hidden) feedback.openFeed();
      } else if (action === 'openChat') {
        const toggle = $('#global-chat-toggle');
        const panel = $('#global-chat-panel');
        if (toggle.hidden) {
          toast.info('Trò chuyện chung sẽ mở khi kết nối tài khoản đã sẵn sàng.');
        } else if (panel.hidden) {
          toggle.click();
        }
      } else if (action === 'escape') {
        const chatPanel = $('#global-chat-panel');
        if (!chatPanel.hidden) {
          $('#global-chat-close').click();
        } else if ($('#visit-counter').dataset.open === 'true') {
          $('#visit-counter-toggle').click();
        } else if (feedback.isPicking()) {
          feedback.cancelPick();
          canvas.focus();
        } else {
          handleEscape();
        }
      } else if (action === 'changeToRandomPlace') {
        changePlaceWithKey(event.code);
      } else if (
        (action === 'moveDownOrPreviousPlace' || action === 'moveUpOrNextPlace')
        && mode !== 'fly'
      ) {
        if (!event.repeat) changePlaceWithKey(event.code);
        return false;
      } else if (shortcutDefinitions[event.code]?.hold) {
        if (!event.repeat && event.code !== 'ShiftLeft' && event.code !== 'ShiftRight') stopAutoMove();
      }
    }
  });
  document.addEventListener('focusin', event => {
    if (event.target instanceof Element && event.target.matches('input,textarea,select,[contenteditable="true"]')) {
      keys.clear();
    }
  });
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => keys.clear());
  $('#info').addEventListener('click', () => keys.clear());
  for (const b of document.querySelectorAll('[data-key]')) {
    b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.key); };
    b.onlostpointercapture = () => keys.delete(b.dataset.key);
  }
  function move(dt) {
    const held = (...codes) => Number(codes.some(c => keys.has(c)));
    const f = held('KeyW','ArrowUp') - held('KeyS','ArrowDown'), s = held('KeyD','ArrowRight') - held('KeyA','ArrowLeft');
    if (mode === 'overview') {
      panOverview(camera, orbit, map, f, s, dt, sprint || held('ShiftLeft','ShiftRight'));
      return 'idle';
    }
    const u = mode === 'fly' ? held('KeyE') - held('KeyQ') : 0;
    const fast = sprint || held('ShiftLeft','ShiftRight');
    const speed = movementSpeed(mode, fast);
    const d = speed * dt / Math.max(1, Math.hypot(f, s, u)), yaw = camera.rotation.y;
    const p = traveler, previousX = p.x, previousY = p.y, previousZ = p.z;
    advanceBody(p,{
      x:d * (s * Math.cos(yaw) - f * Math.sin(yaw)),
      y:mode==='fly'?clamp(p.y+d*u,1.65,220)-p.y:0,
      z:d * (-s * Math.sin(yaw) - f * Math.cos(yaw))
    },canTravelerOccupy,{
      resolveY:mode==='walk'?(x,z)=>map.heightAt(x,z):(x,z,y)=>y
    });
    travelerYaw = travelerHeading(travelerYaw, yaw, p.x - previousX, p.z - previousZ);
    syncTravelerCamera();
    return locomotionState({
      mode,
      moving:Math.hypot(p.x - previousX, p.y - previousY, p.z - previousZ)>.0001,
      fast,
      forward:f,
      sideways:s
    });
  }
  function moveToTarget(dt) {
    if (!autoTarget || mode === 'overview') return 'idle';
    const held = (...codes) => Number(codes.some(c => keys.has(c)));
    const fast = sprint || held('ShiftLeft','ShiftRight');
    const speed = movementSpeed(mode, fast);
    const previous = traveler.clone();
    const result = advanceToTarget(
      traveler,
      autoTarget,
      speed * dt,
      canTravelerOccupy,
      {resolveY:mode==='walk'?(x,z)=>map.heightAt(x,z):(x,z,y)=>y}
    );
    syncTravelerCamera();
    syncTargetMarker();
    if (result.arrived) stopAutoMove();
    else if (result.moved < .0001) {
      stopAutoMove();
      toast.info('Đường bị chắn; hãy chọn đích gần hơn hoặc chuyển qua chế độ bay nhé.');
    }
    const dx=traveler.x-previous.x,dz=traveler.z-previous.z;
    travelerYaw = travelerHeading(travelerYaw, Math.atan2(-dx, -dz), dx, dz);
    return locomotionState({
      mode,
      moving:result.moved>.0001,
      fast,
      forward:-dx*Math.sin(travelerYaw)-dz*Math.cos(travelerYaw),
      sideways:dx*Math.cos(travelerYaw)-dz*Math.sin(travelerYaw)
    });
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    $('#route-ink').width=w;$('#route-ink').height=h;
    if(wide) fitArrival();
    dirty = true;
  }
  new ResizeObserver(resize).observe(canvas); resize(); setMode('overview'); showSelection();
  if (requestedPlace!==null) setOverview(true);
  void ensureOnlineTour()
    .then(async tour => {
      await tour.connectLobby();
      tour.announceLobbyPresence();
    })
    .catch(error => console.warn('Không mở được lobby vi vu.', error));
  const projected = new T.Vector3(), dir = new T.Vector3();
  function drawHUD() {
    const p = orbit.enabled ? orbit.target : traveler;
    camera.getWorldDirection(dir);
    const heading = Math.atan2(dir.x, -dir.z);
    const headingDegrees = Math.round(heading * 180 / Math.PI);
    $('#needle').style.transform = `rotate(${-heading}rad)`;
    $('#compass-angle').textContent = `${headingDegrees > 0 ? '+' : ''}${headingDegrees}°`;
    $('#compass').setAttribute(
      'aria-label',
      `La bàn: hướng nhìn lệch ${headingDegrees} độ so với bắc. Bấm để quay về hướng bắc.`
    );
    const [lon, lat] = unproject([p.x, p.z]);
    const coordinateQuery = `${lat.toFixed(7)}, ${lon.toFixed(7)}`;
    const altitude = mode === 'walk' ? traveler.y + 1.65 : traveler.y;
    $('#coords').textContent = `${lat.toFixed(5)}° B · ${lon.toFixed(5)}° Đ${orbit.enabled ? '' : ` · ${altitude.toFixed(1)} m`}`;
    coordinateMap.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinateQuery)}`;
    if(wide){
      const ink=$('#route-ink'),pen=ink.getContext('2d'),w=ink.width,h=ink.height;
      pen.clearRect(0,0,w,h);pen.lineJoin=pen.lineCap='round';
      function trace(points){
        pen.beginPath();
        for(const [i,[x,z]] of points.entries()){
          projected.set(x,.1,z).project(camera);
          if(Math.abs(projected.z)>1) return false;
          const sx=(1+projected.x)*w/2,sy=(1-projected.y)*h/2;
          if(i) pen.lineTo(sx,sy);else pen.moveTo(sx,sy);
        }
        return true;
      }
      if(trace(arrival.route.points)){
        pen.lineWidth=5;pen.strokeStyle='#fff0c8';pen.stroke();pen.lineWidth=2.8;pen.strokeStyle='#dc5729';pen.stroke();
      }
      const used=[];
      for(const {b,anchor} of roadLabels){
        projected.copy(anchor).project(camera);
        b.hidden=Math.abs(projected.x)>1||Math.abs(projected.y)>1||Math.abs(projected.z)>1;
        if(b.hidden)continue;
        const half=b.offsetWidth/2,x=clamp((1+projected.x)*w/2,half+3,w-half-3);
        let y=clamp((1-projected.y)*h/2,27,h-4);
        while(y>30&&used.some(p=>Math.abs(p.x-x)<p.half+half+4&&Math.abs(p.y-y)<23)) y-=23;
        used.push({x,y,half});b.style.left=`${x}px`;b.style.top=`${y}px`;
      }
    }else if (arePlaceLabelsVisible({ enabled: placeLabelsVisible, wide, mode })) {
      const placed = [];
      for (let offset = 0; offset < buttons.length; offset++) {
        const i = (selected + offset) % buttons.length;
        const b = buttons[i];
        projected.copy(anchors[i]).project(camera);
        b.hidden = Math.abs(projected.x) > .98 || Math.abs(projected.y) > .96 || Math.abs(projected.z) > 1;
        if (b.hidden) continue;
        const x = (projected.x + 1) / 2 * canvas.clientWidth, y = (1 - projected.y) / 2 * canvas.clientHeight;
        b.style.left = `${x}px`; b.style.top = `${y}px`;
        const compact = placed.some(([px, py]) => Math.abs(x - px) < 160 && Math.abs(y - py) < 32);
        b.classList.toggle('compact', compact);
        placed.push([x, y]);
      }
    }
    guideNpc?.place(camera, canvas, {
      focus: p,
      enabled: !wide && !document.body.classList.contains('feedback-picking')
    });
    feedback.update();
    const mapParticipants = tourParticipants.map(participant => participant.self
      ? { ...participant, position: p }
      : participant);
    drawMinimap(mc, {
      background: landscape.canvas,
      bounds: map,
      width: mini.width,
      height: mini.height,
      center: p,
      heading,
      participants: mapParticipants,
      span: wide ? 2800 : orbit.enabled ? 440 : 140,
      padding: 3,
      density: mini.width / Math.max(1, mini.clientWidth),
      theme: minimapTheme
    });
    if (minimapDialog.open) {
      const density = miniLarge.width / Math.max(1, miniLarge.clientWidth);
      drawMinimap(miniLargeContext, {
        background: landscape.canvas,
        bounds: map,
        width: miniLarge.width,
        height: miniLarge.height,
        heading,
        participants: mapParticipants,
        center: largeMinimapCenter,
        span: largeMinimapZoom === 1
          ? null
          : largeMinimapMetrics().baseSpan / largeMinimapZoom,
        padding: 18 * density,
        density,
        showNames: true,
        theme: minimapTheme
      });
    }
  }
  let last = performance.now(), lastMotion=last;
  renderer.setAnimationLoop(time => {
    const dt = Math.min(.05, Math.max(0, (time - last) / 1000));
    if (!about.open) {
      const manual = ['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE'].some(code => keys.has(code));
      let travelerLocomotion = 'idle';
      if (manual) {
        travelerLocomotion = move(dt);
        dirty = true;
      } else {
        travelerLocomotion = moveToTarget(dt);
        if(travelerLocomotion !== 'idle')dirty = true;
      }
      if (onlineTour?.active && mode !== 'overview') {
        onlineTour.update(dt, tourActorPosition(), travelerYaw, true, travelerLocomotion);
      } else if (onlineTour?.active) {
        onlineTour.update(dt, tourActorPosition(), travelerYaw, false, 'idle');
      }
    }
    const canAutoRotate = autoRotateEnabled
      && mode === 'overview'
      && orbit.enabled
      && !wide
      && !about.open
      && !feedback.isPicking()
      && keys.size === 0
      && time - lastOverviewInteraction >= overviewIdleDelay;
    if (canAutoRotate !== autoRotating) {
      autoRotating = canAutoRotate;
      orbit.autoRotate = canAutoRotate;
      if (canAutoRotate) {
        const anchor = feedback.previewPosition() ?? anchors[selected];
        const offset = camera.position.clone().sub(orbit.target);
        orbit.target.set(anchor.x, 0, anchor.z);
        camera.position.copy(orbit.target).add(offset);
        void backgroundMusic.playAutomatically();
      }
      updateHint();
      dirty = true;
    }
    if (autoRotating) orbit.update(dt);
    last = time;
    const animate=moving&&!document.hidden&&!about.open;
    if(!animate) lastMotion=time;
    const tick=animate&&time-lastMotion>=1000/25;
    if(tick){
      const dt=Math.min(.15,(time-lastMotion)/1000);
      visitors.update(dt);people.update(dt);parkingTraffic.update(dt);sceneEditsLayer?.update(dt);wind.value+=dt;lastMotion=time;
    }
    if(growth.update(time))dirty=true;
    if (floatingMarker.visible || groundMarker.visible) {
      if (!reducedMotion) {
        const phase = time * .001;
        const pulse = (phase * .75) % 1;
        markerWaveA.scale.setScalar(1 + pulse * 1.45);
        markerWaveA.material.opacity = .78 * (1 - pulse);
        markerWaveB.scale.setScalar(.9 + ((pulse + .5) % 1) * 1.55);
        markerWaveB.material.opacity = .5 * (1 - ((pulse + .5) % 1));
        markerCore.scale.setScalar(.94 + Math.sin(phase * Math.PI * 2) * .07);
        markerCore.material.opacity = .78 + Math.sin(phase * Math.PI * 2) * .17;
        markerLight.material.opacity = .1 + (Math.sin(phase * Math.PI * 1.5) + 1) * .055;
        markerBadge.position.y = 3.8 + Math.sin(phase * Math.PI * 2) * .14;
        markerBadge.material.rotation = Math.sin(phase * .8) * .055;
        groundWave.scale.setScalar(1 + pulse * .65);
        groundWave.material.opacity = .7 * (1 - pulse);
        groundCore.material.opacity = .72 + Math.sin(phase * Math.PI * 2) * .14;
      }
      dirty = true;
    }
    if (!dirty&&!tick) return;
    renderer.render(scene, camera);
    if(dirty) drawHUD(); dirty = false;
  });
  await yieldFrame();
  const [{createVisitors},{createPeople},{createAllParkingTraffic}]=await Promise.all([
    import('./visitors.js'),import('./people.js'),import('./parking.js')
  ]);
  let addedFrom=scene.children.length;
  const heritageAssets=await heritageAssetsReady;
  visitors=createVisitors(scene,arrival,heritageAssets);
  parkingTraffic=createAllParkingTraffic(scene,map,heritageAssets);
  growth.add(scene.children.slice(addedFrom),performance.now());
  dirty=true;
  await yieldFrame();
  addedFrom=scene.children.length;
  people=createPeople(scene,map,{
    traffic:[visitors.avoidance,...parkingTraffic.avoidances],
    assets:heritageAssets
  });
  for(const avoidance of [visitors.avoidance,...parkingTraffic.avoidances,people.avoidance]){
    avoidance.setExternalObstacles(externalCollisionActors);
  }
  growth.add(scene.children.slice(addedFrom),performance.now());
  dirty=true;
  if(!isSceneEditsEmpty(normalizeSceneEdits(sceneEdits))){
    addedFrom=scene.children.length;
    const {createSceneEditsLayer}=await import('./scene-edits-runtime.js');
    sceneEditsLayer=createSceneEditsLayer(scene,{
      assets:heritageAssets,
      edits:normalizeSceneEdits(sceneEdits),
      featureDriven:name=>map.features.some(feature=>feature.kind==='building'&&feature.id===name)
    });
    growth.add(scene.children.slice(addedFrom),performance.now());
    dirty=true;
  }
  import('./guide-npc.js').then(async({createGuideNpc})=>{
    guideNpc=await createGuideNpc({
      map,
      container: $('#guide-layer'),
      visitIdentity: visitTracker.identity,
      analyticsReady: visitCounterReady
    });
    dirty=true;
  }).catch(error=>console.warn('Không tải được hướng dẫn viên.',error));
  const {completeLandscape}=await import('./landscape.js');
  await completeLandscape(scene,map,heritageAssets,landscape,{
    yieldFrame,
    onRootsAdded(roots){
      sceneEditsLayer?.applyExisting(roots);
      if(growth.add(roots,performance.now()))dirty=true;
    },
    onProgress(message){
      status.textContent=`Đã mở khung cảnh · đang dựng ${message.toLowerCase()}…`;
      dirty=true;
    }
  });
  renderer.shadowMap.needsUpdate=true;
  dirty=true;
  status.hidden = true;
}

start().catch(error => {
  console.error(error);
  status.textContent = `Không mở được bản đồ 3D: ${error.message} Hãy kiểm tra dữ liệu cục bộ và WebGL 2 rồi tải lại trang.`;
  viewButtons.forEach(b => { b.disabled = true; });
});
