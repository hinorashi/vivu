export const backgroundMusicPreferenceKey = 'vivu-background-music-enabled';

export function musicEnabledFromStorage(value) {
  return value !== 'false';
}

export function musicTracksFromAssets(assets) {
  return Object.entries(assets)
    .map(([path, url]) => {
      const filename = path.split('/').pop();
      return {
        title: filename,
        filename,
        url
      };
    })
    .sort((left, right) => left.filename.localeCompare(right.filename, 'vi', {
      numeric: true,
      sensitivity: 'base'
    }));
}

export function adjacentTrackIndex(index, length, direction) {
  if (!Number.isInteger(length) || length < 1) {
    throw new Error('Danh sách nhạc nền phải có ít nhất một bài.');
  }
  return (index + direction % length + length) % length;
}

export function createBackgroundMusic({
  tracks,
  audio = new Audio(),
  onStateChange = () => {},
  onError = () => {},
  random = Math.random
}) {
  if (!Array.isArray(tracks)) {
    throw new Error('Danh sách nhạc nền phải là một mảng.');
  }

  let currentIndex = tracks.length
    ? Math.min(tracks.length - 1, Math.floor(random() * tracks.length))
    : 0;
  let enabled = tracks.length > 0;
  let manuallyPaused = false;
  let playRequest = 0;

  audio.preload = 'none';
  audio.volume = .42;

  function state() {
    return {
      enabled,
      index: currentIndex,
      track: tracks[currentIndex] ?? null,
      playing: enabled && !audio.paused
    };
  }

  function notify() {
    onStateChange(state());
  }

  function report(error, details) {
    onError(error, { ...details, track: tracks[currentIndex] });
  }

  function loadCurrentTrack() {
    if (tracks[currentIndex]) audio.src = tracks[currentIndex].url;
    notify();
  }

  async function play({ automatic = false } = {}) {
    if (!enabled || tracks.length === 0 || (automatic && manuallyPaused)) return false;
    const request = ++playRequest;
    try {
      await audio.play();
      if (request !== playRequest || !enabled) return false;
      if (!automatic) manuallyPaused = false;
      notify();
      return true;
    } catch (error) {
      if (request !== playRequest || error?.name === 'AbortError') return false;
      if (automatic && error?.name === 'NotAllowedError') return false;
      report(error, { automatic, source: 'play' });
      notify();
      return false;
    }
  }

  function pause() {
    ++playRequest;
    audio.pause();
    notify();
  }

  async function selectTrack(direction, keepPlaying = !audio.paused) {
    if (tracks.length === 0) return false;
    ++playRequest;
    audio.pause();
    currentIndex = adjacentTrackIndex(currentIndex, tracks.length, direction);
    loadCurrentTrack();
    if (keepPlaying) return play();
    return false;
  }

  audio.addEventListener('play', notify);
  audio.addEventListener('pause', notify);
  audio.addEventListener('ended', () => {
    void selectTrack(1, true);
  });
  audio.addEventListener('error', () => {
    report(audio.error ?? new Error('Không đọc được tệp nhạc.'), {
      automatic: false,
      source: 'load'
    });
  });

  loadCurrentTrack();

  return {
    state,
    setEnabled(nextEnabled) {
      enabled = Boolean(nextEnabled) && tracks.length > 0;
      if (!enabled) {
        ++playRequest;
        audio.pause();
      }
      notify();
    },
    play,
    playAutomatically() {
      return play({ automatic: true });
    },
    togglePlayback() {
      if (audio.paused) {
        manuallyPaused = false;
        return play();
      }
      manuallyPaused = true;
      pause();
      return Promise.resolve(false);
    },
    previous() {
      return selectTrack(-1);
    },
    next() {
      return selectTrack(1);
    }
  };
}
