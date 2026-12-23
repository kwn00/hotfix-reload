// 장전 연습: 기록도 서버도 없는 따로 만든 판(첫 방)에서 한 번에 키 하나씩 해 본다. DOM 을 쓰지 않는다 (node 로 시험한다).
// 지금 단계에 필요 없는 총 동작은 받지 않는다: 틀린 키를 눌러도 탄을 버리거나 되돌아가지 않는다. (진짜 판이 아니므로 상태를 직접 정해도 된다)
// 피하기 단계에서만 버그가 정말로 겨누고 쏜다. 맞아도 체력은 깎이지 않는다.
import { clear, makeEnemy, PLAYER, solid, TICK, TILE, type Action, type Enemy } from '../shared/game.ts';
import { roomMsg, snapshot, type RoomMsg, type SnapMsg } from '../shared/protocol.ts';
import { Runner, type TickInput } from '../shared/runner.ts';
import { jumpTime, left } from './guide.ts';

export interface Step {
  id: 'move' | 'jump' | 'shoot' | 'lock' | 'eject' | 'grab' | 'insert' | 'rack' | 'check' | 'dodge' | 'again' | 'door';
  /** 크게 보여 줄 키 · 할 일 · 까닭 한 줄 */
  keys: string[]; text: string; sub: string;
  /** 이 단계에서 받아 주는 장전 동작 */
  acts?: readonly Action[]; fire?: boolean;
}
export const STEPS: readonly Step[] = [
  { id: 'move', keys: ['D'], text: '오른쪽으로 걸어가요', sub: 'A · D 로 움직이고, 마우스로 겨눠요' },
  { id: 'jump', keys: ['W'], text: '냉장고를 뛰어넘어요', sub: 'D 를 누른 채로 W 를 눌러요' },
  { id: 'shoot', keys: ['클릭'], text: '버그를 겨누고 쏴요', sub: '약실에 딱 한 발 남아 있어요', fire: true },
  { id: 'lock', keys: [], text: '슬라이드가 뒤로 멈췄어요', sub: '탄창이 비었다는 뜻이에요. 이제 손으로 장전해요', acts: ['eject'] },
  { id: 'eject', keys: ['R'], text: '빈 탄창을 빼요', sub: '빠진 탄창은 바닥에 떨어져요', acts: ['eject'] },
  { id: 'grab', keys: ['1'], text: '1번 칸의 탄창을 쥐어요', sub: '칸은 1 부터 4 까지 있어요', acts: ['grab1', 'grab2'] },
  { id: 'insert', keys: ['F'], text: '쥔 탄창을 꽂아요', sub: '아직은 안 나가요. 하나 더 남았어요', acts: ['insert'] },
  { id: 'rack', keys: ['Space'], text: '슬라이드를 당겨요', sub: '이제 첫 탄이 약실로 올라와요', acts: ['rack'] },
  { id: 'check', keys: ['Q'], text: '꾹 눌러서 남은 탄을 봐요', sub: '평소에는 보이지 않아요. 쏜 만큼 세어 두세요' },
  { id: 'dodge', keys: ['W'], text: '붉은 선이 하얗게 깜빡이면 뛰어요', sub: '버그가 겨눠요. 연습이라 맞아도 괜찮아요' },
  { id: 'again', keys: ['클릭'], text: '남은 버그를 마저 잡아요', sub: '붙어 있으면 V 로 제압할 수도 있어요', fire: true },
  { id: 'door', keys: ['E'], text: '문을 열어요', sub: '보스가 없는 방의 문은 언제나 열려 있어요' },
];
/** 이만큼(초) 멈춰 있으면 키를 깜빡인다 · 슬라이드 안내를 보여 주는 시간 */
export const IDLE = 8, LOOK = 2.4;
/** 이만큼 맞으면 피하지 못해도 넘어간다 */
export const TRIES = 4;

export class Practice {
  readonly runner = new Runner(7);
  room: RoomMsg; snap: SnapMsg; prev: SnapMsg | null = null;
  i = 0; idle = 0; done = false;
  /** 빼기부터 당기기까지 걸린 시간(초). 아직이면 0 */
  reload = 0;
  private t = 0; private since = 0; private ejectAt = 0; private readonly x0: number;
  /** 피하기: 맞은 횟수 · 날아오는 탄이 있는가 · 뛴 때와 쏜 때 · 나를 못 본 시간 · 맞은 까닭 */
  tries = 0; private shot = false; private jumpAt = -9; private shotAt = -9; private lost = 0; private why = '';

  constructor() {
    const s = this.runner.state;
    s.gun = { ...s.gun, chamber: true, mag: 0, slots: [8, 8, null, null] }; s.checkpoint = { ...s.gun, slots: [...s.gun.slots] };
    s.rng = () => 0.5; // 걸리지 않는다
    this.x0 = s.p.x; this.room = roomMsg(s); this.snap = snapshot(s);
  }
  get step(): Step { return STEPS[Math.min(this.i, STEPS.length - 1)]; }
  /**
   * 화면에 보여 줄 키 · 글. 문까지 가는 동안은 가는 법과, 앞이 트였으면 탄창 줍는 법을 작은 글로 보여 준다.
   * 줍기를 단계로 늘리지 않는다: 연습에서 사람을 잃는지 아직 모른다 (docs/design/trail-0.9.md). 이 단계에서는 E 가 열려 있어 정말로 주워진다
   */
  get view(): Pick<Step, 'keys' | 'text' | 'sub'> {
    if (this.step.id === 'door' && this.snap.prompt?.kind !== 'door') {
      const { map, p } = this.runner.state, wall = [16, 40, 64].some(d => solid(map, p.x + d, p.y - 16));
      return { keys: ['D'], text: '오른쪽 끝 문까지 가요', sub: wall ? '앞을 막는 물건은 W 로 뛰어넘어요' : '바닥의 노란 탄창도 E 로 주워요' };
    }
    return this.step.id === 'dodge' && this.why ? { ...this.step, sub: this.why } : this.step;
  }
  /** 바로 지금 뛰면 된다 (키를 밝힌다) */
  get now(): boolean {
    if (this.done || this.step.id !== 'dodge') return false;
    const s = this.snap, [from, late] = jumpTime(this.room, s.p, s.slowmo); return s.p.ground && s.enemies.some(e => e.aim !== null && left(e) <= from && left(e) > late);
  }
  get blink() { return !this.done && this.idle > IDLE; }
  /** 판과 같은 모양 (화면이 구별하지 않고 돌릴 수 있게). 방은 바뀌지 않는다 */
  readonly won = false;

