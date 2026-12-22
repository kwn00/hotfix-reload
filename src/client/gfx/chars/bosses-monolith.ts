// 보스 모놀리스: 바닥에 케이블을 박고 선 검은 서버 석판. 얼굴은 LED 전광판, 배에는 셔터 여덟 장으로 닫힌 통풍구가 있다.
// 닫힘 = 차가운 하늘색으로 고요하다 · 조준 = LED 가 가운데로 모이며 빨개지고 셔터가 덜컹댄다 · 발사 = 몸이 뒤로 밀린다
// · 열림 = 셔터가 날개처럼 젖혀지고 용암색 심장이 뛴다 (맞힐 수 있는 때는 이때뿐이라 모양 · 색 · 움직임이 모두 달라진다).
// 석판은 좌우가 같아 돌아보지 않는다: 얼굴(LED)의 눈만 주인공을 따라간다.
import * as THREE from 'three';
import { P } from '../pixel.ts';
import type { CharFrame, CharModel } from './types.ts';
import { clamp, damp, smooth, Spring } from './pose.ts';
import { hash, Ink, ramp, rgb, sprite, type Rgb } from './bosses-ink.ts';

/** 쇠의 여덟 단계(0 어두움 → 7 빛) · 종이테이프(t T i) · 사선 띠 · 배선 */
const M = {
  t: '#cbb98f',
  T: '#e6d8b2',
  i: '#5c4a30',
  '0': '#06070c',
  '1': '#0f111a',
  '2': '#181b29',
  '3': '#242939',
  '4': '#373e55',
  '5': '#525c7a',
  '6': '#8794b6',
  '7': '#c4d0ec',
  O: '#5a2a18',
  c: '#1f4358',
  r: '#a8435a',
  b: '#4c7fc4',
  y: '#b08a3c',
  g: '#4a7a58',
  p: '#7656b8',
};
const MR = ramp(M['0'], M['1'], M['2'], M['3'], M['4'], M['5'], M['6'], M['7']),
  CABLE = [ramp('#0a0b12', '#1a1d2c', '#2e344a', '#59647f'), ramp('#0e1626', '#1b3350', '#2f5a82', '#6fa6cc'), ramp('#140f22', '#2b2146', '#4a3a74', '#8a76bd')];
const CYAN = rgb('#6fd3f2'),
  CYAN_D = rgb('#2b6d88'),
  RED = rgb('#ff3b5c'),
  RED_D = rgb('#8a1c34'),
  AMBER = rgb('#ffb454'),
  AMBER_D = rgb('#a5521f'),
  WHITE = rgb('#ffffff'),
  OFF = rgb('#0b0f18'),
  OFF2 = rgb('#141b29'),
  STEAM = ramp('#3d4460', '#667090', '#98a3c0'),
  ARC = rgb('#a9ecff');
/** 용암의 단계와 단계마다의 빛남 */
const LAVA = ramp('#1c070c', '#561411', '#a3300f', '#ee6414', '#ff9a26', '#ffd07a', '#fff6e0'),
  LAVA_G = [0.3, 0.5, 0.75, 0.95, 1.15, 1.35, 1.9];

