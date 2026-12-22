// 보스 머지 지옥: 배포 셋의 가지(굵은 케이블)가 하나로 엉긴 덩어리. 주황 머리(HEAD)와 칙칙한 초록 머리(theirs)가 한 몸에서 다투고,
// 그 둘을 조용히 휘감은 것은 세 번째 가지, 하늘색 케이블이다 (주황 = 마루, 초록 = 나래, 하늘색 = 한 선배).
// 커밋 점은 눈이 되어 주인공을 좇고, 허리에는 충돌 표시(<<<<<<< ======= >>>>>>>)가 네온 고리로 돈다.
// 쏘기 전: 두 머리가 뒤로 젖혀지며 입 앞에 빛이 뭉친다 → 쏠 때 함께 앞으로 내리찍는다.
// 체력이 줄면 끊어진 케이블이 채찍처럼 날뛰고, 쓰러질 때는 한가운데가 찢어져 하늘색 줄만 마지막까지 바닥에 남는다.
import * as THREE from 'three';
import { P } from '../pixel.ts';
import type { CharModel } from './types.ts';
import { clamp, damp, lerp, smooth, Spring } from './pose.ts';
import { along, hash, Ink, ramp, rgb, sprite, type Rgb } from './bosses-ink.ts';

const ORANGE = ramp('#4d1c14', '#9c4122', '#e47d3a', '#ffc38c'),
  GREEN = ramp('#12261f', '#2c4a38', '#56805a', '#a2c08c');
const STEEL = ramp('#15172a', '#2c3150', '#4e587f', '#8b9ac4'),
  SKY = ramp('#11263f', '#245a86', '#4a9ccc', '#a9e0fa'),
  DARK = ramp('#0b0b14', '#171827', '#25273c', '#3c4059');
const ARC = rgb('#a9ecff'),
  WHITE = rgb('#ffffff'),
  HOT = rgb('#ffb066'),
  LIME = rgb('#c4f59a'),
  NEON_O = rgb('#ff9a4d'),
  NEON_G = rgb('#8fd879'),
  NEON_W = rgb('#f3e8ff'),
  INK = rgb('#0c0a14'),
  FLESH = ramp('#2b0a1a', '#641a33', '#a03350', '#e8788c');

const CREAM = ramp('#b98f6a', '#ffe9bd');
const MAW = ramp('#1c0410', '#3a0a1c', '#5e1430', '#8a2440');
/** 고리에 도는 글자 (3 × 5) */
const GLYPH: Record<string, string> = {
  '<': '..#.#.#...#...#',
  '>': '#...#...#.#.#..',
  '=': '...###...###...',
  H: '#.##.#####.##.#',
  E: '####..##.#..###',
  A: '.#.#.#####.##.#',
  D: '##.#.##.##.###.',
  T: '###.#..#..#..#.',
  I: '###.#..#..#.###',
  R: '##.#.###.#.##.#',
  S: '.###...#...###.',
};

/** 머리 색: 1 = 그늘 … 5 = 빛 */
const OP = { '1': '#4d1c14', '2': '#9c4122', '3': '#e47d3a', '4': '#ffc38c', '5': '#ffe6c9' },
  GP = { '1': '#12261f', '2': '#2c4a38', '3': '#56805a', '4': '#a2c08c', '5': '#d7e6b8' };
