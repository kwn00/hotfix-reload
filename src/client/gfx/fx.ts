// 효과: 총구 화염 · 연기 · 탄피 · 탄 자국 · 튕김 · 유리 조각 · 픽셀로 흩어지는 적 · 순간이동 · 경보 고리 · 떠다니는 먼지.
// 조각 하나 = 인스턴스 하나. 글자 격자로 찍은 작은 그림 · 단색 점 · 한 점 굵기의 선 · 고리를 점 격자(P)에 맞춰
// z = 0 평면에 찍는다 (앞뒤는 깊이로만).
// 모두 미리 만들어 둔 것을 돌려 쓴다 (게임 중에 새로 만드는 것이 없다). 시간은 게임 속 시간이라 슬로모션이면 함께 느려진다.
// 위험의 빨강(#ff3b5c)과 가로로 긴 막대는 적 탄 · 조준선의 것이므로 여기서는 쓰지 않는다.
import * as THREE from 'three';
import { TILE } from '../../shared/level.ts';
import { P } from './pixel.ts';
import type { Mood } from './room/types.ts';

export type HitKind = 'wall' | 'desk' | 'glass' | 'body' | 'armor';
/** 방의 생김새 (있으면 탄피 · 파편이 발판 위에 떨어지고, 먼지가 등불 아래에서 빛난다) */
export interface FxRoom { tiles?: Uint8Array; w?: number; theme?: 'office' | 'server' | 'roof'; lamps?: readonly number[] }

// ---------- 그림 ----------
type Grid = readonly string[];
/** 글자 → [색, 밝기]. 밝기 1.2 를 넘으면 번진다 */
type Ink = Record<string, readonly [string, number]>;
const mirV = (top: Grid): string[] => [...top, ...top.slice(0, -1).reverse()];
const mirH = (rows: Grid): string[] => rows.map(r => r + [...r.slice(0, -1)].reverse().join(''));

const FLAME: Ink = { W: ['#fff6dc', 2.7], Y: ['#ffd878', 1.65], O: ['#ffa03c', 1.15], R: ['#cf5a2c', 0.85], u: ['#6d4440', 0.55] };
const FLAME2: Ink = { W: ['#fff0f0', 2.5], Y: ['#ffc4a8', 1.5], O: ['#ff8c5a', 1.05], R: ['#a04c78', 0.8], u: ['#4c365c', 0.5] };
// 총구 화염 (위 절반만 찍고 아래로 뒤집는다. 총구 = 왼쪽 가운데, 오른쪽으로 뿜는다)
const FLASH_A = [mirV([
  '.....O....................',
  '.....O....................',
  '..O..YO....O..............',
  '..YO.YYO..OY..............',
  '...YYWYYOYY....O..........',
  '...YWWWWYYO..OOY..........',
  '..YWWWWWWWYYYYYYOO........',
  'YYWWWWWWWWWWWWWYYYYYOOO...',
  'WWWWWWWWWWWWWWWWWWWWYYYYOO',
]), mirV([
  '...........O..............',
  '..........OO......O.......',
  '.........OYO....OO........',
  '........OYYO..OYO.........',
  '.R......OYYOOYYO....RO....',
  '..OO...OYWYYYYO..OOOO.....',
  '...YOOOYWWWWYYYYYYO.......',
  '..OYYYWWWWWWWWWYYYYYOO....',
  'OYYWWWWWWWWWWWWWWWWYYYYYOR',
]), mirV([
  '..........R...............',
  '..........O........R......',
  '..........OR.....RR.......',
  '.........OYO...ROR........',
  '.........OYR..RYO.........',
  '..R.......YO.OYO....RR....',
  '...RO....OYY.O....ROOR....',
  '....OYO....YYYO..OYYOR....',
  '..ROYYYO.....OYYYYYYYOOR..',
]), mirV([
  '..........................',
  '..........................',
  '..........R...............',
  '..........RR......R.......',
  '..................R.......',
  '..........................',
  '.....RR......OO......RR...',
  '....RRR......O.....OORR...',
  '..............O...OYYO....',
])];
const FLASH_B = [mirV([
  '....O.............',
  '....YO............',
  '.O..YYO...O.......',
  '.OO.YYYO.OY.......',
  '..OYYWWYOYY..O....',
  '...YWWWWWYYYOO....',
  'OYYWWWWWWWWWYYYOO.',
]), mirV([
  '......R...........',
  '......O.....R.....',
  '.R...OYO..RO......',
  '..O..OYYOOYO...R..',
  '..OOOYYYYYOOOOR...',
  '...OYYWWWWYYYOO...',
  '.OYYWWWWWWWWWYYOOR',
]), mirV([
  '..................',
  '.......u.....u....',
  '..u...RR...Ru.....',
  '...R..ROR.RR...u..',
  '...ROOOOO...ROR...',
  '....ROYYO.O..OOR..',
  '..RROYO..OYYO.OORR',
])];

const FOG: Ink = { 1: ['#d2d6e6', 0.4], 2: ['#b2b8d0', 0.34], 3: ['#9098b8', 0.3], 4: ['#7078a0', 0.28] };
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/**
 * 연기 · 먼지 뭉치: 공 여러 개를 합친 덩어리를 위에서 비춘 네 단 음영으로 찍는다 (단의 경계만 점무늬).
 * 부풀었다가 공이 하나씩 쪼그라들며 갈라진다. low 면 바닥에 깔려 오른쪽으로 퍼진다. R = 크기(점)
 */
function puffs(seed: number, frames: number, rad: number, low = false): Grid[] {
  let q = seed; const rn = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; };
  const n = low ? 5 : 6, bs = Array.from({ length: n }, (_, i) => {
    const a = rn() * 6.28;
    if (low) return { x: i / n * rad * 1.7 - rad * 0.3, y: rad * (0.08 + rn() * 0.34 + (i === 2 ? 0.2 : 0)), r: rad * (0.66 - i * 0.07) * (0.8 + rn() * 0.4), e: 0.62 + rn() * 0.5 };
    return { x: Math.cos(a) * rad * 0.5, y: Math.sin(a) * rad * 0.42, r: rad * (0.42 + rn() * 0.26), e: 0.6 + rn() * 0.55 };
  });
  const W = Math.ceil(rad * (low ? 3.4 : 2.7)), H = Math.ceil(rad * (low ? 1.8 : 2.7)), cx = low ? rad * 0.9 : W / 2, cy = low ? 0 : H / 2;
  return Array.from({ length: frames }, (_, f) => {
    const t = (f + 0.35) / frames, grow = Math.min(1, 0.62 + t * 1.8), sp = low ? 0.7 + t * 0.9 : 0.55 + t * 0.95;
    return Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => {
      const x = i + 0.5 - cx, y = H - j - 0.5 - cy; let z = -1, l = 0;
      for (const b of bs) {
        const r = b.r * grow * Math.sqrt(Math.max(0, 1 - (t / b.e) ** 3)), dx = x - b.x * sp, dy = y - b.y * (low ? 0.6 + t * 1.6 : sp * 1.05), d = r * r - dx * dx - dy * dy;
        if (r < 0.8 || d <= 0) continue; const h = Math.sqrt(d); if (h > z) { z = h; l = (-0.35 * dx + 0.8 * dy + 0.5 * h) / r; }
      }
      if (z < 0) return '.';
      const v = l + (B4[(j & 3) * 4 + (i & 3)] / 16 - 0.47) * 0.22; return v > 0.72 ? '1' : v > 0.36 ? '2' : v > -0.05 ? '3' : (i + j) & 1 ? '4' : '.'; // 그늘진 아래쪽은 성기게 (비쳐 보인다)
    }).join(''));
  });
}
const PUFF = 7;

const BRASS: Ink = { l: ['#fff3cc', 1.35], y: ['#ffd58a', 0.95], Y: ['#d99c46', 0.85], u: ['#8c5a28', 0.75], v: ['#3c2417', 0.7] };
const CASE: Grid[] = [
  ['lyyyYu', 'YYuuuv'],
  ['...yv', '..yYu', '.lYu.', 'yYu..', '.u...'],
  ['yu', 'yu', 'lu', 'Yu', 'Yu', 'uv'],
];

/** 45도마다의 그림 번호 · 뒤집기 */
const CASE_F = [0, 1, 2, 1, 0, 1, 2, 1], CASE_R = [0, 0, 0, 1, 3, 3, 3, 2];

const GLASS: Ink = { W: ['#f4fcff', 1.7], a: ['#bfe6f8', 0.85], b: ['#7fb4d2', 0.62], c: ['#456f90', 0.5] };
const SHARD: Grid[] = [
  ['Wa...', 'Waab.', '.aabb', '.abbc', '..bc.'],
  ['...W.', '..Wa.', '.Waab', '.aabc', 'aabc.'],
  ['Wa.', 'aab', '.bc'],
  ['Waaab', '.abbc', '...c.'],
  ['W..', 'aa.', 'abb', '.bc'],
  ['W......', 'Waab...', '.aabbb.', '...abbc'],
  ['Wa', 'ab', '.c'],
  ['....W.', '..Waa.', 'Waaabb', '.abbbc', '..bcc.', '...c..'],
  ['W.......', 'WWa.....', '.aaaab..', '.aabbbbb', '..abbbc.', '...bcc..', '....c...'],
  ['.....W', '....Wa', '..aaab', '.aabbb', 'aabbc.', 'bbcc..', 'c.....'],
];
const FLAT: Grid[] = [['.Waa', 'abbc'], ['Wab', '.bc'], ['aab.', '.bcc'], ['Wa', 'bc'], ['..Waab', 'abbbc.']];
/** 조각: 빛을 받은 모서리와 그늘이 있는 2 ~ 4점 덩어리 (색은 부르는 쪽이 곱한다) */
const BIT: Ink = { a: ['#ffffff', 1.35], b: ['#ffffff', 0.9], c: ['#c8b8e8', 0.55] };
const CHIP: Grid[] = [['ab', 'bc'], ['a.', 'bc'], ['ab', '.c'], ['aab', 'abc', 'bc.'], ['.ab', 'abc', '.c.'], ['aabb', '.bcc'], ['ab.', 'bbc', '.cc']];
const LIGHT: Ink = { W: ['#ffffff', 3.2], w: ['#e8f6ff', 1.3] };
const TWINKLE: Grid[] = [['W'], ['.w.', 'wWw', '.w.'], ['..w..', '..W..', 'wWWWw', '..W..', '..w..']];

