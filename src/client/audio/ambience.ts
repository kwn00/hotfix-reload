// 환경음: 방마다 다른 공기 (공조 · 팬 · 바람 · 형광등)와 드문드문 들리는 소리. 잡음 하나를 방마다 다르게 걸러 쓴다.
import type { Bank } from './bank.ts';
import type { Ambient } from './cues.ts';
import type { SoundId } from './synth.ts';

/** 잡음 한 겹: 거르는 법 · 크기 · 흔들림 [빠르기(Hz), 폭(거르는 주파수의 비율)] */
interface Air { type: BiquadFilterType; f: number; q: number; gain: number; sway?: readonly [number, number] }
/** 드문 소리: 몇 초마다 (가장 짧게 · 길게) */
interface Now { sound: SoundId; every: readonly [number, number]; gain: number; lowpass: number }
interface Preset { air: readonly Air[]; hum: readonly (readonly [OscillatorType, number, number])[]; now: readonly Now[]; light: number }
const AMB: Record<Ambient, Preset> = {
  // 타이틀: 닫힌 창 너머의 밤 도시
  night: {
    air: [{ type: 'lowpass', f: 420, q: 0.4, gain: 0.5, sway: [0.06, 0.35] }, { type: 'bandpass', f: 1300, q: 0.5, gain: 0.07, sway: [0.09, 0.3] }],
    hum: [], now: [], light: 0,
  },
  pantry: {
    air: [{ type: 'lowpass', f: 520, q: 0.4, gain: 0.3 }, { type: 'bandpass', f: 2200, q: 0.4, gain: 0.03 }], hum: [['triangle', 60, 0.03], ['triangle', 120, 0.028],
      ['sine', 181, 0.008]], light: 1,
    now: [{ sound: 'drip', every: [3, 9], gain: 0.3, lowpass: 0 }, { sound: 'buzz', every: [6, 15], gain: 0.4, lowpass: 0 }],
  },
  office: {
    air: [{ type: 'lowpass', f: 560, q: 0.4, gain: 0.36, sway: [0.05, 0.12] }, { type: 'bandpass', f: 1900, q: 0.4, gain: 0.05 }], hum: [['sine', 100, 0.012]], light: 1,
    now: [{ sound: 'farKeys', every: [7, 18], gain: 0.35, lowpass: 1400 }, { sound: 'buzz', every: [9, 22], gain: 0.35, lowpass: 0 }],
  },
  dark: {
    air: [{ type: 'lowpass', f: 300, q: 0.6, gain: 0.6, sway: [0.04, 0.25] }], hum: [['sine', 96, 0.02]], light: 1,
    now: [{ sound: 'beacon', every: [7, 7], gain: 0.16, lowpass: 0 }, { sound: 'groan', every: [13, 28], gain: 0.35, lowpass: 700 }],
  },
  server: {
    air: [{ type: 'lowpass', f: 380, q: 0.5, gain: 0.3 }, { type: 'bandpass', f: 720, q: 0.6, gain: 0.4, sway: [0.11, 0.05] },
      { type: 'bandpass', f: 3600, q: 0.6, gain: 0.07 }], light: 0,
    hum: [['triangle', 100, 0.02], ['sine', 205, 0.012], ['sine', 411, 0.009], ['sine', 413.5, 0.007]],
    now: [{ sound: 'disk', every: [1.2, 5], gain: 0.4, lowpass: 0 }, { sound: 'beacon', every: [11, 21], gain: 0.1, lowpass: 0 }],
  },
  control: {
    air: [{ type: 'lowpass', f: 480, q: 0.5, gain: 0.35 }, { type: 'bandpass', f: 900, q: 0.8, gain: 0.18 }], hum: [['sine', 120, 0.018], ['sine', 318, 0.006]], light: 1,
    now: [{ sound: 'disk', every: [3, 9], gain: 0.3, lowpass: 3000 }, { sound: 'beacon', every: [5, 12], gain: 0.12, lowpass: 0 }],
  },
  stair: {
    air: [{ type: 'bandpass', f: 240, q: 0.9, gain: 0.75, sway: [0.07, 0.3] }], hum: [], light: 0.5,
    now: [{ sound: 'drip', every: [4, 12], gain: 0.4, lowpass: 2600 }, { sound: 'groan', every: [10, 24], gain: 0.45, lowpass: 900 }],
  },
  // 옥상: 불었다 잦아드는 바람
  roof: {
    air: [{ type: 'lowpass', f: 480, q: 0.8, gain: 0.45, sway: [0.071, 0.55] }, { type: 'bandpass', f: 1050, q: 1.6, gain: 0.24, sway: [0.043, 0.45] }], hum: [], light: 0,
    now: [{ sound: 'groan', every: [16, 30], gain: 0.2, lowpass: 500 }],
  },
};

