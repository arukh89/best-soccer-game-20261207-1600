// Synthesised match audio: whistle, boot on ball, post ping and a crowd that swells at a goal.
// No audio files; everything is WebAudio so the game plays offline from its own folder.

export function createAudio() {
  let ctx = null;
  let crowdGain = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    // Looping filtered noise is the crowd bed; its gain carries the excitement.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer; source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 700; filter.Q.value = 0.6;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0.035;
    source.connect(filter).connect(crowdGain).connect(ctx.destination);
    source.start();
    return true;
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!ensure()) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + seconds);
  }

  return {
    unlock() { ensure(); },
    kick(power) { tone(90 + power * 60, 0.12, 'sine', 0.25, 45); },
    whistle(long) {
      if (!ensure()) return;
      for (let i = 0; i < (long ? 3 : 1); i++) {
        setTimeout(() => tone(2350, long ? 0.32 : 0.18, 'square', 0.045, 2250), i * 380);
      }
    },
    post() { tone(1180, 0.5, 'triangle', 0.16, 1090); },
    save() { tone(220, 0.16, 'sine', 0.2, 110); },
    crowdSwell(big) {
      if (!ensure() || !crowdGain) return;
      const now = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(now);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
      crowdGain.gain.linearRampToValueAtTime(big ? 0.30 : 0.13, now + 0.25);
      crowdGain.gain.exponentialRampToValueAtTime(0.035, now + (big ? 3.4 : 1.4));
    },
  };
}
