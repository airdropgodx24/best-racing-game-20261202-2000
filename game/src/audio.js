// Dune Circuit GP — all sound is synthesised with WebAudio: an engine hum
// whose pitch follows speed, countdown beeps, a GO tone, a finish jingle
// and barrier-scrape noise. No audio files. The context is created lazily
// on the first user gesture; every call is a safe no-op before that.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let noiseBuf = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  function tone(freq, dur, type = 'square', vol = 0.12, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  return {
    init,
    engine(speedFrac, running) {
      if (!ctx || !engineOsc) return;
      const f = 55 + Math.abs(speedFrac) * 165;
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(running ? 0.05 : 0, ctx.currentTime, 0.08);
    },
    beep() { tone(440, 0.16); },
    go() { tone(880, 0.45, 'square', 0.16); },
    scrape() {
      if (!ctx || !noiseBuf) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      const f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 1200;
      src.connect(f).connect(g).connect(ctx.destination);
      src.start(); src.stop(ctx.currentTime + 0.3);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, i * 0.13));
    },
  };
}
