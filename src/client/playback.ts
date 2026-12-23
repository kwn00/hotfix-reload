// 다시 보기: 시드와 입력 기록만으로 끝난 판을 그대로 되살린다. DOM 을 쓰지 않고, 저장 · 이야기 · 하던 판을 건드리지 않는다 (node 로 시험한다. 정한 것은 docs/design/replay-0.8.md).
// 기록에는 '쏜 순간의 각도'와 '어느 쪽을 보는가'만 있다 (runner.ts 의 canonInput). 그 사이의 총은 여기서 지어 그린다 (AimTrack).
// Session 을 다시 쓰지 않는 까닭: 틱마다 입력을 다시 적고 스냅샷을 만들어 앞으로 돌리기가 느리고, 저장하는 길(save)이 달려 있다.
import { recordTime, TICK } from '../shared/game.ts';
import { roomMsg, snapshot, type RoomMsg, type SnapMsg } from '../shared/protocol.ts';
import { checkLog, inputsOf, type ReplayLog } from '../shared/replay.ts';
import { Runner, type TickInput } from '../shared/runner.ts';
import { ClockMarks } from './story/clock.ts';

/**
 * 볼 판 하나. 보고서(방금 끝낸 내 판) 또는 서버(순위의 판)가 준다.
 * record = 적힌 기록 시간(ms. 되살린 것과 다르면 틀지 않는다) · name 이 null 이면 이름을 적지 않은 사람 · place = 지금 순위(모르면 null) · mine = 내 판
 */
export interface Reel { seed: number; log: ReplayLog; record: number; name: string | null; dup?: number; place: number | null; mine: boolean }

/** 쏘기 전에 총을 들기 시작하는 때 · 쏜 뒤 그대로 머무는 때 · 내리는 데 걸리는 때 (틱) */
export const LEAD = 8, STAY = 10, DOWN = 14;
const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/**
 * 틱마다 그릴 총의 각도. 보는 쪽과 높이(수평에서 위아래로 벗어난 만큼)로 나눠 적고 높이만 이어 그린다: 잇는 동안 몸이 반대쪽으로 돌지 않는다.
 * 아는 각도(누른 순간 · 정말 나간 순간)에서는 그 값 그대로다
 */
export class AimTrack {
  private readonly side: Int8Array; private readonly up: Float32Array; private last = 0; private keys: number[] = []; private to: number[] = []; private waits: boolean[] = [];
  constructor(n: number) { this.side = new Int8Array(n).fill(1); this.up = new Float32Array(n); }
  /** t 틱의 각도. known = 뭉개지 않은 진짜 각도인가 · waited = 앞에서 누른 것이 총이 바빠 이제 나갔는가 */
  add(t: number, aim: number, known: boolean, waited = false) {
    this.side[t] = Math.cos(aim) >= 0 ? 1 : -1; if (!known) return;
    this.keys.push(t); this.waits.push(waited); this.to.push(Math.atan2(Math.sin(aim), Math.abs(Math.cos(aim))));
  }
  /** n 틱까지 다 적었다: 아는 각도 사이를 잇는다 */
  close(n: number) {
    const { up, keys, to, waits } = this; this.last = n - 1;
    for (let i = 0, k = -1; i < n; i++) {
      while (k + 1 < keys.length && keys[k + 1] <= i) k++;
      if (k >= 0 && waits[k + 1]) { up[i] = to[k + 1]; continue; } // 나가기를 기다리는 동안에는 겨눈 채로 있는다
      const held = k < 0 ? 0 : to[k] * (1 - ease((i - keys[k] - STAY) / DOWN)), left = k + 1 < keys.length ? keys[k + 1] - i : Infinity;
      // 앞의 발이 나간 틱은 지나고 나서 움직인다: 가까운 두 발 사이에서도 불꽃과 총이 어긋나지 않는다
      const span = k < 0 ? LEAD : Math.max(1, Math.min(LEAD, keys[k + 1] - keys[k] - 1)); up[i] = left < span ? held + (to[k + 1] - held) * ease(1 - left / span) : held;
    }
  }
  /** t 틱의 그림에서 k = 다음 틱까지의 자리(0~1). 돌아서는 것은 그 틱에 딱 (k 가 1 이어도 먼저 돌지 않는다) */
  at(t: number, k: number): number {
    const i = Math.max(0, Math.min(this.last, t)), up = this.up[i] + (this.up[Math.min(this.last, i + 1)] - this.up[i]) * k; return this.side[i] < 0 ? Math.PI - up : up;
  }
}

/** 방을 이만큼(틱) 넘게 봤으면 뒤로 가기가 앞방이 아니라 그 방의 처음이다. 보는 사람의 2초: 배속만큼 늘린다 */
const BACK = 60;
/** 이만큼(틱) 돌릴 때마다 쉴 틈을 준다 */
const REST = 500;

