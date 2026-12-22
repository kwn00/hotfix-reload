// 구운 소리 창고: 쉬는 시간마다 하나씩 구워 두고(한 번에 20ms 를 넘지 않게), 아직 없는 소리를 찾으면 그 자리에서 하나만 굽는다.
import { BAKE_RATE, SOUND_IDS, SPACES, bake, impulse, pinkLoop, rateOf, variants, type SoundId, type Space } from './synth.ts';
import type { Buf } from './dsp.ts';

export function toBuffer(ch: readonly Buf[], rate: number): AudioBuffer {
  const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: rate });
  ch.forEach((c, i) => b.copyToChannel(c, i)); return b;
}
/** 먼저 구울 것: 첫 화면의 버튼 → 음악의 타악기 → 내 총 → 나머지 */
const FIRST: readonly SoundId[] = ['uiOk', 'uiMove', 'uiBack', 'uiTick', 'type', 'chat', 'card', 'kickSoft', 'hat', 'snare', 'shot', 'trigger', 'slideBack', 'slideFwd',
  'casing', 'stepHard'];

export class Bank {
  private bufs = new Map<SoundId, (AudioBuffer | undefined)[]>(); private last = new Map<SoundId, number>();
  /** 울림은 스피커와 같은 표본 수여야 한다 (ConvolverNode 의 규칙) */
  private rate = BAKE_RATE; private irs = new Map<Space, AudioBuffer>(); private ears = new Map<string, Buf>(); private pinks: Buf[] = []; private pink: AudioBuffer | null = null;
  private jobs: (() => void)[] = []; private going = false;
  constructor() {
    const ids = [...FIRST, ...SOUND_IDS.filter(i => !FIRST.includes(i))], most = Math.max(...ids.map(variants));
    // 변형을 하나씩 돌아가며: 모든 소리가 먼저 하나씩 생긴다
    for (let v = 0; v < most; v++) {
      for (const id of ids) if (v < variants(id)) this.jobs.push(() => void this.make(id, v));
      if (v === 0) { this.echoes(); for (const i of [0, 1]) this.jobs.push(() => void this.noiseEar(i)); }
    }
  }
  private make(id: SoundId, v: number): AudioBuffer {
    let l = this.bufs.get(id); if (!l) this.bufs.set(id, l = []);
    return l[v] ??= toBuffer([bake(id, v)], rateOf(id));
  }
  /** 재생할 소리. 변형을 정하지 않으면 바로 앞에 낸 것과 다른 것을 고른다 */
  get(id: SoundId, variant?: number): AudioBuffer {
    if (variant !== undefined) return this.make(id, variant % variants(id));
    const have = this.bufs.get(id)?.flatMap((b, i) => (b ? [i] : [])) ?? [], pool = have.length > 1 ? have.filter(i => i !== this.last.get(id)) : have;
    const v = pool.length ? pool[Math.floor(Math.random() * pool.length)] : 0;
    this.last.set(id, v); return this.make(id, v);
  }
  private echoes() { for (const s of SPACES) for (const e of [0, 1] as const) this.jobs.push(() => void this.ear(s, e)); }
  private ear(s: Space, e: 0 | 1): Buf { const k = `${s}${e}`; let b = this.ears.get(k); if (!b) this.ears.set(k, b = impulse(s, e, this.rate)); return b; }
  /** 스피커의 표본 수가 정해지면 부른다. 미리 구운 울림과 다르면 다시 굽는다 */
  tune(rate: number) { if (rate === this.rate) return; this.rate = rate; this.irs.clear(); this.ears.clear(); this.echoes(); if (this.going) { this.going = false; this.start(); } }
  impulse(s: Space): AudioBuffer { let b = this.irs.get(s); if (!b) this.irs.set(s, b = toBuffer([this.ear(s, 0), this.ear(s, 1)], this.rate)); return b; }
  /** 환경음의 바탕이 되는 잡음 (5초, 좌우가 다르다) */
  noise(): AudioBuffer { return this.pink ??= toBuffer([this.noiseEar(0), this.noiseEar(1)], BAKE_RATE / 2); }
  private noiseEar(i: number): Buf { return this.pinks[i] ??= pinkLoop(5, 11 + i * 12, BAKE_RATE / 2); }
  get left() { return this.jobs.length; }
  /** 하나 굽는다 (시험용으로 한꺼번에 구울 때도 쓴다) */
  step(): boolean { this.jobs.shift()?.(); return this.jobs.length > 0; }
  /** 브라우저가 쉴 때마다 조금씩 굽기 시작한다 */
  start() {
    if (this.going || typeof AudioBuffer === 'undefined') return; this.going = true;
    const idle = (fn: (left: () => number) => void) => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(d => fn(() => d.timeRemaining()), { timeout: 400 }); else setTimeout(() => fn(() => 0), 40);
    };
    const run = (left: () => number) => {
      try { const t = performance.now(); while (this.step() && left() > 8 && performance.now() - t < 6) { /* 짧은 것은 이어서 */ } } catch { /* 이 소리 없이 진행 */ }
      if (this.jobs.length) idle(run);
    };
    idle(run);
  }
}