// 맞을 때의 하얀 터짐 (왼쪽 위 4분의 1만 찍는다)
const POPS: Ink = { W: ['#ffffff', 2.6], Y: ['#f4ecff', 1.5], O: ['#d4c8ee', 0.95], R: ['#8f86b4', 0.7] };
const GOLD: Ink = { W: ['#fffbe4', 3], Y: ['#ffe46a', 1.9], O: ['#ffc02e', 1.3], R: ['#c07a24', 0.9] };
const ICE: Ink = { W: ['#ffffff', 2.6], Y: ['#cdeeff', 1.4], O: ['#8cc8e4', 0.9], R: ['#5a90b0', 0.7] };
const POP = [mirV(mirH([
  '...W', '..WW', '.WWW', 'WWWW',
])), mirV(mirH([
  '.......W', '.......W', '..Y....W', '...YY.WW', '...YYWWW', '.....WWW', '....WWWW', 'WWWWWWWW',
])), mirV(mirH([
  '........O', '.......OO', '..O....OO', '...OY....', '...YY....', '.........', '.........', '.OO......', 'OOO......',
])), mirV(mirH([
  '.........R', '..........', '..R.......', '...R......', '..........', '..........', '..........', '..........', '..........', 'R.........',
]))];
const STAR = [mirV(mirH([
  '......W', '......W', '..Y...W', '...Y.WW', '....WWW', '...WWWW', 'WWWWWWW',
])), mirV(mirH([
  '.........W', '.........W', '..........', '...Y.....Y', '....Y....Y', '.....Y..YY', '......YYYY', '......YWWW', '.....YYWWW', 'WW.YYYYWWW',
])), mirV(mirH([
  '..........O', '..........O', '...........', '..O........', '...OO......', '....O......', '...........', '.......RR..', '.......R...', '...........', 'OO.......RR',
]))];

const SOLID: Ink = { '#': ['#ffffff', 1] };
/** 떨어지는 코드 글자 (5 × 7) */
const GLYPH: Grid[] = [
  ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  ['..##.', '.#...', '.#...', '#....', '.#...', '.#...', '..##.'],
  ['.##..', '...#.', '...#.', '....#', '...#.', '...#.', '.##..'],
  ['.....', '.##..', '.##..', '.....', '.##..', '..#..', '.#...'],
  ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  ['...#.', '..#..', '.#...', '#....', '.#...', '..#..', '...#.'],
  ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
];
const PAPER: Ink = { p: ['#7c5a78', 0.75], q: ['#9c7894', 0.8], w: ['#efe6d8', 0.95], l: ['#c4b8bc', 0.75], k: ['#5a4a66', 0.6], m: ['#968a98', 0.65] };
/** 달력 낱장 (앞 · 비스듬히 · 옆 · 비스듬히) */
const PAGE: Grid[] = [
  ['pqpppqp', 'ppppppp', 'wwwwwww', 'wkwkwkw', 'wwwwwww', 'wkwkwww', 'wwwwwll', 'lwwwlll'],
  ['.....qp', '.ppppp.', 'pppwwww', 'wwwkwkw', 'wkwwwww', 'wwwkwwl', 'wkwwll.', 'wwll...'],
  ['...pq', '..ppw', '.pwwl', 'pwwl.', 'wwl..', 'ml...'],
  ['qp.....', '.ppppp.', 'wwwwppp', 'wkwkwww', 'wwwwwkw', 'lwwkwww', '.llwwkw', '...llww'],
];

/** 탄흔: 옆면(왼쪽에서 맞음)은 모서리가 파인다 · 벽면은 구멍과 금 */
const HOLE: Ink = { k: ['#05060c', 1], K: ['#12141f', 1], r: ['#a4acca', 0.55], R: ['#6a7198', 0.45] };
const BITES: Grid[] = [
  ['kr....', 'kkrR..', 'kkkkr.', 'kkkkkr', 'kkkkkR', 'kkkkr.', 'kkrR..', 'kR....'],
  ['krR..', 'kkkr.', 'kkkkr', 'kkkkR', 'kkrR.', 'kr...'],
];
const HOLES: Grid[] = [
  ['..RR..', '.RkkR.', '.rkkkR', 'KRkkkR', '..rkkR', '.K.rr.', 'K....K'],
  ['.RR.', 'RkkR', 'rkkR', '.rRK', '...K'],
];
/** 바닥에 난 자국: 위에서 비스듬히 본 납작한 구멍 */
const SCUFF: Grid[] = [['.RRR..', 'RkkkR.', '.rrrRK'], ['K.RR.', '.RkkR', 'K.rr.']];

/** 그림판: 작은 그림들을 한 장에 모은다. 그림마다 [왼쪽, 위, 폭, 높이, 축 x, 축 y] (점 단위) */
const ATLAS_W = 512, ATLAS_H = 512;
class Sheet {
  readonly data = new Uint8Array(ATLAS_W * ATLAS_H * 4);
  readonly at: number[] = [];
  private x = 1; private y = 1; private row = 0; private n = 0;
  private put(w: number, h: number, ax: number, ay: number, px: (x: number, y: number) => readonly [string, number] | null) {
    if (this.x + w + 1 > ATLAS_W) { this.x = 1; this.y += this.row + 1; this.row = 0; }
    if (this.y + h + 1 > ATLAS_H) throw new Error('효과 그림판이 모자라요');
    const c = new THREE.Color();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = px(i, j); if (!v) continue;
      c.set(v[0]).convertLinearToSRGB(); const o = ((this.y + j) * ATLAS_W + this.x + i) * 4;
      this.data[o] = c.r * 255; this.data[o + 1] = c.g * 255; this.data[o + 2] = c.b * 255; this.data[o + 3] = Math.max(1, Math.round(v[1] / 8 * 255)); // 알파 = 밝기 / 8 (0 이면 빈칸)
    }
    this.at.push(this.x, this.y, w, h, ax, ay); this.x += w + 1; this.row = Math.max(this.row, h); return this.n++;
  }
  /** 그림 여러 장을 이어 넣고 첫 번호를 돌려준다. 축은 비율 (0.5 = 가운데) */
  add(frames: readonly Grid[], ink: Ink, ax = 0.5, ay = 0.5) {
    const first = this.n;
    for (const g of frames) { const w = Math.max(...g.map(r => r.length)), h = g.length; this.put(w, h, w * ax, h * ay, (x, y) => ink[g[y][x] ?? '.'] ?? null); }
    return first;
  }
  /** 돌린 그림: 그림을 8배로 매끈하게 늘린 뒤(Scale2x 세 번) 0 ~ 90도를 아홉 각도로 찍는다. 축은 왼쪽 가운데. 순서 = 프레임 → 각도 */
  turn(frames: readonly Grid[], ink: Ink, ox: number) {
    const first = this.n;
    for (const g of frames) {
      let w = Math.max(...g.map(r => r.length)), h = g.length, s = Array.from({ length: w * h }, (_, i) => g[Math.floor(i / w)][i % w] ?? '.');
      const cy = h / 2;
      for (let k = 0; k < 3; k++) {
        const W = w * 2, o: string[] = new Array(W * h * 2), q = (x: number, y: number) => s[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const e = q(x, y), b = q(x, y - 1), d = q(x - 1, y), f = q(x + 1, y), t = q(x, y + 1), ok = b !== t && d !== f, i = y * 2 * W + x * 2;
          o[i] = ok && d === b ? d : e; o[i + 1] = ok && b === f ? f : e; o[i + W] = ok && d === t ? d : e; o[i + W + 1] = ok && t === f ? f : e;
        }
        s = o; w = W; h *= 2;
      }
      for (let k = 0; k < 9; k++) {
        const a = k * Math.PI / 16, C = Math.cos(a), S = Math.sin(a), R = 28;
        const at = (i: number, j: number) => {
          const u = Math.floor((i * C + j * S + ox + 0.5) * 8), v = Math.floor((i * S - j * C + cy) * 8);
          return u < 0 || v < 0 || u >= w || v >= h ? '.' : s[v * w + u];
        };
        let x0 = R, x1 = -R, y0 = R, y1 = -R;
        for (let j = -R; j < R; j++) for (let i = -R; i < R; i++) if (at(i, j) !== '.') { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
        this.put(x1 - x0 + 1, y1 - y0 + 1, 0.5 - x0, y1 + 0.5, (x, y) => ink[at(x + x0, y1 - y)] ?? null);
      }
    }
    return first;
  }
}
const sheet = new Sheet();
const fogs = (seeds: readonly number[], frames: number, rad: number, low = false) => sheet.add(seeds.flatMap(k => puffs(k * 7919, frames, rad, low)), FOG, low ? 0.27 : 0.5, low ? 1 : 0.5);
/** 그림마다의 첫 번호 */
const S = {
  flashA: sheet.turn(FLASH_A, FLAME, 1), flashB: sheet.turn(FLASH_B, FLAME2, 1),
  smoke: fogs([1, 2, 3], PUFF, 3.6), cloud: fogs([4, 5, 6], PUFF, 6.2), steam: fogs([13, 14], 10, 9), dust: fogs([7, 8, 9], PUFF, 4.2, true), wave: fogs([10, 11, 12], PUFF, 5.6, true),
  casing: sheet.add(CASE, BRASS), shard: sheet.add(SHARD, GLASS), flat: sheet.add(FLAT, GLASS), twinkle: sheet.add(TWINKLE, LIGHT), chip: sheet.add(CHIP, BIT),
  pop: sheet.add(POP, POPS), star: sheet.add(STAR, FLAME), gold: sheet.add(STAR, GOLD), ice: sheet.add(STAR, ICE), white: sheet.add(STAR, POPS),
  glyph: sheet.add(GLYPH, SOLID), page: sheet.add(PAGE, PAPER), bite: sheet.add(BITES, HOLE, 0, 0.5), hole: sheet.add(HOLES, HOLE), scuff: sheet.add(SCUFF, HOLE),
};
const AT = Float32Array.from(sheet.at);