/** 되살린 판. Session · Practice 와 같은 모양(runner · room · snap · prev)이라 화면이 구별하지 않고 그린다 */
export class Playback {
  runner!: Runner; room!: RoomMsg; snap!: SnapMsg; prev: SnapMsg | null = null; marks!: ClockMarks;
  /** 지금까지 돌린 틱 · 옮기는 중이면 갈 틱 (도착할 때까지 room · snap 은 떠나온 자리의 것이다) */
  at = 0; goal: number | null = null;
  /** 끝나는 틱 · 방마다 시작한 틱 · 쓰러진 틱 · 방을 나갈 때마다의 기록 시간(ms) */
  end = 0; readonly starts: number[] = [0]; readonly falls: number[] = []; splits: readonly number[] = [];
  /** 이번 틱에 방아쇠를 당겼는가 (손가락 그림 · 소리) */
  fired = false;
  private it!: Generator<TickInput>; private readonly aim: AimTrack; private held = 0;

  private constructor(readonly reel: Reel) { this.aim = new AimTrack(reel.log.ticks); this.rewind(); }

  /**
   * 연다: 처음부터 끝까지 한 번 돌려 방 · 쓰러진 자리 · 총의 각도를 적는다(scan). 화면이 멈추지 않게 조금씩 나눠서 한다 (내놓는 값 = 얼마나 했는가 0~1).
   * 끝까지 깬 판이 아니거나 기록 시간이 적힌 값과 다르면 null: 규칙이 달라졌거나 브라우저마다 셈이 달라졌다면 틀린 판을 보여 주게 된다
   */
  static *open(reel: Reel): Generator<number, Playback | null> {
    if (checkLog(reel.log) !== null) return null;
    const f = new Playback(reel), s = f.runner.state; let room = 0, deaths = 0;
    for (const i of inputsOf(reel.log)) {
      f.runner.tick(i); const t = f.at++, shot = s.flashes.some(q => !q.enemy);
      f.aim.add(t, shot ? s.aim : i.aim, shot || i.fire, shot && !i.fire); // 총이 바쁠 때 누른 발은 늦게, 누른 순간의 각도로 나간다
      if (s.room !== room) { room = s.room; f.starts[room] = f.at; } if (s.deaths !== deaths) { deaths = s.deaths; f.falls.push(f.at); }
      if (s.won) break; if (f.at % REST === 0) yield f.at / reel.log.ticks;
    }
    if (!s.won || recordTime(s) !== reel.record) return null;
    f.end = f.at; f.splits = [...f.runner.splits]; f.aim.close(f.end); f.rewind(); f.show(); return f;
  }

  private rewind() { this.runner = new Runner(this.reel.seed); this.marks = new ClockMarks(); this.it = inputsOf(this.reel.log); this.at = 0; this.fired = false; }
  private show() { const s = this.runner.state; this.room = roomMsg(s); this.snap = snapshot(s); this.prev = null; }
  /** 그림 없이 한 틱. 벽시계가 뛴 때는 옮길 때도 챙겨야 한다 */
  private push(): boolean {
    const s = this.runner.state, x = this.at < this.end ? this.it.next() : null; if (!x || x.done) return false;
    this.runner.tick(x.value); this.at++; this.fired = x.value.fire; this.marks.frame({ record: recordTime(s), room: s.room }, s.events, TICK); return true;
  }

  /** t 틱에 있는 방 */
  roomAt(t: number): number { let r = 0; while (r + 1 < this.starts.length && this.starts[r + 1] <= t) r++; return r; }
  /** 방을 하나 옮기면 갈 틱. 뒤로는 음악 재생기처럼 그 방의 처음부터. 옮기는 중에 또 누르면 가려던 곳에서 센다 */
  hop(d: 1 | -1, speed = 1): number {
    const t = this.goal ?? this.at, r = this.roomAt(t), from = this.starts[r]; return d > 0 ? this.starts[r + 1] ?? this.end : t - from > BACK * speed ? from : this.starts[Math.max(0, r - 1)];
  }
  /** 그 틱으로 옮긴다: 스냅샷은 도착한 틱에서만 만든다. 뒤로 가려면 처음부터 (15분 판의 마지막 방까지 0.02초라 중간 저장점을 두지 않는다) */
  seek(to: number): Generator<number, void> { this.held = this.angle(0); this.goal = Math.max(0, Math.min(this.end, to)); return this.go(this.goal); }
  private *go(to: number): Generator<number, void> {
    if (to < this.at) this.rewind();
    while (this.at < to && this.push()) if (this.at % REST === 0) yield this.at / to;
    this.goal = null; this.show();
  }
  /** 한 틱. 'room' 방이 바뀜 · 'back' 되살아남 · 'end' 끝 */
  tick(): 'room' | 'back' | 'end' | null {
    if (!this.push()) return 'end';
    const s = this.runner.state, was = this.snap, next = snapshot(s), moved = s.room !== this.room.room, back = was.dead && !next.dead;
    if (moved) this.room = roomMsg(s); this.prev = moved || back ? null : was; this.snap = next; // 되살아난 자리까지 미끄러져 오지 않는다
    return moved ? 'room' : back ? 'back' : this.at >= this.end ? 'end' : null;
  }
  /** 지금 그릴 총의 각도. k = 틱 사이의 자리(0~1). 옮기는 동안에는 떠나온 그림에 맞춰 그대로 둔다 */
  angle(k: number): number { return this.goal !== null ? this.held : this.aim.at(this.at - 1, k); }
}
