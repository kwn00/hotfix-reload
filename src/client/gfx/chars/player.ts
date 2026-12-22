// 주인공: 후드티 + 헤드폰의 온콜 개발자. 뼈로 돌린 조각이 아니라, 매 프레임 작은 점 그림(스프라이트)을 새로 찍는다.
// 머리 · 몸통 · 신발은 손으로 찍은 그림, 팔다리는 관절 사이를 점으로 채운 것이라 어느 자세에서도 점이 돌아가거나 뭉개지지 않는다.
// 키 42점(56px), 숙이면 22점. 총열의 높이는 판정과 같다: 서서 27점(36px), 숙여서 13.5점(18px).
import * as THREE from 'three';
import { actorMaterial } from '../materials.ts';
import { P } from '../pixel.ts';
import type { CharFrame, CharModel } from './types.ts';
import { clamp, damp, lerp, smooth, Spring } from './pose.ts';

// ---------- 색 ----------
// 재료마다 밝음 → 어두움. 그늘로 갈수록 파랑 · 보라 쪽으로 색상도 옮긴다. 글자는 그림 격자에서 그 색을 뜻한다.
const INK: [letters: string, colors: string[]][] = [
  ['ABCDE', ['#b58a63', '#83603f', '#5e4334', '#43302f', '#2c2029']], // 머리
  ['stuvx', ['#ffe3c6', '#f7c8a4', '#dd9c7c', '#ad6c60', '#7a4650']], // 살
  ['123456', ['#b8d6ff', '#82aef8', '#5e89e6', '#4366bf', '#314b96', '#26356c']], // 후드티
  ['7890-', ['#929bc4', '#6570a4', '#485182', '#333a63', '#232748']], // 청바지
  ['FGIJK', ['#a4a8c0', '#6f738f', '#51546e', '#393b54', '#26273c']], // 배낭 · 파우치
  ['MNOPQ', ['#c2c8dc', '#7a7f9a', '#4a4d66', '#30324a', '#1f2034']], // 헤드폰
  ['WXYZz', ['#ffffff', '#e4e9f6', '#b6bedb', '#8189b2', '#565c87']], // 운동화 · 끈 · 사원증
  ['!@#$%', ['#dfe6f6', '#a2abc4', '#6c748f', '#484e68', '#2f334a']], // 총
  ['opr', ['#ffc49b', '#f09a68', '#b8644e']], // 사원증 끈
  ['ek', ['#fdf6f0', '#22182b']], // 눈
  ['L', ['#4fd2f2']], // 헤드폰의 등 (빛난다)
  ['yg', ['#f6d07c', '#c78f45']], // 놋쇠
  ['aci', ['#f3a6cf', '#8fdccb', '#c8a8f5']], // 배낭의 스티커
];
const SKIN = 1, HOOD = 2, JEAN = 3, PACK = 4, SHOE = 6, METAL = 7, CORD = 8, LED = 10;
const RGB = INK.map(([, cs]) => cs.map(c => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }));
const CODE: Record<string, [number, number]> = {};
INK.forEach(([letters], r) => [...letters].forEach((ch, i) => { CODE[ch] = [r, i]; }));

// ---------- 손으로 찍은 그림 (오른쪽을 본다) ----------
/** 머리. 목의 가운데가 (5, 11) */
const HEAD = [
  '.....AA.A....',
  '..AABAABB.BB.',
  '.ABBBMMABBBB.',
  'BBBCMNBAABBCBB',
  '.BCCNOCBBBCCC',
  'BCCNNOCCBCCCC',
  '.DNNOOPCuCCt.',
  '.DNOLOPPttekt',
  '.DNOLOPPttektt',
  '..OOOOOPttttu',
  '...EPPuOONvv.',
  '.....vuuttu..',
];
/** 떨어질 때 위로 뜬 머리카락 */
const HAIR_UP = '..A...A..B...';
const HEAD_FRONT = [
  '...A....A....',
  '..BBAAABBAB..',
  '.ABBMMMMMBBA.',
  '.BMNBABBBNMB.',
  '.CNBBBCBBBNC.',
  'NNCCBCCBCCCNN',
  'MOCCtCCtCCtOM',
  'LOPtkettketOL',
  'NOPtkttttktON',
  'OPPuttsttttPO',
  '..uuttvvttu..',
  '....uttttu...',
];
/** 몸통: 아래에서 위로 접히는 줄의 순서는 SQUASH */
const TORSO = [
  '...43332...',
  '..4322222..',
  '..43222222.',
  '.443222223.',
  '.4433222233',
  '.4433222233',
  '.5433222233',
  '.5443322233',
  '.5443332334',
  '.5444555544',
  '.5454444454',
  '..555555556',
  '..34444445.',
  '..45555556.',
];
const SQUASH = [7, 5, 10, 3, 8, 6];
const TORSO_FRONT = [
  '....2222....',
  '..22111122..',
  '.3221111223.',
  '.32G1111G23.',
  '.32G1221G23.',
  '.32G1221G23.',
  '.33G2222G33.',
  '..3G2222G3..',
  '..33222233..',
  '..34444443..',
  '..43333334..',
  '..55555555..',
  '..34444445..',
  '..45555556..',
];
/** 숙였을 때: 등이 둥글게 말린다 */
const TORSO_LOW = [
  '.....43332..',
  '...43322222.',
  '..4433322223',
  '.44433332223',
  '.54443333334',
  '.55444433344',
  '..3444445...',
  '..4555......',
];
const HOOD_BACK = ['.2332..', '21233..', '3223432', '.344554'];
const BACKPACK = [
  '..GGG..',
  '.GFGGI.',
  'GFGGGGJ',
  'IGGGGIJ',
  'JIIIIIJ',
  'IGFGGIJ',
  'IGaaGIJ',
  'IGGGcIJ',
  'JGiGGIJ',
  'JIGGIJJ',
  '.JJJJJ.',
];
const BADGE = ['WXX', 'XcY', 'XYY', 'YZZ'];
const POUCH = ['#$%', 'GGI', 'IIJ', 'IJJ', 'JJK'];
const MAG = ['yg.', '@#$', '@$%', '#$%', '@$%', 'GIJ'];
/** 신발: [그림, 디딤점(발볼)의 칸 · 줄, 발목의 칸 · 줄]. 기운 정도마다 따로 찍었다 */
const SHOES: { a: number; rows: string[]; bx: number; by: number; ax: number; ay: number }[] = [
  { a: 0.45, rows: ['.....WX.', '.WW.WXX.', 'YWXWXXY.', 'zYXXYz..', '.zzz....'], bx: 2, by: 5, ax: 2, ay: 1 },
  { a: 0, rows: ['.WW.....', 'YWXWW...', 'YXYXXXW.', 'zzzzzzzz'], bx: 5, by: 4, ax: 2, ay: 0.5 },
  { a: -0.5, rows: ['.WW....', 'YWXW...', 'zYXXWW.', '.zYXXXW', '..zzzzz'], bx: 5, by: 5, ax: 2, ay: 0.5 },
  { a: -1.1, rows: ['..WW.', '.YXWW', '.zYXW', '..zXW', '..zYX', '...zX'], bx: 4, by: 6, ax: 3, ay: 0.5 },
  { a: -1.7, rows: ['..YWW', '.zYXW', '.zYXW', '.zXX.', 'zYX..', 'zz...'], bx: 1, by: 6, ax: 3.5, ay: 1 },
];

