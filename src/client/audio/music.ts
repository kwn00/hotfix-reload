// 음악 연주기: 악보(score.ts)의 음을 조금 앞서 예약하고, 층(stem)마다 크기를 바꿔 긴장을 따라간다.
// 층은 언제나 함께 흐르고 크기만 달라지므로, 경계 상태가 바뀌면 다음 박에 바로 두꺼워진다.
// 곡이 바뀌면 옛 곡은 박에 맞춰 사라지고 새 곡이 첫 마디부터 들어온다.
import type { Bank } from './bank.ts';
import { STEMS, TRACKS, barNotes, type Direction, type Note, type Stem, type Track, type TrackId, type Voice } from './score.ts';

/** 이만큼 앞서 예약한다 (초). 방이 바뀔 때 화면이 잠깐 멈춰도 음악은 이어지게 */
const LOOK = 0.35;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** 층마다: 크기 · 울림 · 메아리로 보내는 양 · 킥에 눌리는가 · 테이프 흔들림을 거치는가 · 이보다 낮은 소리는 거른다(Hz. 베이스 · 킥의 자리를 비운다) */
const STEM: Record<Stem, { gain: number; hall: number; echo: number; pump: boolean; wow: boolean; hp: number }> = {
  pad: { gain: 0.6, hall: 0.35, echo: 0, pump: true, wow: true, hp: 170 },
  keys: { gain: 0.8, hall: 0.25, echo: 0.22, pump: false, wow: true, hp: 160 },
  bass: { gain: 0.95, hall: 0, echo: 0, pump: true, wow: false, hp: 0 },
  arp: { gain: 0.6, hall: 0.18, echo: 0.35, pump: true, wow: false, hp: 180 },
  drums: { gain: 1, hall: 0.09, echo: 0, pump: false, wow: false, hp: 0 },
  hats: { gain: 1.4, hall: 0.04, echo: 0.06, pump: false, wow: false, hp: 0 },
  lead: { gain: 0.75, hall: 0.3, echo: 0.3, pump: false, wow: false, hp: 120 },
  alt: { gain: 0.75, hall: 0.25, echo: 0.2, pump: false, wow: false, hp: 200 },
};

/** 연주 중인 곡 하나 */
class Run {
  readonly out: GainNode; readonly lp: BiquadFilterNode; readonly pump: GainNode;
  readonly gates = {} as Record<Stem, GainNode>;
  readonly target = {} as Record<Stem, number>;
  readonly T: Track; readonly step: number;
  bar = 0; notes: Note[] = []; at = 0;
  /** 이 시각부터는 예약하지 않는다 (다른 곡으로 넘어감) · 이 시각에 연결을 끊는다 */
  end = Infinity; drop = Infinity;
  level = -1; vent = false; quiet = true;
  /** 층이 닫혀 들리지 않게 되는 시각 · 닫혀 있어 건너뛴 앞날의 음 (층이 열리면 그때 낸다) */
  readonly shut = {} as Record<Stem, number>; skipped: { n: Note; t: number }[] = [];
  tone = 0; cut = false;
  /** 곡이 끝나면 함께 쓰는 길에서 떼어 낼 것들 */
  private links: (() => void)[] = [];
  constructor(readonly id: TrackId, public t0: number, readonly seed: number, ctx: BaseAudioContext, fx: Fx) {
    this.T = TRACKS[id]; this.step = 60 / this.T.bpm / 4;
    this.out = ctx.createGain(); this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.5; this.lp.frequency.value = 18000;
    this.pump = ctx.createGain(); this.pump.connect(this.lp); this.lp.connect(this.out); this.out.connect(fx.dry);
    for (const k of STEMS) {
      const S = STEM[k], g = this.gates[k] = ctx.createGain(); g.gain.value = 0; this.target[k] = this.shut[k] = 0;
      let src: AudioNode = g;
      if (S.hp) { const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = S.hp; src = g.connect(h); }
      const post = S.wow ? this.wow(ctx, fx, src) : src;
      post.connect(S.pump ? this.pump : this.lp);
      // 울림 · 메아리는 곡의 크기(out)를 따라 함께 사라지지 않고 여운이 남는다
      for (const [amount, to] of [[S.hall, fx.hall], [S.echo, fx.echo]] as const) if (amount) {
        const h = ctx.createGain(); h.gain.value = amount; post.connect(h).connect(to); this.links.push(() => h.disconnect());
      }
    }
  }
  /** 낡은 테이프처럼 음높이가 살짝 흔들리고 좌우로 넓어진다 */
  private wow(ctx: BaseAudioContext, fx: Fx, src: AudioNode): AudioNode {
    const merge = ctx.createChannelMerger(2), split = ctx.createChannelSplitter(2); src.connect(split);
    for (const ear of [0, 1]) {
      const d = ctx.createDelay(0.05); d.delayTime.value = 0.012 + ear * 0.003; fx.lfo[ear].connect(d.delayTime);
      this.links.push(() => fx.lfo[ear].disconnect(d.delayTime)); split.connect(d, ear); d.connect(merge, 0, ear);
    }
    return merge;
  }
  close() { this.out.disconnect(); for (const f of this.links) f(); this.links = []; }
}
/** 곡들이 함께 쓰는 길: 마른 소리 · 긴 울림 · 좌우로 오가는 메아리 · 흔들림 */
interface Fx { dry: GainNode; hall: GainNode; echo: GainNode; lfo: GainNode[]; l: DelayNode; r: DelayNode }

