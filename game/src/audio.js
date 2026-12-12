// Procedural sound for The Ember Atlas — WebAudio synthesis only, no files.
//
// A low sea-pad (two detuned triangles through a slow filter sweep) under
// short plucked notes for cards, thuds for hits and chimes for rewards.
// Everything is created lazily on the first user gesture, as browsers
// require, and the whole thing honours the mute toggle (key 0).

let ctx = null;
let master = null;
let padNodes = null;
export let muted = false;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  ctx = new AudioCtor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startPad();
  return ctx;
}

/** The drowned-sea ambience: slow, dark, and quiet enough to ignore. */
function startPad() {
  const gain = ctx.createGain();
  gain.gain.value = 0.045;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain).connect(filter.frequency);
  const notes = [110, 164.81, 220]; // A2 E3 A3 — open, hollow, maritime
  const oscillators = notes.map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 2 ? 'sine' : 'triangle';
    osc.frequency.value = freq;
    osc.detune.value = i * 4 - 4;
    osc.connect(filter);
    osc.start();
    return osc;
  });
  filter.connect(gain).connect(master);
  lfo.start();
  padNodes = { oscillators, lfo, gain };
}

function tone({ freq = 440, end = null, type = 'sine', dur = 0.18, vol = 0.16, delay = 0 }) {
  if (!ensureContext() || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.16, vol = 0.12, freq = 900, delay = 0 }) {
  if (!ensureContext() || muted) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  source.connect(filter).connect(gain).connect(master);
  source.start(t0);
}

/** Named cues the game fires; unknown names are silently ignored. */
export function playCue(name) {
  switch (name) {
    case 'card':
      tone({ freq: 660, end: 880, type: 'triangle', dur: 0.14, vol: 0.12 });
      noiseBurst({ dur: 0.08, vol: 0.05, freq: 2400 });
      break;
    case 'hit':
      noiseBurst({ dur: 0.18, vol: 0.2, freq: 500 });
      tone({ freq: 150, end: 60, type: 'sine', dur: 0.22, vol: 0.22 });
      break;
    case 'block':
      tone({ freq: 320, end: 240, type: 'square', dur: 0.12, vol: 0.07 });
      break;
    case 'hurt':
      tone({ freq: 220, end: 110, type: 'sawtooth', dur: 0.25, vol: 0.12 });
      break;
    case 'gold':
      tone({ freq: 1318, type: 'sine', dur: 0.12, vol: 0.1 });
      tone({ freq: 1760, type: 'sine', dur: 0.18, vol: 0.1, delay: 0.07 });
      break;
    case 'reward':
      [523.25, 659.25, 783.99].forEach((freq, i) =>
        tone({ freq, type: 'triangle', dur: 0.3, vol: 0.12, delay: i * 0.09 }));
      break;
    case 'turn':
      tone({ freq: 392, type: 'triangle', dur: 0.14, vol: 0.09 });
      break;
    case 'select':
      tone({ freq: 880, type: 'sine', dur: 0.07, vol: 0.06 });
      break;
    case 'defeat':
      [392, 311, 233].forEach((freq, i) =>
        tone({ freq, type: 'triangle', dur: 0.5, vol: 0.14, delay: i * 0.22 }));
      break;
    case 'victory':
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
        tone({ freq, type: 'triangle', dur: 0.45, vol: 0.13, delay: i * 0.13 }));
      break;
    default:
      break;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

/** Call from the first click/keypress so the pad can start. */
export function unlockAudio() {
  ensureContext();
}
