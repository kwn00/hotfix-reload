// 타이틀: 뒤에는 옥상의 3D 장면이 살아 있고, 왼쪽에 로고와 승인 요청 한 건. 시작 단추가 곧 이야기의 시작이다 (읽지 않고 누르는 승인).
import { APP_VERSION } from '../../shared/releases.ts';
import { fmtRecord } from '../format.ts';
import { COUNT } from '../story/data-text.ts';
import { button, item } from './dialog.ts';
import { arrows, beep, el, show, text } from './dom.ts';
import { Logo } from './logo.ts';
import type { ServerState } from './net.ts';
import { dither, ICON, sprite } from './sprites.ts';
import { best, get, K, readLast } from './store.ts';
import type { Counting } from './trail.ts';

export interface TitleActs {
  start(): void; resume(): void; practice(): void; board(): void; codex(): void; settings(): void; news(): void; story(): void; replay(): void; retry(): void; last(): void; count(): void
}
/** pending: 서버에 저장되지 않은 완주 기록 (sending = 지금 올리는 중). token 이 없는 판은 이어서 해도 기록이 남지 않는다 */
export interface TitleState { saved: { room: string; record: number; token: string | null } | null; pending: 'no' | 'waiting' | 'sending'; news: boolean; replay: boolean }
/** 창이 낮을 때 줄이는 차례: [영문 로고 · 한글 로고]의 배율 (픽셀이 뭉개지지 않게 정수로만. 0 = 숨김) */
const LOGO = [[3, 2], [2, 1], [2, 0], [1, 1], [1, 0]] as const;
const SERVER: Record<ServerState, string> = { ready: '서버 준비됨', waking: '서버를 깨우는 중 (보통 1분 안)', offline: '서버에 닿지 않아요 · 기록 없이 할 수 있어요' };

export class Title {
  readonly root = el('div.title'); readonly start = el('button.start', el('span.stl', '승인하고 퇴근하기'));
  private logo = new Logo(3); private t = 0; private racked = false;
  private tag = el('p.tagline'); private reqName = el('b', '마지막으로 하나만'); private more = el('div.more2.hidden', el('p', '월요일 7시에 문제가 나면…'), el('p.dim', '(3줄 더 있음)'));
  private moreBtn: HTMLButtonElement;
  private board = item('복구 순위', () => this.on.board());
  private resume = item('이어서 복구', () => this.on.resume(), { note: '', cls: 'resume' }); private news = item('새 소식', () => this.on.news(), { note: '' });
  private story = item('이야기', () => this.on.story(), { note: '' }); private replay = item('첫 장면 다시 보기', () => this.on.replay());
  private bestEl = el('b.best'); private bestBox = el('div.bestbox', sprite(ICON.clock, 2), el('div', el('span.lab', '내 가장 빠른 복구'), this.bestEl)); private last = el('p.lastrep');
  private lastBtn = button('지난 보고서 보기', () => this.on.last(), 'small');
  private server = el('p.server', el('i.lamp'), el('span')); private status = el('p.tstatus'); private retry = button('다시 올리기', () => this.on.retry(), 'small');
  private countText = el('span'); private count = el('div.cnt', this.countText, button(COUNT.line.open, () => this.on.count(), 'small'));
  private pendText = el('span'); private pend = el('div.pend.hidden', this.pendText, this.retry); private col = el('div.tcol');
  /** 이번에 연 타이틀에서 노란 줄이 떴는가 · 남은 기록이 없는가 · 그 자리에 적은 답 */
  private slot = false; private none = true; private told = '';