export class Music {
  private fx: Fx; private run: Run | null = null; private old: Run[] = [];
  /** 울리고 있는 음들과 원래의 어긋남(센트). 쓰러지면 모두 함께 미끄러뜨린다 (테이프가 늘어지듯) */
  private live = new Map<OscillatorNode, number>(); private bendTo = 0;
  private want: Direction | null = null; private dead = false; private seed = 1 + Math.floor(Math.random() * 2 ** 30); private gapT = 0;

  constructor(private ctx: BaseAudioContext, out: AudioNode, private bank: Bank) {
    // 마무리 색: 웅웅대는 250Hz 를 덜고 위쪽 공기를 조금 더한다
    const mud = ctx.createBiquadFilter(), air = ctx.createBiquadFilter();
    mud.type = 'peaking'; mud.frequency.value = 260; mud.Q.value = 0.8; mud.gain.value = -3; air.type = 'highshelf'; air.frequency.value = 3200; air.gain.value = 5;
    mud.connect(air).connect(out); out = mud;
    const dry = ctx.createGain(), hall = ctx.createGain(), echo = ctx.createGain(), conv = ctx.createConvolver();
    dry.connect(out); conv.buffer = bank.impulse('hall'); hall.connect(conv);
    const wet = ctx.createGain(); wet.gain.value = 0.9; conv.connect(wet).connect(out);
    // 메아리: 왼쪽 → 오른쪽 → 다시 왼쪽. 돌 때마다 어두워진다
    const l = ctx.createDelay(1.5), r = ctx.createDelay(1.5), fb = ctx.createGain(), dark = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(),
      m = ctx.createChannelMerger(2), mono = ctx.createGain();
    mono.channelCount = 1; mono.channelCountMode = 'explicit';
    fb.gain.value = 0.42; dark.type = 'lowpass'; dark.frequency.value = 2600; low.type = 'highpass'; low.frequency.value = 220;
    echo.connect(mono).connect(low).connect(dark).connect(l); l.connect(r); r.connect(fb).connect(low); l.connect(m, 0, 0); r.connect(m, 0, 1); m.connect(out);
    const lfo = [0.37, 0.43].map((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = i ? -0.0011 : 0.0011; o.connect(g); o.start(); return g;
    });
    this.fx = { dry, hall, echo, lfo, l, r };
  }

  /** 무엇을 연주할지. 매 프레임 불러도 된다 */
  set(d: Direction, dead: boolean, slow: boolean) {
    const now = this.ctx.currentTime;
    this.want = d; this.dead = dead;
    const to = dead ? -900 : slow ? -200 : 0;
    if (to !== this.bendTo) {
      this.bendTo = to;
      for (const [o, c] of this.live) { o.detune.cancelScheduledValues(now); o.detune.setTargetAtTime(c + to, now, dead ? 0.45 : 0.07); }
    }
    this.steer(now);
    this.pump();
  }