// ---------- 점 찍는 판 ----------
/** 판의 크기와, 두 발 가운데(원점)가 놓이는 점 */
const W = 112, H = 80, OX = 56, OY = 18;
const round = Math.round, half = (v: number) => Math.round(v * 2) / 2, frac = (v: number) => v - Math.floor(v);
type Pt = [number, number];
interface PicOpt { row?: (r: number) => number; col?: (c: number) => number; shade?: number }

class Dots {
  /** 점마다: 재료(0 = 빈 점) · 그 재료의 몇 번째 색 · 어느 조각에 속하는지 · 어느 조각이 그늘을 드리웠는지 */
  ramp = new Uint8Array(W * H); tone = new Uint8Array(W * H); part = new Uint8Array(W * H);
  private dim = new Uint8Array(W * H); private cur = 0; private list: number[] = [];

  clear() { this.ramp.fill(0); this.part.fill(0); this.dim.fill(0); this.cur = 0; }
  dot(x: number, y: number, ramp: number, tone: number) {
    const a = x + OX, b = y + OY; if (a < 1 || b < 1 || a >= W - 1 || b >= H - 1) return;
    const i = b * W + a; this.ramp[i] = ramp + 1; this.tone[i] = clamp(tone, 0, RGB[ramp].length - 1);
    if (this.part[i] !== this.cur) { this.part[i] = this.cur; this.list.push(i); }
  }
  /** 조각 하나를 찍는다. 다 찍으면 이 조각이 덮은 둘레를 k 단 어둡게 해, 겹친 곳이 갈라져 보이게 한다 */
  piece(k: number, paint: () => void) {
    this.cur++; this.list.length = 0; paint(); if (!k) return;
    for (const i of this.list) for (let n = 0; n < 3; n++) {
      const j = n === 0 ? i - 1 : n === 1 ? i + 1 : i - W; if (!this.ramp[j] || this.part[j] === this.cur || this.dim[j] === this.cur) continue;
      this.dim[j] = this.cur; this.tone[j] = Math.min(this.tone[j] + k, RGB[this.ramp[j] - 1].length - 1);
    }
  }
  /** 그림을 찍는다. (x, y) 에 그림의 (ax, ay) 칸이 온다. row · col = 줄마다 옆으로 · 칸마다 위로 미는 만큼 (점을 돌리지 않고 기울이는 법) */
  pic(rows: readonly string[], x: number, y: number, ax: number, ay: number, o: PicOpt = {}) {
    x = round(x) - ax; y = round(y) + ay;
    rows.forEach((s, r) => {
      const dx = o.row ? round(o.row(r)) : 0;
      for (let c = 0; c < s.length; c++) { const q = CODE[s[c]]; if (q) this.dot(x + c + dx, y - r + (o.col ? round(o.col(c + dx)) : 0), q[0], q[1] + (o.shade ?? 0)); }
    });
  }
  /** 관절 사이를 채운다: 굵기 ra → rb. 위 · 앞에서 빛을 받는 것으로 쳐서 둥글게 칠한다. cuff 를 넘은 끝부분은 한 단 밝다 (접은 바짓단) */
  limb(ax: number, ay: number, bx: number, by: number, ra: number, rb: number, ramp: number, base: number, cuff = 9) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2), m = Math.max(ra, rb) + 1, px = -dy / L, py = dx / L;
    for (let y = Math.floor(Math.min(ay, by) - m); y <= Math.max(ay, by) + m; y++) for (let x = Math.floor(Math.min(ax, bx) - m); x <= Math.max(ax, bx) + m; x++) {
      const qx = x + 0.5 - ax, qy = y + 0.5 - ay, k = clamp((qx * dx + qy * dy) / L2, 0, 1), ex = qx - dx * k, ey = qy - dy * k, r = lerp(ra, rb, k);
      if (ex * ex + ey * ey > r * r) continue;
      const lit = ((ex * px + ey * py) / r) * (py * 0.95 + px * 0.55);
      this.dot(x, y, ramp, base - (k > cuff ? 1 : 0) + (lit > 0.42 ? -1 : lit > -0.3 ? 0 : lit > -0.72 ? 1 : 2));
    }
  }
  /** 다른 판을 (px, py) 둘레로 ang 만큼 돌려 (tx, ty) 에 옮겨 찍는다 (쓰러질 때만 쓴다) */
  stamp(src: Dots, px: number, py: number, ang: number, tx: number, ty: number) {
    const c = Math.cos(ang), s = Math.sin(ang), base = this.cur;
    for (let y = -OY; y < H - OY; y++) for (let x = -OX; x < W - OX; x++) {
      const ex = x + 0.5 - tx, ey = y + 0.5 - ty, a = Math.floor(ex * c + ey * s + px) + OX, b = Math.floor(-ex * s + ey * c + py) + OY;
      if (a < 0 || b < 0 || a >= W || b >= H) continue;
      const j = b * W + a, i = (y + OY) * W + x + OX; if (src.ramp[j]) { this.ramp[i] = src.ramp[j]; this.tone[i] = src.tone[j]; this.part[i] = base + src.part[j]; }
    }
    this.cur = base + src.cur;
  }
}

