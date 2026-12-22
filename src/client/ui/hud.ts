// 게임 중 화면 틀: 왼쪽 위 몸 · 집중, 오른쪽 위 시계 둘(벽시계 · 스톱워치)과 들킴, 위 가운데 보스, 띠 바로 위 한 줄 안내, 쓰러짐.
// snapshot 만 보고 그린다. 규칙을 두지 않는다.
import type { RoomMsg, SnapMsg } from '../../shared/protocol.ts';
import { ENEMY, PLAYER } from '../../shared/game.ts';
import { fmtRecord } from '../format.ts';
import type { Hint } from '../guide.ts';
import { STEPS, type Practice } from '../practice.ts';
import type { WallClock as Clock } from '../story/index.ts';
import { cap, cls, el, show, text } from './dom.ts';
import { ICON, sprite } from './sprites.ts';

const DETECT = { calm: '숨음', alert: '의심', alarmed: '들킴' } as const;
export interface HudInfo { recorded: boolean; down: [string, string]; cause: string | null; bossHidden: boolean; clock: Clock | null; restart: number | null }

/** 벽시계: '금 23:47' 을 요일 · 시 · 쌍점 · 분으로 나눠 그린다 (쌍점만 깜빡이고, 멈추면 켜진 채로 남는다) */
export class WallFace {
  readonly root = el('div.lcd.wall'); private day = el('span'); private h = el('span'); private c = el('i', ':'); private m = el('span');
  constructor() { this.root.append(this.day, this.h, this.c, this.m); }
  set(k: Clock, now: number) {
    const g = /^(\S+)\s+(\d+):(\S+)$/.exec(k.text); text(this.day, g?.[1] ?? k.text); text(this.h, g?.[2] ?? ''); text(this.m, g?.[3] ?? '');
    show(this.c, !!g); cls(this.c, 'off', k.blink && !k.spin && Math.floor(now / 500) % 2 === 1); cls(this.root, 'stopped', !k.blink && !k.spin);
    cls(this.root, 'struck', k.strike); cls(this.root, 'spin', k.spin);
  }
}

export class Hud {
  readonly root = el('div.hudbox');
  private cells = Array.from({ length: PLAYER.hp }, () => el('i.cell')); private danger = el('b.danger', '위험');
  private focus = el('i.fill'); private focusBox = el('div.focus', this.focus);
  private vital = el('div.vital', el('div.vrow', el('span.lab', '몸'), el('div.cells', ...this.cells), this.danger), el('div.vrow', el('span.lab', '집중'), this.focusBox));
  private eye = { calm: sprite(ICON.calm), alert: sprite(ICON.alert), alarmed: sprite(ICON.alarmed) };
  private detText = el('span'); private detect = el('div.detect.calm', this.eye.calm, this.eye.alert, this.eye.alarmed, this.detText); private sev = el('span.sev');
  private place = el('span.place');
  private wall = new WallFace(); private wallBox = el('div.clock', el('span.lab', '벽시계'), this.wall.root); private time = el('div.lcd');
  private watch = el('div.clock', el('span.lab', '스톱워치'), this.time);
  private reFill = el('i.fill'); private rePct = el('b'); private re = el('div.restart.hidden', el('span', '모놀리스 다시 켜는 중'), el('div.focus', this.reFill), this.rePct);
  private bossName = el('span.bname'); private bossState = el('span.bstate'); private bossFill = el('i.fill'); private bossLag = el('i.lag');
  private bossNotch = el('i.notch'); private bossLeft = el('i.fill');
  private boss = el(
    'div.bossbar.hidden', el('div.bhead', this.bossName, this.bossState), el('div.bar', this.bossLag, this.bossFill, this.bossNotch), el('div.vent', this.bossLeft)
  );
  private hintKeys = el('span.keys'); private hintText = el('span'); private hint = el('div.hint.hidden', this.hintKeys, this.hintText); private hintId = '';
  private downA = el('h2'); private downB = el('p'); private downC = el('p.cause'); private down = el('div.down.hidden', sprite(ICON.skull, 2), this.downA, this.downB, this.downC);
  private pk = el('div.pkeys'); private pt = el('p.ptext'); private ps = el('p.psub'); private pips = STEPS.map(() => el('i')); private pid = '';
  private practice = el('div.practice.hidden', el('div.pips', ...this.pips), el('div.prow', this.pk, el('div', this.pt, this.ps)), el('p.pskip', cap('Enter'), '연습 건너뛰기'));
  private lag = 1; private lagT = 0; private lastHp = 1; private bossKey = '';

  constructor(parent: HTMLElement) {
    for (const [k, v] of Object.entries(this.eye)) v.classList.add(k);
    this.root.append(
      el('div.safe', this.vital, el('div.status', el('div.clocks', this.wallBox, this.watch), el('div.srow', this.detect, this.sev, this.place), this.re)), this.boss,
      this.down, this.practice, this.hint
    );
    this.root.setAttribute('aria-hidden', 'true'); parent.append(this.root); // 소리로 읽을 것은 #live 한 곳에만 둔다
  }

