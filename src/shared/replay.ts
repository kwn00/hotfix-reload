// 입력 기록: 화면이 틱마다의 입력을 적고, 판이 끝나면 서버로 보낸다. 서버는 같은 시드로 처음부터 다시 돌려 점수를 계산한다.
// 크기를 줄이려고 "바뀐 틱"만 적는다: [이전 기록 이후 지난 틱 수, 좌우, 각도, 키 묶음, 장전 동작 번호]
import { ACTION_LIST, score, recordTime, type Action } from './game.ts';
import { Runner, canonInput, NO_INPUT, type TickInput } from './runner.ts';

/**
 * 규칙 번호. 같은 시드 + 같은 입력의 결과가 달라지는 변경(방 타일 · 적 · 보스 · 총 · 물리 · 기록 셈)이면 올린다. 올리면 순위표도 새로 시작한다.
 * 하던 판 · 올리지 못한 기록은 앱 버전이 아니라 이 번호로 받아들인다. 잊지 않게 rules.test.ts 가 지문으로 지킨다
 * (2: 0.5 — 스위치 · 잠긴 문 · 경보기 · 방 15개, 3: 맞은 적이 쫓아온다)
 */
export const REPLAY_VERSION = 3;
/** 한 판의 최대 길이 (2시간). 이보다 긴 기록은 받지 않는다 */
export const MAX_TICKS = 30 * 60 * 120;
export const MAX_ENTRIES = MAX_TICKS;

export type Entry = [dt: number, mx: number, aim: number, bits: number, act: number];
export interface ReplayLog { v: number; ticks: number; e: Entry[] }

const BITS = ['jump', 'crouch', 'fire', 'melee', 'slowmo', 'check', 'interact'] as const;
const ONE_SHOT = ['jump', 'fire', 'melee', 'interact'] as const;

function pack(i: TickInput): Entry {
  let bits = 0;
  BITS.forEach((k, n) => { if (i[k]) bits |= 1 << n; });
  return [0, i.mx, i.aim, bits, i.act ? ACTION_LIST.indexOf(i.act) + 1 : 0];
}
function unpack(e: Entry): TickInput {
  const i: TickInput = { ...NO_INPUT, mx: e[1], aim: e[2], act: e[4] ? ACTION_LIST[e[4] - 1] as Action : null };
  BITS.forEach((k, n) => { (i as unknown as Record<string, boolean>)[k] = (e[3] & (1 << n)) !== 0; });
  return i;
}
/** 다음 틱으로 이어질 때: 일회성 동작은 지운다 */
function carry(i: TickInput): TickInput {
  const c = { ...i, act: null };
  for (const k of ONE_SHOT) c[k] = false;
  return c;
}
const same = (a: TickInput, b: TickInput) =>
  a.mx === b.mx && a.aim === b.aim && a.act === b.act && BITS.every(k => a[k] === b[k]);

/** 화면 쪽: 틱마다 입력을 적는다 */
export class Recorder {
  private entries: Entry[] = [];
  private cur: TickInput = { ...NO_INPUT };
  private sinceLast = 0;
  private ticks = 0;

  add(raw: TickInput) {
    const i = canonInput(raw);
    this.ticks++;
    this.sinceLast++;
    if (this.entries.length === 0 || !same(i, this.cur)) {
      const e = pack(i); e[0] = this.sinceLast; this.entries.push(e); this.sinceLast = 0;
    }
    this.cur = carry(i);
  }

  log(): ReplayLog { return { v: REPLAY_VERSION, ticks: this.ticks, e: this.entries.map(e => [...e] as Entry) }; }
}