// ---------- 자세 → 그림 ----------
/** 발볼의 자리와 기울기 (발끝이 아래로 가면 −) */
interface Foot { x: number; y: number; a: number }
/** 총열의 가운데 선 위, 손잡이 바로 위의 자리 · 각도 · 슬라이드가 뒤로 간 만큼 · 앞뒤로 줄어 보이는 비율 · 탄창이 꽂혔는가 */
interface Gun { x: number; y: number; a: number; slide: number; len: number; mag: boolean }
interface Pose {
  /** 엉덩이 · 어깨가 앞으로 나간 만큼 · 몸통에서 접힌 줄 수 · 숙인 몸통을 쓰는가 · 앞모습(돌아서는 중) */
  hx: number; hy: number; lean: number; squash: number; low: boolean; front: boolean;
  headX: number; headY: number; tilt: number; eye: 'open' | 'shut' | 'ouch'; hair: number;
  /** knee = 무릎이 내려갈 수 있는 바닥 (숙여서 걸을 때는 끌리지 않게 띄운다) */
  near: Foot; far: Foot; knee: number;
  gun: Gun | null; hand: Pt;
  /** 왼손: 자리 · 몸 앞으로 지나가는가 · 탄창을 쥐었는가 · 펼쳤는가 */
  off: { x: number; y: number; front: boolean; mag: boolean; open: boolean };
  /** 떨어지는 중이라 머리 · 후드 · 사원증이 위로 뜬다 */
  float: boolean; pack: number; badge: number; pouch: boolean;
  /** 떨어지는 탄창 · 휘두른 자국이 나아간 정도 */
  drop: Pt | null; smear: number;
}
const LEG1 = 7.4, LEG2 = 7.5, ARM1 = 6, ARM2 = 6.2;

/** 두 마디의 가운데 관절. side 1 = 가는 방향의 왼쪽(무릎), −1 = 오른쪽(팔꿈치) */
function bend(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, side: 1 | -1): Pt {
  const dx = bx - ax, dy = by - ay, D = Math.hypot(dx, dy) || 1, d = clamp(D, 0.5, l1 + l2 - 0.05), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - k * k)) * side; return [ax + (dx * k - dy * h) / D, ay + (dy * k + dx * h) / D];
}
function leg(c: Dots, hx: number, hy: number, f: Foot, far: boolean, floor = 1.9) {
  const sh = SHOES.reduce((a, b) => (Math.abs(b.a - f.a) < Math.abs(a.a - f.a) ? b : a)), fx = round(f.x), fy = round(f.y), x = fx - sh.bx + sh.ax + 1, y = fy + sh.by - sh.ay;
  const [jx, jy] = bend(hx, hy, x, y, LEG1, LEG2, 1), kx = half(jx), ky = Math.max(floor, half(jy)), b = far ? 2 : 1;
  c.piece(far ? 0 : 1, () => { c.limb(hx, hy, kx, ky, 2.75, 2.15, JEAN, b); c.limb(kx, ky, x, y, 2.1, 1.65, JEAN, b, 0.86); });
  c.piece(1, () => c.pic(sh.rows, fx, fy - 1, sh.bx, sh.by, { shade: far ? 1 : 0 }));
}
function arm(c: Dots, [sx, sy]: Pt, hx: number, hy: number, shade: number) {
  // 팔꿈치가 너무 처지지 않게 마디를 줄인다 (몸 앞뒤로 접힌 만큼 짧아 보이는 것)
  const h = Math.hypot(hx - sx, hy - sy) / 2, cut = Math.min(1, Math.sqrt(h * h + 6) / ARM1), [jx, jy] = bend(sx, sy, hx, hy, ARM1 * cut, ARM2 * cut, -1);
  const d = Math.hypot(hx - jx, hy - jy) || 1, ex = half(jx), ey = half(jy), wx = hx - ((hx - jx) / d) * 1.5, wy = hy - ((hy - jy) / d) * 1.5;
  c.piece(2, () => { c.limb(sx, sy, ex, ey, 2.15, 1.9, HOOD, 1 + shade); c.limb(ex, ey, wx, wy, 1.9, 1.55, HOOD, 1 + shade); });
}
function fist(c: Dots, x: number, y: number, shade: number, open = false) {
  c.piece(1, () => c.limb(x, y, x + (open ? 1.6 : 0.2), y + (open ? 0.6 : 0), 1.6, open ? 0.8 : 1.5, SKIN, 1 + shade));
}
/** 총 위의 자리(앞으로 u, 위로 v) → 판의 자리 */
const on = (g: Gun, u: number, v: number): Pt => [g.x + u * Math.cos(g.a) - v * Math.sin(g.a), g.y + u * Math.sin(g.a) + v * Math.cos(g.a)];
/** 총: 어느 각도에서도 점이 또렷하도록, 점마다 총의 어느 부분인지 물어 칠한다 */
function gun(c: Dots, g: Gun) {
  const cs = Math.cos(g.a), sn = Math.sin(g.a);
  const part = (u: number, v: number) => {
    const su = u + g.slide, gu = u + 1.7 - (v + 2) * 0.28; // 슬라이드 · 비스듬한 손잡이에서 잰 앞뒤 자리
    if (su > -3.2 && su < 7 && v > -1 && v <= 1.05) return v > 0 ? (su > 6 ? 0 : su > 0.6 && su < 2.8 ? 2 : 1) : su > 6 ? 1 : 3;
    if (u > 0 && u < 7 && Math.abs(v) < 0.6) return 0; // 슬라이드가 물러나면 드러나는 총열
    if (u > -2.6 && u < 5.4 && v > -2.05 && v <= -1) return 4;
    if (v <= -2 && v > -5.6 && Math.abs(gu) < 1.45) return gu > 0.4 ? 3 : 4;
    if (g.mag && v <= -5.6 && v > -6.5 && Math.abs(gu) < 1.6) return 2; // 탄창 밑판
    return v <= -2 && v > -3.4 && u > 1.7 && u < 2.8 ? 4 : -1; // 방아쇠울
  };
  c.piece(1, () => {
    for (let y = Math.floor(g.y - 11); y < g.y + 11; y++) for (let x = Math.floor(g.x - 11); x < g.x + 11; x++) {
      const qx = x + 0.5 - g.x, qy = y + 0.5 - g.y, t = part((qx * cs + qy * sn) / g.len, qy * cs - qx * sn); if (t >= 0) c.dot(x, y, METAL, t);
    }
  });
}
/** 휘두른 자국: 어깨 둘레의 초승달 (몸 뒤에 깔린다) */
function smear(c: Dots, x: number, y: number, k: number) {
  const to = lerp(2.4, 0.45, k), from = Math.min(2.5, to + 1.7);
  c.piece(0, () => {
    for (let b = -4; b < 20; b++) for (let a = -18; a < 20; a++) {
      const g = Math.atan2(b + 0.5, a + 0.5), q = (from - g) / 1.7; if (g < to || g > from || Math.abs(Math.hypot(a + 0.5, b + 0.5) - 17) > Math.sin(q ** 1.6 * Math.PI) * 2.2 + 0.2) continue;
      c.dot(round(x) + a, round(y) + b, q > 0.6 ? SHOE : HOOD, q > 0.6 ? 1 : q > 0.35 ? 0 : 1);
    }
  });
}

