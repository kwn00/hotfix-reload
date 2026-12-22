// 소리 엔진: 신호(cues.ts)를 받아 버스 · 울림 · 제한기를 거쳐 스피커로 보낸다.
//
//   내 총 ───────────────────────────────┐ (압축기를 거치지 않는다: 언제나 또렷하고, 늦지 않는다)
//   적 · 몸 · 물건 · 울림 → 효과음 ┐        ├→ 마지막 제한(부드럽게 깎기) → 전체 음량 → 스피커
//   버튼 · 환경음 · 음악 ─────────┴→ 압축기 → 제한기 ┘
//
// 내가 쏘면 음악 · 환경음이 잠깐 물러난다. 슬로모션 · 쓰러짐은 층마다 다른 높은 소리 거르기로 표현한다.
import type { AudioFrame, UiSound, Volumes } from '../contracts.ts';
import { SLOWMO } from '../../shared/game.ts';
import { Ambience } from './ambience.ts';
import type { Bank } from './bank.ts';
import { CueTracker, ambientOf, spaceOf, type Bus, type Cue, type Hum } from './cues.ts';
import { Music } from './music.ts';
import { Director } from './score.ts';
import type { SoundId, Space } from './synth.ts';

export const MAX_VOICES = 28;
/** 버스의 기본 크기 · 울림으로 보내는 양 */
const BUS: Record<Bus, { gain: number; send: number }> = {
  gun: { gain: 0.62, send: 0.22 }, foe: { gain: 1, send: 0.2 }, body: { gain: 0.8, send: 0.08 }, prop: { gain: 0.75, send: 0.16 }, ui: { gain: 0.8, send: 0 },
};
const MUSIC = 2.2, AMB = 0.6;
/** 귀에 고르게 들리는 음량: 막대의 절반이 실제로 절반쯤 크게 들린다 */
export const loud = (v: number) => (Math.max(0, Math.min(100, v)) / 100) ** 2;
export const DEFAULT_VOLUMES: Volumes = { master: 80, sfx: 90, music: 55, amb: 60, mute: false };

interface Playing { src: AudioBufferSourceNode; g: GainNode; prio: number; at: number; end: number; tag?: string; world: boolean; rate: number; slow: boolean }

export class Engine {
  readonly master: GainNode;
  private bus = {} as Record<Bus, GainNode>; private send: GainNode;
  /** 거르기: 세상(적 · 몸 · 물건 · 울림) · 내 총 · 음악 · 환경음 */
  private worldLp: BiquadFilterNode; private gunLp: BiquadFilterNode; private musicLp: BiquadFilterNode;
  private world: GainNode; private vol: { sfx: GainNode; gun: GainNode; ui: GainNode; music: GainNode; amb: GainNode };
  private musicDuck: GainNode; private shotDuck: GainNode; private musicIn: GainNode;
  private rooms = new Map<Space, { conv: ConvolverNode; in: GainNode; offAt: number }>(); private space: Space | null = null;
  private voices: Playing[] = []; private slow = false; private goals = new WeakMap<AudioParam, number>();
  private drone: { srcs: OscillatorNode[]; g: GainNode; lp: BiquadFilterNode; pan: StereoPannerNode | null; idle: number } | null = null;
  private talkT = 0; private tick = 0; private typeAt = 0; private bossDeadT = -1; private bossRoom = -1; private boss: string | null = null;
  readonly cues = new CueTracker(); readonly director = new Director(); readonly music: Music; readonly ambience: Ambience;