  private steer(now: number) {
    const d = this.want; if (!d) return;
    const cur = this.run;
    if ((cur?.id ?? null) !== d.track) { this.change(d, now); return; }
    if (!cur) return;
    // 싸움이 시작되는 순간: 카드가 떠 있는 동안 깔리던 곡을 첫 마디부터 크게
    if (cur.T.drop && cur.quiet && d.level > 0) { this.start(d, now + 0.06, 0.05); return; }
    if (d.level !== cur.level || d.vent !== cur.vent) this.gate(cur, d, now);
    this.shade(cur, d, now, 0.25);
  }
  /** 먹먹함 · 순간이동 때 끊김 */
  private shade(r: Run, d: Direction, now: number, tau: number) {
    const tone = d.cut ? 420 : d.tone;
    if (tone !== r.tone) { r.tone = tone; r.lp.frequency.cancelScheduledValues(now); r.lp.frequency.setTargetAtTime(tone, now, d.cut ? 0.03 : tau); }
    if (d.cut !== r.cut) { r.cut = d.cut; r.out.gain.cancelScheduledValues(now); r.out.gain.setTargetAtTime(d.cut ? 0.25 : 1, now, 0.03); }
  }
  /** 다음 박(또는 마디)의 시각 */
  private grid(r: Run, now: number, steps: number) { const L = r.step * steps, k = Math.ceil((now + 0.03 - r.t0) / L); return Math.max(now, r.t0 + Math.max(0, k) * L); }

  private change(d: Direction, now: number) {
    // 엔딩은 잠깐의 고요 뒤에, 음악 없음은 테이프가 멎듯이
    const next = d.track, cur = this.run;
    if (cur) {
      const hard = !next || !!TRACKS[next].drop || cur.T.drop, at = hard ? now + 0.02 : this.grid(cur, now, 4);
      this.fade(cur, at, next === null ? 0.3 : hard ? 0.12 : 0.5);
      this.gapT = next === 'ending' ? at + 1.1 : next === 'resolve' ? at + 0.5 : hard ? at + 0.25 : at;
    }
    if (next) this.start(d, Math.max(now + 0.08, this.gapT), 0); else this.run = null;
  }
  private fade(r: Run, at: number, tau: number) {
    r.end = at; r.drop = at + tau * 6; this.old.push(r);
    // 층도 함께 닫는다: 길게 끄는 음이 울림으로 계속 새지 않게
    for (const g of [r.out.gain, ...STEMS.map(k => r.gates[k].gain)]) { g.cancelScheduledValues(at); g.setTargetAtTime(0, at, tau); }
    if (this.run === r) this.run = null;
  }

  private start(d: Direction, t0: number, tau: number) {
    if (this.run) this.fade(this.run, t0, tau);
    const r = this.run = new Run(d.track!, t0, this.seed = (this.seed * 48271 + 11) % 2147483647, this.ctx, this.fx);
    // 메아리는 점 8분음표 간격으로 좌우를 오간다
    for (const p of [this.fx.l.delayTime, this.fx.r.delayTime]) p.setValueAtTime(Math.min(1.4, r.step * 3), t0);
    this.gate(r, d, t0, true); this.shade(r, d, this.ctx.currentTime, 0.01);
    if (r.T.rise) {
      const g = r.out.gain; g.cancelScheduledValues(0); g.setValueAtTime(0, this.ctx.currentTime); g.setValueAtTime(0, t0); g.linearRampToValueAtTime(1, t0 + r.T.rise);
    }
  }
  /** 층마다의 크기. 올라갈 때는 다음 박에, 내려갈 때는 다음 마디부터 천천히 (쓰러지면 바로: 다시 시작할 때는 고요하게) */
  private gate(r: Run, d: Direction, now: number, first = false) {
    const down = d.level < r.level && d.vent === r.vent, hold = d.level === 0;
    const at = first || d.vent !== r.vent || (down && this.dead) ? now : this.grid(r, now, down && !hold ? 16 : 4),
      tau = first ? 0.01 : down ? (hold ? 0.12 : this.dead ? 0.3 : 0.9) : 0.06;
    for (const k of STEMS) {
      let v = r.T.mix[k][d.level] * STEM[k].gain;
      if (r.id === 'monolith') { if (k === 'arp') v = d.vent ? STEM.arp.gain * 2.6 : 0; else if (d.vent) v *= k === 'drums' || k === 'lead' ? 0 : k === 'bass' ? 0.12 : 0.6; }
      if (r.target[k] === v) continue;
      const was = r.target[k]; r.target[k] = v; const g = r.gates[k].gain; g.cancelScheduledValues(at);
      if (v === 0) r.shut[k] = at + tau * 5; else if (was === 0 && now > r.shut[k]) for (const q of r.skipped) if (q.n.stem === k && q.t >= at - 0.02) this.sound(r, q.n, q.t);
      if (first) g.setValueAtTime(v, at); else g.setTargetAtTime(v, at, tau);
    }
    // 한꺼번에 두꺼워질 때는 심벌로 박을 찍는다
    if (!first && d.level === 3 && r.level < 3 && r.level > 0 && !r.T.drop) this.drum(r, { stem: 'drums', drum: 'crash', step: 0, len: 1, midi: [], vel: 0.42, pan: 0 }, at);
    r.level = d.level; r.vent = d.vent; r.quiet = hold;
  }