/** HEAD: 뿔 달린 각진 머리 (오른쪽을 본다, 목은 왼쪽 아래) */
const HEAD_UP = sprite(
  [
    '444.................',
    '.23444...4444.......',
    '..1233444333344444..',
    '442.233333333333345.',
    '.2344333333333333345',
    '..122333kkkkk3333334',
    '..12333kkkkkkk333kk4',
    '.112333kkkkkkk333333',
    '.1122333kkkkk3333322',
    '.1122223333333222222',
    '..112222222222222211',
    '...11w111w11w111w11.',
    '.....w...w..w...w...',
    '.....w......w.......',
  ],
  5,
  9,
  { pal: OP },
);
const HEAD_JAW = sprite(
  ['...w....w....w..w..', '.11w2...w2...w2.w2.', '1122322222222222233', '.112222222222222222', '..1111222222222211.', '.....11111111111...'],
  3,
  3,
  { pal: OP },
);
/** theirs: 눈 하나가 머리의 절반인 뭉툭한 머리 */
const THEIR_UP = sprite(
  [
    '......4444444......',
    '....44333333344....',
    '...4333kkkkkk3344..',
    '.44333kkkkkkkk3334.',
    '433333kkkkkkkk33334',
    '233333kkkkkkkk33333',
    '123333kkkkkkkk33333',
    '1223333kkkkkk333k3k',
    '1122333333333333333',
    '.112222222222222222',
    '..11222222222222221',
    '....w...w....w..w..',
  ],
  5,
  8,
  { pal: GP },
);
const THEIR_JAW = sprite(
  ['....w....w....w....', '..11w22..w22..w22..', '.112w2322w2222w2233', '.112222222222222223', '..1122222222222222.', '....1111111111111..'],
  3,
  3,
  { pal: GP },
);
const PLUG = sprite(['nlll.', 'nnnll', 'dnndn', 'YdYdY'], 2, 3, {});

/** 몸의 눈 (커밋 점): 자리, 크기, 홍채 색 */
const EYES: { x: number; y: number; r: number; c: Rgb }[] = [
  { x: 0, y: 20, r: 3.6, c: rgb('#4fb4ea') },
  { x: -10.5, y: 15.5, r: 2.4, c: rgb('#6fae5c') },
  { x: 11, y: 14.5, r: 2.6, c: rgb('#ff8a3d') },
  { x: -6, y: 26, r: 1.9, c: rgb('#4fb4ea') },
  { x: 14, y: 21.5, r: 1.9, c: rgb('#6fae5c') },
  { x: -15, y: 9, r: 1.9, c: rgb('#ff8a3d') },
  { x: 5, y: 9.5, r: 1.9, c: rgb('#6fae5c') },
];
const RING = '<<<<<<< HEAD ======= >>>>>>> THEIRS ',
  RN = RING.length * 4,
  FEET = [-21, -9, 8, 21];