// ---------- 색의 흐름 ----------
/** 시간이 갈수록 식는 색: 여섯 단으로 끊는다 (매끈하게 섞지 않는다) */
const STEPS = 6, RAMPS = 40, TINTS = 32;
const ramps = new Float32Array(RAMPS * STEPS * 3);
let rampN = 0;
const tintCol = new Float32Array(TINTS * 3);
const _c = new THREE.Color(), _d = new THREE.Color(), _w = new THREE.Color(1, 1, 1), _n = new THREE.Color('#1c1836');
const setRamp = (id: number, cols: readonly (readonly [string, number])[]) => {
  for (let i = 0; i < STEPS; i++) { const v = cols[Math.min(cols.length - 1, i)]; _c.set(v[0]).multiplyScalar(v[1]); ramps.set([_c.r, _c.g, _c.b], (id * STEPS + i) * 3); }
  return id;
};
const ramp = (...cols: (readonly [string, number])[]) => setRamp(rampN++, cols);
const R = {
  white: ramp(['#ffffff', 1]),
  spark: ramp(['#fff4d8', 4], ['#ffdf8e', 3], ['#ffb950', 2], ['#ee7e34', 1.25], ['#a5502f', 0.9], ['#7a3f34', 0.7]),
  sparkE: ramp(['#fff0ea', 3.4], ['#ffc4a4', 2.2], ['#ff9560', 1.4], ['#a8507a', 0.85], ['#7a4470', 0.65]),
  gold: ramp(['#fffbe4', 5], ['#fff2a0', 3.6], ['#ffdc4a', 2.6], ['#f0a828', 1.6], ['#b07a24', 1], ['#7a5626', 0.7]),
  ice: ramp(['#ffffff', 2.6], ['#dcf4ff', 1.4], ['#a4d8ee', 0.9], ['#6ea8c6', 0.65], ['#4a7a98', 0.5]),
  stone: ramp(['#c2c8e0', 0.75], ['#9aa1c0', 0.6], ['#737a9c', 0.5], ['#565c7e', 0.45]),
  wood: ramp(['#dccbb2', 0.75], ['#ab9a8c', 0.6], ['#7d7078', 0.5], ['#5c566c', 0.45]),
  /** 시계 눈금판의 색 */
  dial: ramp(['#ffffff', 2.4], ['#fff0e4', 1.8], ['#f5e0dc', 1.25], ['#d8bcc0', 0.85], ['#94808e', 0.6]),
  /** 연기: 처음에는 불빛을 받아 따뜻하다 */
  smoke: ramp(['#ffcb9c', 1.7], ['#f4dcd0', 1.1], ['#ffffff', 1]),
  alarm: ramp(['#ffd0d6', 1.7], ['#ff94a4', 1.15], ['#e0627c', 0.85], ['#a04468', 0.65], ['#5c3352', 0.5]),
};
const WIND = ramp(['#ffffff', 0]), STEAM = ramp(['#ffffff', 0]), FIXED = rampN;

// ---------- 조각 ----------
/** 그리는 법: 그림 · 선 · 고리 · 빛 웅덩이 · 네모 (셰이더의 iD.w) */
const SPR = 0, LINE = 1, RING = 2, POOL = 3, BOX = 4;
/**
 * 조각의 성질 (겹쳐 쓴다): 바닥에 부딪힘 · 바람에 흔들림 · 바닥에 멈춤 · 유리 · 탄피 · 코드 글자 · 종이 · 두 점 굵기 ·
 * 정해진 방향의 선 · 끝에 옅어짐 · 돌려 찍은 그림(화염) · 접히는 빛기둥 · 더하는 층에 그림
 */
const HIT = 1, SWAY = 2, REST = 4, GLASSY = 8, CASEY = 16, CODE = 32, PAGEY = 64, THICK = 128, AIMED = 256, THIN = 512, TURNED = 1024, COLUMN = 2048, AIR = 4096;
const N = 1500, STRIDE = 16, DECALS = 32, GLOWS = 150, MOTES = 110;
/** 지워지지 않는 탄흔 (적의 탄) */
const LASTING = 1e6;
/** 화면에 보이는 폭의 절반보다 넉넉하게 (먼지가 도는 범위, px) */
const SPAN = 520;

const VERT = /* glsl */`
attribute vec4 iA, iB, iC, iD;
varying vec2 vS; varying vec2 vL; varying vec4 vC; varying vec4 vE; varying float vMode; varying float vFlags;
const float P = ${P.toFixed(6)};
void main() {
  vec2 q = position.xy; vec3 e = cameraPosition; float mode = floor( iD.w + 0.5 ), fl = floor( iD.z + 0.5 );
  vMode = mode; vFlags = fl; vC = iC; vE = vec4( iB.xy, iD.xy );
  // 원근은 자리에만: 멀리 있는 조각도 점의 크기는 같다
  vec2 c = e.xy + ( iA.xy - e.xy ) * e.z / ( e.z - iA.z ), g;
  if ( mode < 1.5 && mode > 0.5 ) {
    // 선: 긴 쪽으로 한 칸에 정확히 한 점씩 (끊기거나 겹치지 않는다)
    vec2 a = floor( c / P ) + 0.5, d = iB.xy / P; float th = iB.z;
    if ( abs( d.x ) >= abs( d.y ) ) { float s = d.x < 0.0 ? -1.0 : 1.0, x = q.x * ( abs( d.x ) + 1.0 ) - 0.5; g = vec2( a.x + s * x, a.y + d.y / max( abs( d.x ), 0.01 ) * x + ( q.y - 0.5 ) * th * s ); }
    else { float s = d.y < 0.0 ? -1.0 : 1.0, y = q.x * ( abs( d.y ) + 1.0 ) - 0.5; g = vec2( a.x + d.x / abs( d.y ) * y - ( q.y - 0.5 ) * th * s, a.y + s * y ); }
    vL = vec2( 0.0 ); vS = vec2( 0.0 );
  } else {
    vec2 sz = iB.xy; g = floor( c / P - iB.zw + 0.5 ) + q.xy * sz;
    vL = vec2( q.x, 1.0 - q.y ) * sz;
    vec2 s = vec2( q.x, 1.0 - q.y );
    if ( mod( floor( fl / 4.0 ), 2.0 ) > 0.5 ) s = s.yx;
    if ( mod( fl, 2.0 ) > 0.5 ) s.x = 1.0 - s.x;
    if ( mod( floor( fl / 2.0 ), 2.0 ) > 0.5 ) s.y = 1.0 - s.y;
    vS = iD.xy + s * ( mod( floor( fl / 4.0 ), 2.0 ) > 0.5 ? sz.yx : sz );
  }
  gl_Position = projectionMatrix * viewMatrix * vec4( g * P, 0.0, 1.0 );
  vec4 h = projectionMatrix * viewMatrix * vec4( g * P, iA.w, 1.0 ); gl_Position.z = h.z / h.w * gl_Position.w;
}`;
const FRAG = /* glsl */`
varying vec2 vS; varying vec2 vL; varying vec4 vC; varying vec4 vE; varying float vMode; varying float vFlags; uniform sampler2D tMap;
float b2( vec2 p ) { return mod( 2.0 * p.x + 3.0 * p.y, 4.0 ); }
float bayer( vec2 p ) { p = mod( floor( p ), 4.0 ); return ( 4.0 * b2( mod( p, 2.0 ) ) + b2( floor( p / 2.0 ) ) + 0.5 ) / 16.0; }
void main() {
  vec3 c = vC.rgb; float k = abs( vC.a ), a = 1.0;
  if ( vMode < 0.5 ) { vec4 t = texture2D( tMap, ( floor( vS ) + 0.5 ) / vec2( ${ATLAS_W}.0, ${ATLAS_H}.0 ) ); if ( t.a < 0.002 ) discard; c *= t.rgb * t.a * 8.0; }
  else if ( vMode > 1.5 && vMode < 2.5 ) {
    // 고리: 한 점 굵기의 원. vE = (폭, 높이, 끊는 수, 굵기)
    vec2 d = vL - vE.xy * 0.5; float r = length( d ), R0 = vE.x * 0.5 - 1.5; if ( abs( r - R0 ) > vE.w * 0.5 - 0.02 ) discard;
    if ( vE.z > 0.5 ) { float s = fract( atan( d.y, d.x ) / 6.2831853 * vE.z + 0.25 ); if ( s > 0.5 ) discard; }
  } else if ( vMode > 2.5 && vMode < 3.5 ) {
    // 빛 웅덩이: 세 단으로 끊고 점무늬로 잇는다 (더하는 층에서만)
    float r = length( ( vL - vE.xy * 0.5 ) / ( vE.xy * 0.5 ) ); a = floor( max( 0.0, 1.0 - r ) * 4.0 + bayer( vL ) ) / 4.0; if ( a <= 0.0 ) discard; a *= a;
  }
  if ( k < 0.999 && bayer( vMode < 0.5 ? vL + vE.zw : gl_FragCoord.xy ) >= k ) discard;
  #ifdef ADDS
  gl_FragColor = vec4( c * a, 0.0 );
  #else
  // 알파 0.5 = 외곽선도 치지 않고, 이웃의 외곽선에도 먹히지 않는다 (engine.ts). 0 = 외곽선을 두른다
  gl_FragColor = vec4( c, vFlags > 7.5 ? 0.0 : 0.5 );
  #endif
}`;

/** 인스턴스를 모아 한 번에 그리는 층. 덮는 층(점무늬로 버린다)과 더하는 층(빛 · 먼지) */
class Layer {
  readonly mesh: THREE.Mesh; n = 0;
  private a: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private g = new THREE.InstancedBufferGeometry(); private range = { start: 0, count: 0 };
  constructor(private max: number, tex: THREE.Texture, add: boolean) {
    this.a = new Float32Array(max * STRIDE); this.buf = new THREE.InstancedInterleavedBuffer(this.a, STRIDE); this.buf.setUsage(THREE.DynamicDrawUsage);
    this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]);
    ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => this.g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.g.instanceCount = 0;
    const One = THREE.OneFactor, blend = add ? { blending: THREE.CustomBlending, blendSrc: One, blendDst: One, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: One } as const : { blending: THREE.NoBlending } as const;
    const m = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: tex } }, vertexShader: VERT, fragmentShader: FRAG, defines: add ? { ADDS: 1 } : {},
      side: THREE.DoubleSide, toneMapped: false, transparent: add, depthWrite: !add, ...blend,
    });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 6 : 1; this.mesh.matrixAutoUpdate = false;
  }
  /** x · y · z(원근) · depth(앞뒤) | b0~b3 | 색 · 진하기 | d0 d1 · 뒤집기 · 그리는 법 */
  put(x: number, y: number, z: number, depth: number, b0: number, b1: number, b2: number, b3: number, r: number, g: number, b: number, k: number, d0: number, d1: number, fl: number, mode: number) {
    if (this.n >= this.max) return;
    const a = this.a, o = this.n++ * STRIDE;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = depth; a[o + 4] = b0; a[o + 5] = b1; a[o + 6] = b2; a[o + 7] = b3;
    a[o + 8] = r; a[o + 9] = g; a[o + 10] = b; a[o + 11] = k; a[o + 12] = d0; a[o + 13] = d1; a[o + 14] = fl; a[o + 15] = mode;
  }
  /** 그림 하나. fl = 뒤집기(1 좌우 · 2 위아래 · 4 가로세로 바꿈) + 8 외곽선 */
  sprite(id: number, x: number, y: number, z: number, depth: number, r: number, g: number, b: number, k: number, fl: number) {
    const o = id * 6, w = AT[o + 2], h = AT[o + 3], ax = AT[o + 4], ay = AT[o + 5], sw = (fl & 4) !== 0, ox = fl & 1 ? w - ax : ax, oy = fl & 2 ? ay : h - ay;
    this.put(x, y, z, depth, sw ? h : w, sw ? w : h, sw ? oy : ox, sw ? ox : oy, r, g, b, k, AT[o], AT[o + 1], fl, SPR);
  }
  flush() {
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.range.count = this.n * STRIDE; this.buf.updateRanges.length = 0; this.buf.updateRanges.push(this.range); this.buf.needsUpdate = true; }
    this.n = 0;
  }
}

