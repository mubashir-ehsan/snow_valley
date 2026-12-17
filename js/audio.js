// Tiny synthesized audio kit — no asset files needed.
let ctx = null;
let master = null;
let muted = false;

function noiseBuffer(seconds = 1) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function wind() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = 0.045;
  src.connect(filter).connect(gain).connect(master);
  src.start();

  // slow gusts
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.06;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.02;
  lfo.connect(lfoGain).connect(gain.gain);
  lfo.start();
}

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const resume = () => { if (ctx && ctx.state === 'suspended') ctx.resume(); };
  document.addEventListener('touchend', resume);
  document.addEventListener('click', resume);
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  wind();
}

export function setMuted(value) {
  muted = Boolean(value);
  if (master) master.gain.value = muted ? 0 : 0.55;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.55;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone({ from = 440, to = from, dur = 0.15, type = 'sine', gain = 0.18, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.15, type = 'bandpass', freq = 900, q = 1, gain = 0.18, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(Math.max(0.2, dur + 0.05));
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

export function sfx(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'gunshot':
      noise({ dur: 0.12, type: 'highpass', freq: 1800, q: 0.7, gain: 0.32 });
      noise({ dur: 0.35, type: 'lowpass', freq: 280, gain: 0.26 });
      tone({ from: 120, to: 42, dur: 0.3, type: 'sawtooth', gain: 0.18 });
      break;
    case 'reload':
      noise({ dur: 0.06, type: 'bandpass', freq: 1200, gain: 0.12 });
      noise({ dur: 0.06, type: 'bandpass', freq: 900, gain: 0.1, delay: 0.55 });
      break;
    case 'shoot':
      noise({ dur: 0.09, type: 'bandpass', freq: 1400, q: 0.8, gain: 0.22 });
      tone({ from: 700, to: 240, dur: 0.16, type: 'triangle', gain: 0.1 });
      break;
    case 'hit':
      tone({ from: 180, to: 55, dur: 0.22, type: 'sawtooth', gain: 0.18 });
      noise({ dur: 0.12, type: 'lowpass', freq: 500, gain: 0.18 });
      break;
    case 'pickup':
      tone({ from: 620, to: 940, dur: 0.12, type: 'sine', gain: 0.14 });
      break;
    case 'plant':
      tone({ from: 240, to: 330, dur: 0.14, type: 'triangle', gain: 0.14 });
      break;
    case 'harvest':
      noise({ dur: 0.22, type: 'highpass', freq: 1600, gain: 0.12 });
      tone({ from: 500, to: 760, dur: 0.16, type: 'sine', gain: 0.12 });
      break;
    case 'cook':
      noise({ dur: 0.5, type: 'bandpass', freq: 700, q: 0.6, gain: 0.12 });
      break;
    case 'eat':
      noise({ dur: 0.28, type: 'lowpass', freq: 650, gain: 0.14 });
      tone({ from: 300, to: 220, dur: 0.18, type: 'triangle', gain: 0.08 });
      break;
    case 'shear':
      noise({ dur: 0.14, type: 'highpass', freq: 2400, gain: 0.14 });
      noise({ dur: 0.14, type: 'highpass', freq: 2400, gain: 0.12, delay: 0.1 });
      break;
    case 'call':
      tone({ from: 880, to: 990, dur: 0.16, type: 'sine', gain: 0.12 });
      tone({ from: 1050, to: 1320, dur: 0.2, type: 'sine', gain: 0.12, delay: 0.18 });
      break;
    case 'season':
      tone({ from: 200, to: 820, dur: 0.7, type: 'sine', gain: 0.1 });
      noise({ dur: 0.8, type: 'lowpass', freq: 900, gain: 0.06 });
      break;
    case 'error':
      tone({ from: 190, to: 140, dur: 0.2, type: 'square', gain: 0.08 });
      break;
    case 'death':
      tone({ from: 300, to: 60, dur: 1.1, type: 'sawtooth', gain: 0.16 });
      break;
    default:
      break;
  }
}
