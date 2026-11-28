'use strict';

const byId = (id) => document.getElementById(id);
const audio = byId('audio');
const video = byId('video');
const frame = byId('frame');
const motion = byId('motion');
const paint = motion.getContext('2d');
const play = byId('play');
const seek = byId('seek');
const statusMessage = byId('status');
const strength = byId('strength');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let context;
let analyser;
let bins;
let audioURL;
let videoURL;
let animation;
let previousBass = 0;
let envelope = 0;
let beat = 0;

// Coordinates in the 850 px reference view. The inset leaves the silhouette,
// speaker cabinets, cables and floor untouched even at maximum displacement.
const character = [
  [94, 38], [118, 29], [144, 36], [160, 54], [160, 78], [146, 101],
  [164, 117], [174, 139], [188, 145], [192, 169], [202, 190], [211, 217],
  [208, 248], [212, 272], [199, 293], [187, 310], [171, 309], [153, 291],
  [114, 286], [98, 305], [83, 303], [79, 278], [65, 267], [49, 257],
  [52, 243], [61, 229], [67, 210], [73, 176], [87, 148], [97, 133],
  [107, 116], [103, 98], [91, 84], [83, 68], [88, 50]
];

function makeMask() {
  const mask = document.createElement('canvas');
  mask.width = motion.width;
  mask.height = motion.height;
  const pen = mask.getContext('2d');
  const scale = 1672 / 850;
  const offset = 600;
  pen.shadowColor = '#fff';
  pen.shadowBlur = 14;
  pen.shadowOffsetX = offset;
  pen.beginPath();
  for (const [x, y] of character) pen.lineTo(x * scale - offset, y * scale);
  pen.closePath();
  pen.fill();
  return mask;
}

let mask;

function renderMotion() {
  if (audio.paused || !analyser) return;
  analyser.getByteFrequencyData(bins);
  const step = context.sampleRate / analyser.fftSize;
  const first = Math.max(1, Math.ceil(35 / step));
  const last = Math.floor(155 / step);
  let power = 0;
  for (let i = first; i <= last; i++) power += (bins[i] / 255) ** 2;
  const bass = Math.sqrt(power / (last - first + 1));
  envelope += (bass - envelope) * 0.15;
  beat = Math.max(beat * 0.87, Math.max(0, bass - previousBass - 0.03) * 2.5);
  previousBass = bass;
  const amount = Number(strength.value) * Math.min(1, envelope * 0.5 + beat);
  motion.hidden = amount < 0.015 || reducedMotion.matches || !frame.naturalWidth;
  if (!motion.hidden) {
    mask ||= makeMask();
    paint.clearRect(0, 0, motion.width, motion.height);
    paint.drawImage(frame, 2.5 * amount, -5 * amount);
    paint.globalCompositeOperation = 'destination-in';
    paint.drawImage(mask, 0, 0);
    paint.globalCompositeOperation = 'source-over';
  }
  animation = requestAnimationFrame(renderMotion);
}

function startAudioContext() {
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  if (!AudioEngine) return;
  if (!context) {
    context = new AudioEngine();
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.45;
    context.createMediaElementSource(audio).connect(analyser);
    analyser.connect(context.destination);
    bins = new Uint8Array(analyser.frequencyBinCount);
  }
  context.resume().catch(() => {
    statusMessage.textContent = '音声を開始できませんでした。もう一度再生を押してください。';
  });
}

function syncVideo() {
  if (videoURL && Number.isFinite(video.duration) && video.duration > 0) {
    const position = audio.currentTime % video.duration;
    if (Math.abs(video.currentTime - position) > 0.18) video.currentTime = position;
  }
}

function playVideo() {
  if (videoURL && video.paused) {
    video.play().catch((error) => {
      if (error.name !== 'AbortError') statusMessage.textContent = '動画を再生できませんでした。Safariで再生できる形式を選んでください。';
    });
  }
}

function clock(seconds) {
  const whole = Math.floor(seconds || 0);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function updateTime() {
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  seek.disabled = !duration;
  seek.max = duration;
  seek.value = audio.currentTime;
  byId('time').textContent = clock(audio.currentTime) + ' / ' + clock(duration);
}

byId('audio-file').addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  audio.pause();
  if (audioURL) URL.revokeObjectURL(audioURL);
  audioURL = URL.createObjectURL(file);
  audio.src = audioURL;
  play.disabled = false;
  updateTime();
  statusMessage.textContent = '曲を読み込みました。再生を押してください。';
});

byId('video-file').addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  video.pause();
  if (videoURL) URL.revokeObjectURL(videoURL);
  videoURL = URL.createObjectURL(file);
  video.muted = true;
  video.src = videoURL;
  video.hidden = false;
  if (!audio.paused) playVideo();
});

play.addEventListener('click', () => {
  if (!audio.paused) {
    audio.pause();
    return;
  }
  try {
    startAudioContext();
  } catch {
    statusMessage.textContent = '音楽への反応を開始できませんでした。';
  }
  syncVideo();
  audio.play().catch((error) => {
    if (error.name !== 'AbortError') {
      video.pause();
      statusMessage.textContent = '曲を再生できませんでした。WAVまたはMP3を選び直してください。';
    }
  });
  playVideo();
});

audio.addEventListener('playing', () => {
  play.textContent = '一時停止';
  statusMessage.textContent = '再生中';
  syncVideo();
  playVideo();
  cancelAnimationFrame(animation);
  renderMotion();
});

function pauseVisuals() {
  video.pause();
  cancelAnimationFrame(animation);
  motion.hidden = true;
  previousBass = envelope = beat = 0;
}

audio.addEventListener('waiting', pauseVisuals);
audio.addEventListener('pause', () => {
  pauseVisuals();
  play.textContent = '再生';
  statusMessage.textContent = audio.ended ? '再生が終了しました。' : '一時停止中';
});
audio.addEventListener('error', () => {
  pauseVisuals();
  play.textContent = '再生';
  play.disabled = true;
  statusMessage.textContent = '曲を読み込めませんでした。対応するWAVまたはMP3を選んでください。';
});
video.addEventListener('error', () => {
  video.hidden = true;
  statusMessage.textContent = '動画を読み込めませんでした。Safariで再生できる形式を選んでください。';
});

video.addEventListener('loadedmetadata', syncVideo);
audio.addEventListener('seeked', syncVideo);
audio.addEventListener('durationchange', updateTime);
audio.addEventListener('timeupdate', () => {
  updateTime();
  if (!audio.paused && !video.paused) syncVideo();
});
seek.addEventListener('input', () => {
  audio.currentTime = Number(seek.value);
  syncVideo();
});

const full = byId('full');
full.addEventListener('click', () => {
  const expanded = document.body.classList.toggle('expanded');
  full.textContent = expanded ? '閉じる' : '全画面';
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('expanded')) full.click();
});