  constructor(readonly ctx: BaseAudioContext, private bank: Bank) {
    const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const low = () => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.4; return f; };
    bank.tune(ctx.sampleRate);
    // 마지막: 0.7 까지는 그대로, 그 위는 부드럽게 눌러 0.95 를 넘지 않는다 (oversample 을 켜면 거르기의 출렁임이 1 을 넘는다)
    this.master = gain(0); const clip = ctx.createWaveShaper(), sum = gain(0.5); clip.curve = softClip();
    sum.connect(clip).connect(this.master).connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(), limit = ctx.createDynamicsCompressor(), trim = gain(0.52), last = gain(0.9), mix = gain();
    set(comp, -16, 8, 4, 0.004, 0.18); set(limit, -3, 0, 20, 0.001, 0.06);
    // 압축기는 스스로 소리를 키우므로(규격) 그만큼 되돌린다
    mix.connect(comp).connect(trim).connect(limit).connect(last).connect(sum);
    this.vol = { sfx: gain(), gun: gain(), ui: gain(), music: gain(), amb: gain() };
    this.worldLp = low(); this.gunLp = low(); this.musicLp = low(); this.world = gain();
    this.world.connect(this.worldLp).connect(this.vol.sfx).connect(mix); this.gunLp.connect(this.vol.gun).connect(sum); this.vol.ui.connect(mix);
    this.musicIn = gain(MUSIC); this.musicDuck = gain(); this.shotDuck = gain();
    this.musicIn.connect(this.musicLp).connect(this.musicDuck).connect(this.vol.music).connect(this.shotDuck);
    const amb = gain(AMB), rumble = ctx.createBiquadFilter(); rumble.type = 'highpass'; rumble.frequency.value = 75;
    amb.connect(rumble).connect(this.vol.amb).connect(this.shotDuck); this.shotDuck.connect(mix);
    this.send = gain();
    for (const k of Object.keys(BUS) as Bus[]) {
      const b = this.bus[k] = gain(BUS[k].gain); b.connect(k === 'gun' ? this.gunLp : k === 'ui' ? this.vol.ui : this.world);
      if (BUS[k].send) { const s = gain(BUS[k].send); b.connect(s).connect(this.send); }
    }
    this.music = new Music(ctx, this.musicIn, bank);
    this.ambience = new Ambience(ctx, amb, bank, (sound, g, pan, lowpass) => this.play({ sound, bus: 'prop', gain: g, pan, lowpass, delay: 0, rate: 1, prio: 0 }, amb));
    this.volumes(DEFAULT_VOLUMES);
  }

  volumes(v: Volumes) {
    const s = loud(v.sfx); this.to(this.master.gain, v.mute ? 0 : loud(v.master), 0.03);
    this.to(this.vol.sfx.gain, s, 0.03); this.to(this.vol.gun.gain, s, 0.03); this.to(this.vol.ui.gain, s, 0.03);
    this.to(this.vol.music.gain, loud(v.music), 0.05); this.to(this.vol.amb.gain, loud(v.amb), 0.05);
  }
  /** 값이 달라질 때만 부드럽게 옮긴다 (매 프레임 불러도 된다) */
  private to(p: AudioParam, v: number, tau: number, at = this.ctx.currentTime) {
    if (this.goals.get(p) === v) return; this.goals.set(p, v); p.cancelScheduledValues(at); p.setTargetAtTime(v, at, tau);
  }

  frame(f: AudioFrame) {
    const { s, mode, room } = f, now = this.ctx.currentTime, live = mode === 'play' || mode === 'practice';
    const c = this.cues.update(f), d = this.director.next(f);
    this.reverb(spaceOf(room), now);
    this.motion(!!s?.slowmo && live, now);
    for (const t of c.stops) this.cut(t, now);
    for (const q of c.cues) this.play(q);
    this.hover(c.drone, now);

    // ---- 상황에 따른 크기 · 먹먹함 ----
    const dead = !!s?.dead && live, slow = this.slow; this.talkT = Math.max(0, this.talkT - f.dt);
    this.boss = room?.boss ?? null;
    this.to(this.world.gain, mode === 'pause' || mode === 'title' ? 0 : 1, 0.04);
    this.to(this.worldLp.frequency, dead ? 420 : slow ? 900 : 20000, slow || dead ? 0.03 : 0.09);
    this.to(this.gunLp.frequency, dead ? 700 : slow ? 3500 : 20000, 0.03);
    this.to(this.musicLp.frequency, mode === 'pause' ? 500 : dead ? 380 : slow ? 700 : 20000, slow || dead ? 0.04 : 0.1);
    const calm = mode === 'pause' ? 0.35 : dead ? 0.28 : 1, talk = this.talkT > 0 ? 0.6 : 1;
    this.to(this.musicDuck.gain, calm * talk * (c.siren ? 0.55 : 1) * (mode === 'scene' ? 0.85 : 1), dead ? 0.12 : 0.08);
    this.music.set(d, dead, slow);

    // 모놀리스가 쓰러지면 방의 팬이 10년 만에 멎는다: 3.5초의 고요 뒤에 낮게 돌아온다
    const fans = !!s && room?.boss === 'monolith' && !s.boss && this.bossRoom === room.room;
    if (s?.boss && room) this.bossRoom = room.room; this.bossDeadT = fans ? Math.max(0, this.bossDeadT) + f.dt : -1;
    const amb = fans ? (this.bossDeadT < 3.5 ? 0 : 0.35) : mode === 'pause' ? 0.4 : mode === 'title' ? 0.7 : mode === 'result' ? 0.45 : dead ? 0.3 : 1;
    this.ambience.set(mode === 'result' ? 'roof' : mode === 'title' ? 'night' : ambientOf(room), s?.lights ?? !room?.dark, amb, fans);
    this.voices = this.voices.filter(v => v.end > now);
  }
  /** 화면이 그려지지 않는 동안에도 음악이 끊기지 않게 가끔 부른다 */
  pump() { this.music.pump(); }

  // ---------- 재생 ----------
  /** dest = 버스 대신 보낼 곳 (환경음의 드문 소리는 환경음 음량을 따른다) */
  play(q: Cue, dest: AudioNode = this.bus[q.bus]) {
    const { ctx } = this, now = ctx.currentTime, at = now + Math.max(0, q.delay);
    if (q.gain < 0.004) return;
    // 너무 많으면 덜 중요한 것부터 버린다
    this.voices = this.voices.filter(v => v.end > now);
    if (this.voices.length >= MAX_VOICES) {
      const w = this.voices.reduce((a, b) => (b.prio < a.prio || (b.prio === a.prio && b.at < a.at) ? b : a)); if (w.prio >= q.prio) return; this.end(w, now, 0.008);
    }
    const src = ctx.createBufferSource(), g = ctx.createGain(), own = q.bus === 'gun' || q.bus === 'ui';
    src.buffer = this.bank.get(q.sound, q.variant);
    // 되풀이가 티 나지 않게: 높이 ±3%, 크기 ±1.5dB (내 총 · 버튼은 그 절반도 안 되게)
    const rate = q.rate * (1 + (Math.random() - 0.5) * (own ? 0.024 : 0.06)); src.playbackRate.value = rate;
    g.gain.value = q.gain * 10 ** ((Math.random() - 0.5) * (own ? 0.05 : 0.15));
    let n: AudioNode = src;
    if (q.lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = q.lowpass; f.Q.value = 0.5; n = n.connect(f); }
    n = n.connect(g);
    if (q.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = q.pan; n = n.connect(p); }
    n.connect(dest); src.start(at);
    this.voices.push({ src, g, prio: q.prio, at, end: at + src.buffer.duration / rate, tag: q.tag, world: q.bus === 'foe' || q.bus === 'prop', rate, slow: this.slow });
    if (q.sound === 'shot') this.duck(at);
  }
  /** 내가 쏘는 순간 음악 · 환경음이 0.1초쯤 물러난다 */
  private duck(at: number) { const p = this.shotDuck.gain; p.cancelScheduledValues(at); p.setTargetAtTime(0.55, at, 0.004); p.setTargetAtTime(1, at + 0.09, 0.14); }
  private end(v: Playing, now: number, tau: number) {
    v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, tau); try { v.src.stop(Math.max(now, v.at) + tau * 5); } catch { /* 이미 끝남 */ } v.end = now;
  }
  private cut(tag: string, now: number) { for (const v of this.voices) if (v.tag === tag && v.end > now) this.end(v, now, 0.01); }

  /** 슬로모션: 새 소리뿐 아니라 울리고 있던 소리도 함께 느려진다 */
  private motion(slow: boolean, now: number) {
    if (slow === this.slow) return; this.slow = slow;
    for (const v of this.voices) if (v.world && v.end > now) {
      const r = v.slow === slow ? v.rate : slow ? v.rate * SLOWMO.player : v.rate / SLOWMO.player; v.src.playbackRate.setTargetAtTime(r, now, 0.05);
      if (slow) v.end += (v.end - now) * 0.7;
    }
  }
  /** 방의 울림을 갈아 끼운다 (겹쳐 넘긴다. 쓰지 않는 울림은 끊어 두어 계산하지 않는다) */
  private reverb(space: Space, now: number) {
    if (space !== this.space) {
      this.space = space; let r = this.rooms.get(space);
      if (!r) {
        const conv = this.ctx.createConvolver(), i = this.ctx.createGain(); conv.buffer = this.bank.impulse(space); i.gain.value = 0; i.connect(conv);
        this.rooms.set(space, r = { conv, in: i, offAt: 0 }); this.send.connect(i); conv.connect(this.world);
      }
      for (const [k, o] of this.rooms) { this.to(o.in.gain, k === space ? 1 : 0, 0.15, now); o.offAt = k === space ? Infinity : now + 3; }
    }
    for (const [k, o] of this.rooms) if (now > o.offAt) { this.send.disconnect(o.in); o.conv.disconnect(); this.rooms.delete(k); }
  }
  /** 떠 있는 드론: 어긋난 톱니 둘의 맥놀이 */
  private hover(h: Hum | null, now: number) {
    if (!h) {
      if (this.drone) {
        this.to(this.drone.g.gain, 0, 0.1); this.drone.idle ||= now + 1.5;
        if (now > this.drone.idle) { for (const o of this.drone.srcs) o.stop(); this.drone.g.disconnect(); this.drone = null; }
      }
      return;
    }
    if (!this.drone) {
      const { ctx } = this, g = ctx.createGain(), lp = ctx.createBiquadFilter(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null; g.gain.value = 0;
      lp.type = 'lowpass'; lp.frequency.value = 1300;
      const srcs = ([['sawtooth', 92], ['sawtooth', 95.3], ['triangle', 371]] as const).map(([type, f]) => {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(lp); o.start(); return o;
      });
      lp.connect(g); if (pan) g.connect(pan).connect(this.bus.foe); else g.connect(this.bus.foe); this.drone = { srcs, g, lp, pan, idle: 0 };
    }
    const D = this.drone; D.idle = 0; const q = (v: number) => Math.round(v * 50) / 50;
    this.to(D.g.gain, q(h.gain) * 0.045, 0.08); this.to(D.lp.frequency, h.muffled ? 600 : 1300, 0.08); if (D.pan) this.to(D.pan.pan, q(h.pan), 0.08);
  }

  // ---------- 바로 내는 소리 ----------
  trigger() { this.play({ sound: 'trigger', bus: 'gun', gain: 0.9, pan: 0, delay: 0, lowpass: 0, rate: 1, prio: 4 }); }
  ui(k: UiSound) {
    const go = (sound: SoundId, gain: number, prio = 6, variant?: number) => this.play({ sound, bus: 'ui', gain, pan: 0, delay: 0, lowpass: 0, rate: 1, prio, variant });
    switch (k) {
      case 'move': go('uiMove', 0.8); break;
      case 'ok': go('uiOk', 0.75); break;
      case 'back': go('uiBack', 0.75); break;
      case 'chat': this.talkT = 1.2; go('chat', 0.8); break;
      case 'type': { const now = this.ctx.currentTime; this.talkT = 1.2; if (now - this.typeAt < 0.035) break; this.typeAt = now; go('type', 0.7, 3); break; }
      case 'card': go('card', 0.75, 9); break;
      case 'boss': go(this.boss === 'monolith' ? 'bossMono' : this.boss === 'monday' ? 'bossMonday' : 'bossMerge', 1, 9); break;
      case 'clock': go('clock', 0.7, 5, this.tick ^= 1); break;
      case 'win': go('win', 0.9, 9); break;
      case 'tick': go('uiTick', 0.8, 5); break;
      case 'read': go('read', 0.8); break;
    }
  }
}

function set(c: DynamicsCompressorNode, threshold: number, knee: number, ratio: number, attack: number, release: number) {
  c.threshold.value = threshold; c.knee.value = knee; c.ratio.value = ratio; c.attack.value = attack; c.release.value = release;
}
/** 들어온 값(절반으로 줄여 들어온다)을 0.7 까지 그대로, 그 위는 0.95 에 닿을 듯 눌러 돌려준다 */
export function softClip(n = 2049): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n), knee = 0.7, top = 0.95;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
  }
  return c;
}