  constructor(private on: TitleActs) {
    this.start.type = 'button'; this.start.id = 'start'; this.start.addEventListener('click', () => { beep.play('ok'); on.start(); });
    this.start.append(el('small', '누르면 게임이 시작돼요'));
    this.moreBtn = button(
      '내용 더 보기', () => { const open = this.more.classList.contains('hidden'); show(this.more, open); text(this.moreBtn, open ? '나중에 읽기' : '내용 더 보기'); this.fit(); }, 'small'
    );
    const pair = (...b: HTMLElement[]) => { const r = el('div.mrow', ...b); r.dataset.row = '1'; return r; };
    this.col.append(this.logo.root, this.tag,
      el('div.req', el('div.rq1', sprite(ICON.note), el('span', '승인 요청 1건'), el('i.badge', '1')), el('div.rq2', this.reqName, this.moreBtn), this.more, this.start), this.pend,
      el('nav.menu', this.resume, pair(item('장전 연습', on.practice), this.board), pair(item('사건 기록', on.codex), this.news), pair(item('설정', on.settings), this.story), pair(this.replay)), this.status);
    this.status.setAttribute('role', 'status'); this.pendText.setAttribute('role', 'status'); this.pend.tabIndex = -1;
    const side = el('div.tside', this.bestBox, this.last, this.lastBtn, this.server, this.count, el('p.ver', `v${APP_VERSION}`));
    this.root.append(el('div.tmain', this.col, side), el('div.tfoot', el('p', '배포 = 새 버전 내보내기 · 롤백 = 내보내기 전으로 되돌리기 · 온콜 = 고장 나면 달려가는 당번'),
      el('p', '남은 탄은 화면에 안 나와요. 직접 세세요. 두 방 맞으면 그 방 처음부터.')));
    this.root.addEventListener('keydown', e => { if (arrows(this.root, e, () => beep.play('move'))) e.stopPropagation(); });
    void document.fonts?.ready.then(() => this.fit()); // 글꼴이 늦게 오면 높이가 달라진다
  }

  private shade: HTMLCanvasElement | null = null;
  /** 왼쪽을 점무늬로 어둡게: 글자가 어떤 배경에서도 읽히게. 점이 네모나도록 창 크기에 맞춰 다시 그린다 (edge = 글이 끝나는 자리) */
  resize(w: number, h: number, dot: number, side: number) {
    const d = dot * 2, cols = Math.ceil(w / d), edge = (side + dot * 236) / w, c = dither(cols, Math.ceil(h / d), '#0b0b12', u => 1 - (u - edge * 0.8) / 0.3);
    c.classList.add('shade'); c.style.width = `${cols * d}px`; c.style.height = `${Math.ceil(h / d) * d}px`;
    this.shade?.remove(); this.shade = c; this.root.prepend(c); this.fit();
  }
  /** 왼쪽 칸이 넘치지 않을 때까지 로고를 줄인다. 글 · 단추가 늘거나 줄 때마다 부른다 (그래도 넘치면 칸이 스크롤된다) */
  private fit() {
    if (!this.isOpen) return;
    const px = (n: number) => `calc(var(--p) * ${n})`, cvs = Array.from(this.logo.root.querySelectorAll('canvas'));
    for (const size of LOGO) {
      cvs.forEach((c, i) => { const k = size[i]; show(c, k > 0); c.style.width = px(c.width * k); c.style.height = px(c.height * k); });
      this.logo.root.style.marginLeft = px(Math.round(size[0] * -14 / 3)); cvs[1].style.marginLeft = px(size[0] * 14 - 1); // 한글은 RELOAD 의 왼쪽 끝에 맞춘다
      if (this.col.scrollHeight <= this.col.clientHeight) return;
    }
  }

