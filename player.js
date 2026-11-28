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
let trackMotion;
let audioURL;
let videoURL;
let animation;
let displacement = 0;
if (reducedMotion.matches) strength.value = '0.3';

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
  pen.beginPath();
  for (const [x, y] of character) pen.lineTo(x * scale, y * scale);
  pen.closePath();
  pen.lineJoin = 'round';
  pen.strokeStyle = '#fff';
  pen.fillStyle = '#fff';
  for (let width = 16; width >= 2; width -= 2) {
    pen.lineWidth = width;
    pen.globalAlpha = 0.15;
    pen.stroke();
  }
  pen.globalAlpha = 1;
  pen.fill();
  return mask;
}

let mask;
const samplesPerSecond = 50;

function measureBass(buffer) {
  // Sample at about 4 kHz and filter each channel independently so stereo
  // phase differences cannot cancel the measured energy.
  const stride = Math.max(1, Math.floor(buffer.sampleRate / 4000));
  const rate = buffer.sampleRate / stride;
  const low = 1 - Math.exp(-2 * Math.PI * 150 / rate);
  const high = 1 - Math.exp(-2 * Math.PI * 32 / rate);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
  const upper = new Float32Array(channels.length);
  const lower = new Float32Array(channels.length);
  const bins = new Float32Array(Math.ceil(buffer.duration * samplesPerSecond));
  const counts = new Uint32Array(bins.length);
  for (let i = 0; i < buffer.length; i += stride) {
    const bin = Math.floor(i / buffer.sampleRate * samplesPerSecond);
    let energy = 0;
    for (let channel = 0; channel < channels.length; channel++) {
      const sample = channels[channel][i];
      upper[channel] += low * (sample - upper[channel]);
      lower[channel] += high * (sample - lower[channel]);
      energy += (upper[channel] - lower[channel]) ** 2;
    }
    bins[bin] += energy / channels.length;
    counts[bin]++;
  }
  let peak = 0;
  for (let i = 0; i < bins.length; i++) {
    bins[i] = Math.sqrt(bins[i] / (counts[i] || 1));
    peak = Math.max(peak, bins[i]);
  }
  let baseline = 0;
  let beat = 0;
  for (let i = 0; i < bins.length; i++) {
    const bass = Math.min(1, bins[i] / Math.max(0.001, peak * 0.7));
    beat = Math.max(beat * 0.79, Math.max(0, bass - baseline - 0.06));
    baseline += (bass - baseline) * 0.16;
    bins[i] = Math.min(1, bass * 0.5 + beat * 0.85);
  }
  return bins;
}

async function prepareMotion(file, url) {
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  try {
    context ||= new AudioEngine();
    const bytes = await file.arrayBuffer();
    if (url !== audioURL) return;
    const buffer = await context.decodeAudioData(bytes);
    if (url !== audioURL) return;
    trackMotion = measureBass(buffer);
    statusMessage.textContent = audio.paused ? '曲を読み込みました。再生を押してください。' : '再生中';
  } catch {
    if (url === audioURL) statusMessage.textContent = 'この曲の低音を解析できませんでした。音声は再生できます。';
  }
}

function renderMotion() {
  if (audio.paused) return;
  const position = audio.currentTime * samplesPerSecond;
  const index = Math.floor(position);
  const current = trackMotion?.[index] || 0;
  const next = trackMotion?.[index + 1] || 0;
  const target = current + (next - current) * (position - index);
  displacement += (target - displacement) * 0.36;
  const amount = Number(strength.value) * displacement;
  motion.hidden = amount < 0.012 || !frame.naturalWidth;
  if (!motion.hidden) {
    mask ||= makeMask();
    paint.clearRect(0, 0, motion.width, motion.height);
    paint.drawImage(frame, 10 * amount, -16 * amount);
    paint.globalCompositeOperation = 'destination-in';
    paint.drawImage(mask, 0, 0);
    paint.globalCompositeOperation = 'source-over';
  }
  animation = requestAnimationFrame(renderMotion);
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
  trackMotion = undefined;
  audio.src = audioURL;
  play.disabled = false;
  updateTime();
  statusMessage.textContent = '曲の低音を解析中です。再生できます。';
  prepareMotion(file, audioURL);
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
  displacement = 0;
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
