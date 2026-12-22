// 가까이 가면 읽히는 소품(쪽지 · 화면 · 칠판 · 종이)을 이야기 데이터의 자리(story/data-props.ts 의 칸)에 세운다. 그림은 readables-art.ts.
// 모두 걷는 길 뒤에 있고 막히지 않는다: 밝은 윗모서리를 두지 않고, 대신 옅은 노란 빛이 감돌아 눈에 띈다.
import * as THREE from 'three';
import { EYE } from '../engine.ts';
import { P } from '../pixel.ts';
import { PROPS } from '../../story/data-props.ts';
import { TILE } from '../../../shared/level.ts';
import { BACK_Z, type DressCtx } from './types.ts';
import { halo } from './shell.ts';
import { WORDS } from './readables-words.ts';
import { ART } from './readables-art.ts';

/** 깊이 z 에서 화면의 점 하나가 덮는 세계 px: 그림의 점이 화면의 점과 맞는다 */
export const unit = (z: number) => (P * (EYE - z)) / EYE;
const F3: Record<string, string> = { 0: '75557', 1: '26227', 2: '71747', 3: '71317', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', ':': '02020',
  '.': '00002', '-': '00700', '/': '11244', '%': '51245', F: '74644', Q: '25563', A: '25755', D: '65556', '>': '42124' };

/** 점 그림판. (0, 0) 은 왼쪽 위, 단위는 점. 방의 그림판(Atlas)은 이미 가득 차 있어서, 칠한 점을 색깔별 네모로 묶어 도형으로 만든다 */
export class Pen {
  private a: string[];
  constructor(readonly w: number, readonly h: number) { this.a = new Array<string>(w * h).fill(''); }
  r(x: number, y: number, w: number, h: number, c: string) {
    x = Math.round(x); y = Math.round(y); const x1 = Math.min(this.w, x + Math.round(w)), y1 = Math.min(this.h, y + Math.round(h));
    for (let j = Math.max(0, y); j < y1; j++) for (let i = Math.max(0, x); i < x1; i++) this.a[j * this.w + i] = c; return this;
  }
  /** 같은 색끼리 가로 · 세로로 이어 묶은 네모들. u = 점 하나의 크기. 그림의 밑변 가운데가 원점이다 */
  shapes(u: number, flat: boolean): Map<string, THREE.BufferGeometry> {
    const { w, h, a } = this, done = new Uint8Array(w * h), by = new Map<string, number[]>();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = a[y * w + x]; if (!c || done[y * w + x]) continue; const same = (i: number, j: number) => a[j * w + i] === c && !done[j * w + i];
      let n = 1, m = 1; while (x + n < w && same(x + n, y)) n++;
      for (; y + m < h; m++) { let ok = true; for (let i = 0; i < n && ok; i++) ok = same(x + i, y + m); if (!ok) break; }
      for (let j = 0; j < m; j++) done.fill(1, (y + j) * w + x, (y + j) * w + x + n);
      let l = by.get(c); if (!l) by.set(c, (l = [])); l.push(x, y, n, m);
    }
    const out = new Map<string, THREE.BufferGeometry>(), N = flat ? [0, 1, 0] : [0, 0.36, 0.93];
    for (const [c, l] of by) {
      const pos: number[] = [], nor: number[] = [], idx: number[] = [];
      for (let k = 0; k < l.length; k += 4) {
        const [x, y, n, m] = l.slice(k, k + 4), x0 = (x - w / 2) * u, x1 = (x + n - w / 2) * u, t = (h - y) * u, b = (h - y - m) * u, i = pos.length / 3;
        // 누운 그림은 위쪽이 뒤로 간다. 눌려 보이는 만큼 앞뒤로 길게
        for (const [px, py] of [[x0, b], [x1, b], [x1, t], [x0, t]]) { if (flat) pos.push(px, 0, -py * 2.4); else pos.push(px, py, 0); nor.push(...N);
          } idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); out.set(c, g);
    }
    return out;
  }
  /** 덩어리: 위 · 왼쪽 밝게, 아래 · 오른쪽 어둡게 */
  b(x: number, y: number, w: number, h: number, c: string, hi: string, lo: string) { return this.r(x, y, w, h, c).r(x, y, w, 1, hi).r(x, y, 1, h, hi).r(x, y + h - 1, w, 1, lo)
    .r(x + w - 1, y, 1, h, lo); }
  l(x0: number, y0: number, x1: number, y1: number, c: string, t = 1) { const n = Math.max(1, Math.abs(Math.round(x1 - x0)), Math.abs(Math.round(y1 - y0)));
    for (let i = 0; i <= n; i++) this.r(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, t, t, c); return this; }
  o(cx: number, cy: number, r: number, c: string, r0 = 0) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y);
    if (d <= r + 0.35 && d >= r0 - 0.35) this.r(cx + x, cy + y, 1, 1, c); } return this; }
  /** 숫자 · 기호 3 × 5점 (k 배) */
  t(x: number, y: number, s: string, c: string, k = 1) {
    for (const ch of s) { const g = F3[ch]; if (g) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if ((+g[j] >> (2 - i)) & 1) this.r(x + i * k, y + j * k, k, k, c);
    x += 4 * k; } return this; }
  /** 한글 낱말. x 가 음수면 가운데 */
  ko(x: number, y: number, key: string, c: string) {
    const [w, rows] = WORDS[key].split(':'), x0 = x < 0 ? Math.round((this.w - +w) / 2) : x;
    rows.split(' ').forEach((r, j) => { for (let i = 0; i < +w; i++) if ((parseInt(r[i >> 2], 16) >> (3 - (i & 3))) & 1) this.r(x0 + i, y + j, 1, 1, c); }); return this;
  }
  /** 글처럼 보이는 줄: 낱말마다 끊긴다 */
  s(x: number, y: number, w: number, c: string, seed = 1) { let i = 0, q = seed * 7 + 3;
    while (i < w) { q = (q * 13 + 7) % 31; const n = Math.min(w - i, 2 + (q % 5)); this.r(x + i, y, n, 1, c); i += n + 1; } return this; }
}
type Draw = (p: Pen) => void;
export interface Put {
  z?: number;
  /** 스스로 빛나는 정도 (어두운 방에서도 보이게) */
  self?: number;
  /** 화면처럼 빛나는 점만 따로 그린 그림과 그 세기 · 깜빡임 */
  lit?: Draw; glow?: number; blink?: number;
  /** 바닥에 눕힌다 */
  flat?: boolean;
}

