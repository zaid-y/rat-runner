// Leak: simple sounds made in code with Web Audio. Nothing plays until the first key press or click.
let ctx = null, out = null, noiseBuf = null, volume = 1;

export function setVolume(v) {                    // 0 = silent, 1 = full
  volume = v;
  if (out) out.gain.value = 0.4 * volume;
}

export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = 0.4 * volume;
      out.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) {
    ctx = null;                                   // no sound, but the game still runs
  }
}

const ready = () => ctx && ctx.state === 'running';

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = 0, delay = 0, to = out) {
  if (!ready()) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(to);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur, vol, freq) {
  if (!ready()) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf;
  f.type = 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);
}

// Voices: nobody says real words, everyone goes "bip pip pip" while their text appears. Each speaker has a pitch (Hz),
// a wave shape and a loudness. '' is the storyteller. Change a voice here.
const VOICES = {
  HEAD: [175, 'square', 0.1],                     // low and heavy
  GUARD: [300, 'sawtooth', 0.1],                  // a gruff cat
  GHOST: [560, 'square', 0.1],                   // a computer
  '': [820, 'triangle', 0.16],                    // small and soft
};
const LETTER = 0.055, COMMA = 0.16, STOP = 0.3;   // seconds each one takes

// When each letter of the text is said, in seconds from the start. Faster if it would take longer than max.
export function speechTimes(text, max = Infinity) {
  let t = 0;
  const times = [...text].map((c) => { const at = t; t += c === ',' ? COMMA : '.?!'.includes(c) ? STOP : LETTER; return at; });
  const last = times.length ? times[times.length - 1] : 0;
  return last > max ? times.map((x) => x * max / last) : times;
}

let voice = null;                                 // the gain of whoever is talking: only one at a time
export function hush() {
  if (!voice) return;
  voice.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
  voice = null;
}
// Says the text at the given times, and stops after limit seconds. The sound card keeps the rhythm, not the picture.
export function speak(who, text, { times = speechTimes(text), limit = Infinity, delay = 0 } = {}) {
  hush();
  const v = VOICES[who];
  if (!v || !ready()) return;
  voice = ctx.createGain();
  voice.connect(out);
  const [pitch, shape, vol] = v;
  let last = -1;
  [...text.toLowerCase()].forEach((c, i) => {
    if (!/[a-z0-9]/.test(c) || times[i] > limit || times[i] - last < 0.085) return;     // about every second letter
    last = times[i];
    const f = pitch * ('aeiou'.includes(c) ? 0.84 : 1 + (c.charCodeAt(0) % 5) * 0.06);  // vowels "bip", the rest "pip"
    tone(f, 0.06, shape, vol, f * 1.25, delay + times[i], voice);
  });
}

export const sfx = {
  hum: () => { tone(62, 2.6, 'triangle', 0.1); tone(93, 2.6, 'sine', 0.05); },
  beat: () => { tone(72, 0.5, 'sine', 0.4, 40); noise(0.08, 0.15, 300); tone(1180, 0.06, 'square', 0.03, 0, 0.02); },
  loudStep: () => { noise(0.25, 0.7, 900); tone(120, 0.25, 'sine', 0.35, 60); },
  step: () => noise(0.07, 0.25, 700),
  key: () => tone(880, 0.08, 'square', 0.1),
  wrong: () => tone(170, 0.3, 'sawtooth', 0.2, 70),
  reset: () => { tone(600, 0.5, 'triangle', 0.12, 150); noise(0.3, 0.1, 1200); },
  jackIn: () => { tone(60, 0.9, 'sawtooth', 0.12, 900); noise(0.5, 0.12, 2500); },
  takedown: () => { tone(600, 0.3, 'sawtooth', 0.12, 60); noise(0.25, 0.2, 900); },
  glitch: () => { for (let i = 0; i < 3; i++) tone(200 + Math.random() * 900, 0.06, 'square', 0.08, 0, i * 0.07); },
  hacked: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.2, 0, i * 0.08)),
  door: () => { tone(150, 0.8, 'sawtooth', 0.1, 50); noise(0.6, 0.15, 400); },
  message: () => { tone(1320, 0.05, 'sine', 0.08); tone(1760, 0.07, 'sine', 0.07, 0, 0.06); },
  hear: () => tone(520, 0.18, 'sine', 0.12, 820),
  seen: (a) => tone(500 + 700 * a, 0.05, 'square', 0.07),
  alarm: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 620 : 880, 0.22, 'sawtooth', 0.1, 0, i * 0.24); },
  siren: () => tone(660, 0.5, 'sawtooth', 0.05, 990),
  caught: () => { tone(420, 0.6, 'sawtooth', 0.2, 90); tone(300, 0.7, 'square', 0.1, 70, 0.1); },
  choice: () => [392, 494, 587].forEach((f, i) => tone(f, 0.5, 'triangle', 0.12, 0, i * 0.05)),
  ending: (leak) => (leak ? [523, 659, 784, 988] : [440, 392, 330, 262]).forEach((f, i) => tone(f, 0.6, 'sine', 0.14, 0, i * 0.22)),
};
