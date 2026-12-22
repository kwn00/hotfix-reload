// 타이틀: 뒤에는 옥상의 3D 장면이 살아 있고, 왼쪽에 로고와 승인 요청 한 건. 시작 단추가 곧 이야기의 시작이다 (읽지 않고 누르는 승인).
import { APP_VERSION } from '../../shared/releases.ts';
import { fmtRecord } from '../format.ts';
import { button, item } from './dialog.ts';
import { arrows, beep, el, show, text } from './dom.ts';
import { Logo } from './logo.ts';
import type { ServerState } from './net.ts';
import { dither, ICON, sprite } from './sprites.ts';
import { best, get, getJson, K } from './store.ts';

export interface TitleActs { start(): void; resume(): void; practice(): void; codex(): void; settings(): void; news(): void; story(): void; replay(): void; retry(): void }
export interface LastReport { record: number; deaths: number; coffee: string }
const SERVER: Record<ServerState, string> = { ready: '서버 준비됨', waking: '서버를 깨우는 중 (보통 1분 안)', offline: '서버에 닿지 않아요 · 기록 없이 할 수 있어요' };

export class Title {
  readonly root = el('div.title'); readonly start = el('button.start', el('span.stl', '승인하고 퇴근하기'));
  private logo = new Logo(3); private t = 0; private racked = false;
  private tag = el('p.tagline'); private reqName = el('b', '마지막으로 하나만'); private more = el('div.more2.hidden', el('p', '월요일 7시에 문제가 나면…'), el('p.dim', '(3줄 더 있음)'));
  private moreBtn: HTMLButtonElement;
  private resume = item('이어서 복구', () => this.on.resume(), { note: '', cls: 'resume' }); private news = item('새 소식', () => this.on.news(), { note: '' });
  private story = item('이야기', () => this.on.story(), { note: '' }); private replay = item('첫 장면 다시 보기', () => this.on.replay());
  private bestEl = el('b.best'); private bestBox = el('div.bestbox', sprite(ICON.clock, 2), el('div', el('span.lab', '가장 빠른 복구'), this.bestEl)); private last = el('p.lastrep');
  private server = el('p.server', el('i.lamp'), el('span')); private status = el('p.tstatus'); private retry = button('다시 올리기', () => this.on.retry(), 'small');
  private pend = el('div.pend.hidden', el('span', '확인받지 못한 완주 기록이 있어요'), this.retry);

  constructor(private on: TitleActs) {
    this.start.type = 'button'; this.start.id = 'start'; this.start.addEventListener('click', () => { beep.play('ok'); on.start(); });
    this.start.append(el('small', '누르면 게임이 시작돼요'));
    this.moreBtn = button(
      '내용 더 보기', () => { const open = this.more.classList.contains('hidden'); show(this.more, open); text(this.moreBtn, open ? '나중에 읽기' : '내용 더 보기'); }, 'small'
    );
    const pair = (...b: HTMLElement[]) => { const r = el('div.mrow', ...b); r.dataset.row = '1'; return r; };
    const col = el('div.tcol', this.logo.root, this.tag,
      el('div.req', el('div.rq1', sprite(ICON.note), el('span', '승인 요청 1건'), el('i.badge', '1')), el('div.rq2', this.reqName, this.moreBtn), this.more, this.start),
      el('nav.menu', this.resume, pair(item('장전 연습', on.practice), item('사건 기록', on.codex)), pair(item('설정', on.settings), this.news), pair(this.story, this.replay)),
      this.pend, this.status);
    this.status.setAttribute('role', 'status');
    const side = el('div.tside', this.bestBox, this.last, this.server, el('p.ver', `v${APP_VERSION}`));
    this.root.append(col, side, el('div.tfoot', el('p', '배포 = 새 버전 내보내기 · 롤백 = 내보내기 전으로 되돌리기 · 온콜 = 고장 나면 달려가는 당번'), el('p', '남은 탄은 화면에 안 나와요. 직접 세세요. 두 방 맞으면 그 방 처음부터.')));
    this.root.addEventListener('keydown', e => { if (arrows(col, e, () => beep.play('move'))) e.stopPropagation(); });
  }