const rnd = Math.random, spread = (v: number) => (Math.random() - 0.5) * 2 * v, pick = (n: number) => Math.floor(Math.random() * n);

export class Fx {
  readonly group = new THREE.Group();
  /** 떠다니는 먼지 · 김의 양 (그림 품질: engine.tier.dust) */
  density = 1;
  /** 슬로모션의 정도 (0~1): 공중의 먼지가 멈춘 듯 또렷해진다 */
  slow = 0;
  private solid: Layer; private light: Layer;
  // 조각의 값 (배열 하나에 한 가지씩)
  private X = new Float32Array(N); private Y = new Float32Array(N); private Z = new Float32Array(N);
  private U = new Float32Array(N); private V = new Float32Array(N); private Wz = new Float32Array(N);
  private age = new Float32Array(N); private life = new Float32Array(N);
  private grav = new Float32Array(N); private drag = new Float32Array(N); private bias = new Float32Array(N);
  private size = new Float32Array(N); private spr = new Int16Array(N); private nf = new Int8Array(N); private kind = new Uint8Array(N); private flag = new Uint16Array(N);
  private ram = new Uint8Array(N); private lum = new Float32Array(N); private seed = new Float32Array(N); private flip = new Uint8Array(N); private hits = new Uint8Array(N);
  private next = 0; private alive = 0;
  /** 번쩍임 줄이기 (설정): 보스의 마지막에 몸 곳곳이 터지는 빛을 약하게 */
  calm = false;
  // 탄흔: 적의 것은 방을 나갈 때까지 남고, 내 것은 몇 초 뒤 옅어진다 (holeT = 남은 시간). 벽의 구멍으로 쏜 수를 셀 수 없게
  private hole = new Float32Array(DECALS * 5); private holeT = new Float32Array(DECALS); private holeN = 0;
  // 방
  private W = 1000; private floorY = -352; private tiles: Uint8Array | null = null; private tw = 0; private theme: 'office' | 'server' | 'roof' = 'office';
  private lamps: readonly number[] = [];
  private tone = new THREE.Color(); private haze = new THREE.Color(1, 1, 1); private t0 = 0; private gust = 0; private paperT = 3; private sirenAt = new Float32Array(8).fill(-9);
  private keys = new Map<string | number, number>(); private rampNext = FIXED;
  // 떠다니는 먼지
  private mote = new Float32Array(MOTES * 5);