  tick(raw: TickInput): boolean {
    if (this.done) return false;
    const s = this.runner.state, st = this.step;
    // 피하기 단계가 아니면 버그는 쏘지 않는다. E 는 마지막 단계의 문에서만 받는다
    if (st.id === 'dodge') this.shooter(); else for (const e of s.enemies) { e.alert = 1e9; e.aimT = 0; e.cd = 1e9; }
    const act = raw.act && st.acts?.includes(raw.act) ? raw.act : null, want = !!(act || (st.fire && raw.fire));
    if (raw.jump && s.p.onGround) this.jumpAt = this.t;
    this.runner.tick({ ...raw, act, fire: raw.fire && !!st.fire, melee: raw.melee && st.id !== 'dodge', interact: raw.interact && st.id === 'door' });
    this.t += TICK; this.idle = want ? 0 : this.idle + TICK;
    const ev = [...s.events] as string[];
    if (ev.includes('door')) { this.done = true; this.events = ev; return false; }
    s.p.hp = PLAYER.hp; this.prev = this.snap; this.snap = snapshot(s); this.events = ev;
    if (this.snap.prompt?.kind === 'mag') this.snap.prompt = null; // 큰 안내와 다른 키를 권하지 않는다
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
      case 'dodge': return this.dodged(ev);
      case 'again': return !s.enemies.length || (s.gun.open && !s.gun.chamber);
      case 'door': return false;
    }
  }
  /** 겨눌 버그: 살아 있는 것이 나를 볼 수 있으면 그대로, 없거나 가려져 있으면 보이는 자리에 새로 세운다 */
  private shooter() {
    const s = this.runner.state, p = s.p; let e: Enemy | undefined = s.enemies[0]; this.lost = e?.sees ? 0 : this.lost + TICK;
    if (!e || this.lost > 1.5) {
      const y = 11 * TILE, free = (x: number) => ![4, 40].some(up => [-12, 12].some(o => solid(s.map, x + o, y - up)));
      const spot = [200, 170, 230, 140, 260, 300].flatMap(d => [p.x + d, p.x - d])
        .find(x => x > 48 && x < s.map.w * TILE - 48 && free(x) && clear(s.map, x, y - 43, p.x, p.y - 40));
      if (spot === undefined) return; e = makeEnemy(s, 'bug', spot, y, { cd: 2, alert: 0.3, dir: spot > p.x ? -1 : 1 }); s.enemies = [e]; this.lost = 0;
    }
    if (e.alert > 9) { e.alert = 0.3; e.cd = 2; } // 글을 읽을 틈
    // 너무 가까우면 뛰어도 맞는다: 겨누기 전에 물러선다
    const away = e.x > p.x ? 1 : -1, x = e.x + away * 14;
    if (e.aimT <= 0 && e.burst <= 0 && Math.abs(e.x - p.x) < 150 && ![4, 40].some(up => solid(s.map, x, e!.y - up))) e.x += away * 3;
  }
  /** 탄을 한 번 흘려보냈는가. 맞았으면 까닭을 알려 준다 */
  private dodged(ev: string[]): boolean {
    const s = this.runner.state; if (ev.includes('enemy-fire')) { this.shot = true; this.shotAt = this.t; }
    if (ev.includes('hit')) {
      const ago = this.shotAt - this.jumpAt; this.shot = false; this.idle = 0; this.tries++;
      this.why = ago > 1.2 ? '가만히 있으면 맞아요. 다시 겨눌 거예요' : ago > 0.4 ? '조금 일찍 뛰었어요. 다시 해 봐요' : '조금 늦었어요. 깜빡이면 바로 뛰어요';
    }
    return this.tries >= TRIES || (this.shot && !s.bullets.some(b => b.enemy));
  }
  private next(ev: string[]) {
    const was = this.step.id; this.i++; this.idle = 0; this.since = this.t;
    if (was === 'lock' && ev.includes('eject')) this.i++; // 안내를 다 읽기 전에 R 을 눌렀다
    // 줍기를 말하는 단계다. 발밑의 것은 방금 내가 뺀 빈 탄창이라 치우고(진짜 판에서도 그것은 권하지 않는다), 앞길에 주울 것이 없으면(탄을 다 빗맞힌 사람) 하나 놓는다
    if (this.step.id === 'door') {
      const s = this.runner.state; s.mags = s.mags.filter(m => m.rounds > 0);
      if (!s.mags.some(m => m.x > s.p.x + 30 && m.x < 29 * TILE)) s.mags.push({ id: s.nextId++, x: Math.max(s.p.x, Math.min(s.p.x + 4 * TILE, 28.5 * TILE)), y: 11 * TILE, rounds: 5 });
    }
  }
}
