// Synthesised sound: engine hum tied to speed, countdown beeps, item jingles, boost whoosh,
// spin slide and a finish fanfare. No audio files; M or the SOUND button mutes everything.
export function createAudio() {
  let ctx = null, master = null, engine = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter); filter.connect(engineGain); engineGain.connect(master);
    engine.start();
    return true;
  }
  function tone(freq, dur, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.2, freq = 900) {
    if (!ensure()) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
    const gain = ctx.createGain(); gain.gain.value = vol;
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start();
  }
  return {
    get muted() { return muted; },
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    engine(speedRatio, racing) {
      if (!ctx || !engine) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(52 + Math.abs(speedRatio) * 165, t, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.028 + Math.abs(speedRatio) * 0.03 : 0, t, 0.09);
    },
    count() { tone(440, 0.16, 'square', 0.18); },
    go() { tone(880, 0.42, 'square', 0.2); tone(1320, 0.42, 'square', 0.1, null, 0.02); },
    pickup() { [660, 880, 1174].forEach((f, i) => tone(f, 0.11, 'triangle', 0.16, null, i * 0.06)); },
    itemReady() { tone(1568, 0.14, 'triangle', 0.16); },
    boost() { noise(0.55, 0.22, 1400); tone(320, 0.5, 'sawtooth', 0.07, 980); },
    pad() { noise(0.35, 0.16, 1800); },
    drop() { tone(520, 0.16, 'sine', 0.14, 240); },
    shield() { tone(740, 0.3, 'sine', 0.15, 1180); },
    shieldBlock() { tone(1180, 0.2, 'triangle', 0.18, 760); noise(0.15, 0.1, 2400); },
    comet() { tone(1500, 0.4, 'sawtooth', 0.08, 500); noise(0.4, 0.12, 1100); },
    spin() { tone(900, 0.7, 'square', 0.13, 140); },
    bump() { noise(0.12, 0.18, 300); tone(120, 0.14, 'sine', 0.2, 60); },
    lap(final) {
      const notes = final ? [784, 988, 1175, 1568] : [784, 988, 1175];
      notes.forEach((f, i) => tone(f, 0.16, 'triangle', 0.17, null, i * 0.1));
    },
    finish() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.24, 'triangle', 0.19, null, i * 0.14));
      noise(0.8, 0.06, 3200);
    },
  };
}