  constructor() {
    const tex = new THREE.DataTexture(sheet.data, ATLAS_W, ATLAS_H, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    this.solid = new Layer(N + DECALS, tex, false); this.light = new Layer(GLOWS + MOTES, tex, true);
    this.group.add(this.solid.mesh, this.light.mesh);
    for (let i = 0; i < MOTES; i++) this.mote.set([rnd() * SPAN * 2, rnd(), -100 + rnd() * 150, rnd() * 6.28, 0.5 + rnd()], i * 5);
  }
  /** 지금 살아 있는 조각 수 (시험용) */
  live() { return this.alive; }
  /** 지금 보이는 탄피와 탄흔의 수 (시험용) */
  traces() {
    let casings = 0, holes = 0; for (let i = 0; i < N; i++) if (this.life[i] > 0 && this.flag[i] & CASEY) casings++;
    for (const t of this.holeT) if (t > 0) holes++; return { casings, holes };
  }
  /** 날아다니던 조각을 모두 지운다 (되살아났을 때. 탄흔은 남는다) */
  clear() { this.life.fill(0); this.sirenAt.fill(-9); }

  /** 방이 바뀌었다: 남은 효과를 지우고 먼지의 색 · 범위를 맞춘다. room 을 주면 발판 · 등의 자리도 안다 */
  setRoom(mood: Mood, W: number, _H: number, floorY: number, room: FxRoom = {}) {
    this.clear(); this.hole.fill(0); this.holeT.fill(0); this.holeN = 0; this.W = W; this.floorY = floorY;
    this.tiles = room.tiles ?? null; this.tw = room.w ?? Math.round(W / TILE); this.theme = room.theme ?? 'office'; this.lamps = room.lamps ?? [];
    this.tone.set(mood.dust); this.haze.set(mood.rim);
    this.haze.multiplyScalar(1 / Math.max(0.05, this.haze.r * 0.3 + this.haze.g * 0.6 + this.haze.b * 0.1)).lerp(_w, 0.74);
    setRamp(WIND, [[mood.dust, 0.05], [mood.dust, 0.1], [mood.dust, 0.14], [mood.dust, 0.12], [mood.dust, 0.08], [mood.dust, 0.04]]);
    setRamp(STEAM, [[mood.dust, 0.2], [mood.dust, 0.3], [mood.dust, 0.27], [mood.dust, 0.22], [mood.dust, 0.16], [mood.dust, 0.1]]);
    this.paperT = 2 + rnd() * 3;
  }

  // ---------- 조각 만들기 ----------
  /** 조각 하나를 만들고 번호를 돌려준다. 나머지 값은 부른 쪽이 고친다 (빈자리가 없으면 오래된 것을 덮는다) */
  private add(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r: number, size = 1) {
    let i = this.next; for (let k = 0; k < 48 && this.life[i] > 0; k++) i = (i + 1) % N;
    this.next = (i + 1) % N;
    this.kind[i] = kind; this.X[i] = x; this.Y[i] = y; this.Z[i] = z; this.U[i] = vx; this.V[i] = vy; this.Wz[i] = vz; this.age[i] = 0; this.life[i] = life;
    this.ram[i] = r; this.size[i] = size;
    this.grav[i] = 0; this.drag[i] = 0; this.bias[i] = 18; this.spr[i] = 0; this.nf[i] = 1; this.flag[i] = 0; this.lum[i] = 1; this.seed[i] = rnd(); this.flip[i] = 0;
    this.hits[i] = 0;
    return i;
  }
  /** 그림 조각: 사는 동안 n 장을 차례로 보여 준다 */
  private pic(id: number, n: number, x: number, y: number, vx: number, vy: number, life: number, r = R.white, lum = 1) {
    const i = this.add(SPR, x, y, 0, vx, vy, 0, life, r); this.spr[i] = id; this.nf[i] = n; this.lum[i] = lum; return i;
  }
  /** 불꽃 선: 날아가는 반대쪽으로 꼬리를 끈다. len = 꼬리의 최대 길이(점) */
  private streak(x: number, y: number, a: number, v: number, life: number, r: number, len: number, grav = 500, drag = 4) {
    const i = this.add(LINE, x, y, 0, Math.cos(a) * v, Math.sin(a) * v, 0, life, r, len); this.grav[i] = grav; this.drag[i] = drag; return i;
  }
  /** 네모 점 조각 (부딪히면 튄다) */
  private chip(x: number, y: number, vx: number, vy: number, life: number, r: number, size: number, grav = 640) {
    const i = this.add(BOX, x, y, 0, vx, vy, 0, life, r, size); this.grav[i] = grav; this.flag[i] = HIT; this.hits[i] = 2; return i;
  }
  /** 연기 뭉치. big 이면 큰 것 */
  private puff(x: number, y: number, vx: number, vy: number, life: number, big = false, lum = 1) {
    const i = this.pic((big ? S.cloud : S.smoke) + pick(3) * PUFF, PUFF, x, y, vx, vy, life, R.white, lum); this.drag[i] = 3.2; this.grav[i] = -26;
    this.flag[i] = SWAY | THIN; this.flip[i] = pick(2); this.bias[i] = 12; return i;
  }
  /** 바닥에 깔리는 먼지 (dir 쪽으로 퍼진다) */
  private low(x: number, y: number, dir: number, v: number, life: number, big = false, lum = 1) {
    const i = this.pic((big ? S.wave : S.dust) + pick(3) * PUFF, PUFF, x, y, dir * v, 0, life, R.white, lum); this.drag[i] = 5; this.flag[i] = THIN;
    this.flip[i] = dir < 0 ? 1 : 0; return i;
  }
  /** 부른 쪽의 색으로 식는 색을 만든다 (한 번 만든 것은 다시 쓴다) */
  private hue(color: string | number) {
    const had = this.keys.get(color); if (had !== undefined) return had;
    const id = this.rampNext; this.rampNext = id + 1 < RAMPS ? id + 1 : FIXED;
    for (const [k, v] of this.keys) if (v === id) { this.keys.delete(k); break; }
    _d.set(color); if (_d.r > 0.6 && _d.g < 0.16 && _d.b < 0.35) _d.lerp(_c.set('#ffb8c8'), 0.42); // 위험의 빨강과 헷갈리지 않게 살짝 흐린 분홍으로
    const put = (k: number, m: number, w: number) => { _c.copy(_d).lerp(_w, w).multiplyScalar(m); ramps.set([_c.r, _c.g, _c.b], (id * STEPS + k) * 3); };
    put(0, 2.3, 0.75); put(1, 1.8, 0.28); put(2, 1.3, 0.05); put(3, 0.85, 0);
    for (const [k, m] of [[4, 0.42], [5, 0.2]] as const) { _c.copy(_d).lerp(_n, 0.45).multiplyScalar(m); ramps.set([_c.r, _c.g, _c.b], (id * STEPS + k) * 3); }
    this.keys.set(color, id); return id;
  }

  // ---------- 총 ----------
  /** 총구 화염. ang 은 시뮬레이션 각도(아래가 +) */
  muzzle(x: number, y: number, _z: number, ang: number, enemy: boolean) {
    const a = -ang, c = Math.cos(a), s = Math.sin(a), k = Math.round(Math.atan2(Math.abs(s), Math.abs(c)) / (Math.PI / 16));
    const f = this.pic(enemy ? S.flashB : S.flashA, enemy ? 3 : 4, x, y, 0, 0, enemy ? 0.054 : 0.066); this.spr[f] += k; this.flag[f] = TURNED;
    this.flip[f] = (c < 0 ? 1 : 0) | (s < 0 ? 2 : 0); this.bias[f] = 22;
    this.pool(x + c * 10, y + s * 10, enemy ? 30 : 44, enemy ? 24 : 34, 0.055, enemy ? '#ff9560' : '#ffb45a', enemy ? 0.16 : 0.24);
    const r = enemy ? R.sparkE : R.spark;
    for (let i = 0; i < (enemy ? 4 : 7); i++) this.streak(x + c * 6, y + s * 6, a + spread(0.42), 240 + rnd() * 460, 0.07 + rnd() * 0.15, r, 5, 420, 7);
    for (let i = 0; i < (enemy ? 1 : 2) + pick(2); i++) {
      const v = 26 + i * 52 + rnd() * 30, o = 3 + i * 7, big = i === 0 && !enemy;
      const q = this.puff(x + c * o + spread(2), y + s * o + spread(3), c * v + spread(10), s * v + 8 + rnd() * 14, (0.75 - i * 0.18) * (0.7 + rnd() * 0.6), big, enemy ? 0.7 : 0.9);
      this.ram[q] = R.smoke; this.age[q] = -0.035 - i * 0.012;
    }
  }
  /** 권총에서 튀어나온 탄피: 두 번 튕기고 한동안 바닥에 남는다. 다섯 개까지만 (바닥의 탄피로 쏜 수를 셀 수 없게. rig.ts 와 같다) */
  casing(x: number, y: number, _z: number, dir: 1 | -1) {
    let n = 0, old = -1, oa = 0; for (let i = 0; i < N; i++) if (this.life[i] > 0 && this.flag[i] & CASEY) { n++; if (this.age[i] > oa) { oa = this.age[i]; old = i; } }
    if (n >= 5 && old >= 0) this.life[old] = 0;
    const i = this.pic(S.casing, 1, x, y, -dir * (34 + rnd() * 44), 178 + rnd() * 62, 2.4 + rnd() * 1.6); this.Wz[i] = -30 + rnd() * 54; this.grav[i] = 760;
    this.flag[i] = HIT | CASEY | THIN; this.hits[i] = 2; this.size[i] = 2; this.seed[i] = rnd() * 8; this.nf[i] = rnd() < 0.5 ? 1 : -1;
  }

  // ---------- 맞음 ----------
  private sx = 0; private sy = 0; private snx = 0; private sny = 0; private wood = false;
  /** 맞은 면을 찾는다 (탄은 벽 속으로 조금 들어간 자리에서 멈춘다): sx · sy = 면 위의 점, snx · sny = 면이 보는 쪽. 벽이 없으면 false */
  private surface(x: number, y: number, nx: number, ny: number) {
    this.sx = x; this.sy = y; this.wood = false;
    if (Math.abs(nx) > Math.abs(ny) * 0.8) { this.snx = nx > 0 ? 1 : -1; this.sny = 0; } else { this.snx = 0; this.sny = ny > 0 ? 1 : -1; }
    if (!this.tiles) return true;
    let tx = Math.floor(x / TILE), ty = Math.floor(-y / TILE);
    if (!this.wall(tx, ty)) { tx = Math.floor((x - nx * 10) / TILE); ty = Math.floor(-(y - ny * 10) / TILE); if (!this.wall(tx, ty)) return false; }
    this.wood = this.tiles[ty * this.tw + tx] === 2; let best = 1e9;
    const go = (d: number, fx: number, fy: number) => { if (d > -14 && d < best && !this.wall(tx + fx, ty - fy)) { best = d; this.snx = fx; this.sny = fy; } };
    if (nx > 0.02) go(((tx + 1) * TILE - x) / nx, 1, 0); if (nx < -0.02) go((x - tx * TILE) / -nx, -1, 0); if (ny > 0.02) go((-ty * TILE - y) / ny, 0, 1);
    if (ny < -0.02) go((y + (ty + 1) * TILE) / -ny, 0, -1);
    if (best > 1e8) return true;
    if (this.snx) { this.sx = this.snx > 0 ? (tx + 1) * TILE : tx * TILE; this.sy = Math.max(-(ty + 1) * TILE + 4, Math.min(-ty * TILE - 4, y + ny * best)); }
    else { this.sy = this.sny > 0 ? -ty * TILE : -(ty + 1) * TILE; this.sx = Math.max(tx * TILE + 4, Math.min((tx + 1) * TILE - 4, x + nx * best)); }
    return true;
  }
  private wall(tx: number, ty: number) {
    const h = this.tiles ? this.tiles.length / this.tw : 0; if (tx < 0 || ty < 0 || tx >= this.tw || ty >= h) return true; const v = this.tiles![ty * this.tw + tx];
    return v === 1 || v === 2;
  }

  /** 탄이 맞은 자리. (nx, ny) 는 튀어나오는 방향. color 는 맞은 적의 색. mine = 내가 쏜 탄 (자국이 곧 옅어진다) */
  impact(x: number, y: number, _z: number, nx: number, ny: number, kind: HitKind, color: string | number = '#e6d6e8', mine = false) {
    const back = Math.atan2(ny, nx);
    if (kind === 'glass') {
      this.star(S.ice, x, y, 0.06);
      for (let i = 0; i < 5; i++) this.streak(x, y, back + Math.PI + spread(0.7), 140 + rnd() * 260, 0.1 + rnd() * 0.12, R.ice, 4, 400); return;
    }
    if (kind === 'armor') { this.ricochet(x, y, nx, ny); return; }
    if (kind === 'body') { this.wound(x, y, nx, ny, color); return; }
    if (!this.surface(x, y, nx, ny)) { // 벽이 아닌 것(경보기 · 막 쓰러진 적)에 맞았다: 자국 없이 불꽃만
      this.star(S.star, x, y, 0.08); this.pool(x, y, 26, 22, 0.05, '#ffb45a', 0.16);
      for (let i = 0; i < 9; i++) this.streak(x, y, back + spread(1.5), 130 + rnd() * 330, 0.1 + rnd() * 0.22, R.spark, 6, 620, 5);
      for (let i = 0; i < 6; i++) this.chip(x, y, nx * 60 + spread(110), 50 + rnd() * 110, 0.5 + rnd() * 0.5, R.stone, 1 + pick(2)); return;
    }
    const X = this.sx, Y = this.sy, fx = this.snx, fy = this.sny, face = Math.atan2(fy, fx), r = this.wood ? R.wood : R.stone;
    // 되튀는 방향: 들어온 쪽의 거울과 면이 보는 쪽의 가운데
    const dot = nx * fx + ny * fy, out = Math.atan2(2 * dot * fy - ny + fy, 2 * dot * fx - nx + fx);
    this.decal(X, Y, fx, fy, mine);
    this.star(S.star, X + fx * 2, Y + fy * 2, 0.06);
    const hot = this.add(BOX, X - fx * 1.5, Y - fy * 1.5, 0, 0, 0, 0, 0.5 + rnd() * 0.3, R.spark, 2); this.bias[hot] = 19; // 맞은 자리가 잠깐 달아오른다
    this.pool(X + fx * 6, Y + fy * 6, 22, 18, 0.05, '#ffb45a', 0.14);
    for (let i = 0; i < 7; i++) this.streak(X + fx * 2, Y + fy * 2, out + spread(1.05), 130 + rnd() * 330, 0.1 + rnd() * 0.2, R.spark, 6, 620, 5);
    for (let i = 0; i < 6; i++) {
      const a = face + spread(1.1), v = 40 + rnd() * 130; this.chip(X + fx * 3, Y + fy * 3, Math.cos(a) * v, Math.sin(a) * v + 50, 0.5 + rnd() * 0.7, r, i < 2 ? 2 : 1);
    }
    // 먼지 원뿔: 면에서 밖으로 뿜었다가 가라앉는다
    for (let i = 0; i < 4; i++) {
      const v = 50 + i * 46, a = face + spread(0.26 + i * 0.05);
      this.puff(X + fx * (3 + i * 2), Y + fy * (3 + i * 2), Math.cos(a) * v, Math.sin(a) * v, 0.4 + rnd() * 0.35, i === 0, this.wood ? 0.85 : 1);
    }
  }
  private star(id: number, x: number, y: number, life: number) { const i = this.pic(id, 3, x, y, 0, 0, life); this.bias[i] = 22; this.flip[i] = pick(4); return i; }
  /** 탄흔: 옆면이면 모서리가 파이고, 방의 옆벽 · 천장 · 바닥이면 구멍이 남는다. 내 탄은 한 칸 안에서 하나로 합쳐진다 */
  private decal(x: number, y: number, fx: number, fy: number, mine: boolean) {
    const T = this.holeT, H = this.hole; let at = -1;
    if (mine) for (let i = 0; i < DECALS; i++) {
      if (T[i] > 0 && T[i] < LASTING && Math.hypot(H[i * 5] - x, H[i * 5 + 1] - y) < TILE) { T[i] = 4 + rnd() * 3; return; }
    }
    for (let i = 0; i < DECALS && at < 0; i++) if (T[i] <= 0) at = i;
    if (at < 0) { at = this.holeN; this.holeN = (at + 1) % DECALS; } T[at] = mine ? 4 + rnd() * 3 : LASTING;
    const flat = fy > 0 && y <= this.floorY + 1, side = flat || fx !== 0 && (x < TILE * 1.5 || x > this.W - TILE * 1.5), o = at * 5;
    const fl = side ? pick(flat ? 2 : 4) : fx ? (fx > 0 ? 1 : 0) | (rnd() < 0.5 ? 2 : 0) : 4 | (fy > 0 ? 0 : 1) | (rnd() < 0.5 ? 2 : 0);
    this.hole.set([x, flat ? y - P : y, (flat ? S.scuff : side ? S.hole : S.bite) + pick(2), fl, side ? 6 : 17], o);
  }
  /** 방탄에 튕김: 노란 불꽃 + 꺾여 나가는 선 */
  private ricochet(x: number, y: number, nx: number, ny: number) {
    const back = Math.atan2(ny, nx), up = nx > 0 ? back + 0.75 + rnd() * 0.3 : back - 0.75 - rnd() * 0.3;
    this.star(S.gold, x, y, 0.1);
    this.pool(x, y, 40, 34, 0.07, '#ffd84a', 0.24);
    for (let i = 0; i < 12; i++) this.streak(x, y, back + spread(1.35), 150 + rnd() * 420, 0.12 + rnd() * 0.26, R.gold, 7, 700, 4.5);
    const s = this.streak(x, y, up, 1500, 0.13, R.gold, 26, 0, 0); this.bias[s] = 22; const q = this.streak(x, y, up, 1500, 0.1, R.gold, 12, 0, 0); this.seed[q] = 1;
    this.flag[q] = THICK;
    for (let i = 0; i < 4; i++) this.chip(x, y, nx * 60 + spread(90), 60 + rnd() * 120, 0.5 + rnd() * 0.5, R.gold, 1);
  }
  /** 살에 맞음: 하얀 터짐 + 적 색 조각 + 탄이 나가는 쪽의 선 */
  private wound(x: number, y: number, nx: number, ny: number, color: string | number) {
    const r = this.hue(color), through = Math.atan2(-ny, -nx), p = this.pic(S.pop, 4, x, y, 0, 0, 0.12); this.bias[p] = 24; this.pool(x, y, 32, 28, 0.06, '#ffffff', 0.16);
    for (let i = 0; i < 5; i++) this.streak(x, y, through + spread(0.45), 220 + rnd() * 380, 0.1 + rnd() * 0.14, r, 8, 200, 5);
    for (let i = 0; i < 13; i++) {
      const a = through + spread(i < 8 ? 0.8 : 2.6), v = 60 + rnd() * 210;
      const c = this.chip(x, y, Math.cos(a) * v, Math.sin(a) * v + 70, 0.45 + rnd() * 0.55, r, i < 4 ? 3 : i < 9 ? 2 : 1, 560);
      this.lum[c] = 0.85;
    }
  }

  // ---------- 유리 ----------
  /** 유리 한 칸이 깨진다 (가운데 x, y · 크기 h). 조각은 탄이 날아가는 쪽으로 흩어져 바닥에 몇 초 남는다 */
  shatter(x: number, y: number, h: number, dir: 1 | -1) {
    this.pool(x, y, 34, 40, 0.07, '#bfe6ff', 0.2);
    for (let i = 0; i < 30; i++) {
      const z = -72 + rnd() * 84, f = rnd(), vx = dir * (24 + f * f * 300) + spread(24);
      const c = this.pic(S.shard + pick(SHARD.length), 1, x + spread(h * 0.45), y + spread(h * 0.5), vx, spread(60) + f * 70, 4 + rnd() * 4);
      this.Z[c] = z; this.Wz[c] = spread(46); this.grav[c] = 640; this.drag[c] = 0.5; this.flag[c] = HIT | GLASSY | THIN; this.hits[c] = 2; this.size[c] = 1;
      this.bias[c] = 3; this.seed[c] = rnd() * 40; this.nf[c] = 5 + pick(9);
    }
    for (let i = 0; i < 16; i++) {
      const c = this.chip(x + spread(h * 0.45), y + spread(h * 0.5), dir * (40 + rnd() * 260), spread(90) + 30, 0.7 + rnd() * 0.9, R.ice, 1); this.Z[c] = -70 + rnd() * 80; this.bias[c] = 3;
    }
    for (let i = 0; i < 5; i++) {
      const t = this.pic(S.twinkle, 3, x + dir * rnd() * 30, y + spread(h * 0.5), dir * 40, 0, 0.16); this.age[t] = -rnd() * 0.12; this.Z[t] = -40 + rnd() * 50;
    }
  }

  // ---------- 쓰러짐 ----------
  /** 캐릭터가 픽셀 조각으로 흩어진다. (x, y) = 발. n 이 크면(120 이상) 보스의 마지막 */
  burst(x: number, y: number, w: number, h: number, color: string | number, dir: 1 | -1, n = 40) {
    if (n >= 120) { this.finale(x, y, w, h, color, dir); return; }
    const r = this.hue(color), mid = y + h * 0.55, p = this.pic(S.pop, 4, x, mid, dir * 40, 0, 0.14); this.bias[p] = 24; this.pool(x, mid, 60, 56, 0.09, color, 0.3);
    // 맞은 순간: 탄이 날아간 쪽으로 튀는 조각
    for (let i = 0; i < n * 0.45; i++) {
      const a = (dir > 0 ? 0 : Math.PI) + spread(1), v = 60 + rnd() * 230;
      const c = this.chip(x + spread(w * 0.3), mid + spread(h * 0.3), Math.cos(a) * v, Math.sin(a) * v + 90, 0.5 + rnd() * 0.7, r, 1 + pick(3));
      this.lum[c] = 0.9;
    }
    for (let i = 0; i < 4; i++) this.streak(x, mid, (dir > 0 ? 0 : Math.PI) + spread(0.5), 260 + rnd() * 300, 0.12 + rnd() * 0.14, r, 9, 100, 4);
    this.rise(x, y, w, h, r, dir, Math.round(n * 1.1), 0.12, 0.66, 1.35);
    this.code(x, y + h * 0.5, w, h * 0.4, r, dir, 6, 0.05, 0.4);
    for (let i = 0; i < 2; i++) {
      const s = this.puff(x + dir * i * 9, y + h * (0.5 - 0.3 * i), dir * (14 + rnd() * 20), 6, 0.6 + rnd() * 0.3, i > 0, 0.6); this.age[s] = -0.16 - i * 0.12;
      this.bias[s] = 4;
    }
  }
  /** 쓰러지는 몸이 빛나는 점이 되어 떠오른다. from ~ from + over 초에 걸쳐, 넘어가는 몸을 따라가며 */
  private rise(x: number, y: number, w: number, h: number, r: number, dir: number, n: number, from: number, over: number, lean: number) {
    for (let i = 0; i < n; i++) {
      const f = (i + rnd()) / n, tilt = Math.min(1, f * 1.7) ** 2 * lean, C = Math.cos(tilt), D = Math.sin(tilt), q = rnd() * h, off = spread(w * 0.4);
      const c = this.add(BOX, x + dir * (D * q + C * off), y + C * q + Math.abs(D * off) + 3, 0, dir * (4 + rnd() * 20), 16 + rnd() * 34, 0, 0.45 + rnd() * 0.75, r, rnd() < 0.3 ? 3 : 2);
      this.age[c] = -(from + f * over); this.grav[c] = -90 - rnd() * 90; this.drag[c] = 1.2; this.flag[c] = SWAY; this.bias[c] = 10; this.lum[c] = 0.72;
    }
  }
  /** 코드 글자가 튀어 올랐다가 떨어진다 */
  private code(x: number, y: number, w: number, h: number, r: number, dir: number, n: number, from: number, over: number) {
    for (let i = 0; i < n; i++) {
      const c = this.pic(S.glyph + pick(GLYPH.length), 1, x + spread(w * 0.5), y + spread(h), dir * (20 + rnd() * 60) + spread(50), 70 + rnd() * 90, 0.9 + rnd() * 0.6, r, 0.9);
      this.age[c] = -(from + rnd() * over); this.grav[c] = 300; this.drag[c] = 0.6; this.flag[c] = HIT | CODE | THIN; this.hits[c] = 1; this.size[c] = 7;
      this.seed[c] = rnd() * 9; this.bias[c] = 20;
    }
  }
  /** 보스의 마지막: 번쩍 → 몸 곳곳이 터짐 → 빛기둥으로 접히며 코드 비가 내린다 (약 2.4초) */
  private finale(x: number, y: number, w: number, h: number, color: string | number, dir: 1 | -1) {
    const r = this.hue(color), mid = y + h * 0.5;
    const pop = (px: number, py: number, at: number, big: boolean) => {
      const white = big && !this.calm, p = this.pic(white ? S.white : S.pop, white ? 3 : 4, px, py, 0, 0, white ? 0.16 : 0.14); this.age[p] = -at; this.bias[p] = 24;
      const g = this.pool(px, py, big ? 120 : 52, big ? 100 : 44, 0.12, color, (big ? 0.5 : 0.3) * (this.calm ? 0.3 : 1)); this.age[g] = -at;
      for (let i = 0; i < (big ? 14 : 5); i++) {
        const s = this.streak(px, py, rnd() * 6.28, 200 + rnd() * (big ? 480 : 260), 0.16 + rnd() * 0.24, i & 1 ? r : R.spark, 9, 420, 4); this.age[s] = -at;
      }
      for (let i = 0; i < (big ? 12 : 6); i++) { const c = this.chip(px, py, spread(190), 60 + rnd() * 190, 0.7 + rnd() * 0.7, r, 1 + pick(3)); this.age[c] = -at; }
      for (let i = 0; i < 2; i++) { const s = this.puff(px + spread(10), py, spread(30), 20 + rnd() * 20, 0.8 + rnd() * 0.4, true, 0.8); this.age[s] = -at - 0.06; }
    };
    pop(x, mid, 0, true); this.ring(x, mid, 6, 74, 0.45, r, 1.1, 0, 0);
    for (let i = 0; i < 9; i++) pop(x + spread(w * 0.42), y + h * (0.15 + rnd() * 0.75), 0.22 + i * 0.15 + rnd() * 0.06, false);
    this.rise(x, y, w, h, r, dir, 120, 0.35, 1.35, 0.35);
    this.code(x, mid, w * 1.4, h * 0.4, r, dir, 16, 0.1, 1.5);
    // 마지막: 빛기둥 하나로 접힌다
    this.column(x, y, h * 2.2, 30, 0.6, r, 1.72); pop(x, mid, 1.78, true); this.ring(x, y + 3, 4, 100, 0.6, r, 0.9, 0, 1.8);
    // 천장에서 내리는 코드 비
    for (let i = 0; i < 26; i++) {
      const c = this.pic(S.glyph + pick(GLYPH.length), 1, x + spread(230), y + 230 + rnd() * 50, 0, -50 - rnd() * 50, 2.1 + rnd() * 0.8, r, 0.8);
      this.age[c] = -1.7 - rnd() * 1; this.grav[c] = 110; this.flag[c] = HIT | CODE | THIN; this.hits[c] = 1; this.size[c] = 7; this.seed[c] = rnd() * 9;
      this.bias[c] = -20;
    }
  }

  // ---------- 순간이동 · 경보 ----------
  /** 순간이동 · 부르기: 몸이 세로줄 하나로 접힌다. clock 이면 시계 눈금의 고리와 달력 낱장이 흩어진다 (월요일 아침). (x, y) = 발 */
  warp(x: number, y: number, h: number, color: string | number, clock = true) {
    const r = this.hue(color), mid = y + h * 0.5;
    this.column(x, y, h * 1.35, 20, 0.42, r, 0); this.pool(x, mid, 70, 90, 0.16, color, 0.3);
    if (clock) for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, C = Math.cos(a), D = Math.sin(a), big = i % 3 === 0;
      const c = this.add(LINE, x + C * 26, mid + D * 26, 0, C * 110, D * 110, 0, 0.75, R.dial, big ? 5 : 3);
      this.drag[c] = 3.4; this.flag[c] = AIMED; this.seed[c] = a; this.hits[c] = big ? 2 : 1; this.bias[c] = 14;
    }
    // 시곗바늘 둘이 휙 돈다
    if (clock) for (let i = 0; i < 2; i++) {
      const c = this.add(LINE, x, mid, 0, 0, 0, 0, 0.4, R.dial, i ? 17 : 11); this.flag[c] = AIMED | SWAY; this.seed[c] = 1.57 + i * 2; this.hits[c] = i ? 1 : 2;
      this.bias[c] = 16;
    }
    if (clock) for (let i = 0; i < 7; i++) this.page(x + spread(14), mid + spread(h * 0.4), spread(130), 60 + rnd() * 110, 1.2 + rnd() * 0.9);
    for (let i = 0; i < 26; i++) {
      const up = rnd() < 0.5 ? 1 : -1, c = this.add(BOX, x + spread(12), mid + spread(h * 0.5), 0, spread(26), up * (60 + rnd() * 150), 0, 0.25 + rnd() * 0.4, r, rnd() < 0.4 ? 2 : 1);
      this.drag[c] = 3; this.age[c] = -rnd() * 0.16;
    }
  }
  /** 달력 낱장: 팔랑거리며 떨어진다 */
  private page(x: number, y: number, vx: number, vy: number, life: number) {
    const c = this.pic(S.page, 1, x, y, vx, vy, life); this.grav[c] = 170; this.drag[c] = 2.2; this.flag[c] = HIT | PAGEY | SWAY | THIN; this.hits[c] = 0;
    this.size[c] = 4; this.seed[c] = rnd() * 6; this.nf[c] = rnd() < 0.5 ? 1 : -1; return c;
  }
  /** 세로 빛기둥: 길고 짧은 빛줄기들이 가운데 한 줄로 모이며 사라진다. w = 처음의 폭(점) */
  private column(x: number, y: number, h: number, w: number, life: number, r: number, wait: number) {
    const n = Math.round(w * 0.72);
    for (let i = 0; i <= n; i++) {
      const core = i === n, off = core ? 0 : (i / (n - 1) - 0.5) * w * P, far = Math.abs(off) / (w * P * 0.5);
      const c = this.add(BOX, x, y, 0, off, 0, 0, life * (core ? 1 : 0.55 + rnd() * 0.35), core ? R.white : r, core ? 3 : 1 + pick(2));
      this.flag[c] = COLUMN; this.seed[c] = h * (core ? 1 : (1 - far * 0.5) * (0.7 + rnd() * 0.35)); this.age[c] = -wait - far * 0.03; this.bias[c] = core ? 21 : 20;
      this.lum[c] = core ? 2.2 : 0.8 - far * 0.35;
    }
  }
  /** 점 고리: r0 → r1 (점) 으로 퍼진다. cut = 끊는 수 */
  private ring(x: number, y: number, r0: number, r1: number, life: number, r: number, lum: number, cut: number, wait: number) {
    const c = this.add(RING, x, y, 0, r0, r1, 0, life, r, cut); this.lum[c] = lum; this.age[c] = -wait; this.bias[c] = 8; this.flag[c] = THIN; return c;
  }
  /** 울리는 경보기: 매 프레임 불러도 된다 (0.5초마다 소리의 고리가 퍼진다) */
  siren(x: number, y: number) {
    const A = this.sirenAt; let q = 0;
    for (let i = 0; i < 8; i += 2) { if (Math.abs(A[i + 1] - x) < 2) { q = i; break; } if (A[i] < A[q]) q = i; } // 경보기마다 따로 센다 (넷까지)
    if (Math.abs(A[q + 1] - x) < 2 && this.t0 - A[q] < 0.5) return;
    A[q] = this.t0; A[q + 1] = x;
    for (let i = 0; i < 2; i++) { const c = this.ring(x, y, 6 - i, 42 - i * 9, 0.75, R.alarm, 0.95 - i * 0.25, 2, i * 0.1); this.bias[c] = -40; } // 사람 뒤로 퍼진다
    this.pool(x, y, 46, 46, 0.22, '#ff8a9a', 0.12);
  }