/** 한 방의 소리 묶음 */
class Bed {
  readonly out: GainNode; readonly light: GainNode; private srcs: AudioScheduledSourceNode[] = []; private next: number[];
  constructor(readonly kind: Ambient, private ctx: BaseAudioContext, out: AudioNode, bank: Bank) {
    const A = AMB[kind], now = ctx.currentTime;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(out);
    for (const a of A.air) {
      const s = ctx.createBufferSource(); s.buffer = bank.noise(); s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = a.type; f.frequency.value = a.f; f.Q.value = a.q;
      const g = ctx.createGain(); g.gain.value = a.gain; s.connect(f).connect(g).connect(this.out); s.start(now, Math.random() * 4.5); this.srcs.push(s);
      if (a.sway) {
        const o = ctx.createOscillator(), d = ctx.createGain(); o.frequency.value = a.sway[0]; d.gain.value = a.f * a.sway[1]; o.connect(d).connect(f.frequency);
        const dg = ctx.createGain(); dg.gain.value = a.gain * a.sway[1] * 0.6; o.connect(dg).connect(g.gain); o.start(now); this.srcs.push(o);
      }
    }
    for (const [t, f, v] of A.hum) this.tone(t, f, v, this.out);
    // 형광등: 120Hz 의 높은 배음만 가늘게. 불을 끄면 이것만 사라진다
    this.light = ctx.createGain(); this.light.gain.value = 0; this.light.connect(this.out);
    if (A.light) {
      const h = ctx.createBiquadFilter(); h.type = 'bandpass'; h.frequency.value = 2160; h.Q.value = 1.2; h.connect(this.light);
      this.tone('sawtooth', 120, 0.05 * A.light, h);
    }
    this.next = A.now.map(n => now + n.every[0] * (0.4 + Math.random()));
  }
  private tone(type: OscillatorType, f: number, v: number, dest: AudioNode) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = v; o.connect(g).connect(dest); o.start();
    this.srcs.push(o);
  }
  tick(now: number, play: (n: Now) => void) {
    AMB[this.kind].now.forEach((n, i) => { if (now < this.next[i]) return; this.next[i] = now + n.every[0] + Math.random() * (n.every[1] - n.every[0]); play(n); });
  }
  stop(at: number) { for (const s of this.srcs) s.stop(at); }
}

export class Ambience {
  private bed: Bed | null = null; private old: { bed: Bed; at: number }[] = []; private level = -1; private lit: boolean | null = null;
  constructor(private ctx: BaseAudioContext, private out: AudioNode, private bank: Bank, private play: (sound: SoundId, gain: number, pan: number, lowpass: number) => void) {}
  /** kind = 방의 종류, lights = 불, level = 크기(0~1), quick = 뚝 끊기듯 (모놀리스가 멎을 때) */
  set(kind: Ambient, lights: boolean, level: number, quick = false) {
    const now = this.ctx.currentTime;
    if (this.bed?.kind !== kind) {
      if (this.bed) { const b = this.bed; b.out.gain.setTargetAtTime(0, now, 0.3); b.stop(now + 2); this.old.push({ bed: b, at: now + 2.1 }); }
      this.bed = new Bed(kind, this.ctx, this.out, this.bank); this.level = -1; this.lit = null;
    }
    if (level !== this.level) { this.level = level; const g = this.bed.out.gain; g.cancelScheduledValues(now); g.setTargetAtTime(level, now, quick ? 0.25 : 0.4); }
    // 켤 때는 스위치 소리의 깜빡임이 끝난 뒤에 붙는다
    if (lights !== this.lit) {
      const g = this.bed.light.gain, first = this.lit === null; this.lit = lights; g.cancelScheduledValues(now);
      g.setTargetAtTime(lights ? 1 : 0, lights && !first ? now + 0.42 : now, 0.02);
    }
    if (level > 0.2) this.bed.tick(now, n => this.play(n.sound, n.gain * (0.6 + Math.random() * 0.4), Math.random() * 1.4 - 0.7, n.lowpass));
    this.old = this.old.filter(o => { if (now < o.at) return true; o.bed.out.disconnect(); return false; });
  }
}