  private shade: HTMLCanvasElement | null = null;
  /** 왼쪽을 점무늬로 어둡게: 글자가 어떤 배경에서도 읽히게. 점이 네모나도록 창 크기에 맞춰 다시 그린다 (edge = 글이 끝나는 자리) */
  resize(w: number, h: number, dot: number, side: number) {
    const d = dot * 2, cols = Math.ceil(w / d), edge = (side + dot * 236) / w, c = dither(cols, Math.ceil(h / d), '#0b0b12', u => 1 - (u - edge * 0.8) / 0.3);
    c.classList.add('shade'); c.style.width = `${cols * d}px`; c.style.height = `${Math.ceil(h / d) * d}px`;
    this.shade?.remove(); this.shade = c; this.root.prepend(c);
  }

  open(o: { saved: { room: string; record: number } | null; pending: boolean; news: boolean; story: boolean; replay: boolean }) {
    const b = best(), done = b > 0 || !!get(K.cleared), last = getJson<LastReport | null>(K.last, null, x => typeof (x as LastReport | null)?.record === 'number');
    text(this.tag, done ? '금요일 밤 11시 46분. 이번에는 끝까지 읽었다.' : '금요일 밤 11시 46분. 승인 하나만 누르면 퇴근이다.');
    text(this.reqName, done ? '마지막으로 하나만 · 한기석' : '마지막으로 하나만'); text(this.start.querySelector('span')!, done ? '읽고 승인하기' : '승인하고 퇴근하기');
    show(this.bestBox, b > 0); text(this.bestEl, b ? fmtRecord(b) : ''); const old = Number(get(K.oldScore) || 0);
    text(this.last, last ? `지난 보고서: 복구 ${fmtRecord(last.record)} · 되살리기 ${last.deaths}번 · 두고 온 커피는 ${last.coffee}` : !b && old ? `예전 최고 점수 ${old}` : '');
    show(this.last, !!this.last.textContent);
    show(this.resume, !!o.saved); if (o.saved) text(this.resume.querySelector<HTMLElement>('.mn')!, `${o.saved.room} · ${fmtRecord(o.saved.record)}`);
    const n = this.news.querySelector<HTMLElement>('.mn')!; text(n, o.news ? 'NEW' : ''); n.classList.toggle('new', o.news); this.setStory(o.story);
    show(this.replay, o.replay); show(this.pend, o.pending); this.say(''); this.busy(false);
    show(this.root, true); (o.saved ? this.resume : this.start).focus({ preventScroll: true }); this.t = 0; this.racked = false;
  }
  close() { show(this.root, false); }
  get isOpen() { return !this.root.classList.contains('hidden'); }
  setStory(on: boolean) {
    text(this.story.querySelector<HTMLElement>('.ml')!, on ? '이야기 끄기' : '이야기 켜기'); text(this.story.querySelector<HTMLElement>('.mn')!, on ? '' : '채팅 · 쪽지 · 장면 없이');
  }
  setServer(s: ServerState) { this.server.className = `server ${s}`; text(this.server.querySelector('span')!, SERVER[s]); }
  setPending(on: boolean) { show(this.pend, on); this.retry.disabled = false; }
  say(t: string) { text(this.status, t); show(this.status, !!t); }
  busy(on: boolean) { this.start.disabled = on; this.resume.disabled = on; }
  frame(dt: number, still: boolean) {
    this.t += dt;
    if (!this.racked && this.t > 0.7) { this.racked = true; if (!still) this.logo.rack(); } if (this.t > 14) { this.t = 0; this.racked = false; } this.logo.frame(dt);
  }
}