/** 윗몸(배낭 · 몸통 · 머리 · 팔 · 총)을 뒤에서 앞으로 겹쳐 찍는다. 다리는 그 사이에 끼운다 */
function upper(c: Dots, p: Pose, farLeg?: () => void, nearLeg?: () => void) {
  const { low, front, off: o } = p, rows = low ? TORSO_LOW : front ? TORSO_FRONT : TORSO.filter((_, i) => !SQUASH.slice(0, p.squash).includes(i)), n = rows.length;
  const hx = round(p.hx), hy = round(p.hy), at = (h: number) => (p.lean * h) / (low ? 8 : 13), topX = hx + at(n - 1), topY = hy - 2 + n;
  const nearS: Pt = [topX - (front ? 3.5 : low ? 0 : 0.5), topY - 2.6], farS: Pt = [topX + (front ? 3.5 : 3), topY - 2.8];
  if (!front && !o.front) arm(c, farS, o.x, o.y, 1);
  c.piece(0, () => {
    if (front) { c.pic(BACKPACK, hx - 4, topY - 2 + p.pack, 3, 0); c.pic(BACKPACK, hx + 3, topY - 2 + p.pack, 3, 0, { shade: 1 }); }
    else c.pic(BACKPACK, topX - 5, topY - (low ? 0 : 1) + p.pack, 6, 0, { row: r => -at(r) * (low ? 0.3 : 0.9) });
  });
  farLeg?.(); if (!low) nearLeg?.();

  c.piece(2, () => c.pic(rows, hx, topY - 1, front || low ? 6 : 5, 0, { row: r => at(n - 1 - r) }));
  const line = (r: number) => (front ? hx : round(hx + at(n - 1 - r)));
  const cord = (dx: number, len: number, t: number) => { for (let r = 1; r <= len; r++) c.dot(line(r) + dx, topY - 1 - r, SHOE, r === len ? 2 : t); };
  if (!front) for (let r = 0; r < n - (low ? 3 : 6); r++) { // 어깨끈
    const x = line(r) - (r < 1 ? 1 : r < 4 ? 2 : 3) + (low ? 1 : 0); c.dot(x, topY - 1 - r, PACK, 1); c.dot(x + 1, topY - 1 - r, PACK, 3);
  }
  if (!low) { cord(front ? -2 : 2, 4, 0); cord(front ? 1 : 4, front ? 4 : 3, 1); } // 후드 끈
  if (low) nearLeg?.();
  else {
    c.piece(1, () => { c.pic(POUCH, hx - 3, hy + (p.pouch ? 3 : 2), 1, 0); c.pic(POUCH, hx + 1, hy + 2, 1, 0); });
    // 사원증: 목에서 늘어진 끈이 늦게 흔들린다
    const bx = hx + at(8) + (front ? 0 : 3), by = topY - 5, s = Math.sin(p.badge), d = p.float ? -1 : 1;
    c.piece(1, () => {
      for (let i = 0; i < 3; i++) c.dot(round(bx + s * i), round(by - i * d), CORD, i ? 1 : 0);
      c.pic(p.float ? [...BADGE].reverse() : BADGE, bx + s * 3, by - 3 * d + (p.float ? 3 : 0), 1, 0, { row: r => s * r * 0.8 });
    });
  }

  if (!front) c.piece(1, () => c.pic(HOOD_BACK, topX - 3, topY + (p.float ? 2 : 1), 3, 0));
  const base = front ? HEAD_FRONT : HEAD, lid = p.eye === 'ouch' ? 'C' : 't';
  const face = p.eye === 'open' ? base : base.map((r, i) => (i === 7 ? r.replace(/[ke]/g, lid) : i === 8 ? r.replace(/e/g, 't').replace(/k/g, 'v') : r));
  c.piece(2, () => c.pic(p.float ? [HAIR_UP, ...face] : face, topX + p.headX, topY + p.headY + (p.float ? 1 : 0), front ? 6 : 5, 11, {
    row: r => (r < 2 ? p.hair : 0) - (p.tilt * (8 - r)) / 9, col: q => (p.tilt * (q - 5)) / 7,
  }));

  if (front) { arm(c, nearS, -1, topY - 7, 0); arm(c, farS, 2, topY - 7.5, 0); if (p.gun) gun(c, p.gun); fist(c, p.hand[0], p.hand[1], 0); return; }
  if (o.front) arm(c, farS, o.x, o.y, 1);
  if (o.mag) c.piece(1, () => c.pic(MAG, o.x - 0.5, o.y + 4, 1, 0));
  fist(c, o.x, o.y, 1, o.open); if (p.gun) gun(c, p.gun);
  arm(c, nearS, p.hand[0], p.hand[1], 0); fist(c, p.hand[0], p.hand[1], 0);
  if (o.front && !o.mag && p.gun) fist(c, o.x, o.y, 1, o.open);
}
function draw(c: Dots, p: Pose) {
  c.clear(); if (p.smear > 0) smear(c, p.hx + p.lean, p.hy + 8, p.smear);
  upper(c, p, () => leg(c, p.hx + 1, p.hy + 0.5, p.far, true, p.knee), () => leg(c, p.hx + (p.low ? 1 : -0.5), p.hy + (p.low ? -0.8 : 0.5), p.near, false, p.knee));
  if (p.drop) c.piece(0, () => c.pic(MAG, p.drop![0], p.drop![1], 1, 0));
}

