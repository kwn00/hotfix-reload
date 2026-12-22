// 입력 모으기: 누르고 있는 것 · 한 번 누른 것을 담아 두었다가 틱마다 하나의 입력으로 내준다. 키는 눌린 자리(e.code)로 읽는다 (keys.ts).
import type { Action } from '../../shared/game.ts';
import { Runner, type TickInput } from '../../shared/runner.ts';
import { keyName } from '../keys.ts';
import type { Settings } from '../settings.ts';

const ACT: Record<string, Action> = { eject: 'eject', insert: 'insert', rack: 'rack', stow: 'stow', grab1: 'grab1', grab2: 'grab2', grab3: 'grab3', grab4: 'grab4' };
/** 걷기 · 숙이기처럼 누르고 있는 키: 방이 시작될 때 누르고 있던 대로 이어진다 */
export const HOLD = new Set(['left', 'right', 'crouch', 'slowmo', 'check']);

export class Input {
  readonly mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  private held = new Set<string>(); private fire = false; private melee = false; private jump = false; private interact = false; private acts: Action[] = [];
  private tog = { crouch: false, slow: false };
  constructor(private set: Settings) {}

  /** 게임 이름이 있는 키면 그 이름을 돌려준다 */
  down(e: KeyboardEvent): string | null {
    const k = keyName(e.code); if (!k) return null;
    if (!this.held.has(k) && !e.repeat) this.press(k);
    this.held.add(k); return k;
  }
  up(e: KeyboardEvent) { const k = keyName(e.code); if (k) this.held.delete(k); }
  press(k: string) {
    if (k === 'jump') this.jump = true; else if (k === 'interact') this.interact = true; else if (k === 'melee') this.melee = true; else if (k === 'fire') this.fire = true;
    else if (k === 'crouch') this.tog.crouch = !this.tog.crouch; else if (k === 'slowmo') this.tog.slow = !this.tog.slow;
    else if (ACT[k]) this.act(ACT[k]);
  }
  /** 장전 동작은 줄을 세운다 (손이 빨라 한 틱 안에 두 개를 눌러도 잃지 않게). 틱마다 하나씩 나간다 */
  act(a: Action) { if (this.acts.length < Runner.MAX_ACTS) this.acts.push(a); }
  /** 한 번 누른 것을 버린다. all 이면 누르고 있는 것도 잊는다 */
  clear(all = true) { this.fire = this.melee = this.jump = this.interact = false; this.acts = []; if (all) { this.held.clear(); this.tog.crouch = this.tog.slow = false; } }

  /** 이번 틱의 입력. empty = 집중이 바닥났다 (켜 둔 집중이 저절로 꺼진다) */
  take(aim: number, empty: boolean): TickInput {
    if (empty) this.tog.slow = false; const h = this.held;
    const i: TickInput = {
      mx: (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0), aim, jump: this.jump, fire: this.fire, melee: this.melee, interact: this.interact,
      act: this.acts.shift() ?? null, check: h.has('check'),
      crouch: this.set.crouch === 'toggle' ? this.tog.crouch : h.has('crouch'), slowmo: this.set.slow === 'toggle' ? this.tog.slow : h.has('slowmo'),
    };
    if (this.jump) this.tog.crouch = false; // 뛰면 일어선다
    this.fire = this.melee = this.jump = this.interact = false; return i;
  }
}
