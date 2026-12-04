import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjacentTrackIndex,
  createBackgroundMusic,
  musicEnabledFromStorage,
  musicTracksFromAssets
} from '../src/background-music.js';

class FakeAudio extends EventTarget {
  paused = true;
  preload = '';
  src = '';
  volume = 1;
  playCalls = 0;

  async play() {
    this.playCalls += 1;
    this.paused = false;
    this.dispatchEvent(new Event('play'));
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }
}

const tracks = [
  { title: 'Bài một', filename: 'mot.mp3', url: '/mot.mp3' },
  { title: 'Bài hai', filename: 'hai.mp3', url: '/hai.mp3' },
  { title: 'Bài ba', filename: 'ba.mp3', url: '/ba.mp3' }
];

test('nhạc nền mặc định bật và vòng playlist hai chiều', () => {
  assert.equal(musicEnabledFromStorage(null), true);
  assert.equal(musicEnabledFromStorage('true'), true);
  assert.equal(musicEnabledFromStorage('false'), false);
  assert.equal(adjacentTrackIndex(0, tracks.length, -1), 2);
  assert.equal(adjacentTrackIndex(2, tracks.length, 1), 0);
  assert.throws(() => adjacentTrackIndex(0, 0, 1), /ít nhất một bài/);
});

test('chọn ngẫu nhiên bài khởi đầu nhưng vẫn điều hướng theo playlist', async () => {
  const audio = new FakeAudio();
  const player = createBackgroundMusic({
    tracks,
    audio,
    random: () => .51
  });

  assert.equal(player.state().index, 1);
  assert.equal(player.state().track, tracks[1]);
  await player.next();
  assert.equal(player.state().index, 2);
});

test('tự tạo playlist từ toàn bộ file trong thư mục music', () => {
  assert.deepEqual(
    musicTracksFromAssets({
      '../music/Khuc-hat-moi.ogg': '/assets/Khuc-hat-moi.abc.ogg',
      '../music/Bai-cu.mp3': '/assets/Bai-cu.def.mp3'
    }),
    [
      { title: 'Bai-cu.mp3', filename: 'Bai-cu.mp3', url: '/assets/Bai-cu.def.mp3' },
      { title: 'Khuc-hat-moi.ogg', filename: 'Khuc-hat-moi.ogg', url: '/assets/Khuc-hat-moi.abc.ogg' }
    ]
  );
});

test('thư mục nhạc trống vẫn cho app chạy bình thường', async () => {
  const audio = new FakeAudio();
  const player = createBackgroundMusic({ tracks: [], audio });

  assert.deepEqual(player.state(), {
    enabled: false,
    index: 0,
    track: null,
    playing: false
  });
  assert.equal(await player.playAutomatically(), false);
  assert.equal(await player.next(), false);
  player.setEnabled(true);
  assert.equal(player.state().enabled, false);
});

test('đổi bài vẫn giữ trạng thái phát và tắt nhạc thì dừng', async () => {
  const audio = new FakeAudio();
  const player = createBackgroundMusic({ tracks, audio, random: () => 0 });

  await player.play();
  await player.next();
  assert.equal(player.state().index, 1);
  assert.equal(player.state().playing, true);

  player.setEnabled(false);
  assert.equal(player.state().enabled, false);
  assert.equal(player.state().playing, false);
  assert.equal(audio.paused, true);
});

test('Pause chủ động không bị tự xoay kích hoạt lại', async () => {
  const audio = new FakeAudio();
  const player = createBackgroundMusic({ tracks, audio });

  await player.playAutomatically();
  await player.togglePlayback();
  const playCalls = audio.playCalls;
  await player.playAutomatically();

  assert.equal(player.state().playing, false);
  assert.equal(audio.playCalls, playCalls);
});

test('autoplay bị Chrome chặn không được báo là lỗi người dùng', async () => {
  const audio = new FakeAudio();
  audio.play = async () => {
    throw new DOMException('play() failed', 'NotAllowedError');
  };
  const errors = [];
  const player = createBackgroundMusic({
    tracks,
    audio,
    onError: error => errors.push(error)
  });

  assert.equal(await player.playAutomatically(), false);
  assert.equal(errors.length, 0);
});

test('hết bài tự chuyển sang bài kế tiếp', async () => {
  const audio = new FakeAudio();
  const player = createBackgroundMusic({ tracks, audio, random: () => 0 });

  await player.play();
  audio.paused = true;
  audio.dispatchEvent(new Event('ended'));
  await Promise.resolve();

  assert.equal(player.state().index, 1);
  assert.equal(player.state().playing, true);
});