// ---------- 걸음 ----------
/**
 * 걸음새. len = 한 바퀴(두 걸음)에 가는 거리(점), reach = 앞발이 닿는 자리, stand = 한 발이 땅을 딛고 있는 몫, beats = 한 바퀴의 장면 수.
 * swing = 땅을 떠난 발의 [위상, 앞뒤, 높이, 기울기]. 딛고 있는 발의 자리는 표가 아니라 움직인 거리로 정하므로 미끄러지지 않는다.
 */
interface Gait { len: number; reach: number; stand: number; bob: number; beats: number; swing: [number, number, number, number][] }
const RUN: Gait = { len: 64, reach: 9, stand: 0.28, bob: 1.6, beats: 12, swing: [
  [0.28, -9, 0, -0.6], [0.36, -13, 4, -1.4], [0.45, -13, 8, -1.8], [0.55, -8, 10, -1.5], [0.65, 0, 8, -0.8], [0.75, 7, 7, -0.2], [0.85, 12, 5, 0.3], [0.94, 12, 2, 0.45], [1, 9, 0, 0.45]] };
const BACK: Gait = { len: 40, reach: 8, stand: 0.4, bob: 1, beats: 10, swing: [[0.4, -8, 0, -0.5], [0.52, -9, 3, -0.7], [0.68, -3, 5, -0.4], [0.84, 6, 3, 0], [1, 8, 0, 0.2]] };
const LOW: Gait = { len: 26, reach: 7, stand: 0.5, bob: 0.6, beats: 8, swing: [[0.5, -6, 0, -0.5], [0.62, -7, 2, -1], [0.78, 0, 3, -0.4], [0.9, 7, 2, 0.2], [1, 7, 0, 0.3]] };
function step(g: Gait, ph: number, shift: number, out: Foot) {
  const q = frac((Math.floor(frac(ph) * g.beats) + 0.5) / g.beats + shift), real = frac(ph + shift);
  if (q < g.stand) { out.x = g.reach - (real > 0.9 ? real - 1 : real) * g.len; out.y = 0; out.a = q < 0.07 ? 0.45 : q > g.stand - 0.07 ? -0.5 : 0; return; }
  const [x, y, a] = keys(q, g.swing, v => v); out.x = x; out.y = y; out.a = a;
}

/** 시간표: [때, 값들…] 사이를 잇는다 */
function keys(t: number, ks: readonly number[][], ease = smooth): number[] {
  let i = 1; while (i < ks.length - 1 && ks[i][0] < t) i++;
  const a = ks[i - 1], b = ks[i], k = ease((t - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, j) => lerp(v, b[j + 1], k));
}
/** 근접 제압 0.4초: 멱살을 잡아 당기고 → 총으로 내리치고 → 바닥에 메친다. [때, 기울기, 엉덩이 앞뒤, 높이, 총 x, y, 각도, 왼손 x, y] */
const TAKEDOWN = [
  [0, 1, 0, 17, 12, 27, 0, 10, 23], [0.07, 5, 3, 16, 3, 31, 1.2, 21, 30], [0.13, -2, 1, 16, -7, 38, 2.4, 14, 30], [0.17, -1, 1, 16, -8, 39, 2.7, 14, 30],
  [0.215, 4, 3, 15, 20, 31, 0.3, 15, 27], [0.28, 4, 3, 15, 20, 28, -0.2, 15, 25], [0.35, 7, 3, 9, 7, 24, -0.6, 19, 5], [0.43, 6, 3, 9, 7, 24, -0.6, 18, 5], [0.56, 0, 0, 17, 12, 27, 0, 10, 23],
];
const TAKEDOWN_END = 0.56;
/** a 초에 가장 크고 w 초 안에 사라지는 한 번의 튐 */
const tap = (t: number, a: number, w: number) => Math.max(0, 1 - Math.abs(t - a) / w);

/** 화면이 알려 주면 더 그럴듯해지는 것 (없어도 된다): 겨누는 쪽 벽까지의 거리(px. 가까우면 팔을 접는다) · 슬라이드가 뒤로 멈췄는가 */
interface Hint { wall?: number; open?: boolean }