  /** 앞으로 LOOK 초 안의 음을 예약한다. 늦은 음은 버린다 (몰아서 내지 않게) */
  pump() {
    const now = this.ctx.currentTime, until = now + LOOK;
    for (const r of this.run ? [...this.old, this.run] : this.old) this.roll(r, now, Math.min(until, r.end));
    this.old = this.old.filter(r => { if (now < r.drop) return true; r.close(); return false; });
  }
  private roll(r: Run, now: number, until: number) {
    const L = r.step * 16;
    for (;;) {
      if (r.at >= r.notes.length) {
        const t = r.t0 + r.bar * L; if (t >= until) return;
        if (r.T.once && r.bar >= r.T.chords.length) return;
        // 화면이 오래 멈췄다: 지나간 마디는 건너뛴다
        if (t + L < now) { r.bar = Math.floor((now - r.t0) / L); continue; }
        r.notes = barNotes(r.id, r.bar, { seed: r.seed, level: r.level, hp: this.want?.hp ?? 1 }); r.at = 0; r.bar++;
        if (!r.notes.length) continue;
      }
      const n = r.notes[r.at], t = r.t0 + (r.bar - 1) * L + (n.step + (n.step % 2 ? r.T.swing : 0)) * r.step;
      if (t >= until) return;
      r.at++;
      if (t < now - 0.01) { if (n.stem !== 'pad' || t < now - L / 2) continue; }
      const at = Math.max(t, now);
      if (r.target[n.stem] > 0 || at < r.shut[n.stem]) this.sound(r, n, at); else { r.skipped = r.skipped.filter(q => q.t > now); r.skipped.push({ n, t: at }); }
    }
  }
  private sound(r: Run, n: Note, t: number) { if (n.drum) this.drum(r, n, t); else this[n.voice as Voice](r.gates[n.stem], n.midi, t, n.len * r.step, n.vel, n.pan); }