export function makeMerge(): CharModel {
  const k = new Ink(112, 72, '#ff8a3d', 4200),
    root = new THREE.Group();
  root.add(k.mesh);
  k.mesh.position.z = -5;
  const recoil = new Spring(0, 170, 11),
    slam = new Spring(0, 200, 17),
    hx = [new Spring(12, 150, 17), new Spring(-8, 130, 16)],
    hy = [new Spring(37, 150, 17), new Spring(42, 130, 16)];
  const feet = FEET.map(x => ({ x, from: x, to: x, k: 1 })),
    jaw = [0, 0],
    tilt = [0, 0],
    flip = [false, false];
  let face: 1 | -1 = 1,
    sq = 1,
    tear = 0,
    wind = 0,
    alert = 0,
    rot = 0,
    hp = 1,
    blink = 0,
    sac = 0,
    sacT = 4,
    spit = 9,
    walk = 0,
    time = 0,
    orb = 0,
    aimX = 1,
    aimY = 0,
    lx = 1,
    ly = 0,
    hurtT = 0;

  /** 충돌 표시 고리 (front: 몸 앞쪽 반 · 뒤쪽 반). gap 이 있으면 끊어져 벌어진다 */
  const ring = (front: boolean, gap = 0) => {
    const f = k.face;
    k.face = 1;
    const weak = hp < 0.34;
    let was = 99;
    for (let i = 0; i < RN; i++) {
      const th = (i / RN) * Math.PI * 2 + rot,
        c = Math.cos(th);
      if (c > 0 !== front) continue;
      const x = Math.round(Math.sin(th) * (23 + gap)),
        g = i >> 2,
        ch = RING[g];
      if (x === was) continue;
      was = x;
      const y = Math.round(12.5 - c * 4.5 + Math.sin(time * 1.7) * 0.6),
        col = g < 12 ? NEON_O : g < 21 ? NEON_W : NEON_G;
      if (weak && hash(g * 3.1 + Math.floor(time * 9)) < 0.22) continue;
      if (gap > 0 && g > 12 && g < 21) continue;
      if (front) for (let j = -1; j < 6; j++) k.dim(x, y + j, 0.3);
      const bits = GLYPH[ch];
      if (bits) for (let r = 0; r < 5; r++) if (i % 4 < 3 && bits[r * 3 + (i % 4)] === '#') k.put(x, y + 4 - r, col, front ? 1.6 : 0.35);
    }
    k.face = f;
  };
  /** 눈알: 흰자 · 홍채 · 동자가 (lx, ly) 를 본다. lid 0 = 뜸, 1 = 감음 */
  const eye = (x: number, y: number, r: number, c: Rgb, lid: number, glow = 0.55, slant = 0) => {
    const R = Math.ceil(r) + 1,
      px = x + lx * (r - 1.1),
      py = y + ly * (r - 1.1);
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++) {
        const cx = Math.floor(x) + i,
          cy = Math.floor(y) + j,
          dx = cx + 0.5 - x,
          dy = cy + 0.5 - y,
          d = Math.sqrt(dx * dx + dy * dy);
        if (d > r + 0.9) continue;
        if (d > r) {
          k.dim(cx, cy, 0.16);
          continue;
        }
        if (dy > r * (1 - 2 * lid) - slant * (dx + r) * 0.42 || dy < -r * (1.1 - lid)) {
          k.put(cx, cy, dy > 0 ? STEEL[1] : DARK[2], 0, (dx / r) * 0.5, (dy / r) * 0.5);
          continue;
        }
        const q = Math.hypot(cx + 0.5 - px, cy + 0.5 - py),
          ir = Math.max(0.9, r * 0.52);
        if (q < ir * 0.55 || (r < 2.2 && q < 0.75)) k.put(cx, cy, INK, 0);
        else if (q < ir + 0.35) k.put(cx, cy, c, glow * 1.7);
        else k.put(cx, cy, dy > r * 0.3 || dx < -r * 0.45 ? CREAM[0] : CREAM[1], glow);
      }
  };
  /** 케이블 뿌리 발 */
  const leg = (i: number) => {
    const f = feet[i],
      hipX = i < 2 ? -8 + i * 4 : 5 + (i - 2) * 4,
      up = Math.sin(clamp(f.k, 0, 1) * Math.PI) * 5,
      s = Math.sign(FEET[i]);
    k.tube([hipX, 11, (hipX + f.x) / 2 + s * 3, 12 + up, f.x - s * 0.5, 7 + up, f.x, 2 + up], 2.9, 2, STEEL, { band: 3, wide: 1 });
    k.stamp(PLUG, f.x + (s < 0 ? -1 : 0), up, { flip: s < 0 });
  };
  /** 끊어진 케이블 채찍 */
  const whip = (x: number, y: number, a: number, n: number, col: readonly Rgb[], seed: number, wild: number) => {
    const p = [x, y];
    let ang = a;
    for (let i = 1; i <= n; i++) {
      ang = a + (Math.sin(time * (5 + seed) - i * 0.9 + seed * 7) * 0.32 * wild * i) / 2;
      x += Math.cos(ang) * 4;
      y = Math.max(1.5, y + Math.sin(ang) * 4);
      p.push(x, y);
    }
    k.tube(p, 1.7, 1.1, col, { band: 3 });
    const on = hash(Math.floor(time * 17) + seed * 31);
    k.put(Math.floor(x), Math.floor(y), HOT, 1.2);
    if (on > 0.35) spark(x, y, on > 0.7 ? 3 : 2, seed);
  };
  const spark = (x: number, y: number, r: number, seed: number) => {
    const q = Math.floor(time * 17) + seed * 13;
    k.put(Math.floor(x), Math.floor(y), WHITE, 4);
    for (let i = 0; i < 4; i++) {
      const a = hash(q + i * 3.7) * 6.28,
        d = 1 + hash(q + i * 9.1) * r;
      k.put(Math.floor(x + Math.cos(a) * d), Math.floor(y + Math.sin(a) * d), ARC, 3);
    }
  };
  /** 번개: 두 점을 잇는 꺾인 줄 */
  const bolt = (x0: number, y0: number, x1: number, y1: number, amp: number, c: Rgb, seed: number) => {
    const q = Math.floor(time * 20) * 7 + seed;
    let px = x0,
      py = y0;
    for (let i = 1; i <= 4; i++) {
      const u = i / 4,
        e = i < 4 ? amp : 0,
        x = lerp(x0, x1, u) + (hash(q + i) - 0.5) * e,
        y = lerp(y0, y1, u) + (hash(q + i * 5.3) - 0.5) * e;
      k.seg(px, py, x, y, c, 1.7);
      px = x;
      py = y;
    }
  };

  /** 목: 주름진 굵은 케이블 + 감긴 가는 선 + 머리와 이어지는 쇠고리 */
  const neck = (p: number[], r0: number, r1: number, col: readonly Rgb[], wrap: readonly (readonly Rgb[])[]) => {
    k.tube(p, r0, r1, col, { band: 3, wide: 1.1 });
    for (let i = 0; i < 3; i++) {
      const u = 0.5 + i * 0.15,
        a = along(p, u),
        b = along(p, u + 0.075),
        r = lerp(r0, r1, u) + 0.3;
      k.tube([a[0] - a[3] * r, a[1] + a[2] * r, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[0] + b[3] * r, b[1] - b[2] * r], 1.2, 1.2, wrap[i], { line: 0.4 });
    }
    const c = along(p, 0.93),
      e = along(p, 1);
    k.tube([c[0], c[1], e[0], e[1]], r1 + 0.9, r1 + 0.9, STEEL, { band: 2, wide: 0.9 });
  };
  const headAt = (i: 0 | 1, x: number, y: number, open: number, lid: number) => {
    const fl = flip[i],
      s = fl ? -1 : 1,
      o = Math.round(open * 6),
      rt = Math.abs(tilt[i]) > 0.08 ? tilt[i] * s : 0,
      cs = Math.cos(rt),
      sn = Math.sin(rt),
      at = (a: number, b: number): [number, number] => [x + a * s * cs - b * sn, y + a * s * sn + b * cs];
    const [jx, jy] = at(-open * 1.5, -2 - o);
    if (o > 1) {
      const [a0, b0] = at(1, -1 - o * 0.5),
        [a1, b1] = at(9, -1.5 - o * 0.5);
      k.tube([a0, b0, a1, b1], o * 0.5 + 1, o * 0.45, MAW, { glow: 0.35 });
    }
    k.stamp(i ? THEIR_JAW : HEAD_JAW, jx, jy, { flip: fl, rot: rt - (open > 0.6 ? s * 0.22 : 0) });
    k.stamp(i ? THEIR_UP : HEAD_UP, x, y, { flip: fl, line: 0.18, rot: rt });
    const ox = lx,
      a = hurtT > 0 ? 1 : lid;
    if (fl) lx = -Math.abs(lx);
    const e = at(i ? 5 : 5.4, i ? 3.5 : 2),
      sl = fl ? -1 : 1;
    if (i) eye(e[0], e[1], 3.6, rgb('#6db33f'), a, 0.42, alert * 0.9 * sl);
    else eye(e[0], e[1], 2.9, rgb('#ff5a1f'), a, 0.5, (0.35 + alert * 0.65) * sl);
    lx = ox;
  };

  const draw = () => {
    k.clear(face);
    const b = Math.sin(time * 2.1) * 0.7,
      b2 = Math.sin(time * 1.3 + 1) * 0.8,
      back = recoil.x * -1,
      sway = Math.sin(time * 0.9) * 0.6 + walk * Math.sin(time * 7) * 0.5,
      X = (x: number) => x + back + sway,
      sl = slam.x;
    const hurtLevel = hp < 0.34 ? 2 : hp < 0.67 ? 1 : 0,
      H = [
        [X(hx[0].x + sl * 8), hy[0].x - sl * 4],
        [X(hx[1].x + sl * 11), hy[1].x - sl * 4],
      ];
    if (hurtLevel) {
      whip(X(-12), 22, 2.5, 4, GREEN, 1.3, hurtLevel);
      if (hurtLevel > 1) {
        whip(X(-15), 14, 3.0, 4, SKY, 2.7, 1.6);
        whip(X(3), 27, 1.5, 4, STEEL, 4.1, 1.8);
      }
    }
    if (!tear) ring(false);
    // 세 번째 가지의 끝: 뒤에서 말없이 고개를 든 플러그
    {
      const q = Math.sin(time * 1.1) * 2,
        tx = X(-24) + q,
        ty = 31 + Math.sin(time * 1.6) * 1.5;
      k.tube([X(-13), 9, X(-21), 13, X(-25) - q * 0.5, 22, tx, ty], 2.4, 1.8, SKY, { band: 6, wide: 1.2 });
      k.stamp(PLUG, tx, ty + 3, { rot: 2.7 - q * 0.08 });
    }
    leg(0);
    leg(3);
    // 어두운 속살: 케이블 사이가 비지 않게
    for (let y = 3; y < 30; y++)
      for (let x = -19; x < 19; x++) {
        const dx = (x + 0.5) / 16.5,
          dy = (y + 0.5 - 16.5) / (12.4 + b * 0.4);
        if (dx * dx + dy * dy < 1) k.put(Math.round(X(x)), y, DARK[(x * 3 + y * 5) % 7 ? 0 : 1], 0, dx * 0.7, dy * 0.7);
      }
    k.tube([X(-3), 27 + b, X(-14), 23 + b, X(-17.5), 13, X(-11), 5, X(2), 4], 3.1, 2.6, STEEL, { band: 5 });
    k.tube([X(4), 27 + b2, X(14), 23, X(17), 13, X(12), 5, X(-1), 4], 2.8, 2.6, STEEL, { band: 4 });
    // theirs 의 가지: 오른쪽 아래에서 왼쪽 위 목으로
    const [ax, ay] = H[1],
      fb = flip[1] ? -1 : 1;
    neck([X(15), 6, X(8), 10 + b2, X(-1), 17, X(-8), 23 + b, lerp(X(-10), ax, 0.4) - 4 * fb, 31 + b, ax - 4 * fb, ay - 4, ax, ay - 1], 3.8, 3.4, GREEN, [
      SKY,
      ORANGE,
      SKY,
    ]);
    headAt(1, ax, ay, jaw[1], blink > 0 && blink < 0.09 ? 1 : 0.06);
    if (orb > 0.25) bolt(ax + 12, ay - 5 + tilt[1] * 9, 10.5 + aimX * 10, 34.6 + aimY * 10, 6, NEON_G, 2);
    k.tube([X(-17), 14 + b, X(-8), 21.5, X(4), 25 + b2, X(15), 19, X(17), 11], 2.7, 2.4, SKY, { band: 6, wide: 1.2 });
    k.tube([X(-13), 7, X(-4), 12 + b, X(6), 6 + b2, X(15), 10], 2.4, 2.1, DARK, {});
    // HEAD 의 가지: 왼쪽 아래에서 오른쪽 위 목으로 (한가운데서 엇갈린다)
    const [ox, oy] = H[0],
      fa = flip[0] ? -1 : 1;
    neck([X(-15), 6, X(-8), 11 + b, X(0), 15.5, X(7), 21 + b2, lerp(X(11), ox, 0.45) - 2 * fa, 28 + b2, ox - 4 * fa, oy - 4, ox, oy - 1], 4, 3.5, ORANGE, [
      GREEN,
      SKY,
      SKY,
    ]);
    k.tube([X(-17), 12, X(-9), 6 + b2, X(2), 8, X(9), 5, X(16), 8], 2.5, 2.2, SKY, { band: 6, wide: 1.2 });
    // 새끼 버그 주머니: 때가 되면 부풀었다가 등 뒤로 뱉는다
    const sw = 1 + sac * 0.55,
      sx = X(-16),
      sy = 19 + b;
    k.tube([sx - 0.2, sy - 0.6, sx + 0.2, sy + 0.6], 3.6 * sw, 3.6 * sw, FLESH, {});
    const kick = Math.sin(time * (5 + sac * 22)) * (0.4 + sac);
    k.put(Math.floor(sx - 2 + kick), Math.floor(sy), rgb('#ffe3e0'), 1.4 + sac);
    k.put(Math.floor(sx + 1 + kick), Math.floor(sy), rgb('#ffe3e0'), 1.4 + sac);
    if (spit < 0.45)
      for (let i = 0; i < 6; i++) {
        const u = spit / 0.32 - i * 0.09;
        if (u > 0 && u < 1.15) {
          const gx = lerp(sx - 3, -29, u) + (i % 2),
            gy = Math.max(0, lerp(sy, 2, u * u) + Math.sin(u * 3.1) * 6 - (i % 3));
          k.rect(Math.floor(gx), Math.floor(gy), i < 3 ? 3 : 2, i < 3 ? 3 : 2, FLESH[(i % 2) + 2], 0.7);
        }
      }
    for (const [i, e] of EYES.entries()) {
      const w = (time * 0.31 + i * 0.37) % 1,
        dead = hurtLevel > 1 && i % 3 === 1;
      eye(X(e.x) + (i % 2 ? b : b2) * 0.6, e.y + (i % 2 ? b2 : b) * 0.6, e.r, e.c, hurtT > 0 || dead ? 0.8 : w < 0.035 ? 0.9 : 0.04, 0.22 + 0.16 * alert);
    }
    leg(1);
    leg(2);
    headAt(0, ox, oy, jaw[0], blink > 0.4 && blink < 0.49 ? 1 : 0.05);
    if (!tear) ring(true);
    if (hurtLevel > 1) {
      whip(X(12), 20, 0.5, 4, ORANGE, 5.9, 1.7);
      if (hash(Math.floor(time * 11)) > 0.6) spark(X(-3), 24, 4, 8);
    }
    // 입 앞에 뭉치는 빛
    if (orb > 0.03) {
      const cx = 10.5 + aimX * 10,
        cy = 34.6 + aimY * 10,
        r = 0.8 + orb * 2.8 + Math.sin(time * 40) * 0.35 * orb,
        m0 = along([ox, oy, ox + 11, oy - 3 - jaw[0] * 3 + tilt[0] * 9], 1);
      if (orb > 0.25) bolt(m0[0], m0[1], cx, cy, 5, NEON_O, 1);
      for (let i = 0; i < 8; i++) {
        const a = i * 0.8 + hash(i) * 3,
          u = 1 - ((time * 1.6 + hash(i * 3)) % 1),
          d = r + 1 + u * 9;
        k.put(Math.floor(cx + Math.cos(a) * d), Math.floor(cy + Math.sin(a) * d), i % 2 ? HOT : LIME, 1.6);
      }
      for (let j = -5; j <= 5; j++)
        for (let i = -5; i <= 5; i++) {
          const d = Math.hypot(i + 0.5, j + 0.5);
          if (d < r) k.put(Math.floor(cx) + i, Math.floor(cy) + j, d < r * 0.5 ? WHITE : (Math.atan2(j, i) * 1.27 + time * 14 + 8) % 2 < 1 ? NEON_O : NEON_G, 1.7);
        }
      k.light(cx, cy, 6 + orb * 6, HOT, orb * 0.5, 0.2);
    }
    if (tear) {
      // 가운데가 톱니처럼 찢어져 두 가지가 따로 쓰러진다
      const e = smooth((tear - 0.1) / 0.55),
        sep = e * 13,
        ang = e * e * 0.95,
        jag = (y: number) => {
          const m = ((y % 6) + 6) % 6;
          return m < 3 ? m - 1 : 4 - m;
        },
        cs = Math.cos(ang),
        sn = Math.sin(ang),
        hot = 2.6 * (1 - tear);
      for (let y = 0; y < 60; y++) for (let i = -1; i <= 1; i++) if (k.has(jag(y) + i, y)) k.put(jag(y) + i, y, i ? HOT : WHITE, hot);
      k.remap((x, y, o) => {
        for (const s of [1, -1]) {
          const px = s * 12,
            dx = x + 0.5 - px - s * sep,
            dy = y + 0.5 - 1,
            sx = dx * cs - s * dy * sn + px,
            sy = s * dx * sn + dy * cs + 1;
          if (s * (sx - jag(Math.floor(sy)) - 0.5) >= 0) {
            o[0] = sx;
            o[1] = sy;
            return true;
          }
        }
        return false;
      });
      if (e > 0.02 && e < 0.55)
        for (let i = 0; i < 4; i++) {
          const h = 8 + i * 6,
            q = Math.max(0.6, 1.8 - e * 2.4),
            fx = (s: number) => s * (12 + sep - 12 * cs + (h - 1) * sn),
            fy = 1 + 12 * sn + (h - 1) * cs;
          if (e < 0.3 + i * 0.07) k.tube([fx(-1), fy, 0, fy - e * 12, fx(1), fy], q, q, [ORANGE, GREEN, ORANGE, SKY][i], { line: 1 });
          else spark(fx(i % 2 ? 1 : -1), fy, 4, i);
        }
      // 셋째 가지는 마지막에 풀려 바닥에 눕는다
      if (e > 0.45) {
        const u = smooth((tear - 0.38) / 0.2),
          h = (x: number) => 1.6 + (1 - u) * (14 - Math.abs(x) * 0.7);
        k.tube([-17, h(17), -7, h(7), 2, h(2) + 0.8, 10, h(10), 18, h(18)], 2.1, 1.9, SKY, { band: 6, wide: 1.2 });
      }
      const g = e * 24;
      if (tear < 0.75) {
        ring(false, g);
        ring(true, g);
      }
      for (let i = 0; i < 5; i++)
        if (hash(Math.floor(time * 14) + i * 5) > 0.55) spark((hash(i + Math.floor(time * 7)) - 0.5) * (20 + sep * 2), 4 + hash(i * 7 + Math.floor(time * 7)) * 26, 4, i);
    }
    k.pool(root, orb > 0.08 ? HOT : tear ? NEON_W : NEON_G, tear ? 0.5 * Math.max(0, 1 - tear * 1.6) : 0.1 + orb * 0.5, 130 + orb * 50);
    if (sq < 1)
      k.remap((x, y, o) => {
        o[0] = (x + 0.5) / sq;
        o[1] = y;
        return true;
      });
  };

  return {
    root,
    mat: k.mat,
    update(f, dt, t) {
      time = t;
      hp = f.hp;
      const v = (f.vx * f.face) / P;
      alert = damp(alert, f.alert ? 1 : 0, 7, dt);
      walk = damp(walk, Math.abs(f.vx) > 6 ? 1 : 0, 9, dt);
      if (f.face !== face) {
        sq -= dt * 9;
        if (sq < 0.35) {
          face = f.face;
          sq = 0.36;
          for (const q of feet) {
            q.x = -q.x;
            q.k = 1;
          }
          feet.reverse();
        }
      } else sq = Math.min(1, sq + dt * 8);
      rot += dt * (0.55 + 0.5 * wind) * (hp < 0.34 ? 2.6 : hp < 0.67 ? 1.6 : 1);
      blink = ((t * 0.27) % 1) * 3;
      hurtT = Math.max(0, hurtT - dt);
      if (f.hurt) {
        hurtT = 0.16;
        recoil.kick(26);
        hy[0].kick(60);
        hy[1].kick(80);
      }
      const aiming = f.aim !== null;
      wind = aiming ? Math.min(1, wind + dt / 0.85) : damp(wind, 0, 14, dt);
      orb = aiming ? smooth(wind) : 0;
      if (f.fired) {
        slam.kick(34);
        recoil.kick(10);
        wind = 0;
        orb = 0;
      }
      slam.step(0, dt);
      recoil.step(0, dt);
      if (f.aim !== null) {
        aimX = Math.cos(f.aim) * f.face;
        aimY = -Math.sin(f.aim);
      }
      const la = f.aim ?? (f.face > 0 ? 0.12 : Math.PI - 0.12),
        jit = hp < 0.34 ? 1.6 : 1;
      lx = damp(lx, clamp(Math.cos(la) * f.face * (alert > 0.5 ? 1 : Math.sin(t * 0.7)), -1, 1), 12, dt);
      ly = damp(ly, -Math.sin(la), 12, dt);
      // 평소에는 두 머리가 서로를 물어뜯고, 주인공을 보면 함께 앞을 본다
      const quarrel = 1 - alert,
        sn = Math.sin(t * 2.3),
        snap = Math.max(0, Math.sin(t * 2.3 + 0.6)) ** 6,
        w = smooth(wind);
      flip[0] = quarrel > 0.5;
      flip[1] = false;
      const tx0 = lerp(13, 2, w) * alert + quarrel * (15 - snap * 5),
        ty0 = lerp(34 + Math.sin(t * 1.7) * 1.4, 37, w) * alert + quarrel * (37 + sn * 2);
      const tx1 = lerp(-9, -16, w) * alert + quarrel * (-14 + snap * 4),
        ty1 = lerp(45 + Math.sin(t * 1.4 + 2) * 1.2, 46, w) * alert + quarrel * (40 - sn * 2);
      const sh = w > 0.5 ? (hash(Math.floor(t * 30)) - 0.5) * 60 * w * jit : 0;
      hx[0].kick(sh * dt * 60 * 0.15);
      hx[1].kick(-sh * dt * 60 * 0.15);
      hx[0].step(tx0, dt);
      hy[0].step(ty0, dt);
      hx[1].step(tx1, dt);
      hy[1].step(ty1, dt);
      tilt[0] = damp(tilt[0], w * 0.42 * alert - slam.x * 0.5, 22, dt);
      tilt[1] = damp(tilt[1], w * 0.5 * alert - slam.x * 0.45, 22, dt);
      const bite = f.fired ? 1 : 0;
      jaw[0] = bite || damp(jaw[0], Math.max(w, quarrel * (sn > 0 ? 0.55 : 0.1), alert * (0.15 + 0.12 * Math.sin(t * 3))), 16, dt);
      jaw[1] = bite || damp(jaw[1], Math.max(w, quarrel * (sn < 0 ? 0.55 : 0.05), alert * (0.12 + 0.12 * Math.sin(t * 2.6 + 1))), 16, dt);
      // 발: 땅에 붙어 있다가 몸에서 너무 멀어지면 한 발씩 옮긴다
      feet.forEach((q, i) => {
        if (q.k < 1) {
          q.k = Math.min(1, q.k + dt / 0.22);
          q.x = lerp(q.from, q.to, smooth(q.k));
        } else {
          q.x -= v * dt;
          if (Math.abs(q.x - FEET[i]) > 3.4 && feet.every((o, j) => Math.abs(j - i) !== 1 || o.k >= 1)) {
            q.from = q.x;
            q.to = FEET[i] + Math.sign(v) * 3;
            q.k = 0;
          }
        }
      });
      // 졸개 뱉기: 시뮬레이션과 같은 간격(처음 4초, 다음부터 6.5초)으로 부푼다. 나온 버그는 화면이 따로 그린다
      if (f.alert) sacT -= dt;
      if (sacT <= 0.3 && spit > 1) spit = 0;
      if (sacT <= 0) sacT = 6.5;
      spit += dt;
      sac = spit < 0.5 ? -0.35 * (1 - spit / 0.5) : smooth(1 - (sacT - 0.3) / 1.4);
      if (k.due(f.fired || f.hurt)) {
        draw();
        k.flush();
      }
    },
    muzzle(out) {
      return out.set(root.position.x + face * (10.5 + aimX * 10) * P, root.position.y + (34.6 + aimY * 10) * P, 4);
    },
    die(kk, _dir, dt, t) {
      time = t;
      tear = Math.max(0.001, kk);
      sq = 1;
      orb = 0;
      hp = 0.2;
      hurtT = 1;
      alert = 1;
      const s = smooth(kk / 0.12),
        lim = smooth((kk - 0.2) / 0.4);
      flip[0] = flip[1] = false;
      hx[0].step(lerp(lerp(8, 6, s), 14, lim), dt);
      hy[0].step(lerp(42, 26, lim), dt);
      hx[1].step(lerp(lerp(-6, -10, s), -16, lim), dt);
      hy[1].step(lerp(46, 30, lim), dt);
      recoil.step(kk < 0.12 ? (hash(Math.floor(t * 40)) - 0.5) * 6 : 0, dt);
      slam.step(0, dt);
      tilt[0] = damp(tilt[0], lerp(0.7, -0.7, lim), 12, dt);
      tilt[1] = damp(tilt[1], lerp(0.8, 0.5, lim), 12, dt);
      jaw[0] = jaw[1] = lerp(1, 0.4, lim);
      if (k.due(false)) {
        draw();
        k.flush();
      }
    },
    dispose() {
      k.dispose();
    },
  };
}