  frame(s: SnapMsg, room: RoomMsg, dt: number, now: number, o: HudInfo) {
    // 몸 두 칸 · 집중
    this.cells.forEach((c, i) => cls(c, 'off', i >= s.p.hp));
    const low = s.p.hp <= 1; cls(this.vital, 'low', low); show(this.danger, low && !s.dead);
    this.focus.style.width = `${Math.round(s.meter * 20) * 5}%`; cls(this.focusBox, 'on', s.slowmo); cls(this.focusBox, 'out', s.meter < 0.06);
    // 들킴: 색 · 모양 · 글자 셋으로 알린다
    cls(this.detect, 'calm', s.alarm === 'calm'); cls(this.detect, 'alert', s.alarm === 'alert'); cls(this.detect, 'alarmed', s.alarm === 'alarmed');
    text(this.detText, DETECT[s.alarm]);
    text(this.sev, `장애 ${4 - room.act}등급`); text(this.place, o.recorded ? room.name : '장전 연습'); show(this.sev, o.recorded);
    show(this.watch, o.recorded); show(this.wallBox, o.recorded && !!o.clock); if (o.recorded) text(this.time, fmtRecord(s.record)); if (o.clock) this.wall.set(o.clock, now);
    show(this.re, o.restart !== null); if (o.restart !== null) { this.reFill.style.width = `${o.restart}%`; text(this.rePct, `${o.restart}%`); }
    this.bossBar(s, dt, o.bossHidden);
    show(this.down, s.dead); if (s.dead) { text(this.downA, o.down[0]); text(this.downB, o.down[1]); text(this.downC, o.cause ? `원인: ${o.cause}` : ''); }
  }

  private bossBar(s: SnapMsg, dt: number, hide: boolean) {
    const b = s.boss, e = s.enemies.find(q => ENEMY[q.kind].boss); show(this.boss, !!b && !hide); if (!b) { this.lag = this.lastHp = 1; return; }
    const hp = b.hp / b.max; if (hp < this.lastHp) this.lagT = 0.4; this.lastHp = hp; this.lagT -= dt; if (this.lagT <= 0) this.lag = Math.max(hp, this.lag - dt * 0.8);
    if (this.lag < hp) this.lag = hp;
    text(this.bossName, b.name); this.bossFill.style.width = `${hp * 100}%`; this.bossLag.style.width = `${this.lag * 100}%`;
    // 모놀리스는 통풍구가 열렸을 때만 맞는다: 막대의 색 · 무늬 · 글자를 모두 바꾸고 남은 시간을 보여 준다
    const kind = e?.kind ?? '', key = kind === 'monolith' ? (e?.vuln ? 'now' : 'locked') : kind === 'monday' && hp <= 0.5 ? 'second' : '';
    if (key !== this.bossKey) {
      this.bossKey = key; this.boss.dataset.state = key; text(this.bossState, key === 'now' ? '통풍구 열림 · 지금 쏴요' : key === 'locked' ? '방패 · 탄이 튕겨요' : key ? '드론을 불러요' : '');
    }
    show(this.bossNotch, kind === 'monday'); this.bossLeft.style.width = key === 'now' ? `${Math.min(1, (e?.left ?? 0) / 3.5) * 100}%` : '0%';
  }

  /** 장전 연습의 안내는 콘솔 자리에 둔다 (좁으면 띠 위 가운데) */
  layout(left: number, right: number) {
    const e = this.practice, narrow = right - left < 380; cls(e, 'narrow', narrow); e.style.left = narrow ? '' : `${Math.round(left)}px`;
    e.style.width = narrow ? '' : `${Math.round(Math.min(560, right - left))}px`;
  }

  setHint(h: Hint | null): boolean {
    cls(this.hint, 'now', !!h?.now); const id = h ? `${h.id}|${h.text}|${h.keys.join()}` : ''; if (id === this.hintId) return false; this.hintId = id;
    show(this.hint, !!h); if (!h) return false;
    this.hint.className = `hint ${h.tone}`; this.hintKeys.replaceChildren(...h.keys.map(cap)); text(this.hintText, h.text);
    cls(this.hint, 'now', !!h.now); return true;
  }

  /** 장전 연습: 큰 키 하나씩. 단계가 넘어갔으면 true */
  setPractice(p: Practice | null): boolean {
    show(this.practice, !!p && !p.done); if (!p) { this.pid = ''; return false; }
    this.pips.forEach((e, i) => { const c = i < p.i ? 'done' : i === p.i ? 'now' : ''; if (e.className !== c) e.className = c; });
    cls(this.practice, 'blink', p.blink); cls(this.practice, 'now', p.now); const v = p.view, id = p.step.id + v.keys.join(); text(this.ps, v.sub);
    if (id === this.pid) return false; const first = this.pid === ''; this.pid = id;
    this.pk.replaceChildren(...(v.keys.length ? v.keys.map(cap) : [sprite(ICON.check, 2)])); text(this.pt, v.text);
    this.practice.classList.remove('in'); void this.practice.offsetWidth; this.practice.classList.add('in'); return !first;
  }
}
