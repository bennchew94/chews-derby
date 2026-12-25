// All sounds are synthesised, so there are no audio files to load.
let ctx, noise;

export function unlock() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
  } catch { ctx = null; }
}

function out(volume, time, pan) {
  const g = ctx.createGain(), t = ctx.currentTime;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(.001, t + time);
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(ctx.destination);
  } else g.connect(ctx.destination);
  return g;
}
function tone(type, from, to, time, volume, pan = 0, delay = 0) {
  if (!ctx) return;
  if (delay) return void setTimeout(tone, delay * 1000, type, from, to, time, volume, pan);
  const o = ctx.createOscillator(), t = ctx.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + time);
  o.connect(out(volume, time, pan));
  o.start(t);
  o.stop(t + time);
}
function hiss(freq, time, volume, pan = 0) {
  if (!ctx) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime;
  s.buffer = noise;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(200, t + time);
  s.connect(f).connect(out(volume, time, pan));
  s.start(t, Math.random() * .5);
  s.stop(t + time);
}

export const sfx = {
  shot() { hiss(5000, .16, .5); tone('square', 520, 90, .12, .16); },
  partnerShot() { hiss(1800, .14, .14); },
  splat(pan) { hiss(1200, .14, .5, pan); tone('sine', 220, 70, .12, .4, pan); },
  head(pan) { tone('triangle', 900, 1500, .1, .35, pan); this.splat(pan); },
  die(pan) { tone('sawtooth', 190, 45, .6, .2, pan); hiss(900, .4, .35, pan); },
  groan(pan, near) { const f = 75 + Math.random() * 40; tone('sawtooth', f * 1.4, f, .9, .04 + near * .13, pan); },
  bite() { tone('sawtooth', 130, 50, .35, .4); hiss(700, .3, .5); },
  empty() { tone('square', 1500, 1200, .03, .1); },
  reload() { tone('square', 300, 500, .06, .12); tone('square', 420, 800, .07, .14, 0, .8); },
  beep(high) { tone('square', high ? 880 : 440, high ? 880 : 440, .16, .12); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .35, .3, 0, i * .14)); },
  lose() { [330, 262, 196].forEach((f, i) => tone('sawtooth', f, f * .95, .45, .15, 0, i * .25)); },
};