  // ---------- 악기 ----------
  private env(dest: AudioNode, pan: number) {
    const g = this.ctx.createGain(); g.gain.value = 0;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(dest); } else g.connect(dest); return g;
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, cents: number, dest: AudioNode, bend = true) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents + (bend ? this.bendTo : 0);
    if (bend) { this.live.set(o, cents); o.onended = () => { this.live.delete(o); o.disconnect(); }; }
    o.connect(dest); o.start(t); o.stop(end); return o;
  }
  /** 거르기. 주파수는 묶음(128표본)마다 한 번만 다시 낸다 (표본마다 내면 다섯 배 무겁다) */
  private lp(f: number, q: number, dest: AudioNode, type: BiquadFilterType = 'lowpass') {
    const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.frequency.automationRate = 'k-rate'; b.connect(dest); return b;
  }
  /** 소리의 모양: a 초에 커지고, d 초에 걸쳐 s 배로 줄어 머물다가, len 초 뒤 r 초에 사라진다. 돌려주는 값 = 끝나는 시각 */
  private adsr(p: AudioParam, t: number, v: number, a: number, d: number, s: number, len: number, r: number) {
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a); p.setTargetAtTime(v * s, t + a, d / 3); p.setTargetAtTime(0, t + Math.max(a, len), r / 4);
    return t + Math.max(a, len) + r * 1.6;
  }

  private drum(r: Run, n: Note, t: number) {
    const buf = this.bank.get(n.drum!, n.variant); if (!buf) return;
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = 1 + (Math.random() - 0.5) * 0.02;
    const g = this.env(r.gates[n.stem], n.pan); g.gain.value = n.vel; s.connect(g); s.start(t);
    // 킥이 떨어질 때마다 깔림 · 베이스가 숨을 죽인다 (신스웨이브의 맥박)
    if ((n.drum === 'kick' || n.drum === 'anvil') && r.target.drums > 0.3) {
      const p = r.pump.gain; p.setTargetAtTime(n.stem === 'drums' && n.vel > 0.5 ? 0.42 : 0.7, t, 0.004); p.setTargetAtTime(1, t + 0.06, 0.085);
    }
  }

  private pad(dest: AudioNode, ms: number[], t: number, len: number, v: number) {
    const a = Math.min(0.9, len * 0.35), f = this.lp(500, 0.6, dest); f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2400, t + len * 0.55);
    f.frequency.linearRampToValueAtTime(750, t + len + 0.8);
    for (const side of [-1, 1]) {
      const g = this.env(f, side * 0.7), end = this.adsr(g.gain, t, v * 0.12, a, 1, 0.85, len - 0.05, 1.3);
      ms.forEach((m, i) => this.osc('sawtooth', hz(m), t, end, side * (6 + i), g));
    }
    const sub = this.env(f, 0), e = this.adsr(sub.gain, t, v * 0.08, a, 1, 0.9, len, 1); this.osc('triangle', hz(ms[0]), t, e, 0, sub);
  }
  /** 사람 목소리를 닮은 차가운 깔림 (모음 '오' · '우' 의 울림) */
  private choir(dest: AudioNode, ms: number[], t: number, len: number, v: number) {
    const mix = this.ctx.createGain(); mix.gain.value = 1;
    for (const [f, g] of [[390, 0.9], [780, 1], [2400, 0.6]] as const) {
      const k = this.ctx.createGain(); k.gain.value = g; k.connect(dest); mix.connect(this.lp(f, 4, k, 'bandpass'));
    }
    for (const side of [-1, 1]) {
      const g = this.env(mix, side * 0.8), end = this.adsr(g.gain, t, v * 0.26, Math.min(1.2, len * 0.4), 1, 0.9, len - 0.05, 1.5);
      ms.forEach((m, i) => this.osc('sawtooth', hz(m), t, end, side * (9 + 2 * i), g));
    }
  }
  /** 전기 피아노: 두 사인의 주파수 변조. 세게 치면 밝다 */
  private ep(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    ms.forEach((m, i) => {
      const tt = t + i * 0.009, f = hz(m), g = this.env(dest, pan + (i - 1) * 0.18), end = this.adsr(g.gain, tt, v * 0.44, 0.004, 1.1, 0.25, len + 0.25, 0.5);
      const c = this.osc('sine', f, tt, end, 0, g); this.mod(c, f, 1, 1.9 * v, 0.5, tt, end); this.mod(c, f, 7, 0.4 * v, 0.07, tt, end);
    });
  }
  /** 주파수 변조: c 의 높이를 f × ratio 로 흔든다. 흔들림은 d 초에 걸쳐 준다 */
  private mod(c: OscillatorNode, f: number, ratio: number, idx: number, d: number, t: number, end: number) {
    const g = this.ctx.createGain(); g.gain.setValueAtTime(f * ratio * idx, t); g.gain.setTargetAtTime(f * ratio * idx * 0.05, t, d); g.connect(c.frequency);
    this.osc('sine', f * ratio, t, end, 0, g);
  }
  private bell(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    for (const m of ms) {
      const f = hz(m), g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.17, 0.005, 1.6, 0.15, len + 0.5, 0.9); const c = this.osc('sine', f, t, end, 0, g);
      this.mod(c, f, 2, 0.9, 0.35, t, end); this.mod(c, f, 5.02, 0.14, 0.09, t, end);
    }
  }
  private glass(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    for (const m of ms) {
      const f = hz(m), g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.36, 0.003, 0.35, 0.05, len, 0.25);
      this.mod(this.osc('sine', f, t, end, 0, g), f, 3.01, 1.1, 0.05, t, end);
    }
  }
  private blip(dest: AudioNode, ms: number[], t: number, _len: number, v: number, pan: number) {
    for (const m of ms) { const g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.5, 0.002, 0.07, 0.01, 0.05, 0.08); this.osc('sine', hz(m), t, end, 0, g); }
  }
  /** 둥근 베이스: 사인에 톱니를 조금 (작은 스피커에서도 음이 들리게) */
  private round(dest: AudioNode, ms: number[], t: number, len: number, v: number) {
    const g = this.env(dest, 0), end = this.adsr(g.gain, t, v * 0.18, 0.015, 0.8, 0.6, len * 0.95, 0.25), f = this.lp(1100, 0.7, g); f.frequency.setTargetAtTime(480, t, 0.25);
    this.osc('sine', hz(ms[0]), t, end, 0, g); this.osc('sawtooth', hz(ms[0] + 12), t, end, 0, f); this.osc('triangle', hz(ms[0] + 12), t, end, 0, g).detune.value = 3;
  }
  private pulse(dest: AudioNode, ms: number[], t: number, len: number, v: number) {
    const g = this.env(dest, 0), end = this.adsr(g.gain, t, v * 0.24, 0.004, 0.18, 0.55, len * 0.8, 0.09), f = this.lp(500, 4, g), h = hz(ms[0]), sub = this.ctx.createGain();
    sub.gain.value = 0.4; sub.connect(g);
    f.frequency.setValueAtTime(700 + 2600 * v, t); f.frequency.setTargetAtTime(480, t, 0.085);
    this.osc('sawtooth', h, t, end, 0, f); this.osc('square', h * 2, t, end, 6, f); this.osc('sine', h < 50 ? h * 2 : h, t, end, 0, sub);
  }
  /** 두꺼운 톱니 둘이 맥놀이한다 (서버실의 낮은 으르렁) */
  private reese(dest: AudioNode, ms: number[], t: number, len: number, v: number) {
    const g = this.env(dest, 0), end = this.adsr(g.gain, t, v * 0.2, 0.02, 0.5, 0.75, len * 0.92, 0.16), f = this.lp(520, 1.5, g), h = hz(ms[0]), sub = this.ctx.createGain();
    sub.gain.value = 0.4; sub.connect(g);
    f.frequency.setValueAtTime(1500, t); f.frequency.setTargetAtTime(620, t, 0.3);
    for (const c of [-14, 13]) this.osc('sawtooth', h, t, end, c, f); this.osc('sawtooth', h * 2, t, end, 5, f); this.osc('sine', h, t, end, 0, sub);
  }
  private pluck(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    for (const m of ms) {
      const g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.28, 0.003, 0.16, 0.12, len * 0.9, 0.12), f = this.lp(500, 3, g);
      f.frequency.setValueAtTime(1500 + 6000 * v, t); f.frequency.setTargetAtTime(1000, t, 0.06); this.osc('sawtooth', hz(m), t, end, -5, f);
      this.osc('square', hz(m), t, end, 6, f);
    }
  }
  private synth(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    for (const m of ms) {
      const g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.13, 0.012, 0.3, 0.7, len * 0.92, 0.18), f = this.lp(2600, 1.2, g);
      f.frequency.setValueAtTime(5200, t); f.frequency.setTargetAtTime(2700, t, 0.15);
      const os = [-7, 7].map(c => this.osc('sawtooth', hz(m), t, end, c, f)); this.osc('square', hz(m - 12), t, end, 0, f);
      // 긴 음은 끝에서 떨린다
      if (len > 0.4) {
        const vib = this.ctx.createGain(); vib.gain.setValueAtTime(0, t); vib.gain.linearRampToValueAtTime(14, t + 0.4); this.osc('sine', 5.4, t, end, 0, vib, false);
        for (const o of os) vib.connect(o.detune);
      }
    }
  }
  private soft(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    for (const m of ms) {
      const g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.12, 0.03, 0.6, 0.6, len * 0.95, 0.35); this.osc('triangle', hz(m), t, end, 0, g);
      this.osc('sine', hz(m + 12), t, end, 4, this.lp(3000, 0.5, g));
    }
  }
  private brass(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    for (const m of ms) {
      const g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.17, 0.06, 0.6, 0.8, len * 0.95, 0.3), f = this.lp(400, 1, g); f.frequency.setValueAtTime(300, t);
      f.frequency.linearRampToValueAtTime(900 + 2600 * v, t + 0.14); f.frequency.setTargetAtTime(1100, t + 0.14, 0.3);
      for (const c of [-8, 0, 9]) this.osc('sawtooth', hz(m), t, end, c, f);
    }
  }
  private square(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    for (const m of ms) {
      const g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.26, 0.004, 0.2, 0.6, len * 0.85, 0.08);
      this.osc('square', hz(m), t, end, 0, this.lp(3800, 0.8, g));
    }
  }
  private alarm(dest: AudioNode, ms: number[], t: number, len: number, v: number, pan: number) {
    for (const m of ms) {
      const g = this.env(dest, pan), end = this.adsr(g.gain, t, v * 0.2, 0.002, 0.02, 0.9, len * 0.5, 0.02);
      this.osc('square', hz(m), t, end, 0, this.lp(5200, 0.7, g));
    }
  }
}