  // ---------- 발밑 ----------
  /** 발을 디딜 때 · 떨어져 닿을 때의 먼지. n 이 클수록 크게 (8 = 착지) */
  dust(x: number, y: number, n: number) {
    const big = n >= 6;
    for (let d = -1; d < 2; d += 2) if (big || (d > 0) === (rnd() < 0.5)) this.low(x + d * (big ? 4 : 2), y, d, big ? 78 : 30, big ? 0.42 : 0.3, big, big ? 1 : 0.8);
    if (big) {
      this.low(x, y, rnd() < 0.5 ? 1 : -1, 14, 0.32, false, 0.8);
      for (let i = 0; i < n * 0.6; i++) this.chip(x + spread(8), y + 2, spread(90), 30 + rnd() * 70, 0.25 + rnd() * 0.3, R.stone, 1, 520);
    }
  }
  /** 달릴 때 뒷발이 차는 작은 먼지. dir = 달리는 쪽 */
  step(x: number, y: number, dir: 1 | -1) {
    this.low(x - dir * 5, y, -dir, 26, 0.34, false, 0.75);
    if (rnd() < 0.6) this.chip(x - dir * 4, y + 2, -dir * (20 + rnd() * 40), 30 + rnd() * 40, 0.3, R.stone, 1, 480);
  }