/** 석판 그림: 가로 42 × 세로 63 점. 옆 기둥(가로 7)의 안쪽에는 배선이 그려져 있고, 옆판이 붙어 있는 동안은 가려진다 */
function paint() {
  const W = 42,
    H = 63,
    g = Array.from({ length: H }, () => Array<string>(W).fill('2')),
    box = (x: number, y: number, w: number, h: number, c: string) => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = c;
    };
  const inset = (x: number, y: number, w: number, h: number, c: string) => {
    box(x, y, w, h, c);
    box(x, y, w, 1, '0');
    box(x, y, 1, h, '0');
    box(x, y + h - 1, w, 1, '4');
    box(x + w - 1, y, 1, h, '4');
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = (x + y * 0.55 + 200) % 46;
      if (s < 7 || (s < 9 && (x + y) % 2 === 0)) g[y][x] = '3';
      if (y > 44 && (x * 3 + y * 5) % 4 < (y - 44) / 6) g[y][x] = '1';
    } // 비스듬한 광택 · 아래로 갈수록 어둡게
  box(0, 0, 1, H, '5');
  box(1, 0, 1, H, '4');
  box(W - 1, 0, 1, H, '3');
  box(W - 2, 0, 1, H, '1');
  // 왕관처럼 솟은 방열판과 양 끝의 기둥
  box(0, 0, W, 5, '.');
  for (let i = 0; i < 9; i++) {
    const x = 5 + i * 4 - (i > 4 ? 1 : 0);
    box(x, i % 2 ? 1 : 0, 2, 5, '2');
    box(x, i % 2 ? 1 : 0, 1, 5, '5');
    g[i % 2 ? 1 : 0][x] = g[i % 2 ? 1 : 0][x + 1] = '7';
    g[4][x + 2 < W ? x + 2 : x] = '0';
  }
  for (const x of [0, W - 4]) {
    box(x, 1, 4, 4, '3');
    box(x, 1, 4, 1, '7');
    box(x, 1, 1, 4, '6');
    box(x + 3, 2, 1, 3, '1');
  }
  box(4, 4, W - 8, 1, '1');
  box(0, 5, W, 1, '7');
  box(1, 6, W - 2, 1, '4');
  inset(3, 7, 36, 18, '0'); // 전광판
  box(1, 26, W - 2, 1, '0');
  box(1, 27, W - 2, 1, '4');
  for (const x of [2, 37]) {
    g[9][x === 2 ? 1 : 40] = '5';
    g[22][x === 2 ? 1 : 40] = '5';
  }
  box(12, 28, 18, 1, '3');
  for (let i = 0; i < 6; i++) box(13 + i * 3, 28, 2, 1, '0');
  box(29, 27, 9, 4, 't');
  box(29, 27, 9, 1, 'T');
  box(30, 29, 3, 1, 'i');
  box(34, 29, 3, 1, 'i');
  g[28][31] = g[28][35] = 'i'; // '임시' 라고 적은 종이테이프 (10년 전)
  // 옆 기둥의 배선
  for (const x0 of [1, 35]) {
    box(x0, 30, 6, 26, '0');
    const w = ['r', 'b', 'y', 'g', 'p', '5'];
    for (let y = 30; y < 56; y++)
      w.forEach((c, i) => {
        const o = Math.round(Math.sin(y * 0.55 + i * 1.9) * 0.8);
        if (i + o >= 0 && i + o < 6 && (i !== 5 || y % 4 < 2)) g[y][x0 + i + o] = c;
      });
  }
  box(7, 30, 28, 26, '0');
  box(7, 30, 28, 1, '4');
  box(7, 30, 1, 26, '4');
  box(34, 30, 1, 26, '3');
  box(7, 55, 28, 1, '5'); // 통풍구 틀
  box(0, 56, W, 1, '0');
  box(0, 57, W, 1, '6');
  for (let y = 58; y < H; y++) for (let x = 1; x < W - 1; x++) g[y][x] = y === 58 ? '4' : (x + y) % 8 < 4 ? 'O' : '1';
  box(0, 62, W, 1, '0'); // 밑동의 사선 띠
  return g.map(r => r.join(''));
}
const SLAB = sprite(paint(), 21, 63, { pal: M, round: 0.7 });
/** 옆판: 체력이 줄면 떨어져 나간다 */
const SIDE = sprite(
  [
    '444444',
    '433331',
    '430031',
    '433331',
    '433331',
    '422221',
    '425521',
    '422221',
    '425521',
    '422221',
    '425521',
    '422221',
    '425521',
    '422221',
    '433331',
    '433331',
    '4c33c1',
    '433331',
    '4c33c1',
    '433331',
    '422221',
    '422221',
    '420021',
    '422221',
    '422221',
    '111111',
  ],
  3,
  13,
  { pal: M },
);
/** 셔터 한 장 (13 × 6 점) */
const PLATE = ['5555555555554', '4333333333331', '4344444443331', '4333333330031', '4222222222221', '1111111111110'].map(r =>
  [...r].map(c => rgb(M[c as keyof typeof M])),
);

