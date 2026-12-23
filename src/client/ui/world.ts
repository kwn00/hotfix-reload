// 방 안의 자리에 붙는 표시: E 안내 · 처음 본 적의 이름표 · 읽을거리 카드 · 화면 밖에서 겨누는 적의 화살표 · 울리는 경보기의 남은 초.
import type { SnapMsg } from '../../shared/protocol.ts';
import { ENEMY, SIREN } from '../../shared/game.ts';
import { Junk } from '../guide.ts';
import type { Scene3D } from '../scene.ts';
import { PROPS, type Director } from '../story/index.ts';
import { beep, cap, cls, el, show, text } from './dom.ts';
import { ICON, sprite } from './sprites.ts';

const PROMPT = { door: '문 열기', locked: '잠겨 있어요', mag: '쓰던 탄창 줍기' } as const;
/** 벽에 걸린 읽을거리는 카드가 가리지 않게 비켜 간다 (바닥의 쪽지는 주인공 발치라 가려지지 않는다) */
const WALL = new Set(PROPS.filter(p => p.kind !== 'note').map(p => p.id));
/** 읽을거리 카드를 놓아 볼 자리: 머리 위 가운데, 벽에 걸린 물건의 오른쪽 · 왼쪽(적이 다니는 바닥은 비워 둔다), 물건에서 카드 크기의 몇 배만큼 옆 · 위 */
const SPOTS = ['up', 'right', 'left', [0.1, -1.4], [-1.1, -1.4], [0.18, -0.6], [-1.18, -0.6]] as const;
type Box = { x: number; y: number; w: number; h: number }; type At = (x: number, y: number) => { x: number; y: number };
const over = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const put = (e: HTMLElement, x: number, y: number) => { e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };

export class World {
  readonly root = el('div.world');
  private pText = el('span'); private prompt = el('div.prompt.hidden', cap('E'), sprite(ICON.lock), this.pText);
  private tName = el('b'); private tHint = el('span'); private tag = el('div.tag.hidden', this.tName, this.tHint); private tagId = -1;
  private rTitle = el('h3'); private rBody = el('div.rbody'); private read = el('div.read.hidden', el('div.rhead', sprite(ICON.note), this.rTitle), this.rBody);
  private readId = ''; private spot = 0; private junk = new Junk(); private bar: HTMLElement | null;
  private rings = Array.from({ length: 2 }, () => {
    const num = el('b'), fill = el('i'); return { num, fill, box: el('div.ring.hidden', sprite(ICON.arrow, 2), el('span', '경보'), num, el('div.rbar', fill)) };
  });
  private arrows = Array.from({ length: 4 }, () => el('div.edge.hidden', sprite(ICON.arrow, 2)));
  constructor(parent: HTMLElement) {
    this.root.append(...this.arrows, this.tag, this.read, this.prompt, ...this.rings.map(r => r.box)); this.root.setAttribute('aria-hidden', 'true');
    this.bar = parent.querySelector('.bossbar'); parent.append(this.root);
  }
  /** junk: 이어서 돌아온 방에서 내가 이미 뺀 빈 탄창 */
  reset(junk?: Junk) {
    this.tagId = -1; this.readId = ''; this.junk.reset(junk); for (const e of [this.prompt, this.tag, this.read, ...this.arrows, ...this.rings.map(r => r.box)]) show(e, false);
  }

  /** quiet: 카드를 보여 주는 중 (안내 · 이름표를 띄우지 않는다) */
  frame(s: SnapMsg, scene: Scene3D, w: number, h: number, dir: Director | null, quiet: boolean) {
    const at: At = (x, y) => scene.worldToScreen(x, y, w, h), head = at(s.p.x, s.p.y - (s.p.crouch ? 40 : 66)), foot = at(s.p.x, s.p.y);
    // E 로 할 수 있는 일
    this.junk.frame(s); const e = s.prompt, q = quiet || (e?.kind === 'mag' && !this.junk.worth(s, e)) ? null : e; show(this.prompt, !!q);
    if (q) {
      text(this.pText, q.kind === 'switch' ? (s.lights ? '불 끄기' : '불 켜기') : PROMPT[q.kind]); cls(this.prompt, 'locked', q.kind === 'locked');
      const p = q.kind === 'switch' ? at(q.x, q.y - 22) : head, pw = this.prompt.offsetWidth, y = Math.max(8, p.y - this.prompt.offsetHeight - 8), b = s.boss ? this.bar : null;
      // 보스 막대를 덮게 되면 머리 위 대신 옆에 붙인다
      const side = !!b && y < b.offsetTop + b.offsetHeight + 6; cls(this.prompt, 'side', side);
      put(this.prompt, Math.max(8, Math.min(w - pw - 8, side ? p.x + 34 : p.x - pw / 2)), side ? Math.max(8, p.y) : y);
    }
    this.names(s, dir, at, w); this.sirens(s, at, w, h, quiet);
    this.reading(dir, at, w, h, { x: head.x - 40, y: head.y - 14, w: 80, h: foot.y - head.y + 18 });
    // 화면 밖에서 겨누는 적
    let n = 0;
    if (!quiet) for (const e of s.enemies) if (e.aim !== null && n < this.arrows.length) {
      const c = at(e.x, e.y - ENEMY[e.kind].h * 0.6); if (c.x > -6 && c.x < w + 6) continue;
      const a = this.arrows[n++], left = c.x < 0; show(a, true); cls(a, 'left', left); cls(a, 'soon', e.wind > 0.7);
      put(a, left ? 14 : w - 14 - a.offsetWidth, Math.max(110, Math.min(h - 60, c.y - a.offsetHeight / 2)));
    }
    for (; n < this.arrows.length; n++) show(this.arrows[n], false);
  }