  /** 빛 웅덩이 (더하는 층): 세 단으로 끊긴 점무늬 빛 */
  private pool(x: number, y: number, w: number, h: number, life: number, color: string | number, k: number) {
    const i = this.add(POOL, x, y, 0, w, h, 0, life, this.tint(color), k); this.bias[i] = 2; return i;
  }
  /** 단색의 흐름 (빛 웅덩이용) */
  private tints = new Map<string | number, number>();
  private tint(color: string | number) {
    let id = this.tints.get(color); if (id !== undefined) return id;
    id = this.tints.size % TINTS; for (const [k, v] of this.tints) if (v === id) { this.tints.delete(k); break; }
    _c.set(color); tintCol.set([_c.r, _c.g, _c.b], id * 3); this.tints.set(color, id); return id;
  }

  // ---------- 매 프레임 ----------
  /** dt 는 게임 속 시간(초), lit 은 천장 등이 켜진 정도, cam 은 보는 자리. 그린 다음에 움직인다 (막 생긴 화염의 첫 장이 빠지지 않게) */
  update(dt: number, t: number, lit: number, cam: THREE.Vector3) {
    this.t0 = t; let live = 0; const shade = 0.4 + 0.6 * lit;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      live++; const age = this.age[i];
      if (age >= 0) this.draw(i, age / this.life[i], t, shade);
      const a = (this.age[i] = age + dt); if (a >= this.life[i]) { this.life[i] = 0; continue; }
      if (a >= 0) this.move(i, dt);
    }
    this.alive = live;
    const H = this.hole;
    for (let i = 0; i < DECALS; i++) {
      const o = i * 5, left = this.holeT[i]; if (left <= 0) continue; if (left < LASTING) this.holeT[i] = Math.max(0, left - dt);
      this.solid.sprite(H[o + 2], H[o], H[o + 1], 0, H[o + 4], shade, shade, shade, Math.min(1, Math.max(0.06, left)), H[o + 3]);
    }
    if (this.density > 0) this.air(dt, t, lit, cam);
    this.solid.flush(); this.light.flush();
  }

  private draw(i: number, k: number, t: number, shade: number) {
    const L = this.solid, x = this.X[i], y = this.Y[i], z = this.Z[i], d = z + this.bias[i], fl = this.flag[i], kind = this.kind[i], sz = this.size[i];
    if (kind === POOL) {
      const o = this.ram[i] * 3, m = sz * (k < 0.5 ? 1 : 0.45);
      this.light.put(x, y, z, d, this.U[i], this.V[i], this.U[i] / 2, this.V[i] / 2, tintCol[o] * m, tintCol[o + 1] * m, tintCol[o + 2] * m, 1, 0, 0, 0, POOL); return;
    }
    const o = (this.ram[i] * STEPS + Math.min(STEPS - 1, Math.floor((1 - (1 - k) ** 1.5) * STEPS))) * 3, lum = this.lum[i], r = ramps[o] * lum, g = ramps[o + 1] * lum, b = ramps[o + 2] * lum;
    const thin = fl & THIN ? (k < 0.62 ? 1 : Math.max(0.06, 1 - (k - 0.62) * 2.5)) : 1;
    if (kind === LINE) {
      let dx: number, dy: number, th = 1;
      if (fl & AIMED) {
        const a = this.seed[i] + (fl & SWAY ? -k * k * 9 : 0), n = sz * P * (1 - k * 0.6) * (fl & SWAY ? 1 : -1); dx = Math.cos(a) * n; dy = Math.sin(a) * n;
        th = this.hits[i];
      } else {
        const v = Math.hypot(this.U[i], this.V[i]) || 1, n = (fl & AIR ? sz * Math.sin(k * 3.14) : Math.min(sz, 1 + v * 0.018, v * this.age[i] / P) * (1 - k * 0.85)) * P;
        dx = -this.U[i] / v * n; dy = -this.V[i] / v * n; if (fl & THICK) th = 2;
      }
      (fl & AIR ? this.light : L).put(x, y, z, d, dx, dy, th, 0, r, g, b, 1, 0, 0, 0, LINE); return;
    }
    if (kind === RING) {
      const e = 1 - (1 - k) * (1 - k), R0 = Math.round(this.U[i] + (this.V[i] - this.U[i]) * e), n = R0 * 2 + 3;
      L.put(x, y, z, d, n, n, n / 2, n / 2, r, g, b, thin, sz, k < 0.35 ? 2 : 1, 0, RING); return;
    }
    if (kind === BOX) {
      if (fl & COLUMN) {
        const e = (1 - k) * (1 - k), w = Math.max(1, Math.round(sz * (k < 0.5 ? 1 : 0.5))), h = Math.round(this.seed[i] / P * (0.55 + 0.6 * Math.min(1, k * 4)));
        L.put(x + this.U[i] * e, y, z, d, w, h, w / 2, 0, r, g, b, k > 0.7 ? Math.max(0.06, 1 - (k - 0.7) * 3) : lum < 0.62 ? 0.55 : 1, 0, 0, 0, BOX); return;
      }
      const n = Math.max(1, Math.round(sz * (k < 0.45 ? 1 : 1.25 - k)));
      if (fl & HIT && n > 1) {
        const q = i % 3; L.sprite(S.chip + (n > 2 ? 3 + (i & 3) : q), x, y, z, d, r, g, b, 1, fl & REST ? 0 : Math.floor(this.seed[i] * 8 + this.age[i] * 14) & 3);
        return;
      }
      L.put(x, y, z, d, n, n, n / 2, n / 2, r, g, b, 1, 0, 0, 0, BOX); return;
    }
    // 그림
    let id = this.spr[i], f = this.flip[i], m = lum; const nf = this.nf[i];
    if (fl & CASEY) {
      const q = ((Math.floor(this.seed[i]) % 8) + 8) % 8; id += CASE_F[q]; f = CASE_R[q];
      m = shade * (fl & REST && Math.floor(t * 1.7 + i) % 9 === 0 ? 1.7 : 1);
      L.sprite(id, x, y, z, d, m, m, m, this.life[i] - this.age[i] < 0.6 ? Math.max(0.06, (this.life[i] - this.age[i]) / 0.6) : 1, f | 8); return;
    }
    if (fl & GLASSY) {
      const left = this.life[i] - this.age[i], kk = left < 0.8 ? Math.max(0.06, left / 0.8) : 1, glint = Math.sin(t * (2 + this.seed[i] * 0.13) + this.seed[i] * 7) > (fl & REST ? 0.965 : 0.86);
      if (fl & REST) id = S.flat + (i % FLAT.length); else f = Math.floor(this.seed[i] + this.age[i] * nf) & 7;
      m = (0.55 + 0.45 * shade) * (glint ? 2 : fl & REST ? 0.8 : 1.05); L.sprite(id, x, y, z, d, m, m, m, kk, f);
      if (glint && fl & REST && i % 3 === 0) L.sprite(S.twinkle + 1 + (i % 2), x, y + 2, z, d + 1, 1, 1, 1, kk, 0); return;
    }
    if (fl & PAGEY) {
      const q = Math.floor(this.seed[i] + (fl & REST ? 0 : this.age[i] * 9 * nf)) & 3; const s = 0.55 + 0.45 * shade;
      L.sprite(id + q, x, y, z, d, s, s, s, thin, (nf < 0 ? 1 : 0) | 8); return;
    }
    if (fl & CODE) {
      if (!(fl & REST) && this.age[i] < this.life[i] * 0.6) id = S.glyph + (Math.floor(this.seed[i] + this.age[i] * 7) % GLYPH.length);
      L.sprite(id, x, y, z, d, r, g, b, thin, thin < 1 ? 0 : 8); return;
    }
    const fr = Math.min(nf - 1, Math.floor(k * nf)); id += fr * (fl & TURNED ? 9 : 1);
    if (fl & AIR) { this.light.sprite(id, x, y, z, d, r, g, b, k < 0.15 ? 0.5 : k < 0.6 ? 0.8 : Math.max(0.06, 0.8 - (k - 0.6) * 1.9), f); return; }
    const h = this.haze; // 연기 · 먼지는 방의 밝기 · 색조를 따른다
    if (fl & THIN) { m *= shade; L.sprite(id, x, y, z, d, r / lum * m * h.r, g / lum * m * h.g, b / lum * m * h.b, thin, f); } else L.sprite(id, x, y, z, d, r, g, b, thin, f);
  }

  private move(i: number, dt: number) {
    const fl = this.flag[i], kind = this.kind[i]; if (fl & REST || kind === RING || kind === POOL || fl & COLUMN) return;
    const e = 1 / (1 + this.drag[i] * dt); this.U[i] *= e; this.V[i] = (this.V[i] - this.grav[i] * dt) * e; this.Wz[i] *= e;
    if (fl & SWAY && kind !== LINE) this.U[i] += Math.sin(this.age[i] * 6 + this.seed[i] * 9) * (fl & PAGEY ? 420 : 50) * dt;
    const px = this.X[i], py = this.Y[i]; let x = px + this.U[i] * dt, y = py + this.V[i] * dt; this.Z[i] += this.Wz[i] * dt;
    if (fl & CASEY) this.seed[i] += (this.hits[i] === 2 ? 26 : 14) * this.nf[i] * dt;
    if (fl & HIT) {
      const rad = this.size[i] * P * 0.5; let ground = this.floorY, hit = y - rad < ground;
      if (this.tiles && !hit) {
        const tx = Math.floor(x / TILE), ty = Math.floor(-(y - rad) / TILE);
        if (this.wall(tx, ty) && !this.wall(tx, Math.floor(-(py - rad) / TILE))) {
          ground = -ty * TILE; hit = this.V[i] < 0;
          if (!hit) { y = py; this.V[i] = 0; } else if (this.Z[i] > 10) this.Z[i] = 10;
        }
        else if (this.wall(tx, ty) && !this.wall(Math.floor(px / TILE), ty)) { x = px; this.U[i] *= -0.35; }
      }
      if (hit) {
        y = ground + rad;
        if (this.hits[i] > 0) { this.hits[i]--; this.V[i] *= fl & CASEY ? -0.42 : fl & GLASSY ? -0.2 : -0.34; this.U[i] *= 0.6; if (Math.abs(this.V[i]) < 14) this.hits[i] = 0; }
        else {
          this.flag[i] |= REST;
          if (fl & CASEY) { this.seed[i] = this.nf[i] > 0 ? 0 : 4; y = ground + P; } if (fl & GLASSY) y = ground + P * 0.5; if (fl & PAGEY) y = ground + P * 3;
        }
      }
    }
    this.X[i] = x; this.Y[i] = y;
  }

  /** 떠다니는 것: 등불 아래의 먼지 · 서버실의 김 · 옥상의 바람과 불티 */
  private air(dt: number, t: number, lit: number, cam: THREE.Vector3) {
    const M = this.mote, L = this.light, top = -TILE, hh = top - this.floorY, c = this.tone, roof = this.theme === 'roof', n = Math.round(MOTES * this.density);
    for (let i = 0; i < n; i++) {
      const o = i * 5, ph = M[o + 3], sp = M[o + 4];
      M[o] += (Math.sin(t * 0.21 * sp + ph) * 5 + (roof ? 46 * sp : 2.4)) * dt; M[o + 1] += (Math.cos(t * 0.17 + ph * 2) * 0.006 - 0.004 * sp) * dt;
      if (M[o + 1] < 0) M[o + 1] += 1; else if (M[o + 1] >= 1) M[o + 1] -= 1;
      const x = cam.x - SPAN + ((((M[o] - cam.x) % (SPAN * 2)) + SPAN * 2) % (SPAN * 2)), y = this.floorY + M[o + 1] * hh, z = M[o + 2];
      if (x < 34 || x > this.W - 34) continue;
      // 등불 아래의 빛기둥 안에서만 또렷하다
      let beam = this.lamps.length ? 0 : 0.35;
      for (const l of this.lamps) {
        const half = 26 + (1 - M[o + 1]) * 66, q = 1 - Math.abs(x - l) / half;
        if (q > 0) beam = Math.max(beam, Math.min(1, q * 1.8) * (0.35 + 0.65 * M[o + 1]));
      }
      const tw = Math.sin(t * 0.9 * sp + ph * 5), I = ((roof ? 0.12 : 0.055) + beam * lit * 0.5) * (0.55 + 0.45 * tw) * (1 + this.slow * 1.3); if (I < 0.035 && !roof) continue;
      if (roof && i % 6 === 0) { // 불티: 바람을 타고 오르며 깜빡인다
        M[o + 1] += 0.05 * sp * dt; const q = 0.35 + 0.65 * Math.max(0, Math.sin(t * 5 * sp + ph * 3)); L.put(x, y, z, z, 1, 1, 0.5, 0.5, q * 1.5, q * 0.52, q * 0.16, 1, 0, 0, 0, BOX); continue;
      }
      const s = i % 11 === 0 && z > -10 ? 2 : 1, J = s > 1 ? I * 0.5 : I; L.put(x, y, z, z, s, s, s / 2, s / 2, c.r * J, c.g * J, c.b * J, 1, 0, 0, 0, BOX);
    }
    if (dt <= 0) return;
    if (this.theme === 'server') {
      // 이중 바닥 틈에서 새는 찬 김
      this.gust -= dt;
      if (this.gust <= 0) {
        this.gust = 0.16 / this.density; const k = Math.round((cam.x + spread(360)) / 176), x = k * 176 + 60 + ((k * 53) % 40 + 40) % 40;
        if (x > 50 && x < this.W - 50) {
          const i = this.pic(S.steam + pick(2) * 10, 10, x + spread(9), this.floorY + 4, spread(6), 15 + rnd() * 12, 2 + rnd() * 1.2, STEAM);
          this.Z[i] = -78 + rnd() * 26; this.bias[i] = 0; this.grav[i] = -5; this.drag[i] = 0.5; this.flag[i] = SWAY | AIR; this.flip[i] = pick(2);
        }
      }
    } else if (roof) {
      this.gust -= dt;
      if (this.gust <= 0) {
        this.gust = (0.1 + rnd() * 0.24) / this.density;
        const i = this.add(LINE, cam.x - SPAN * 0.9 + rnd() * SPAN, this.floorY + 16 + rnd() * 250, -100 + rnd() * 110, 560 + rnd() * 340, spread(14), 0, 0.5 + rnd() * 0.4, WIND, 10 + rnd() * 24);
        this.flag[i] = AIR; this.bias[i] = 0;
      }
      this.paperT -= dt;
      if (this.paperT <= 0) {
        this.paperT = 3 + rnd() * 5; const i = this.page(cam.x - 380, this.floorY + 60 + rnd() * 160, 260 + rnd() * 120, 30, 4); this.grav[i] = 26; this.drag[i] = 0.05;
        this.Z[i] = -90 + rnd() * 70; this.bias[i] = 0;
      }
    }
  }
}
