// 소리: 화면(main.ts)이 부르는 하나뿐인 창구. 브라우저의 규칙(첫 클릭 전에는 소리를 낼 수 없음 · 탭을 떠남 · 끊김)을 여기서 다룬다.
// AudioContext 가 없는 곳(시험 · 아주 오래된 브라우저)에서는 조용히 아무 일도 하지 않는다.
import type { AudioFrame, GameAudio, UiSound, Volumes } from '../contracts.ts';
import { Bank } from './bank.ts';
import { DEFAULT_VOLUMES, Engine } from './engine.ts';

/** 깨우라고 했는데도 이만큼 지나도록 멈춰 있으면 다음에 누를 때 새로 만든다 (사파리에서 되살아나지 않는 일이 있다) */
const STUCK_MS = 1500;

class Sound implements GameAudio {
  private ctx: AudioContext | null = null; private engine: Engine | null = null; private bank = new Bank();
  private vol: Volumes = { ...DEFAULT_VOLUMES }; private woke = 0; private hidden = false; private timer = 0;

  constructor() {
    if (typeof document === 'undefined') return;
    this.bank.start();
    document.addEventListener('visibilitychange', () => (document.hidden ? this.leave() : this.back()));
    addEventListener('pagehide', () => this.leave());
    // 전화 · 다른 앱이 소리를 가져가 멈췄으면(interrupted) 다음에 누를 때 이어서 낸다
    for (const k of ['pointerdown', 'keydown'] as const) addEventListener(k, () => { if (this.ctx && this.ctx.state !== 'running') this.unlock(); },
      { capture: true, passive: true });
  }

  unlock() {
    const Ctx = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx || typeof AudioBuffer === 'undefined') return;
    try {
      if (this.ctx && (this.ctx.state === 'closed' || (this.ctx.state !== 'running' && this.woke && performance.now() - this.woke > STUCK_MS))) this.close();
      if (!this.ctx) {
        const ctx = this.ctx = new Ctx({ latencyHint: 'interactive' }); this.woke = 0;
        this.engine = new Engine(ctx, this.bank); this.engine.volumes(this.vol);
        // 누르는 동안 아주 짧은 빈 소리를 한 번 낸다 (사파리는 이때 비로소 소리 길을 연다)
        const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start();
        ctx.onstatechange = () => { if (ctx.state === 'running') this.woke = 0; };
        clearInterval(this.timer); this.timer = window.setInterval(() => { if (this.live()) this.engine!.pump(); }, 60);
      }
      if (this.ctx.state !== 'running' && !document.hidden) { this.woke ||= performance.now(); void this.ctx.resume().catch(() => {}); }
    } catch { this.ctx = null; this.engine = null; /* 소리 없이 진행 */ }
  }
  private close() { void this.ctx?.close().catch(() => {}); this.ctx = null; this.engine = null; }
  private live() { return !!this.engine && this.ctx!.state === 'running'; }

  /** 탭을 떠남: 잦아든 뒤 멈춘다 (배터리 · 다른 탭의 소리를 방해하지 않게) */
  private leave() {
    if (!this.ctx || this.hidden) return; this.hidden = true; const { ctx } = this;
    this.engine?.volumes({ ...this.vol, mute: true }); setTimeout(() => { if (this.hidden && ctx.state === 'running') void ctx.suspend().catch(() => {}); }, 220);
  }
  private back() {
    if (!this.ctx || !this.hidden) return; this.hidden = false;
    void this.ctx.resume().catch(() => {}); this.engine?.volumes(this.vol);
  }

  volumes(v: Volumes) { this.vol = { ...v }; if (!this.hidden) this.engine?.volumes(v); }
  /** 멈춰 있는 동안은 시각이 흐르지 않는다: 이때 소리를 예약하면 깨어날 때 한꺼번에 터지므로 상태만 따라간다 */
  frame(f: AudioFrame) {
    if (!this.engine) return; this.safe(() => { if (this.live()) this.engine!.frame(f); else { this.engine!.cues.update(f); this.engine!.director.next(f); } });
  }
  trigger() { this.safe(() => { if (this.live()) this.engine!.trigger(); }); }
  /** 버튼은 소리를 깨우는 바로 그 클릭일 수 있으므로 멈춰 있어도 예약한다 */
  ui(k: UiSound) { this.safe(() => this.engine?.ui(k)); }
  /** 소리가 잘못되어도 게임은 멈추지 않는다 */
  private safe(fn: () => void) { try { fn(); } catch (e) { if (!this.warned) { this.warned = true; console.warn('소리를 내지 못했어요', e); } } }
  private warned = false;
}
export const audio: GameAudio = new Sound();
