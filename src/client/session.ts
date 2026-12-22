// 한 판: 진행기 · 입력 기록 · 서버가 준 판 토큰, 그리고 끊긴 판 이어서 하기.
// 시뮬레이션이 결정적이라 입력 기록이 곧 저장 파일이다: 같은 입력을 처음부터 다시 넣으면 똑같은 자리로 돌아온다.
// DOM 을 쓰지 않는다 (node 로 시험한다).
import { roomMsg, snapshot, type RoomMsg, type SnapMsg } from '../shared/protocol.ts';
import { checkLog, inputsOf, Recorder, type ReplayLog } from '../shared/replay.ts';
import { Runner, type TickInput } from '../shared/runner.ts';

/** 저장한 판. version 이 다르면 규칙이 달라졌을 수 있어 이어서 할 수 없다 */
export interface SavedRun { version: string; seed: number; token: string | null; at: number; log: ReplayLog; room: string; record: number; splits: number[]; stats: RunStats }
/** 판이 끝난 뒤에만 보여 주는 셈 (판 중에 보이면 남은 탄을 알 수 있다) */
export interface RunStats { shots: number; hits: number; reloads: number; jams: number; takedowns: number }
const ZERO: RunStats = { shots: 0, hits: 0, reloads: 0, jams: 0, takedowns: 0 };
/** 판 토큰은 3시간 동안 유효하다 (server/runs.ts). 넉넉히 먼저 지난 것으로 본다 */
export const RESUME_LIMIT_MS = 2.5 * 60 * 60 * 1000;

export class Session {
  readonly runner: Runner; readonly recorder = new Recorder();
  room: RoomMsg; snap: SnapMsg; prev: SnapMsg | null = null;
  /** 방을 나갈 때마다의 기록 시간 (방 번호 순서) · 이번 판의 셈 */
  splits: number[] = []; stats: RunStats = { ...ZERO };
  private lastFoes = 0;
  constructor(readonly seed: number, readonly token: string | null) { this.runner = new Runner(seed); this.room = roomMsg(this.runner.state); this.snap = snapshot(this.runner.state); }

  get won() { return this.runner.state.won; }
  /** 한 틱. 돌려주는 값: 방이 바뀌었는가 */
  tick(inp: TickInput): boolean {
    const s = this.runner.state, before = this.room.room;
    this.runner.tick(inp); this.recorder.add(inp);
    for (const e of s.events) {
      if (e === 'fire' || e === 'jam') this.stats.shots++; else if (e === 'insert') this.stats.reloads++; else if (e === 'unjam') this.stats.jams++; else if (e === 'takedown') this.stats.takedowns++;
    }
    const changed = s.room !== before;
    const hp = changed ? 0 : s.enemies.reduce((a, e) => a + e.hp, 0) + (s.events.includes('kill') || s.events.includes('boss-down') ? 1 : 0);
    if (!changed && hp < this.lastFoes && !s.events.includes('takedown')) this.stats.hits++;
    this.lastFoes = s.enemies.reduce((a, e) => a + e.hp, 0);
    const next = snapshot(s);
    if (changed) { this.splits[before] = this.snap.record; this.room = roomMsg(s); this.prev = null; } else this.prev = this.snap;
    if (s.won) this.splits[s.room] = next.record;
    this.snap = next;
    return changed;
  }
  save(version: string, now: number): SavedRun { return { version, seed: this.seed, token: this.token, at: now, log: this.recorder.log(), room: this.room.name, record: this.snap.record, splits: [...this.splits], stats: { ...this.stats } }; }
}

/** 저장한 판이 이어서 할 수 있는 것인가 (모양 · 버전 · 시간). 아니면 null */
export function readSaved(text: string | null, version: string, now: number): SavedRun | null {
  if (!text) return null;
  try {
    const j = JSON.parse(text) as SavedRun;
    if (j.version !== version || !Number.isInteger(j.seed) || typeof j.at !== 'number' || now - j.at > RESUME_LIMIT_MS || checkLog(j.log) !== null) return null;
    if (j.token !== null && typeof j.token !== 'string') return null;
    return { ...j, room: String(j.room).slice(0, 40), record: Number(j.record) || 0 };
  } catch { return null; }
}
/** 저장한 입력을 다시 넣어 하던 자리로 돌아간다 */
export function resume(v: SavedRun): Session { const s = new Session(v.seed, v.token); for (const i of inputsOf(v.log)) { if (s.won) break; s.tick(i); } return s; }
