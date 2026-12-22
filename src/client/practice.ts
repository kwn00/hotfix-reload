// 장전 연습: 기록도 서버도 없는 따로 만든 판(첫 방)에서 한 번에 키 하나씩 해 본다. DOM 을 쓰지 않는다 (node 로 시험한다).
// 지금 단계에 필요 없는 총 동작은 받지 않는다: 틀린 키를 눌러도 탄을 버리거나 되돌아가지 않는다. (진짜 판이 아니므로 상태를 직접 정해도 된다)
import { TICK, TILE, type Action } from '../shared/game.ts';
import { roomMsg, snapshot, type RoomMsg, type SnapMsg } from '../shared/protocol.ts';
import { Runner, type TickInput } from '../shared/runner.ts';

export interface Step {
  id: 'move' | 'jump' | 'shoot' | 'lock' | 'eject' | 'grab' | 'insert' | 'rack' | 'check' | 'again' | 'door';
  /** 크게 보여 줄 키 · 할 일 · 까닭 한 줄 */
  keys: string[]; text: string; sub: string;
  /** 이 단계에서 받아 주는 장전 동작 */
  acts?: readonly Action[]; fire?: boolean;
}
export const STEPS: readonly Step[] = [
  { id: 'move', keys: ['D'], text: '오른쪽으로 걸어가요', sub: 'A · D 로 움직이고, 마우스로 겨눠요' },
  { id: 'jump', keys: ['W'], text: '책상을 뛰어넘어요', sub: 'D 를 누른 채로 W 를 눌러요' },
  { id: 'shoot', keys: ['클릭'], text: '버그를 겨누고 쏴요', sub: '약실에 딱 한 발 남아 있어요', fire: true },
  { id: 'lock', keys: [], text: '슬라이드가 뒤로 멈췄어요', sub: '탄창이 비었다는 뜻이에요. 이제 손으로 장전해요', acts: ['eject'] },
  { id: 'eject', keys: ['R'], text: '빈 탄창을 빼요', sub: '빠진 탄창은 바닥에 떨어져요', acts: ['eject'] },
  { id: 'grab', keys: ['1'], text: '1번 칸의 탄창을 쥐어요', sub: '칸은 1 부터 4 까지 있어요', acts: ['grab1', 'grab2'] },
  { id: 'insert', keys: ['F'], text: '쥔 탄창을 꽂아요', sub: '아직은 안 나가요. 하나 더 남았어요', acts: ['insert'] },
  { id: 'rack', keys: ['Space'], text: '슬라이드를 당겨요', sub: '이제 첫 탄이 약실로 올라와요', acts: ['rack'] },
  { id: 'check', keys: ['Q'], text: '꾹 눌러서 남은 탄을 봐요', sub: '평소에는 보이지 않아요. 쏜 만큼 세어 두세요' },
  { id: 'again', keys: ['클릭'], text: '남은 버그를 마저 잡아요', sub: '붙어 있으면 V 로 제압할 수도 있어요', fire: true },
  { id: 'door', keys: ['E'], text: '문을 열어요', sub: '보스가 없는 방의 문은 언제나 열려 있어요' },
];
/** 이만큼(초) 멈춰 있으면 키를 깜빡인다 · 슬라이드 안내를 보여 주는 시간 */
export const IDLE = 8, LOOK = 2.4;

export class Practice {
  readonly runner = new Runner(7);
  room: RoomMsg; snap: SnapMsg; prev: SnapMsg | null = null;
  i = 0; idle = 0; done = false;
  /** 빼기부터 당기기까지 걸린 시간(초). 아직이면 0 */
  reload = 0;
  private t = 0; private since = 0; private ejectAt = 0; private readonly x0: number;

  constructor() {
    const s = this.runner.state;
    s.gun = { ...s.gun, chamber: true, mag: 0, slots: [8, 8, null, null] }; s.checkpoint = { ...s.gun, slots: [...s.gun.slots] };
    s.rng = () => 0.5; // 걸리지 않는다
    this.x0 = s.p.x; this.room = roomMsg(s); this.snap = snapshot(s);
  }
  get step(): Step { return STEPS[Math.min(this.i, STEPS.length - 1)]; }
  /** 화면에 보여 줄 키 · 글. 문까지 가는 동안은 가는 법을 보여 준다 */
  get view(): Pick<Step, 'keys' | 'text' | 'sub'> {
    return this.step.id === 'door' && this.snap.prompt?.kind !== 'door' ? { keys: ['D'], text: '오른쪽 끝 문까지 가요', sub: '낮은 책상은 W 로 뛰어넘어요' } : this.step;
  }
  get blink() { return !this.done && this.idle > IDLE; }
  /** 판과 같은 모양 (화면이 구별하지 않고 돌릴 수 있게). 방은 바뀌지 않는다 */
  readonly won = false;

  tick(raw: TickInput): boolean {
    if (this.done) return false;
    const s = this.runner.state, st = this.step;
    // 버그는 쏘지 않는다. 문은 마지막 단계에서만 열린다
    for (const e of s.enemies) { e.alert = 1e9; e.aimT = 0; e.cd = 1e9; }
    const act = raw.act && st.acts?.includes(raw.act) ? raw.act : null, near = this.snap.prompt?.kind === 'door' && st.id !== 'door';
    const want = !!(act || (st.fire && raw.fire));
    this.runner.tick({ ...raw, act, fire: raw.fire && !!st.fire, interact: raw.interact && !near });
    this.t += TICK; this.idle = want ? 0 : this.idle + TICK;
    const ev = [...s.events] as string[];
    if (ev.includes('door')) { this.done = true; this.events = ev; return false; }
    this.prev = this.snap; this.snap = snapshot(s); this.events = ev;
    if (ev.includes('eject')) this.ejectAt = this.t;
    if (ev.includes('rack')) this.reload = this.t - this.ejectAt;
    if (this.passed(st.id, ev)) this.next(ev);
    return false;
  }
  /** 이번 틱의 사건 (소리 · 총 그림용) */
  events: string[] = [];

  private passed(id: Step['id'], ev: string[]): boolean {
    const s = this.runner.state, p = s.p;
    switch (id) {
      case 'move': return p.x > this.x0 + 9 * TILE;
      case 'jump': return p.x > 16.4 * TILE;
      case 'shoot': return ev.includes('fire');
      case 'lock': return ev.includes('eject') || this.t - this.since > LOOK;
      case 'eject': return ev.includes('eject');
      case 'grab': return ev.includes('grab');
      case 'insert': return ev.includes('insert');
      case 'rack': return ev.includes('rack');
      case 'check': return !!this.snap.ammo;
      case 'again': return !s.enemies.length || (s.gun.open && !s.gun.chamber);
      case 'door': return false;
    }
  }
  private next(ev: string[]) {
    const was = this.step.id; this.i++; this.idle = 0; this.since = this.t;
    if (was === 'lock' && ev.includes('eject')) this.i++; // 안내를 다 읽기 전에 R 을 눌렀다
    if (this.step.id === 'again' && !this.runner.state.enemies.length) this.i++;
  }
}