  /** 울리는 경보기: 남은 초를 크게, 줄어드는 막대와 함께. 화면 밖이면 가장자리에 화살표를 붙인다 */
  private sirens(s: SnapMsg, at: At, w: number, h: number, quiet: boolean) {
    const on = quiet || s.dead ? [] : s.sirens.filter(a => a.t >= 0);
    this.rings.forEach(({ box, num, fill }, i) => {
      const a = on[i]; show(box, !!a); if (!a) return; text(num, String(Math.max(1, Math.ceil(a.t)))); fill.style.width = `${Math.round(Math.min(1, a.t / SIREN.time) * 100)}%`;
      const c = at(a.x, a.y - 18), off = c.x < 0 || c.x > w; cls(box, 'off', off); cls(box, 'left', c.x < 0);
      const bw = box.offsetWidth, bh = box.offsetHeight;
      put(box, Math.max(14, Math.min(w - 14 - bw, c.x - bw / 2)), Math.max(8, Math.min(h - 60, off ? Math.max(110, c.y - bh / 2) : c.y - bh - 6)));
    });
  }

  /** 처음 또렷이 본 적: 이름과 한 줄을 잠깐 붙인다 (고르는 것은 이야기 쪽이 한다) */
  private names(s: SnapMsg, dir: Director | null, at: At, w: number) {
    const g = dir?.tag ?? null, e = g && s.enemies.find(q => q.id === g.id); show(this.tag, !!e); if (!g || !e) return;
    if (this.tagId !== g.id) { this.tagId = g.id; text(this.tName, g.name); text(this.tHint, g.tip); show(this.tHint, !!g.tip); beep.play('tick'); }
    const p = at(e.x, e.y - ENEMY[e.kind].h - 8), tw = this.tag.offsetWidth;
    put(this.tag, Math.max(8, Math.min(w - tw - 8, p.x - tw / 2)), Math.max(8, p.y - this.tag.offsetHeight - 8));
  }

  /** 읽을거리: 물건 가까이에, 주인공도 그 물건도 가리지 않는 자리를 고른다. 한 번 고른 자리는 카드를 덮을 때까지 지킨다 (걸을 때 좌우로 튀지 않게) */
  private reading(dir: Director | null, at: At, w: number, h: number, me: Box) {
    const r = dir?.reading ?? null; show(this.read, !!r); if (!r) { this.readId = ''; return; }
    const fresh = r.id !== this.readId;
    if (fresh) { this.readId = r.id; text(this.rTitle, r.title); this.rBody.replaceChildren(...r.lines.slice(0, 3).map(t => el('p', t))); beep.play('read'); }
    const p = at(r.x, r.y), a = at(r.x - 78, r.y - 190), b = at(r.x + 78, r.y - 56), cw = this.read.offsetWidth, ch = this.read.offsetHeight,
      fit = (x: number, y: number): Box => ({ x: Math.max(12, Math.min(w - cw - 12, x)), y: Math.max(120, Math.min(h - ch - 40, y)), w: cw, h: ch }),
      place = (o: (typeof SPOTS)[number]) => {
        if (typeof o !== 'string') return fit(p.x + cw * o[0], p.y + ch * o[1]);
        return fit(o === 'up' ? p.x - cw / 2 : o === 'right' ? b.x + 14 : a.x - 14 - cw, me.y - ch - (o === 'up' ? 30 : 4));
      };
    if (fresh) {
      const art = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }, wall = WALL.has(r.id);
      const cost = SPOTS.map(o => {
        const c = place(o); return over(c, me) * 10 + (wall ? over(c, art) * 4 : 0) + (o === 'up' ? 0 : cw * 0.5 + Math.abs(c.y + ch - me.y) * 0.3);
      });
      this.spot = cost.indexOf(Math.min(...cost));
    }
    const c = place(SPOTS[this.spot]); put(this.read, c.x, c.y);
  }
}