/** 기록의 모양을 검사한다 (서버가 받을 때). 틀리면 이유를 돌려준다 */
export function checkLog(x: unknown): string | null {
  if (typeof x !== 'object' || x === null) return '기록이 없어요';
  const l = x as Partial<ReplayLog>;
  if (l.v !== REPLAY_VERSION) return '게임이 업데이트됐어요. 새로고침한 뒤 다시 해 주세요';
  if (!Number.isInteger(l.ticks) || l.ticks! < 1 || l.ticks! > MAX_TICKS) return '판 길이가 이상해요';
  if (!Array.isArray(l.e) || l.e.length < 1 || l.e.length > MAX_ENTRIES) return '기록이 이상해요';
  let sum = 0;
  for (const e of l.e) {
    if (!Array.isArray(e) || e.length !== 5) return '기록 항목이 이상해요';
    const [dt, mx, aim, bits, act] = e;
    if (!Number.isInteger(dt) || dt < 0 || dt > MAX_TICKS) return '기록 항목이 이상해요';
    if (mx !== -1 && mx !== 0 && mx !== 1) return '기록 항목이 이상해요';
    if (typeof aim !== 'number' || !Number.isFinite(aim) || Math.abs(aim) > 7) return '기록 항목이 이상해요';
    if (!Number.isInteger(bits) || bits < 0 || bits >= 1 << BITS.length) return '기록 항목이 이상해요';
    if (!Number.isInteger(act) || act < 0 || act > ACTION_LIST.length) return '기록 항목이 이상해요';
    sum += dt;
  }
  // 첫 항목의 dt 는 1 (첫 틱), 그 뒤는 앞 항목 이후 지난 틱 수. 합이 전체 틱 수를 넘으면 안 된다
  if (sum > l.ticks!) return '기록 길이가 맞지 않아요';
  return null;
}

/** record: 기록 시간 (걸린 시간 + 재시도 × 10초, 밀리초. 순위 기준) · splits: 방을 나갈 때마다의 기록 시간 */
export interface RunResult { won: boolean; room: number; kills: number; deaths: number; time: number; score: number; ticks: number; record: number; splits: number[] }

/**
 * 서버 쪽: 시드와 기록으로 처음부터 다시 돌린다 (checkLog 를 통과한 기록만).
 * 나눠서 돌릴 수 있게 커서로 만든다 (긴 판을 검증하는 동안 서버가 다른 요청을 받을 수 있게).
 */
export class ReplayCursor {
  private r: Runner;
  private rec = new Recorder();
  private k = 0;
  private cur: TickInput = { ...NO_INPUT };
  private wait: number;
  private t = 0;
  constructor(seed: number, private log: ReplayLog) {
    this.r = new Runner(seed);
    this.wait = log.e[0][0] - 1;
  }
  /** n 틱까지 돌린다. 끝났으면 true */
  run(n: number): boolean {
    const log = this.log;
    for (let i = 0; i < n; i++) {
      if (this.t >= log.ticks || this.r.state.won) return true;
      let inp: TickInput;
      if (this.k < log.e.length && this.wait <= 0) {
        inp = unpack(log.e[this.k]); this.k++;
        this.wait = this.k < log.e.length ? log.e[this.k][0] - 1 : Infinity;
      } else { inp = this.cur; this.wait--; }
      this.r.tick(inp); this.rec.add(inp);
      this.cur = carry(inp);
      this.t++;
    }
    return this.t >= log.ticks || this.r.state.won;
  }
  result(): RunResult {
    const s = this.r.state;
    return { won: s.won, room: s.room, kills: s.kills, deaths: s.deaths, time: Math.floor(s.time), score: score(s), ticks: this.r.ticks, record: recordTime(s), splits: [...this.r.splits] };
  }
  /** 실제로 돌린 입력만 새로 적은 기록. 이것을 저장한다: 이긴 뒤에 붙은 입력 · 시간 0 짜리 채우기 · 모르는 이름이 남지 않는다 */
  clean(): ReplayLog { return this.rec.log(); }
}

/** 기록을 틱마다의 입력으로 되풀어 준다 (화면이 하던 판을 이어서 할 때). 모두 log.ticks 개다 */
export function* inputsOf(log: ReplayLog): Generator<TickInput> {
  let k = 0, cur: TickInput = { ...NO_INPUT }, wait = log.e[0][0] - 1;
  for (let t = 0; t < log.ticks; t++) {
    if (k < log.e.length && wait <= 0) { cur = unpack(log.e[k]); k++; wait = k < log.e.length ? log.e[k][0] - 1 : Infinity; } else wait--;
    yield cur; cur = carry(cur);
  }
}

export function replay(seed: number, log: ReplayLog): RunResult {
  const c = new ReplayCursor(seed, log);
  while (!c.run(10_000)) { /* 끝까지 */ }
  return c.result();
}