  open(o: TitleState) {
    show(this.root, true); this.slot = false; this.told = ''; this.say(''); this.busy(false); this.refresh(o);
    (o.saved ? this.resume : this.start).focus({ preventScroll: true }); this.t = 0; this.racked = false;
  }
  /** 보이는 값만 바꾼다: 초점 · 진행 글 · 잠긴 단추는 그대로 (기록이 뒤늦게 확인됐을 때) */
  refresh(o: TitleState) {
    const b = best(), done = b > 0 || !!get(K.cleared), last = readLast(get(K.last));
    text(this.tag, done ? '금요일 밤 11시 46분. 이번에는 끝까지 읽었다.' : '금요일 밤 11시 46분. 승인 하나만 누르면 퇴근이다.');
    text(this.reqName, done ? '마지막으로 하나만 · 한기석' : '마지막으로 하나만'); text(this.start.querySelector('span')!, done ? '읽고 승인하기' : '승인하고 퇴근하기');
    show(this.moreBtn, !done); if (done) show(this.more, false); // 다 깬 사람은 결말에서 끝까지 읽었다
    show(this.bestBox, b > 0); text(this.bestEl, b ? fmtRecord(b) : ''); const old = Number(get(K.oldScore) || 0);
    text(this.last, last ? `지난 보고서: 복구 ${fmtRecord(last.record)} · 되살리기 ${last.deaths}번 · 두고 온 커피는 ${last.coffee}` : !b && old ? `예전 최고 점수 ${old}` : '');
    show(this.last, !!this.last.textContent); show(this.lastBtn, !!last?.full);
    show(this.resume, !!o.saved);
    if (o.saved) {
      text(this.resume.querySelector<HTMLElement>('.ml')!, o.saved.token ? '이어서 복구' : '기록 없이 이어서');
      text(this.resume.querySelector<HTMLElement>('.mn')!, `${o.saved.room} · ${fmtRecord(o.saved.record)}`);
    }
    const n = this.news.querySelector<HTMLElement>('.mn')!; text(n, o.news ? 'NEW' : ''); n.classList.toggle('new', o.news); show(this.replay, o.replay);
    this.none = o.pending === 'no'; if (!this.none) { this.slot = true; this.told = ''; }
    show(this.pend, !this.none || !!this.told); 
    const at = document.activeElement === this.retry; show(this.retry, o.pending === 'waiting');
    if (o.pending === 'waiting') { if (document.activeElement === this.pend) this.retry.focus({ preventScroll: true }); }
    else if (at) this.pend.focus({ preventScroll: true }); // 누른 단추가 사라져도 화살표가 듣게. 시작 단추로는 옮기지 않는다 (Enter 를 또 누르면 새 판이 열린다)
    text(this.pendText, this.none ? this.told : o.pending === 'sending' ? '기록을 확인받는 중이에요' : '서버에 올리지 못한 완주 기록이 있어요'); this.fit();
  }
  /** 올린 기록의 답. 남은 기록이 없으면 노란 줄이 있던 그 자리에 적는다: 줄이 사라지고 아래에 글이 생기면 메뉴가 손 밑에서 움직인다 */
  answer(t: string, see: boolean) {
    if (!t || !this.slot || !this.none) { if (t) this.say(t, see); return; }
    this.told = t; text(this.pendText, t); show(this.pend, true); this.fit();
  }
  close() { show(this.root, false); }
  /** 순위 창이 닫혔다: 초점은 언제나 그 단추로. 다시 보기에서 돌아와 열린 창은 '시작' 위에 떠 있어, 그대로 두면 다음 Enter 가 새 판을 연다 */
  toBoard() { if (this.isOpen) this.board.focus({ preventScroll: true }); }
  get isOpen() { return !this.root.classList.contains('hidden'); }
  setStory(on: boolean) {
    text(this.story.querySelector<HTMLElement>('.ml')!, on ? '이야기 끄기' : '이야기 켜기'); text(this.story.querySelector<HTMLElement>('.mn')!, on ? '' : '지금은 꺼져 있어요');
  }
  setServer(s: ServerState) { this.server.className = `server ${s}`; text(this.server.querySelector('span')!, SERVER[s]); }
  /** 이름 없이 세고 있는가. 셀 수 없는 브라우저(추적 거부 · 저장이 막힘)에는 보이지 않는다 */
  setCount(c: Counting) { show(this.count, c === 'on' || c === 'off'); text(this.countText, c === 'on' ? COUNT.line.on : COUNT.line.off); }
  /** see: 낮은 창에서 칸이 스크롤되면 글이 보이게 내린다 (저절로 온 말이면 하지 않는다: 메뉴가 손 밑에서 움직인다) */
  say(t: string, see = true) {
    const on = !!t; text(this.status, t); if (this.status.classList.contains('hidden') === on) { show(this.status, on); this.fit(); }
    if (on && see) this.status.scrollIntoView({ block: 'nearest' });
  }
  busy(on: boolean) { this.start.disabled = on; this.resume.disabled = on; }
  frame(dt: number, still: boolean) {
    this.t += dt;
    if (!this.racked && this.t > 0.7) { this.racked = true; if (!still) this.logo.rack(); } if (this.t > 14) { this.t = 0; this.racked = false; } this.logo.frame(dt);
  }
}
