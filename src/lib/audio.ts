// Browser-only audio simulation for the softphone. Every function is called from event handlers.

let ctx: AudioContext | null = null;

function audio(): AudioContext {
  ctx ??= new AudioContext();
  return ctx;
}

function tone(freqs: Array<number>, start: number, duration: number, gain = 0.08): void {
  const ac = audio();
  const g = ac.createGain();
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.02);
  g.gain.setValueAtTime(gain, start + duration - 0.03);
  g.gain.linearRampToValueAtTime(0, start + duration);
  g.connect(ac.destination);
  for (const f of freqs) {
    const o = ac.createOscillator();
    o.frequency.value = f;
    o.connect(g);
    o.start(start);
    o.stop(start + duration);
  }
}

const DTMF = new Map<string, [number, number]>([
  ["1", [697, 1209]],
  ["2", [697, 1336]],
  ["3", [697, 1477]],
  ["4", [770, 1209]],
  ["5", [770, 1336]],
  ["6", [770, 1477]],
  ["7", [852, 1209]],
  ["8", [852, 1336]],
  ["9", [852, 1477]],
  ["*", [941, 1209]],
  ["0", [941, 1336]],
  ["#", [941, 1477]],
]);

export function playDtmf(key: string): void {
  const pair = DTMF.get(key);
  if (pair !== undefined) {
    tone(pair, audio().currentTime, 0.15);
  }
}

// North American ringback: 2s on, 4s off. Returns a stop function.
export function startRingback(): () => void {
  const ac = audio();
  void ac.resume();
  const g = ac.createGain();
  g.gain.value = 0;
  g.connect(ac.destination);
  const oscs = [440, 480].map((f) => {
    const o = ac.createOscillator();
    o.frequency.value = f;
    o.connect(g);
    o.start();
    return o;
  });
  const t0 = ac.currentTime;
  for (let i = 0; i < 6; i += 1) {
    g.gain.setValueAtTime(0.06, t0 + i * 6);
    g.gain.setValueAtTime(0, t0 + i * 6 + 2);
  }
  return () => {
    for (const o of oscs) {
      o.stop();
    }
    g.disconnect();
  };
}

export function playConnectChime(): void {
  const t = audio().currentTime;
  tone([660], t, 0.1, 0.05);
  tone([880], t + 0.12, 0.12, 0.05);
}

export function playHangup(): void {
  const t = audio().currentTime;
  tone([480, 620], t, 0.25, 0.05);
  tone([480, 620], t + 0.5, 0.25, 0.05);
}

export function playHoldBeep(): void {
  tone([440], audio().currentTime, 0.2, 0.04);
}

// Builds a WAV of simulated two-party conversation (formant-shaped noise bursts that alternate
// between a lower and a higher voice). Deterministic per seed so a recording always sounds the same.
export function synthesizeRecording(seconds: number, seed: string): string {
  const rate = 8000;
  const length = Math.max(1, Math.min(seconds, 600)) * rate;
  const samples = new Float32Array(length);
  let s = 0;
  for (const ch of seed) {
    s = (s * 31 + (ch.codePointAt(0) ?? 0)) % 2_147_483_647;
  }
  const rand = (): number => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
  let i = 0;
  let speaker = 0;
  while (i < length) {
    const turn = Math.floor((1.5 + rand() * 4) * rate);
    const pitch = speaker === 0 ? 115 + rand() * 20 : 200 + rand() * 30;
    for (let j = 0; j < turn && i < length; j += 1, i += 1) {
      const t = i / rate;
      const syllable = 0.5 + 0.5 * Math.sin(2 * Math.PI * (3.5 + speaker) * t);
      const pause = j % Math.floor(rate * 1.1) < rate * 0.15 ? 0 : 1;
      const voice =
        Math.sin(2 * Math.PI * pitch * t) * 0.5 +
        Math.sin(2 * Math.PI * pitch * 2.02 * t) * 0.25 +
        (rand() - 0.5) * 0.15;
      samples[i] = voice * syllable * pause * 0.22 + (rand() - 0.5) * 0.01;
    }
    speaker = 1 - speaker;
  }
  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string): void => {
    for (let k = 0; k < text.length; k += 1) {
      view.setUint8(offset + k, text.codePointAt(k) ?? 0);
    }
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, length * 2, true);
  for (let k = 0; k < length; k += 1) {
    const v = Math.max(-1, Math.min(1, samples[k] ?? 0));
    view.setInt16(44 + k * 2, v * 32_767, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}
