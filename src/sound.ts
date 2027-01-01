export const sounds: Record<string, string> = { off: "No sound", rain: "Rain", brown: "Brown noise" };

let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let stopCurrent: (() => void) | null = null;
let playing = "off";

function noise(ac: AudioContext, brown: boolean) {
  const buffer = ac.createBuffer(2, ac.sampleRate * 10, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let v = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      v = (v + 0.02 * white) / 1.02;
      data[i] = brown ? v * 3.5 : white * 0.5;
    }
    // Blend the end into the start so the loop has no click.
    const n = ac.sampleRate / 2;
    for (let i = 0; i < n; i++) {
      const k = i / n, tail = data.length - n + i;
      data[tail] = data[tail]! * (1 - k) + data[i]! * k;
    }
  }
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.loopStart = 0.5;
  return src;
}

export function play(id: string, volume: number) {
  setVolume(volume);
  if (id === playing) return;
  stopCurrent?.();
  stopCurrent = null;
  playing = id;
  if (id === "off") return;
  ctx ??= new AudioContext();
  void ctx.resume();
  const ac = ctx;
  gain = ac.createGain();
  gain.gain.setValueAtTime(0, ac.currentTime);
  gain.gain.linearRampToValueAtTime(volume, ac.currentTime + 1.2);
  gain.connect(ac.destination);
  const out = gain;
  const src = noise(ac, id === "brown");
  let drops = 0;
  if (id === "rain") {
    const high = new BiquadFilterNode(ac, { type: "highpass", frequency: 500 });
    const low = new BiquadFilterNode(ac, { type: "lowpass", frequency: 5200 });
    src.connect(high).connect(low).connect(new GainNode(ac, { gain: 0.28 })).connect(out);
    drops = window.setInterval(() => {
      const t = ac.currentTime + Math.random() * 0.1;
      const osc = new OscillatorNode(ac, { frequency: 900 + Math.random() * 2200 });
      const env = new GainNode(ac, { gain: 0 });
      env.gain.setValueAtTime(0.012 + Math.random() * 0.03, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      osc.connect(env).connect(new StereoPannerNode(ac, { pan: Math.random() * 2 - 1 })).connect(out);
      osc.start(t);
      osc.stop(t + 0.06);
    }, 90);
  } else {
    src.connect(out);
  }
  src.start();
  stopCurrent = () => {
    clearInterval(drops);
    out.gain.cancelScheduledValues(ac.currentTime);
    out.gain.setTargetAtTime(0, ac.currentTime, 0.2);
    src.stop(ac.currentTime + 1);
    setTimeout(() => out.disconnect(), 1200);
  };
}

export function setVolume(v: number) {
  if (ctx && gain) {
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(v, ctx.currentTime, 0.08);
  }
}

export function chime() {
  ctx ??= new AudioContext();
  const ac = ctx;
  void ac.resume();
  [523.25, 659.25, 783.99].forEach((frequency, i) => {
    const t = ac.currentTime + i * 0.14;
    const osc = new OscillatorNode(ac, { type: "triangle", frequency });
    const env = new GainNode(ac, { gain: 0 });
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.18, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(env).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 1.2);
  });
}
