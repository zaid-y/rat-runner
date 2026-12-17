// Leak: simple sounds made in code with Web Audio. Nothing plays until the first key press or click.
let ctx = null, out = null, noiseBuf = null, volume = 1, musicVolume = 1;

export function setVolume(v) {                    // 0 = silent, 1 = full
  volume = v;
  if (out) out.gain.value = 0.4 * volume;
}

export function setMusicVolume(v) { musicVolume = v; }     // the same, for the songs only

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

// Songs, from the music folder. level: the files are loud, so the one under the game is turned down, and every
// song steps back while somebody talks. A song is only downloaded when it is needed.
const SONGS = {
  ingame: { file: 'ingame.mp3', level: 0.45, loop: true },
  ending: { file: 'ending.mp3', level: 0.7, loop: false },
};
const DUCK = 0.4;                                 // how much of a song is left while somebody talks
const FADE = 0.4;                                 // how gently a song changes loudness, in seconds

export function loadSong(name) {
  const s = SONGS[name];
  if (s.el || !ready()) return;
  s.el = new Audio(new URL(`../music/${s.file}`, import.meta.url).href);
  s.el.preload = 'auto';
  s.el.loop = s.loop;
  s.gain = ctx.createGain();
  s.gain.gain.value = 0;
  ctx.createMediaElementSource(s.el).connect(s.gain).connect(ctx.destination);
}
// Call it all the time with the song that should be heard now (null = none) and how loud (0 to 1). The others fade out
// and stop. A song goes on where it stopped, unless restartSong() was called.
export function music(name, loud = 1) {
  if (!ready()) return;
  if (name) loadSong(name);
  for (const [key, s] of Object.entries(SONGS)) {
    if (!s.el) continue;
    const goal = key === name ? s.level * loud * volume * musicVolume * (ctx.currentTime < talkUntil ? DUCK : 1) : 0;
    if (goal !== s.goal) { s.goal = goal; s.gain.gain.setTargetAtTime(goal, ctx.currentTime, FADE); s.quietAt = ctx.currentTime + FADE * 5; }
    if (key === name) { if (!s.on) { s.on = true; s.el.play().catch(() => setTimeout(() => { s.on = false; }, 2000)); } }   // try again later
    else if (s.on && ctx.currentTime > s.quietAt) { s.on = false; s.el.pause(); }
  }
}
export function restartSong(name) { const s = SONGS[name]; if (s.el) s.el.currentTime = 0; }
export function stopMusic() {                     // at once, without fading: the page is hidden
  for (const s of Object.values(SONGS)) if (s.on) { s.on = false; s.el.pause(); }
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

let talkUntil = 0;                                // when the one who is talking will be done
let voice = null;                                 // the gain of whoever is talking: only one at a time
export function hush() {
  talkUntil = 0;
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
  voice.gain.value = 1.8;
  voice.connect(out);
  const [pitch, shape, vol] = v;
  let last = -1;
  [...text.toLowerCase()].forEach((c, i) => {
    if (!/[a-z0-9]/.test(c) || times[i] > limit || times[i] - last < 0.085) return;     // about every second letter
    last = times[i];
    talkUntil = ctx.currentTime + delay + last + 0.3;
    const f = pitch * ('aeiou'.includes(c) ? 0.84 : 1 + (c.charCodeAt(0) % 5) * 0.06);  // vowels "bip", the rest "pip"
    tone(f, 0.06, shape, vol, f * 1.25, delay + times[i], voice);
  });
}

export const sfx = {
  count: (n) => tone([523, 587, 659, 1047][n], n === 3 ? 0.3 : 0.14, 'square', 0.12),      // three, two, one, now
  plug: () => { noise(0.06, 0.3, 1500); [392, 587, 784, 1175].forEach((f, i) => tone(f, 0.2, 'triangle', 0.14, 0, 0.1 + i * 0.1)); },
  bell: () => { for (let i = 0; i < 10; i++) tone(i % 2 ? 1500 : 1900, 0.06, 'square', 0.05, 0, i * 0.07); },
  apart: () => { for (let i = 0; i < 16; i++) tone(500 * 2 ** (((i * 5) % 12) / 12 + i / 12), 0.35, 'sine', 0.06, 0, i * 0.24); },   // Ghost comes apart
  hum: () => { tone(62, 2.6, 'triangle', 0.1); tone(93, 2.6, 'sine', 0.05); },
  beat: () => { tone(72, 0.5, 'sine', 0.4, 40); noise(0.08, 0.15, 300); tone(1180, 0.06, 'square', 0.03, 0, 0.02); },
  loudStep: () => { noise(0.25, 0.7, 900); tone(120, 0.25, 'sine', 0.35, 60); },
  step: () => noise(0.07, 0.25, 700),
  key: () => tone(880, 0.08, 'square', 0.1),
  wrong: () => tone(170, 0.3, 'sawtooth', 0.2, 70),
  reset: () => { tone(600, 0.5, 'triangle', 0.12, 150); noise(0.3, 0.1, 1200); },
  jackIn: () => { tone(60, 0.9, 'sawtooth', 0.12, 900); noise(0.5, 0.12, 2500); },
  takedown: () => { tone(600, 0.3, 'sawtooth', 0.12, 60); noise(0.25, 0.2, 900); },
  shoot: () => { tone(1400, 0.09, 'square', 0.08, 300); noise(0.08, 0.18, 3000); },
  hitEnemy: () => tone(900, 0.06, 'square', 0.08, 1300),
  kill: () => { noise(0.35, 0.25, 1500); tone(300, 0.35, 'sawtooth', 0.12, 60); },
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
};
