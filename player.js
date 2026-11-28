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
let previousFrameTime;
if (reducedMotion.matches) strength.value = '0.3';

// The artwork remains the base layer. These inset outlines keep the
// deformation off the surrounding frame and anchor both soles to the floor.
const scale = 1672 / 850;
const character = [
  [94, 38], [118, 29], [144, 36], [160, 54], [160, 78], [146, 101],
  [164, 117], [174, 139], [188, 145], [192, 169], [202, 190], [211, 217],
  [208, 248], [212, 272], [199, 293], [187, 310], [174, 321], [176, 346],
  [190, 377], [198, 394], [213, 399], [219, 420], [234, 433], [244, 450],
  [244, 458], [204, 457], [192, 444], [188, 423], [183, 405], [174, 390],
  [162, 365], [150, 344], [143, 323], [130, 306], [116, 309], [112, 335],
  [106, 358], [104, 384], [112, 404], [115, 427], [125, 449], [124, 460],
  [81, 460], [77, 447], [82, 425], [88, 406], [85, 386], [87, 356],
  [91, 334], [86, 310], [79, 278], [65, 267], [49, 257],
  [52, 243], [61, 229], [67, 210], [73, 176], [87, 148], [97, 133],
  [107, 116], [103, 98], [91, 84], [83, 68], [88, 50]
];

function makeMask() {
  const mask = document.createElement('canvas');
  mask.width = 500;
  mask.height = motion.height;
  const pen = mask.getContext('2d');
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

let artwork;
let artworkPaint;
let mask;
let conePaint;
const coneSize = 256;
const speakers = [
  [43, 188, 24, 34, -0.28], [42, 359, 29, 46, 0.16],
  [789, 209, 29, 36, 0.40], [765, 357, 33, 51, 0.32]
];

function prepareArtwork() {
  artwork = document.createElement('canvas');
  artwork.width = 500;
  artwork.height = motion.height;
  artworkPaint = artwork.getContext('2d');
  mask = makeMask();
  const cone = document.createElement('canvas');
  cone.width = cone.height = coneSize;
  conePaint = cone.getContext('2d');
}

function blinkAmount(time) {
  const cycle = (time + 3) % 11.3;
  const elapsed = cycle >= 8.4 ? cycle - 8.4 : cycle - 4.8;
  if (elapsed < 0 || elapsed > 0.19) return 0;
  return elapsed < 0.075 ? elapsed / 0.075 : (0.19 - elapsed) / 0.115;
}

function drawEyelid(pen, x, y, width, height, tilt, closure) {
  if (closure === 0) return;
  pen.save();
  pen.translate(x, y);
  pen.rotate(tilt);
  pen.beginPath();
  pen.ellipse(0, 0, width, height, 0, 0, 2 * Math.PI);
  pen.clip();
  const lid = pen.createLinearGradient(0, -height, 0, height);
  lid.addColorStop(0, '#ad6059');
  lid.addColorStop(0.65, '#f5a491');
  lid.addColorStop(1, '#f9ab98');
  const edge = -height + 1.58 * height * closure;
  pen.beginPath();
  pen.moveTo(-width - 1, -height - 1);
  pen.lineTo(width + 1, -height - 1);
  pen.lineTo(width, edge - 2);
  pen.quadraticCurveTo(0, edge + height * 0.68, -width, edge - 2);
  pen.closePath();
  pen.fillStyle = lid;
  pen.fill();
  pen.beginPath();
  pen.moveTo(-width, edge - 2);
  pen.quadraticCurveTo(0, edge + height * 0.68, width, edge - 2);
  pen.strokeStyle = '#382323';
  pen.lineWidth = 1.5;
  pen.stroke();
  pen.restore();
}

function drawCharacter(time, amount, blink) {
  artworkPaint.clearRect(0, 0, artwork.width, artwork.height);
  artworkPaint.drawImage(frame, 0, 0);
  drawEyelid(artworkPaint, 258, 127, 20, 11, 0.22, blink);
  drawEyelid(artworkPaint, 306, 150, 9, 10, 0.36, blink);
  const lean = Math.sin(time * 2.45) * amount;
  const ground = 920;
  for (let row = 0; row < ground; row += 6) {
    const height = Math.min(6, ground - row);
    const reach = 1 - row / ground;
    const knee = Math.exp(-((row - 710) ** 2) / 22000);
    const shift = lean * (19 * reach + 12 * knee);
    const drop = amount * (14 * reach + 3 * knee);
    paint.drawImage(artwork, 0, row, artwork.width, height,
      shift, row + drop, artwork.width, height + 1);
  }
  paint.globalCompositeOperation = 'destination-in';
  paint.drawImage(mask, 0, 0);
  paint.globalCompositeOperation = 'source-over';
}

function drawSpeaker(cx, cy, width, height, rotation, amount) {
  const x = cx * scale;
  const y = cy * scale;
  const w = width * scale;
  const h = height * scale;
  const center = coneSize / 2;
  const expansion = 1 + amount * 0.16;
  conePaint.clearRect(0, 0, coneSize, coneSize);
  conePaint.save();
  conePaint.translate(center, center);
  conePaint.scale(expansion, expansion);
  conePaint.drawImage(frame, -x, -y);
  conePaint.restore();
  conePaint.save();
  conePaint.translate(center, center);
  conePaint.rotate(rotation);
  conePaint.scale(w, h);
  const fade = conePaint.createRadialGradient(0, 0, 0.52, 0, 0, 1);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.7, '#fff');
  fade.addColorStop(1, 'transparent');
  conePaint.globalCompositeOperation = 'destination-in';
  conePaint.fillStyle = fade;
  conePaint.fillRect(-8, -8, 16, 16);
  conePaint.globalCompositeOperation = 'source-atop';
  conePaint.fillStyle = 'rgba(255, 212, 99, ' + amount * 0.12 + ')';
  conePaint.fillRect(-8, -8, 16, 16);
  conePaint.restore();
  paint.drawImage(conePaint.canvas, x - center, y - center);
}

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
  const time = audio.currentTime;
  const position = time * samplesPerSecond;
  const index = Math.floor(position);
  const current = trackMotion?.[index] || 0;
  const next = trackMotion?.[index + 1] || 0;
  const target = current + (next - current) * (position - index);
  const elapsed = Math.max(0, time - (previousFrameTime ?? time - 0.016));
  previousFrameTime = time;
  displacement += (target - displacement) * (1 - Math.exp(-Math.max(0.008, elapsed) * 17));
  const gain = Number(strength.value);
  const amount = gain * displacement;
  const pulse = gain * target;
  const blink = gain > 0 ? blinkAmount(time) : 0;
  motion.hidden = (amount < 0.012 && pulse < 0.012 && blink === 0) || !frame.naturalWidth;
  if (!motion.hidden) {
    if (!artwork) prepareArtwork();
    paint.clearRect(0, 0, motion.width, motion.height);
    if (amount >= 0.012 || blink > 0) drawCharacter(time, amount, blink);
    if (pulse >= 0.012) {
      for (const [x, y, w, h, angle] of speakers) drawSpeaker(x, y, w, h, angle, pulse);
    }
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
  previousFrameTime = undefined;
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