export function makePlayer(): CharModel {
  // 점 그림 세 장(색 · 기울기 · 빛남)을 판 한 장에 붙인다. 화면의 점과 그림의 점이 하나씩 맞는다
  const tex = (srgb: boolean) => {
    const t = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
  };
  const map = tex(true), nor = tex(false), emi = tex(true), geo = new THREE.PlaneGeometry(W * P, H * P).translate((W / 2 - OX) * P, (H / 2 - OY) * P, 0);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
  geo.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(16).map((_, i) => (i % 4 ? 0 : 0.85)), 4));
  const mat = actorMaterial('#89b4fa'); mat.map = map; mat.normalMap = nor; mat.emissiveMap = emi; mat.emissive.set(0xffffff); mat.emissiveIntensity = 3;
  mat.alphaTest = 0.5; mat.shadowSide = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat), root = new THREE.Group(); mesh.position.z = 7; mesh.castShadow = true; mesh.frustumCulled = false; root.add(mesh);

  const c = new Dots(), top = new Dots(), near: Foot = { x: -3, y: 0, a: 0 }, far: Foot = { x: 4, y: 0, a: 0 }, foot: Foot = { x: 0, y: 0, a: 0 };
  /** 그려진 쪽 · 겨누는 쪽 (돌아서는 동안 다르다) · 돌아선 정도 */
  let face: 1 | -1 = 1, side: 1 | -1 = 1, turn = 1;
  let phase = 0, run = 0, cr = 0, lastX = NaN, still = 0, ground = true, airV = 0, landK = 0;
  /** 마지막으로 그 일이 있은 뒤 흐른 시간 (초) */
  let landT = 9, fireT = 9, hurtT = 9, grabT = 9, actT = 9, idleT = 0, blink = 2.4, act: CharFrame['act'] = null, grabbing = false;
  /** 왼손 자리 · 조준 각도(위가 +) · 총까지의 팔 길이 · 총열의 높이 */
  let ox = 13, oy = 23, aim = 0, reach = 12.5, gunY = 27;
  let dead = false, fall = 1, last: Pose | null = null;
  const badge = new Spring(0, 90, 7), hair = new Spring(0, 260, 13), pack = new Spring(0, 320, 16);

  /** 점 그림을 재질에 옮긴다. led = 헤드폰 등의 밝기 */
  function upload(led: number) {
    const A = map.image.data as Uint8Array, N = nor.image.data as Uint8Array, E = emi.image.data as Uint8Array; A.fill(0); E.fill(0);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, r = c.ramp[i]; if (!r) continue;
      const q = c.part[i], rgb = RGB[r - 1][c.tone[i]], j = (y * W + (face > 0 ? x : 2 * OX - 1 - x)) * 4;
      A[j] = rgb[0]; A[j + 1] = rgb[1]; A[j + 2] = rgb[2]; A[j + 3] = 255;
      // 조각의 가장자리로 갈수록 면이 돌아간 것으로 친다 (빛을 받으면 둥글게 보인다)
      let nx = 0, ny = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const k = i + b * W + a; if (k < 0 || k >= W * H || !c.ramp[k] || c.part[k] !== q) { nx += a; ny += b; } }
      nx = (nx / 15) * face; ny /= 15; const l = 127 / Math.hypot(nx, ny, 1); N[j] = 128 + nx * l; N[j + 1] = 128 + ny * l; N[j + 2] = 128 + l; N[j + 3] = 255;
      if (r - 1 === LED) { E[j] = rgb[0] * led; E[j + 1] = rgb[1] * led; E[j + 2] = rgb[2] * led; E[j + 3] = 255; }
    }
    map.needsUpdate = nor.needsUpdate = emi.needsUpdate = true;
  }
  /** 헤드폰의 등: 심장처럼 두 번씩 뛴다 */
  const heart = (t: number) => { const k = frac(t * 0.9); return 0.45 + 0.55 * Math.max(Math.exp(-((k - 0.12) ** 2) / 0.006), 0.7 * Math.exp(-((k - 0.34) ** 2) / 0.008)); };

  /** 왼손이 할 일: 받쳐 쥐기 · 탄창 빼기 · 주머니에서 꺼내기 · 쳐 넣기 · 슬라이드 당기기 (때는 아래의 총 리그와 맞춘다) */
  function offHand(f: CharFrame, G: Gun, pouch: Pt, pull: number): { to: Pt; front: boolean; mag: boolean; open: boolean; rate: number } {
    const hold: Pt = on(G, 0.7, -3.7), carry: Pt = on(G, -3, -11);
    if (act === 'eject' && actT < 0.24) return { to: [pouch[0] + 5, pouch[1] + 4], front: true, mag: false, open: true, rate: 26 };
    if (act === 'grab' && actT < 0.3) return { to: actT < 0.15 ? pouch : carry, front: true, mag: actT > 0.13, open: actT < 0.07, rate: actT < 0.15 ? 34 : 22 };
    if (act === 'insert' && actT < 0.36) {
      const to = actT < 0.05 ? on(G, -3, -12) : actT < 0.13 ? on(G, -2.6, -7.5) : actT < 0.2 ? on(G, -3, -10.5) : actT < 0.27 ? on(G, -2.8, -7.6) : hold;
      return { to, front: true, mag: actT < 0.11, open: actT > 0.13, rate: 60 };
    }
    if (act === 'rack' && actT < 0.36) return { to: actT < 0.25 ? on(G, -1.6 - pull, 1.4) : on(G, -3, -1 - (actT - 0.25) * 28), front: actT < 0.3, mag: false, open: false, rate: 80 };
    if (!f.magIn) return { to: f.grip ? carry : [pouch[0] + 4, pouch[1] + 3], front: true, mag: f.grip, open: !f.grip, rate: 45 };
    return { to: hold, front: false, mag: false, open: false, rate: actT < 0.5 ? 45 : 90 };
  }

  return {
    root, mat,
    update(f, dt, t) {
      const hint = f as CharFrame & Hint;
      if (dead) { dead = false; fireT = hurtT = grabT = actT = landT = 9; ground = true; }

      // 움직인 거리: 화면에서 실제로 옮겨 간 점 (제자리에 세워 두고 보는 뷰어에서는 속도로)
      const rx = round(root.position.x / P); let moved = Number.isNaN(lastX) || Math.abs(rx - lastX) > 60 ? 0 : rx - lastX; lastX = rx;
      still = moved ? 0 : still + dt; if (still > 0.1 && Math.abs(f.vx) > 40 && Math.abs(f.vx) < 400) moved = (f.vx * dt) / P;
      // 돌아서기: 0.1초 동안 앞모습을 거쳐 반대쪽을 본다
      side = f.face; if (side !== face && turn >= 1) turn = 0;
      turn = Math.min(1, turn + dt / 0.095); if (turn >= 0.5) face = side;

      // 있은 일들
      fireT += dt; hurtT += dt; actT += dt; landT += dt; grabT += dt;
      if (f.fired) fireT = 0; if (f.hurt) hurtT = 0; if (f.act) { act = f.act; actT = 0; } if (f.grab && !grabbing) grabT = 0; grabbing = f.grab;
      if (f.ground && !ground) { landT = 0; landK = clamp(-airV / 620, 0.25, 1); badge.kick(5); hair.kick(-14 * landK); pack.kick(-30 * landK); }
      ground = f.ground; airV = ground ? 0 : f.vy;
      // 속도가 지나치게 크면 걸은 것이 아니라 자리를 옮긴 것이다 (다시 시작할 때)
      const v = (f.vx * face) / 150, speed = Math.abs(f.vx), moving = ground && speed > 18 && speed < 400, back = v < -0.05, rising = !ground && f.vy > 260, falling = !ground && f.vy < -160;
      run = damp(run, moving ? 1 : 0, 26, dt); cr = damp(cr, f.crouch ? 1 : 0, 26, dt); if (Math.abs(cr - (f.crouch ? 1 : 0)) < 0.02) cr = f.crouch ? 1 : 0;
      const low = cr > 0.55, up1 = 1 - cr, takedown = grabT < TAKEDOWN_END;
      idleT = ground && !moving && !f.crouch && Math.min(fireT, actT, hurtT, grabT) > 1 ? idleT + dt : 0;

      // 세기: 반동(순간에 튀고 0.15초에 돌아오며 조금 지나친다) · 움찔 · 착지
      const kick = fireT < 0.02 ? 0.6 + fireT * 20 : 1 - smooth((fireT - 0.02) / 0.15) - 0.15 * Math.sin(clamp((fireT - 0.12) / 0.08, 0, 1) * Math.PI);
      const ouch = 1 - smooth(hurtT / 0.3), land = landK * (landT < 0.035 ? smooth(landT / 0.035) : 1 - smooth((landT - 0.035) / 0.15));

      // 조준: 총열은 언제나 판정과 같은 선 위에 있고, 몸이 거기에 맞춘다
      const raw = f.aim === null ? -0.75 : side > 0 ? -f.aim : f.aim - Math.PI, want = clamp(Math.atan2(Math.sin(raw), Math.cos(raw)), -1.57, 1.57);
      aim = f.aim === null ? damp(aim, want, 14, dt) : want; gunY = lerp(27, 13.5, cr);
      reach = damp(reach, f.aim === null ? 8.5 : Math.min(12.5 + cr * 0.5, Math.max(5, (hint.wall ?? 99) / P - 7.5)), 20, dt);
      const up = Math.sin(aim), flat = Math.cos(aim);

      // 다리 · 몸의 들썩임 (걸음의 장면마다 끊어서)
      const g = cr > 0.5 ? LOW : back ? BACK : RUN; if (ground) phase = frac(phase + (moved * face) / g.len);
      const beat = (Math.floor(phase * g.beats) + 0.5) / g.beats, bob = ground ? -Math.cos((beat - (g === RUN ? 0.12 : 0.08)) * Math.PI * 4) * g.bob * run : 0;
      const tune = idleT > 4 ? frac(t * 1.7) : 1; // 오래 서 있으면 헤드폰의 노래에 맞춰 발끝과 고개를 까딱인다
      const breathe = Math.sin(t * (f.hp < 0.6 ? 3.4 : 2)) > 0.15;
      let hx = -4 * cr + (back ? run : 0) - ouch * 1.6, hy = lerp(17, 6.4, cr) + bob - land * 5 - ouch + (rising ? 1 : 0);
      let lean = lerp(0.6, 6, cr) + (back ? -1.5 : 2.6 * up1) * run - kick * 1.6 - ouch * 4 + (up > 0 ? -3.4 : -2) * up * up1 + (ground ? 0 : rising ? 1 : falling ? -0.5 : 1.6);
      const legTo = (ft: Foot, i: 0 | 1) => {
        let x = (i ? lerp(4, -8, cr) : lerp(-3, 5, cr)) + (i ? 1 : -1) * land * 1.5 * up1, y = 0, a = i ? (low ? -0.5 : 0) : tune < 0.45 ? 0.45 : 0;
        if (run > 0.02) { step(g, phase, i * 0.5, foot); const k = run > 0.9 ? 1 : run; x = lerp(x, foot.x, k); y = foot.y * k + (k < 1 ? Math.sin(k * Math.PI) * 1.5 * i : 0); if (k > 0.5) a = foot.a; }
        if (!ground) {
          // 솟을 때는 한 무릎을 올리고, 꼭대기에서는 둘 다 접고, 떨어질 때는 땅을 찾아 뻗는다
          const [tx, ty, ta] = rising ? (i ? [-7, 1, -1.1] : [4, 7, -0.4]) : falling ? (i ? [-6, 2, -0.5] : [6, 3, 0.45]) : i ? [-7, 6, -1.7] : [5, 8, 0];
          const k = 1 - Math.exp(-22 * dt);
          x = lerp(ft.x, tx, k); y = lerp(ft.y, ty, k); a = ta;
        }
        ft.x = x; ft.y = Math.max(0, y); ft.a = a;
      };
      legTo(near, 0); legTo(far, 1);

      // 총 · 두 손
      const pull = act !== 'rack' || actT > 0.3 ? 0 : 3.4 * (actT < 0.09 ? smooth(actT / 0.09) : 1 - smooth((actT - 0.21) / 0.08));
      const cycle = fireT < 0.045 ? 3.2 * smooth(fireT / 0.03) : 3.2 * clamp(1 - (fireT - 0.045) / 0.08, 0, 1), wrist = act === 'eject' && actT < 0.24 ? Math.sin(smooth(actT / 0.24) * Math.PI) : 0;
      const slam = act === 'insert' ? tap(actT, 0.12, 0.05) + 0.6 * tap(actT, 0.25, 0.05) : 0, len = turn < 1 ? 1 - 0.65 * Math.sin(turn * Math.PI) * flat : 1;
      const arms = (reach - kick * 3.2 - ouch * 3 - wrist * 1.5 + (pull > 0.5 ? 0.8 : 0)) * len;
      let G: Gun = {
        x: flat * arms, y: gunY + up * arms + slam * 1.6 + wrist, a: aim + kick * 0.42 + ouch * 0.4 + wrist * 0.6 + slam * 0.14 + (pull ? 0.08 : 0),
        slide: Math.max(pull, cycle, hint.open ? 2.6 : 0), len, mag: f.magIn,
      };
      const o = offHand(f, G, [hx + lean * 0.1 + 2, hy + 1], pull); if (ouch > 0.35) { o.to = [G.x + 1, G.y - 9]; o.open = true; }
      const drop: Pt | null = act === 'eject' && actT < 0.2 && !f.magIn ? on(G, -3, -6) : null; if (drop) { drop[0] += actT * 10; drop[1] = Math.max(5, drop[1] - 675 * actT * actT); }
      let headY = -land * 1.6 - cr * 2 - (tune < 0.3 ? 1 : 0), swing = 0;
      if (takedown) {
        const q = keys(grabT, TAKEDOWN), slamDown = grabT > 0.3 && grabT < 0.45; [lean, hx, hy] = q; G = { ...G, x: q[3], y: q[4], a: q[5], slide: 0 };
        Object.assign(o, { to: [q[6], q[7]], front: grabT < 0.44, mag: false, open: grabT < 0.06, rate: 200 }); if (slamDown) headY -= 2;
        near.x = lerp(near.x, slamDown ? -5 : -4, 0.9); far.x = lerp(far.x, 8, 0.9); near.a = -0.5; far.a = 0; swing = grabT > 0.172 && grabT < 0.25 ? clamp((grabT - 0.17) / 0.05, 0.1, 1) : 0;
      }
      const hk = 1 - Math.exp(-o.rate * dt); ox += (o.to[0] - ox) * hk; oy += (o.to[1] - oy) * hk; if (!o.front && Math.hypot(ox - o.to[0], oy - o.to[1]) < 1.5) [ox, oy] = o.to;

      // 늦게 따라오는 것들: 사원증 · 머리카락 · 배낭
      badge.step(clamp(-v * 0.75 - (ground ? 0 : 0.15), -1, 1) + bob * 0.08, dt); hair.step(clamp(-v * 1.1, -1.2, 1.2) + kick * 0.8, dt); pack.step(bob * 0.7 + (ground ? 0 : falling ? 2 : -1), dt);
      blink -= dt; if (blink < -0.11) blink = 1.6 + frac(t * 7.31) * 3;

      last = {
        hx, hy, lean, low, squash: low ? 0 : round(clamp(cr * 6 + land * 3 + ouch + (breathe || run > 0.3 || !ground ? 0 : 1), 0, 6)), front: turn > 0.3 && turn < 0.72 && !low && !takedown,
        headX: -0.5 - kick - ouch * 1.6 - cr * 0.7, headY, tilt: clamp(round(aim / 0.42 + kick * 0.5 + ouch * 1.4), -2, 2) * (low ? 0.6 : 1), eye: ouch > 0.15 ? 'ouch' : blink < 0 ? 'shut' : 'open',
        hair: clamp(hair.x, -1.4, 1.4), near, far, knee: low && run > 0.4 ? 3 : 1.9, gun: G, hand: on(G, -1.7, -3.1), off: { x: ox, y: oy, front: o.front, mag: o.mag, open: o.open },
        float: !ground && f.vy < -200, pack: clamp(pack.x, -1.4, 1.6), badge: badge.x, pouch: act === 'grab' && actT < 0.18, drop, smear: swing,
      };
      draw(c, last); upload(heart(t));
    },

    // 총구는 반동 · 장전 동작과 상관없이 판정과 같은 선 위에 있다
    muzzle(out) {
      root.updateWorldMatrix(true, false); const k = reach + 7;
      return out.set(Math.cos(aim) * k * side * P, (gunY + Math.sin(aim) * k) * P, 1).applyMatrix4(root.matrixWorld);
    },

    // 맞은 자세 → 총을 놓치며 무릎을 꿇고 → 탄이 날아간 쪽으로 넘어간다. 마지막에 헤드폰의 등이 꺼진다
    die(k, dir) {
      const p = last; if (!p) return;
      if (!dead) { dead = true; fall = dir * face > 0 ? 1 : -1; }
      const s = k * 0.9, down = smooth((s - 0.08) / 0.2), slump = smooth((s - 0.16) / 0.2), over = round(clamp((s - 0.4) / 0.2, 0, 1) * 6) / 6, flat = over >= 1, prone = fall > 0;
      const hop = flat ? round(2 * Math.max(0, Math.sin(clamp((s - 0.61) / 0.12, 0, 1) * Math.PI))) : 0, hy = lerp(Math.min(17, p.hy), 8, down), hx = -1;
      const body: Pose = {
        ...p, hx, hy, lean: lerp(-4 * fall, 3, slump) * (1 - over * 0.7), squash: round(Math.max(p.low ? 6 * (1 - slump) : 0, slump * 2) * (1 - over)), low: false, front: false,
        headX: -0.5 + slump, headY: -round(slump), tilt: lerp(fall < 0 ? 2 : 1, flat ? 0 : -2, slump), eye: s < 0.36 ? 'ouch' : 'shut', hair: 0, float: over > 0 && !flat, gun: null,
        hand: [lerp(p.hand[0], flat ? 2.5 : 4, slump), lerp(p.hand[1], hy + (flat ? 6 : 1), slump)],
        off: { x: lerp(p.off.x, flat ? 3 : 6, slump), y: lerp(p.off.y, hy + (flat ? 9 : 2), slump), front: false, mag: false, open: true },
        pack: 0, badge: lerp(0.4, -0.2, slump), pouch: false, drop: null, smear: 0,
      };
      // 넘어가면 엉덩이가 바닥에 닿고 다리가 뻗는다. 엎어지면 배낭이 위로, 뒤로 넘어가면 등 밑으로 온다
      const cy = lerp(hy, prone ? 6.5 : 7.5, over) + hop, lie = over > 0.5;
      const foot2 = (f: Foot, kneel: number, end: number, a: number, b: number): Foot => ({ x: lerp(f.x, lerp(kneel, end, over), down), y: lerp(f.y, 0, down) + hop, a: lie ? b : down * a });
      c.clear();
      leg(c, hx + 1, cy, prone ? foot2(p.far, -4, -12, -0.5, -1.7) : foot2(p.far, -4, 14, -0.5, 0.45), true);
      leg(c, hx - 0.5, cy, prone ? foot2(p.near, -7, -15, -1.1, -1.7) : foot2(p.near, -7, 9, -1.1, 0), false);
      top.clear(); upper(top, body); c.stamp(top, hx, hy, (-fall * over * Math.PI) / 2, hx + (prone ? 0 : 1), cy);
      // 손에서 놓친 총: 한 번 뒤집혀 바닥에 눕는다
      const g = p.gun ?? { x: 12, y: 27, a: 0, slide: 0, len: 1, mag: true }, gt = Math.max(0, s - 0.08), gk = clamp(gt / 0.24, 0, 1);
      gun(c, { ...g, x: g.x + gk * (prone ? 21 : 13), y: Math.max(1, g.y + 25 * gt - 675 * gt * gt), a: lerp(g.a, -Math.PI, gk), slide: 0, len: 1 });
      upload(s < 0.45 ? 1 : s > 0.8 ? 0 : frac(s * 14) > 0.5 ? 0.8 : 0.1);
    },
    dispose() { mat.dispose(); geo.dispose(); map.dispose(); nor.dispose(); emi.dispose(); },
  };
}