/** 전광판의 표정 (16 × 8 칸) */
const FACE: Record<string, string[]> = {
  calm: ['................', '................', '..####....####..', '..####....####..', '................', '................', '................', '................'],
  blink: ['................', '................', '................', '..####....####..', '................', '................', '................', '................'],
  angry: ['.##..........##.', '.####......####.', '..####....####..', '...###....###...', '................', '..#.##.##.##.#..', '..##.##.##.###..', '................'],
  hot: ['.#...#....#...#.', '..#.#......#.#..', '...#........#...', '..#.#......#.#..', '.#...#....#...#.', '................', '..##..##..##..#.', '.#..##..##..##..'],
  shut: ['................', '................', '..####....####..', '................', '................', '................', '................', '................'],
};

/** 석판이 갈라지는 금의 높이 */
const CRACK = (x: number) => 34 + Math.round(x * 0.32) + (((x % 7) + 7) % 7 < 3 ? 1 : 0) - (((x % 11) + 11) % 11 < 4 ? 1 : 0);

export function makeMonolith(): CharModel {
  const k = new Ink(150, 92, '#ff4060', 4200),
    root = new THREE.Group();
  root.add(k.mesh);
  k.mesh.position.z = -5;
  const kick = new Spring(0, 240, 15),
    shake = new Spring(0, 400, 12),
    look = new Spring(0, 90, 14),
    open = Array<number>(8).fill(0);
  interface Chunk {
    x: number;
    y: number;
    vx: number;
    vy: number;
    a: number;
    w: number;
    t: number;
  }
  let phase = '',
    pt = 0,
    hp = 1,
    time = 0,
    dead = 0,
    dir = 1,
    side = 1,
    pod = 0,
    flash = 0,
    heat = 0,
    tilt = 0,
    first = true,
    aimX = 1,
    aimY = 0;
  const gone: [Chunk | null, Chunk | null] = [null, null];
  let off = [false, false];

  const spark = (x: number, y: number, r: number, seed: number, c: Rgb = ARC) => {
    const q = Math.floor(time * 17) + seed * 13;
    k.put(Math.floor(x), Math.floor(y), WHITE, 3);
    for (let i = 0; i < 4; i++) {
      const a = hash(q + i * 3.7) * 6.28,
        d = 1 + hash(q + i * 9.1) * r;
      k.put(Math.floor(x + Math.cos(a) * d), Math.floor(y + Math.sin(a) * d), c, 2.2);
    }
  };
  /** 김 한 덩이: 세 방울이 겹친 구름. age 0 → 1 동안 부풀었다가 잘게 사그라든다 (구멍을 뚫으면 외곽선이 끼어 지저분하다) */
  const puff = (x: number, y: number, r: number, age: number, seed: number) => {
    const rr0 = r * (age < 0.25 ? 0.5 + age * 2 : 1) * Math.min(1, (1 - age) * 2.2);
    if (rr0 < 0.5) return;
    for (let q = 0; q < 3; q++) {
      const a = seed * 2.1 + q * 2.2 + time * 0.8,
        rr = rr0 * (0.7 + hash(seed + q * 3) * 0.5),
        cx = Math.round(x + Math.cos(a) * r * 0.9),
        cy = Math.round(y + Math.sin(a) * r * 0.6),
        n = Math.ceil(rr);
      for (let j = -n; j <= n; j++)
        for (let i = -n; i <= n; i++) {
          if (i * i + j * j > rr * rr) continue;
          const l = i * -0.35 + j * 0.8;
          k.put(cx + i, cy + j, STEAM[l > rr * 0.25 ? 2 : l > -rr * 0.5 ? 1 : 0], 0.12, (i / (rr + 1)) * 0.5, (j / (rr + 1)) * 0.5);
        }
    }
  };

  /** 전광판: 16 × 8 칸 (한 칸 = 점 2 × 2) */
  const screen = (X: number) => {
    const p = phase === 'charge' ? clamp(pt / 1.3, 0, 1) : 0,
      vent = phase === 'vent',
      cool = phase === 'cool',
      fire = phase === 'fire',
      glitch = flash > 0.3 || (hp < 0.67 && hash(Math.floor(time * 9)) < (hp < 0.34 ? 0.22 : 0.07));
    const on = fire || p > 0 ? RED : vent ? AMBER : CYAN,
      dim = fire || p > 0 ? RED_D : vent ? AMBER_D : CYAN_D,
      f = FACE[dead > 0 ? 'shut' : vent ? 'hot' : fire || p > 0.35 ? 'angry' : cool ? 'shut' : (time * 0.23) % 1 < 0.03 ? 'blink' : 'calm'],
      sx = Math.round(look.x),
      scan = Math.floor(time * 5) % 30,
      lost = hp < 0.34 ? 0.42 : hp < 0.67 ? 0.13 : 0,
      cut = dead > 0 ? ((dead - 0.01) / 0.2) * 9 : -1;
    const R = p > 0 ? (1 - ((pt * (1.1 + p * 1.6)) % 1)) * 9.5 : fire ? (pt * 24) % 12 : 99;
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 16; c++) {
        let v = 0;
        const row = glitch && r % 3 === 1 ? c + 2 : c,
          d = Math.hypot(c - 7.5, (r - 3.5) * 1.15);
        if (f[r][row - (vent ? 0 : sx)] === '#') v = 2;
        if (Math.abs(d - R) < 0.75) v = Math.max(v, 1.6);
        if (p > 0.8 && d < (p - 0.8) * 16) v = 3;
        if (fire && pt < 0.06) v = d < 3.6 ? 3 : 2;
        if (r === scan && v < 1) v = 0.6;
        if (cool && (r === 5 || r === 6) && c >= 2 && c < 14) v = c - 2 < (pt / 1.5) * 12 ? 2 : 0.6;
        if (vent && hash(Math.floor(time * 13) + r * 17) < 0.1) v *= 0.4;
        const s = hash(r * 16 + c + 3);
        if (s < lost) v = s < lost * 0.12 ? 1.6 : 0;
        if (r < cut) v = 0;
        else if (dead > 0) v = r < cut + 1 ? 2 : Math.max(0.6, v);
        const px = X - 16 + c * 2,
          py = 54 - r * 2;
        for (let q = 0; q < 4; q++) {
          const a = q & 1,
            b = q >> 1;
          if (v < 0.5) k.put(px + a, py - b, q ? OFF : OFF2, 0.4);
          else k.put(px + a, py - b, v > 2.5 ? WHITE : v > 1 ? on : dim, v > 2.5 ? 1.7 : v > 1 ? (q === 3 ? 0.8 : 1.25) : 0.55);
        }
      }
  };
  /** 통풍구 속: 끓는 용암과 뛰는 심장 */
  const core = (X: number, o: number) => {
    const w = dead > 0 ? 4.5 : 7.5,
      cold = smooth((dead - 0.08) / 0.4),
      beat = Math.max(0, Math.sin(time * w)) ** 3,
      b2 = Math.max(0, Math.sin(time * w - 0.9)) ** 3 * 0.6,
      pulse = (beat + b2) * (1 - cold);
    for (let j = 0; j < 24; j++)
      for (let i = -13; i < 13; i++) {
        const x = i + 0.5,
          y = j - 11.5,
          d = Math.sqrt(x * x + y * y),
          n = Math.sin(i * 0.62 + time * 2.1 + Math.sin(j * 0.4 - time * 1.7) * 1.6) * Math.sin(j * 0.55 - time * 3.1 + i * 0.2);
        let v = 2.2 + n * 1.3 + pulse * 0.7 + flash * 2 - Math.max(0, d - 11) * 0.45; // 끓는 쇳물
        if (d > 6.4 && d < 11.4 && Math.cos(Math.atan2(y, x) * 6 + time * 3.2 - d * 0.22) > 0.35) v -= 1.9; // 도는 날개의 그림자
        const h = 4.3 + pulse * 1.3;
        if (Math.abs(d - h - 1.3) < 0.75) v = 0.6;
        else if (d < h) v = d < h * 0.55 ? 6 : d < h * 0.85 ? 5 : 4;
        const q = clamp(Math.floor(v * (0.35 + 0.65 * o) * (1 - cold * 0.8)), 0, 6);
        k.put(X + i, 8 + j, LAVA[q], LAVA_G[q] * (0.3 + 0.7 * o) * (1 + pulse * 0.15) * (1 - cold * 0.7));
      }
  };
  /** 셔터 한 장: o = 0 닫힘 → 0.5 옆에서 본 모습 → 1 바깥으로 젖혀져 안쪽 면이 달궈져 보인다 */
  const plate = (X: number, i: number, o: number, rattle: number) => {
    const s = i < 4 ? -1 : 1,
      r = i % 4,
      y0 = 8 + (3 - r) * 6 + Math.round(rattle),
      px = (a: number) => (s < 0 ? X - 13 + a : X + 12 - a); // a = 경첩에서 안쪽으로 잰 거리
    if (o < 0.5) {
      const w = Math.max(1, Math.round(13 * (1 - o * 1.9)));
      for (let a = 0; a < w; a++)
        for (let j = 0; j < 6; j++) {
          const q = Math.floor((a * 13) / w);
          k.put(px(a), y0 + 5 - j, PLATE[j][s < 0 ? q : 12 - q], 0, 0, j === 0 ? 0.5 : j === 5 ? -0.5 : 0);
        }
      return;
    }
    const w = Math.round(11 * smooth((o - 0.5) * 2));
    for (let a = 1; a <= w; a++) {
      const up = Math.round(a * 0.45),
        h = a > 8 ? 4 : 5;
      for (let j = -1; j <= h; j++) {
        if (j < 0 || j === h) {
          k.dim(px(-a), y0 + up + j, 0.25);
          continue;
        }
        const hot = 1 - a / 12;
        k.put(
          px(-a),
          y0 + up + j,
          j === h - 1
            ? hot > 0.5 && dead < 0.25
              ? LAVA[5]
              : MR[dead > 0.25 ? 5 : 7]
            : a === w
              ? MR[6]
              : LAVA[Math.max(1, (hot > 0.75 ? 4 : hot > 0.45 ? 3 : 2) - (dead > 0.22 ? 1 : 0) - (dead > 0.36 ? 1 : 0))],
          j === h - 1 && hot <= 0.5 ? 0 : (0.2 + hot * 0.75) * Math.max(0, 1 - dead * 2.2),
          s * 0.3,
          0.3,
        );
      }
    }
  };

  const draw = () => {
    k.clear();
    const X = Math.round(kick.x * -side + shake.x),
      vent = phase === 'vent',
      p = phase === 'charge' ? clamp(pt / 1.3, 0, 1) : 0,
      hot = Math.max(...open),
      closing = vent && pt > 2.75;
    // 바닥으로 들어가는 굵은 케이블
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1,
        q = i % 3,
        j = hash(Math.floor(time * 12) + i * 9) < 0.25 + p * 0.5 ? 1 : 0;
      k.tube(
        [X + s * (17 - q * 3), 13 - q * 2, X + s * (24 + q * 1.5), 11 - q * 3 + j, s * (27 + q * 4), 3.5, s * (28 + q * 4), -2],
        2.6 - q * 0.25,
        2.4 - q * 0.25,
        CABLE[(i + (i > 2 ? 1 : 0)) % 3],
        { band: 4, wide: 1 },
      );
    }
    for (const s of [-1, 1])
      for (let a = 0; a < 13; a++) {
        const x = s < 0 ? -26 - a : 25 + a;
        k.put(x, 0, MR[a % 6 === 0 ? 5 : 3]);
        k.put(x, 1, MR[5]);
      } // 바닥의 소켓 판
    // 포신: 조준하면 옆에서 밀려 나온다
    if (pod > 0.05) {
      const e = Math.round(pod * 5),
        s = side;
      for (let a = -1; a < e; a++)
        for (let j = 0; j < 7; j++) {
          const x = s > 0 ? X + 21 + a : X - 22 - a;
          k.put(x, 41 + j, MR[j === 6 ? 7 : j === 0 ? 1 : a === e - 1 ? 5 : 3]);
          if (a === e - 1 && j > 1 && j < 5) k.put(x, 41 + j, phase === 'fire' && pt % 0.45 < 0.1 ? WHITE : RED, 0.8 + p * 1.6 + (phase === 'fire' ? 1 : 0));
        }
    }
    k.stamp(SLAB, X, 0, { line: 0.3 });
    const lamp = dead > 0.1 ? OFF2 : p > 0 || phase === 'fire' ? RED : vent ? AMBER : CYAN,
      lit = dead <= 0.1 && (p > 0 || vent ? Math.floor(time * 9) % 2 === 0 : (time * 0.8) % 1 < 0.25);
    for (const x of [-20, 18]) {
      k.rect(X + x, 62, 2, 1, MR[4]);
      k.rect(X + x, 63, 2, 2, lamp, lit ? 1.7 : 0.35);
    }
    // 모서리가 떨어져 나갔다
    if (hp < 0.34) for (let y = 47; y < 64; y++) for (let x = 12; x < 22; x++) if (x - 12 + (y - 63) * 0.6 > 3 + ((y * 7) % 5) * 0.5) k.erase(X + x, y);
    [0, 1].forEach(i => {
      if (!off[i]) k.stamp(SIDE, X + (i ? 17 : -17), 20, { line: 0.5 });
    });
    screen(X);
    for (let i = 0; i < 6; i++) {
      const b = hash(Math.floor(time * (3 + i)) + i * 7) > 0.45 && dead < 0.2;
      k.put(X - 8 + i * 3, 34, b ? (p > 0 || phase === 'fire' ? RED : vent ? AMBER : CYAN) : OFF2, b ? 1.1 : 0);
    }
    if (hot > 0.02 || dead > 0.12) core(X, dead > 0 ? 0.9 : closing && Math.floor(time * 14) % 2 ? 0.45 : clamp(hot * 1.3, 0, 1));
    else if (p > 0) k.rect(X - 13, 8, 26, 24, RED_D, 0.6);
    for (let i = 0; i < 8; i++) {
      const rt = p > 0 ? (hash(Math.floor(time * 34) + i * 5) - 0.5) * (0.6 + p * 1.9) : closing ? (hash(Math.floor(time * 30) + i) - 0.5) * 1.6 : 0;
      plate(X, i, open[i], Math.round(rt));
    }
    if (hot > 0.05 && dead < 0.25) {
      k.light(X, 20, 24, LAVA[3], hot * 0.75 * (1 - dead * 4), 0.35, 37);
      for (let i = 0; i < 5; i++) {
        const u = (time * (0.5 + hash(i) * 0.5) + hash(i * 3)) % 1,
          x = X - 10 + Math.round(hash(i * 7) * 20),
          y = Math.round(8 - u * u * 9);
        if (hot > 0.5) {
          k.put(x, y, LAVA[5], 1.8);
          k.put(x, y + 1, LAVA[4], 1.5);
          if (u < 0.3) k.put(x, y + 2, LAVA[3], 1.2);
        }
      } // 흘러내리는 쇳물
      for (let i = 0; i < 9; i++) {
        const u = (time * (0.7 + hash(i * 5) * 0.6) + hash(i * 11)) % 1,
          a = (hash(i * 13) - 0.5) * 30;
        k.put(X + Math.round(a * (0.5 + u * 0.8) + Math.sin(time * 5 + i) * 1.5), 14 + Math.round(u * 46), LAVA[u > 0.6 ? 3 : 5], 2 * (1 - u) * hot + 0.2);
      } // 불티
    }
    // 김: 열릴 때 양옆으로 뿜고, 위 배기구로 계속 솟는다
    if (heat > 0.05)
      for (let i = 0; i < 9; i++) {
        const u = (time * 0.8 + i / 9) % 1,
          x = X - 14 + ((i * 11) % 28) + Math.sin(time * 2 + i) * 2 * u;
        if (u < heat * 1.2) puff(x, 61 + u * 21, 2.2 + u * 1.8, u, i);
      }
    if (vent && pt < 0.6 && pt > 0.12)
      for (let i = 0; i < 8; i++) {
        const s = i % 2 ? 1 : -1,
          u = clamp((pt - 0.12) / 0.45 - (i >> 1) * 0.08, 0, 1);
        if (u > 0 && u < 1) puff(X + s * (22 + u * 24), 11 + (i >> 1) * 7 + u * 5, 2.4 + u * 1.6, u, i);
      }
    if (hp < 0.34 && dead <= 0)
      for (let i = 0; i < 4; i++) {
        const u = (time * 0.45 + i / 4) % 1;
        puff(X + 15 + u * 5 + Math.sin(time * 2 + i * 2) * 2, 56 + u * 24, 1.8 + u * 1.4, u, i);
      }
    for (const i of [0, 1])
      if (off[i] && dead < 0.15 && hash(Math.floor(time * 8) + i * 19) > 0.72) spark(X + (i ? 17 : -18), 14 + hash(Math.floor(time * 8) + i) * 14, 3, i);
    if (flash > 0.2) for (let i = 0; i < 6; i++) spark(X + (hash(i + Math.floor(time * 30)) - 0.5) * 30, 10 + hash(i * 3 + Math.floor(time * 30)) * 22, 3, i, LAVA[5]);
    const crack = dead > 0 ? smooth((dead - 0.12) / 0.12) : hp < 0.34 ? 0.45 : 0;
    if (crack > 0)
      for (let i = 0; i < 44 * crack; i++) {
        const x = 21 - i,
          y = CRACK(x);
        for (let j = -1; j <= (dead > 0 ? 1 : 0); j++)
          if (k.has(X + x, y + j)) k.put(X + x, y + j, j ? MR[0] : LAVA[dead > 0 ? 4 : 3], j ? 0 : dead > 0 ? 1.6 * (1 - dead * 1.4) + 0.1 : 0.9);
      }
    if (dead > 0) {
      // 위쪽 반은 금을 따라 미끄러져 내려와, 남은 몸에 기대어 멈춘다 (터지지 않고 잠드는 것처럼)
      const u = clamp((dead - 0.26) / 0.36, 0, 1),
        d = dir,
        slip = smooth((dead - 0.2) / 0.08) * 1.5,
        ang = u ** 1.6,
        cs = Math.cos(ang),
        sn = Math.sin(ang),
        cx = d * (21 + 23 * u + slip),
        cy = 40 * (1 - u * u) - slip * 0.5,
        sink = Math.round(smooth((dead - 0.5) / 0.2) * 1.4);
      k.remap((x, y, o) => {
        const dx = (x + 0.5 - cx) * d,
          dy = y + 0.5 - cy,
          sx = d * (21 + dx * cs - dy * sn),
          sy = 40 + dx * sn + dy * cs;
        if (sy >= CRACK(Math.floor(sx)) + 0.5 && sy < 70 && k.held(Math.floor(sx), Math.floor(sy))) {
          o[0] = sx;
          o[1] = sy;
          return true;
        }
        o[0] = x;
        o[1] = y + sink;
        return y + sink < CRACK(x);
      });
      if (u >= 0.95)
        for (let i = 0; i < 9; i++) {
          const q = clamp((dead - 0.6) * 3.2 - hash(i) * 0.2, 0, 1);
          if (q > 0 && q < 1) puff(d * (22 + hash(i * 3) * 34) + (hash(i * 5) - 0.5) * 22 * q, 1 + q * 7, 2.4 + q * 1.4, q, i);
        }
    } else if (Math.abs(tilt) > 0.02)
      k.remap((x, y, o) => {
        o[0] = x - Math.round(Math.max(0, y - 6) * tilt);
        o[1] = y;
        return true;
      });
    for (const i of [0, 1]) {
      const c = gone[i];
      if (c && c.t < 4 && (c.t < 3 || Math.floor(c.t * 12) % 2)) k.stamp(SIDE, c.x, c.y, { rot: c.a, line: 0.4 });
    }
  };

  const step = (f: CharFrame | null, dt: number, t: number) => {
    time = t;
    kick.step(0, dt);
    shake.step(0, dt);
    flash = Math.max(0, flash - dt * 5);
    const vent = phase === 'vent';
    for (let i = 0; i < 8; i++) {
      const late = (i % 4) * 0.04,
        want = dead > 0 ? 0.7 + hash(i) * 0.3 : vent && pt > late ? 1 : 0;
      open[i] = want > open[i] ? Math.min(want, open[i] + dt / 0.17) : Math.max(want, open[i] - dt / 0.22);
    }
    heat = damp(heat, vent ? 1 : phase === 'cool' ? 0.55 : 0, vent ? 9 : 1.6, dt);
    pod = damp(pod, phase === 'charge' || phase === 'fire' ? 1 : 0, 12, dt);
    tilt = damp(tilt, hp < 0.34 ? 0.085 : hp < 0.67 ? 0.03 : 0, 3, dt);
    for (const c of gone)
      if (c) {
        c.t += dt;
        if (c.y > 4 || c.vy > 0) {
          c.vy -= 260 * dt;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.a += c.w * dt;
          if (c.y < 4) {
            c.y = 4;
            if (c.vy < -50) {
              c.vy *= -0.3;
              c.vx *= 0.5;
              c.w *= 0.4;
            } else {
              c.vy = 0;
              c.a = (Math.PI / 2) * Math.sign(c.a || 1);
            }
          }
        }
      }
    if (k.due(!!f && (f.fired || f.hurt))) {
      draw();
      k.flush();
    }
    const p = phase === 'charge' ? clamp(pt / 1.3, 0, 1) : 0,
      hot = Math.max(...open);
    k.pool(
      root,
      (dead <= 0 && phase === 'fire') || p > 0 ? RED : hot > 0.05 ? LAVA[4] : CYAN,
      dead > 0 ? 0.9 * Math.max(0, 1 - dead * 2.4) : phase === 'fire' ? 0.7 : p > 0 ? 0.2 + p * 0.4 : hot > 0.05 ? hot * (1.1 + 0.25 * Math.sin(t * 7.5)) : 0.12,
      hot > 0.05 ? 210 : 120,
    );
  };
  return {
    root,
    mat: k.mat,
    update(f, dt, t) {
      if (f.phase !== phase) {
        if (f.phase === 'vent') shake.kick(30);
        phase = f.phase;
        pt = 0;
      } else pt += dt;
      if (f.fired) {
        kick.kick(95);
        if (phase === 'fire') pt = 0;
      }
      if (f.hurt) {
        flash = 1;
        shake.kick(f.face * -55);
      }
      hp = f.hp;
      side = f.face;
      if (f.aim !== null) {
        aimX = Math.cos(f.aim) * f.face;
        aimY = -Math.sin(f.aim);
      }
      [hp < 0.67, hp < 0.34].forEach((b, n) => {
        const i = n ? 0 : 1;
        if (b && !off[i]) {
          off[i] = true;
          if (!first) {
            gone[i] = { x: i ? 18 : -18, y: 20, vx: i ? 34 : -34, vy: 60, a: 0, w: i ? -5 : 5, t: 0 };
            shake.kick(50);
          }
        }
      });
      first = false;
      look.step(phase === 'charge' || phase === 'fire' ? 0 : f.alert ? f.face * 1.6 : Math.sin(t * 0.6) * 1.8, dt);
      step(f, dt, t);
    },
    muzzle(out) {
      return out.set(root.position.x + side * (10.5 + aimX * 14) * P, root.position.y + (44 + aimY * 14) * P, 4);
    },
    die(kk, d, dt, t) {
      if (!dead) k.mat.u.uEdge.value.set('#1f5c78');
      dead = Math.max(0.001, kk);
      dir = d;
      phase = 'dead';
      pt += dt;
      hp = 0.2;
      off = [true, true];
      step(null, dt, t);
    },
    dispose() {
      k.dispose();
    },
  };
}
