// 한 판: 진행기 · 입력 기록 · 서버가 준 판 토큰, 그리고 끊긴 판 이어서 하기.
// 시뮬레이션이 결정적이라 입력 기록이 곧 저장 파일이다: 같은 입력을 처음부터 다시 넣으면 똑같은 자리로 돌아온다.
// DOM 을 쓰지 않는다 (node 로 시험한다).
import { roomMsg, snapshot, type RoomMsg, type SnapMsg } from '../shared/protocol.ts';
import { checkLog, inputsOf, Recorder, type ReplayLog } from '../shared/replay.ts';
import { Runner, type TickInput } from '../shared/runner.ts';

/**
 * 저장한 판. 규칙 번호(log.v)가 다르면 이어서 할 수 없다. 앱 버전은 보지 않는다: 그림만 바뀐 배포에 하던 판이 죽지 않게.
 * startedAt = 판 토큰을 받은 때. 저장 · 이어서 하기를 거듭해도 바뀌지 않는다 (서버의 기한이 판을 시작한 때부터이므로)
 */
export interface SavedRun {
  seed: number; token: string | null; startedAt: number; log: ReplayLog; room: string; record: number; splits: number[];
  /** 읽을 때만: 기한이 지나 토큰을 뺐다 (이어서 할 수는 있지만 기록은 남지 않는다) */
  late?: boolean;
}
/** 판 토큰은 시작한 지 24시간 동안 유효하다 (server/runs.ts). 마저 깰 한 시간을 남기고, 그 뒤에는 기록 없이 이어서 한다 */
export const RESUME_LIMIT_MS = 23 * 60 * 60 * 1000;

export class Session {
  readonly runner: Runner; readonly recorder = new Recorder();
  room: RoomMsg; snap: SnapMsg; prev: SnapMsg | null = null;
  constructor(readonly seed: number, readonly token: string | null, readonly startedAt = Date.now()) {
    this.runner = new Runner(seed); this.room = roomMsg(this.runner.state); this.snap = snapshot(this.runner.state);
  }

  get won() { return this.runner.state.won; }
  /** 방을 나갈 때마다의 기록 시간 (방 번호 순서) */
  get splits(): number[] { return this.runner.splits; }
  /** 한 틱. 돌려주는 값: 방이 바뀌었는가 */
  tick(inp: TickInput): boolean {
    const s = this.runner.state, before = this.room.room;
    this.runner.tick(inp); this.recorder.add(inp);
    const changed = s.room !== before;
    const next = snapshot(s);
    // 되살아난 틱에는 앞 모습이 없다: 쓰러진 자리에서 시작 자리까지 미끄러지듯 그리지 않는다
    if (changed) { this.room = roomMsg(s); this.prev = null; } else this.prev = this.snap.dead && !next.dead ? null : this.snap;
    this.snap = next;
    return changed;
  }
  /** 쓰러져 있는 동안 저장해도 된다: 쓰러진 것(벌점)은 이미 기록에 들어 있어, 이어서 하면 똑같이 되살아난다 */
  save(): SavedRun {
    return { seed: this.seed, token: this.token, startedAt: this.startedAt, log: this.recorder.log(), room: this.room.name, record: this.snap.record,
      splits: [...this.splits] };
  }
}

/** 저장한 판이 이어서 할 수 있는 것인가 (모양 · 규칙 번호). 아니면 null. 기한이 지났으면 토큰을 빼고 돌려준다 */
export function readSaved(text: string | null, now: number): SavedRun | null {
  if (!text) return null;
  try {
    const j = JSON.parse(text) as SavedRun;
    if (!Number.isInteger(j.seed) || checkLog(j.log) !== null) return null;
    if (j.token !== null && typeof j.token !== 'string') return null;
    const startedAt = Number(j.startedAt) || 0, late = j.token !== null && now - startedAt > RESUME_LIMIT_MS;
    return { ...j, startedAt, token: late ? null : j.token, late, room: String(j.room).slice(0, 40), record: Number(j.record) || 0 };
  } catch { return null; }
}
/** 저장한 입력을 다시 넣어 하던 자리로 돌아간다 */
export function resume(v: SavedRun): Session { const s = new Session(v.seed, v.token, v.startedAt); for (const i of inputsOf(v.log)) { if (s.won) break; s.tick(i); } return s; }