/** 한 자리의 도구: x = 칸의 가운데, f = 칸의 바닥 (세계 좌표) */
export class Spot {
  constructor(readonly c: DressCtx, readonly x: number, readonly f: number) {}
  /** w × h 점짜리 그림. dx = 칸 가운데에서 옆으로(px), up = 바닥에서 위로(점), z = 깊이 */
  put(dx: number, up: number, w: number, h: number, d: Draw, o: Put = {}) {
    const z = o.z ?? BACK_Z + 10.5, u = unit(z), add = (f: Draw, glow: number, blink: number, dz: number) => {
      const p = new Pen(w, h); f(p);
      for (const [c, g] of p.shapes(u, !!o.flat)) this.c.kit.add(g, { c, rough: 0.85, glow, blink }, this.x + dx, this.f + (o.flat ? 0.6 + dz : up * u), z + (o.flat ? 0 : dz));
    };
    add(d, o.self ?? 0.1, 0, 0); if (o.lit) add(o.lit, o.glow ?? 1.4, o.blink ?? 0, 0.4); return this;
  }
  /** 눈에 띄라고 감도는 빛. up · r 은 점 */
  shine(dx: number, up: number, r = 26, color = '#ffd98a', power = 0.2, z = BACK_Z + 14) {
    const y = this.f + up * unit(z); halo(this.c.glow, this.x + dx, y, z, r * 3.2, r * 2.7, color, power);
    this.c.light({ x: this.x + dx, y, z: z + 10, color, power: 0.5, radius: 70 + r * 2, group: 'on' }); return this;
  }
  /** 벽에 붙은 노란 쪽지 (손글씨 두세 줄, 마지막 줄이 번호) */
  note(dx: number, up: number, seed: number, z?: number) {
    return this.put(dx, up, 13, 14, p => {
      p.r(1, 1, 11, 12, '#f0d987').r(1, 1, 11, 2, '#d8b95e').r(1, 12, 9, 1, '#c79f4a').r(12, 3, 1, 9, '#c79f4a').r(10, 11, 2, 2, '#b98d3e').r(10, 11, 1, 1, '#ffeeb0')
        .r(4, 0, 5, 3, '#cfd6e6');
      p.s(3, 5, 8, '#7a5a30', seed).s(3, 7, 7, '#7a5a30', seed + 3).r(3, 10, 3, 1, '#a0442e');
    }, { z, self: 0.34 }).shine(dx, up + 7, 17, '#ffd98a', 0.26, z === undefined ? undefined : z + 4);
  }
  /** 커피 옆에 세워 둔 쪽지: 반으로 접어 바닥에 세운 노란 종이. toward = 커피가 있는 쪽 */
  card(toward: 1 | -1, seed: number) {
    const dx = toward * 9, z = -14; this.put(dx, 0, 15, 13, p => {
      p.r(3, 1, 10, 10, '#f0d987').r(3, 1, 10, 1, '#fff0b4').r(12, 2, 2, 9, '#c79f4a').r(2, 11, 12, 1, '#9a7232').s(5, 4, 7, '#7a5a30', seed).s(5, 6, 6, '#7a5a30', seed + 5)
        .r(5, 9, 3, 1, '#a0442e');
    }, { z, self: 0.34 });
    halo(this.c.glow, this.x + dx, this.f + 10, z + 3, 70, 54, '#ffd98a', 0.26); return this;
  }
}

export function buildReadables(c: DressCtx, room: number) {
  for (const p of PROPS) if (p.room === room) ART[p.id]?.(new Spot(c, (p.col + 0.5) * TILE, c.ty(p.row)));
}
