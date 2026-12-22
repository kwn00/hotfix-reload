// 화면 아래의 총 리그: 점(복셀)으로 깎은 권총 + 탄창 파우치 1~4 + 손에 쥔 탄창. 뒤에는 연장걸이 판과 선반이 어둡게 깔린다.
// 게임 화면과 같은 크기의 점으로 작은 그림을 직접 찍고(색 번호 한 장), 마지막에 한 번만 GPU 로 크게 늘린다.
// 서버가 보낸 "보이는 상태"(꽂힘 · 슬라이드 멈춤 · 걸림 · 칸 · 손)와 사건(쏘기 · 빼기 · 꽂기 · 당기기 · 걸림)만으로 움직인다.
// 탄 수는 점검(git status) 중일 때만 탄창 속이 비쳐 보인다. 그 밖에는 탄창에 구멍이 없고 맨 위 탄도 늘 같은 모양이다.
import * as THREE from 'three';
import type { SnapMsg } from '../shared/protocol.ts';
import { SLOWMO } from '../shared/game.ts';
import { ROWS } from './gfx/pixel.ts';

// ---------- 색 ----------
// 점 하나의 색 번호 = 재질 × 8 + 밝기 단계(0 어두움 ~ 7 밝음). 그늘은 보라 쪽으로, 밝은 곳은 하늘빛 쪽으로 색상도 옮긴다.
// 0 은 투명
const RAMPS = {
  none: '#000000 #000000 #000000 #000000 #000000 #000000 #000000 #000000',
  steel: '#0b0b14 #171829 #252941 #373e5c #4d5779 #6d7a9f #9dabce #e2ebff',   // 슬라이드 · 레버 (검게 질화한 강철)
  poly: '#08080f #12121d #1e1e2d #2b2b3e #3b3b53 #52526d #757592 #a8a9c6',    // 몸통 (폴리머)
  bright: '#1a1d2c #2b3148 #465070 #6b7898 #97a5c3 #c2cee4 #e4ecfa #ffffff',  // 총열 (스테인리스)
  brass: '#2b1512 #5a2c1c #8f5223 #c4842f #e6b14c #f9d67c #fff0b4 #fffdf0',   // 탄피
  copper: '#2c1018 #5a2024 #8c3b2a #b9603d #dc8a5c #f5b68a #ffdcbc #fff6ec',  // 탄두
  mag: '#0b0c15 #181b2b #272d43 #39425e #505d7f #7080a6 #a0b1d6 #e4eeff',     // 탄창 몸 (청색 강판)
  nylon: '#08080f #10111c #191b2b #25283d #333853 #464d6d #646d93 #949dc4',   // 파우치 · 벨트
  void: '#05050a #07070d #0a0a12 #0e0e18 #12131f #171927 #1d2031 #25293d',    // 속이 빈 곳
  sight: '#17301f #24513a #3b7a4a #5cab6c #86d58c #a6e3a1 #d3f7cd #ffffff',   // 가늠쇠 점 · 점검
  blue: '#101a33 #1b2a52 #2c4480 #3d5aa8 #5a7fd6 #89b4fa #b4d0ff #ffffff',    // 이름표
  wall: '#090a11 #0c0e17 #10131e #141825 #1a1f2f #21273a #2b3249 #39425e',     // 뒤 벽 · 선반
  wood: '#0b0a0f #12101a #1b1824 #262230 #332d3d #443c4d #5a5062 #7a6d80',    // 연장 손잡이 · 쪽지
  duck: '#0d0b11 #1d1719 #352a22 #52412a #6f5933 #8f7440 #b5964f #d9bc6c',    // 고무 오리
  paper: '#0e0d13 #1b1a22 #2c2a33 #403d45 #565158 #6f696c #8d8684 #b3aba4',   // 쪽지 · 머그잔
  lcd: '#070d10 #0b161a #112429 #1a383d #2a5a5c #4a8f8a #86cfc0 #cffff0',     // 호출기 화면
};
type Mat = keyof typeof RAMPS;
const MATS = Object.keys(RAMPS) as Mat[];
const MAT = Object.fromEntries(MATS.map((m, i) => [m, i * 8])) as Record<Mat, number>;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------- 점 조각 ----------
/** 그려 둔 조각: 보이는 점의 목록. z 는 깊이(클수록 앞), f 는 면(0 납작한 그림, 1 옆면, 2 윗면, 3 총구 쪽 면) */
type Dot = [x: number, y: number, z: number, c: number, f: number];
interface Sprite { n: number; x: Int16Array; y: Int16Array; z: Int8Array; c: Uint8Array; f: Uint8Array }

/** 비스듬히 본다: 깊이 한 칸마다 왼쪽 · 아래로 이만큼 (그래서 윗면과 총구 쪽 면이 보인다) */
const KX = 0.34, KY = 0.29;
const shX = (z: number) => -Math.round(z * KX), shY = (z: number) => Math.round(z * KY);

/** 복셀 덩어리를 깎는 판: 칸마다 앞뒤로 a~b 만큼 쌓인다. 색은 앞면의 색 번호 */
class Block {
  private cells = new Map<number, { a: number; b: number; c: number }[]>();
  private key(x: number, y: number) { return (y + 200) * 1024 + x + 400; }
  /** 윗면 · 총구 쪽 면의 색을 따로 정한다 (없으면 앞면 색을 밝게 · 어둡게) */
  top?: (x: number, y: number, z: number, c: number) => number;
  right?: (x: number, y: number, z: number, c: number) => number;
  put(x: number, y: number, a: number, b: number, c: number) { this.cells.set(this.key(x, y), [{ a, b, c }]); return this; }
  /** 같은 칸에 덩어리를 하나 더 (가늠자처럼 가운데가 빈 것) */
  add(x: number, y: number, a: number, b: number, c: number) {
    const l = this.cells.get(this.key(x, y)); if (!l) return this.put(x, y, a, b, c);
    l.push({ a, b, c }); return this;
  }
  has(x: number, y: number) { return this.cells.has(this.key(x, y)); }
  /** 맨 앞면의 색만 바꾼다 */
  paint(x: number, y: number, c: number) { const l = this.cells.get(this.key(x, y)); if (l) l[l.length - 1].c = c; return this; }
  /** 맨 앞면의 밝기만 옮긴다 */
  shade(x: number, y: number, d: number) { const l = this.cells.get(this.key(x, y)); if (l) { const s = l[l.length - 1]; s.c = lv(s.c, d); } return this; }
  /** 글자 격자를 칠한다. 숫자 = 그 재질의 밝기 단계, '.' = 그대로 */
  decal(rows: string[], x: number, y: number, m: Mat) {
    rows.forEach((r, j) => Array.from(r).forEach((ch, i) => { if (ch !== '.') this.paint(x + i, y + j, MAT[m] + Number(ch)); }));
    return this;
  }
  /** 보이는 면만 골라 뒤에서부터 찍는다 */
  bake(): Sprite {
    const spans: { x: number; y: number; a: number; b: number; c: number }[] = [];
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 0, z1 = 0;
    for (const [k, l] of this.cells) {
      const y = Math.floor(k / 1024) - 200, x = (k % 1024) - 400;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const s of l) { spans.push({ x, y, ...s }); z0 = Math.min(z0, s.a); z1 = Math.max(z1, s.b); }
    }
    // 찬 칸 표 (둘레에 한 칸씩 여유)
    const w = x1 - x0 + 3, h = y1 - y0 + 3, vol = new Uint8Array(w * h * (z1 - z0 + 3));
    const at = (x: number, y: number, z: number) => ((z - z0 + 1) * h + y - y0 + 1) * w + x - x0 + 1;
    for (const s of spans) for (let z = s.a; z <= s.b; z++) vol[at(s.x, s.y, z)] = 1;
    // 찍히는 자리: 뒤에서부터 덮어쓴다
    const m = 8, W = w + m * 2, H = h + m * 2, c = new Uint8Array(W * H), f = new Uint8Array(W * H), d = new Int8Array(W * H);
    const dot = (x: number, y: number, z: number, col: number, face: number) => { const k = (y - y0 + m) * W + x - x0 + m; c[k] = col; f[k] = face; d[k] = z; };
    const top = (x: number, y: number, z: number, v: number) => (this.top ? this.top(x, y, z, v) : lv(v, 2));
    const right = (x: number, y: number, z: number, v: number) => (this.right ? this.right(x, y, z, v) : lv(v, -1));
    for (let z = z0; z <= z1; z++) {
      const ox = shX(z), oy = shY(z), gy = oy > shY(z - 1), gx = ox < shX(z - 1);
      for (const s of spans) {
        if (z < s.a || z > s.b) continue;
        const { x, y } = s, k = at(x, y, z), front = z === s.b && !vol[k + w * h], up = !vol[k - w], side = !vol[k + 1];
        if (!front && !up && !side) continue;
        // 깊이가 한 칸 다른 이웃 사이로 뒤가 비치지 않게, 옆으로 드러난 면을 한 점 더 찍는다
        if (front && up && gy) dot(x + ox, y + oy - 1, z, top(x, y, z, s.c), 2);
        if (front && side && gx) dot(x + ox + 1, y + oy, z, right(x, y, z, s.c), 3);
        dot(x + ox, y + oy, z, front ? s.c : up ? top(x, y, z, s.c) : right(x, y, z, s.c), front ? 1 : up ? 2 : 3);
      }
    }
    const l: Dot[] = [];
    for (let k = 0; k < W * H; k++) if (c[k]) l.push([(k % W) + x0 - m, Math.floor(k / W) + y0 - m, d[k], c[k], f[k]]);
    return pack(l);
  }
}
/** 같은 재질 안에서 밝기를 옮긴다 (0~7) */
function lv(c: number, d: number) { return (c >> 3) * 8 + clamp((c & 7) + d, 0, 7); }
function pack(l: Dot[]): Sprite {
  const n = l.length, s: Sprite = { n, x: new Int16Array(n), y: new Int16Array(n), z: new Int8Array(n), c: new Uint8Array(n), f: new Uint8Array(n) };
  l.forEach((p, i) => { s.x[i] = p[0]; s.y[i] = p[1]; s.z[i] = p[2]; s.c[i] = p[3]; s.f[i] = p[4]; });
  return s;
}
const spun = new Map<Sprite, Map<number, Sprite>>();
/** 조각을 ang 만큼 돌린 새 조각 (축 cx · cy 가 원점이 된다. 한 바퀴 48장, 한 번 만들면 돌려 쓴다). 네 배로 키워 두고 골라 찍어 작은 것도 뭉개지지 않는다 */
function turned(sp: Sprite, ang: number, cx: number, cy: number): Sprite {
  const key = ((Math.round(ang / 0.1309) % 48) + 48) % 48;
  let m = spun.get(sp); if (!m) spun.set(sp, m = new Map());
  const hit = m.get(key); if (hit) return hit;
  const x0 = Math.min(...sp.x), x1 = Math.max(...sp.x), y0 = Math.min(...sp.y), y1 = Math.max(...sp.y);
  let w = x1 - x0 + 3, h = y1 - y0 + 3, g = new Uint16Array(w * h);
  for (let i = 0; i < sp.n; i++) g[(sp.y[i] - y0 + 1) * w + sp.x[i] - x0 + 1] = sp.c[i] | sp.f[i] << 8;
  for (let k = 0; k < 2; k++) { // 두 배로 키우기를 두 번: 이웃 색이 같은 모서리는 비스듬히 잇는다
    const o = new Uint16Array(w * h * 4), at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : g[y * w + x]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = at(x, y), a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), d = at(x, y + 1), q = (y * 2) * w * 2 + x * 2;
      o[q] = c === a && c !== d && a !== b ? a : p; o[q + 1] = a === b && a !== c && b !== d ? b : p;
      o[q + w * 2] = d === c && d !== b && c !== a ? c : p; o[q + w * 2 + 1] = b === d && b !== a && d !== c ? d : p;
    }
    g = o; w *= 2; h *= 2;
  }
  const a = key * Math.PI / 24, ca = Math.cos(a), sa = Math.sin(a), R = Math.ceil(Math.max(x1 - x0, y1 - y0) * 1.2) + 2;
  const l: Dot[] = [];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const i = Math.floor((x * ca - y * sa + cx - x0 + 1.5) * 4), j = Math.floor((x * sa + y * ca + cy - y0 + 1.5) * 4);
    if (i < 0 || j < 0 || i >= w || j >= h) continue; const c = g[j * w + i]; if (c) l.push([x, y, 0, c & 255, c >> 8]);
  }
  const out = pack(l); m.set(key, out); return out;
}
/** 납작한 그림: 글자마다 [재질, 단계] */
function flat(rows: string[], map: Paint, ox = 0, oy = 0): Sprite {
  const l: Dot[] = [];
  rows.forEach((r, y) => Array.from(r).forEach((ch, x) => { const m = map[ch]; if (m) l.push([x - ox, y - oy, 0, MAT[m[0]] + m[1], 1]); }));
  return pack(l);
}

/** 3×5 점 글씨 (각인 · 쪽지 · 호출기에 쓰는 글자만). 다섯 줄, 줄마다 점 3개를 이진수로 */
const GLYPH: Record<string, number[]> = {
  0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7],
  7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7], A: [2, 5, 7, 5, 5], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4],
  H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], L: [4, 4, 4, 4, 7], N: [7, 5, 5, 5, 5], O: [7, 5, 5, 5, 7], P: [7, 5, 7, 4, 4], R: [6, 5, 6, 5, 5],
  S: [7, 4, 7, 1, 7], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2], '-': [0, 0, 7, 0, 0],
  x: [0, 5, 2, 5, 0], ' ': [0, 0, 0, 0, 0], ':': [0, 2, 0, 2, 0],
};
function text(s: string, at: (x: number, y: number) => void) {
  let ox = 0;
  for (const ch of s) {
    const g = GLYPH[ch] ?? GLYPH[' '];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (g[y] & (4 >> x)) at(ox + x, y);
    ox += 4;
  }
}

// ---------- 권총 (오른쪽을 본다). 점 하나 = 복셀 하나. 슬라이드 · 총열 · 몸통 · 방아쇠 · 탄창을 따로 움직인다 ----------
const S = (m: Mat, l: number) => MAT[m] + l;

/** 슬라이드: x 8~111, y 4~18. 앞뒤 톱니 홈, 배출구, 갈고리(추출기), 각인, 가늠자 · 가늠쇠 */
const SL = { x0: 8, x1: 111, y0: 4, h: 15 };
const PORT = { x0: 52, x1: 74, rows: 8 };
function buildSlide(): Sprite {
  const b = new Block();
  const H = [4, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7];
  const L = [6, 6, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 1];
  for (let r = 0; r < SL.h; r++) for (let x = SL.x0; x <= SL.x1; x++) {
    if (x - 107 > SL.h - 1 - r || (x === SL.x1 && r < 1)) continue; // 앞 아래 모서리를 비스듬히 깎는다
    let l = L[r];
    // 비스듬한 빛줄기: 납작한 옆면이 금속처럼 보이게
    const g = x + Math.floor(r * 0.8);
    if (r >= 2 && r <= 9 && ((g >= 85 && g <= 88) || g === 90)) l++;
    if (x === SL.x0) l = Math.min(5, l + 1);
    b.put(x, SL.y0 + r, -H[r], H[r], S('steel', l));
  }
  // 톱니 홈: 어두운 골 + 왼쪽 빛을 받는 턱
  const serr = (x0: number, n: number) => {
    for (let i = 0; i < n; i++) for (let r = 2; r <= 12; r++) {
      const x = x0 + i * 4 - Math.floor((r - 2) / 4);
      b.paint(x, SL.y0 + r, S('steel', 0)); b.paint(x + 1, SL.y0 + r, S('steel', 1)); b.paint(x + 2, SL.y0 + r, S('steel', r < 4 ? 6 : r < 9 ? 5 : 4));
    }
  };
  serr(13, 4); serr(92, 4);
  // 배출구: 오른쪽 · 위가 뚫려 있다 (뒤쪽 벽만 남긴다)
  for (let r = 0; r < PORT.rows; r++) for (let x = PORT.x0; x <= PORT.x1; x++) b.put(x, SL.y0 + r, -H[r], -5, S('void', r < 4 ? 4 : 2));
  for (let r = 0; r < PORT.rows; r++) { b.paint(PORT.x0 - 1, SL.y0 + r, S('steel', 1)); b.paint(PORT.x1 + 1, SL.y0 + r, S('steel', 6)); }
  for (let x = PORT.x0 - 1; x <= PORT.x1 + 1; x++) b.paint(x, SL.y0 + PORT.rows, S('steel', 6));
  // 추출기: 배출구 바로 뒤의 긴 갈고리
  b.decal(['000000000000', '065555555544', '043333333333', '000000000000'], 40, SL.y0 + 4, 'steel');
  // 닳은 모서리: 윗모서리와 앞 아래 모서리가 군데군데 하얗다
  for (const [x0, x1] of [[9, 12], [29, 31], [48, 50], [79, 84], [107, 109]]) for (let x = x0; x <= x1; x++) b.paint(x, SL.y0 + 1, S('steel', 7));
  for (let i = 0; i < 4; i++) b.paint(SL.x1 - i, SL.y0 + SL.h - 5 + i, S('steel', 5));
  // 가늠자(뒤, 가운데가 파였다)와 가늠쇠(앞)
  for (let x = 10; x <= 15; x++) for (let y = 0; y <= 3; y++) {
    if (y < 1 + Math.max(0, x - 12)) continue;
    const c = S('steel', x === 10 ? 5 : 3);
    if (y === 3) b.add(x, y, -5, 5, c); else { b.add(x, y, -5, -2, c); b.add(x, y, 2, 5, c); }
  }
  for (let x = 100; x <= 104; x++) for (let y = 0; y <= 3; y++) if (y >= x - 102) b.add(x, y, -1, 1, S('steel', x === 100 ? 5 : 3));
  b.paint(100, 1, S('sight', 5)); b.paint(101, 1, S('sight', 6)); b.paint(10, 2, S('sight', 5));
  b.top = (x, y, z, c) => {
    if (y === 0 || y === 1) return S('steel', 6);
    if (y === SL.y0) return S('steel', Math.abs(z) < 2 ? 5 : 6);           // 윗등
    if (y === SL.y0 + PORT.rows && x >= PORT.x0 && x <= PORT.x1) return S('steel', 5); // 배출구 아래 턱
    return lv(c, 1);
  };
  // 총구 쪽 면: 총열 구멍과 스프링 막대 구멍
  b.right = (x, y, z) => {
    const dy = y - 10.5, d = Math.sqrt(dy * dy + z * z);
    if (x > 105 && d < 5.6) return S('void', 1);
    if (x > 105 && Math.sqrt((y - 16) ** 2 + z * z) < 1.8) return S('steel', 5);
    return S('steel', y < 8 ? 4 : y < 13 ? 3 : 2);
  };
  return b.bake();
}

/** 총열: 약실 덮개(배출구로 보인다) + 관. 앞끝은 슬라이드보다 한 점 나온다 */
function buildBarrel(): Sprite {
  const b = new Block();
  const hood = [4, 5, 5, 4, 4, 4, 3, 2], HH = [3, 5, 6, 7, 7, 7, 7, 7];
  for (let r = 0; r < 8; r++) for (let x = 52; x <= 74; x++) b.put(x, 4 + r, -HH[r], HH[r], S('bright', x === 52 ? 6 : hood[r]));
  const tube = [5, 7, 6, 5, 4, 3, 2, 1], TH = [2, 4, 5, 5, 5, 5, 4, 2];
  for (let r = 0; r < 8; r++) for (let x = 75; x <= 112; x++) b.put(x, 7 + r, -TH[r], TH[r], S('bright', tube[r] - (x > 109 ? 1 : 0)));
  for (let r = 0; r < 8; r++) b.paint(108, 7 + r, S('bright', Math.max(0, tube[r] - 2)));
  b.top = (x, _y, _z, c) => (x < 75 ? S('bright', 5) : lv(c, 1));
  b.right = (_x, y, z) => { const d = Math.sqrt((y - 10.5) ** 2 + z * z); return d < 2.4 ? S('void', 0) : d < 3.4 ? S('bright', 2) : S('bright', y < 10 ? 6 : 4); };
  return b.bake();
}
/** 각인: 레이저로 새긴 글씨. 총이 기울어도 글자가 부서지지 않게 글자마다 통째로 찍고, 왼쪽을 볼 때도 바로 읽힌다 */
const ENGRAVE = [
  { word: 'HOTFIX', x: 28 + shX(8), y: SL.y0 + 8 + shY(8), on: 'steel' as Mat, c: [6, 6, 5, 5, 5].map(l => S('steel', l)) },
  { word: '9x19', x: 56 + shX(7), y: 6 + shY(7), on: 'bright' as Mat, c: [2, 2, 2, 1, 1].map(l => S('bright', l)) },
];
/** 복좌 스프링 막대 (총열 아래, 몸통에 붙어 움직이지 않는다. 물러난 총열보다 튀어나오지 않는다) */
function buildRod(): Sprite {
  const b = new Block();
  for (let x = 76; x <= 106; x++) { b.put(x, 16, -1, 1, S('steel', x > 104 ? 6 : x % 3 === 0 ? 3 : 5)); b.put(x, 17, -1, 1, S('steel', x > 104 ? 4 : 2)); }
  return b.bake();
}

const gripL = (y: number) => 12.5 - (y - 28) * 0.25 - (y > 34 && y < 62 ? 1.6 * Math.sin((y - 34) / 28 * Math.PI) : 0);
const gripR = (y: number) => 42.5 - (y - 44) * 0.26 + (y >= 46 && y < 68 ? 1.2 * Math.sin((y - 46) / 11 * Math.PI * 2 - Math.PI / 2) : 0);
/** 몸통: 먼지 덮개와 레일, 방아쇠울, 손잡이(등받이 이음새 · 점무늬 · 손가락 홈), 핀 */
function buildFrame(): Sprite {
  const b = new Block();
  const P = (l: number) => S('poly', l);
  // 윗부분: 슬라이드 아래의 몸통과 먼지 덮개
  for (let y = 19; y <= 28; y++) {
    const x0 = [6, 4, 3, 3, 4, 6, 8, 10, 11, 12][y - 19], x1 = y < 25 ? 106 - Math.max(0, y - 23) : 84;
    for (let x = x0; x <= x1; x++) b.put(x, y, -7, 7, P([5, 4, 4, 4, 3, 3, 3, 3, 3, 3][y - 19] + (x < x0 + 2 && y < 25 ? 1 : 0)));
  }
  // 액세서리 레일: 홈이 셋 난 좁은 턱
  for (let x = 84; x <= 105; x++) {
    b.put(x, 25, -5, 5, P(0));
    for (let y = 26; y <= 29; y++) {
      const slot = (x >= 88 && x <= 90) || (x >= 95 && x <= 97) || x >= 102;
      if (slot && y >= 27) continue;
      b.put(x, y, -6, 6, P(y === 26 ? 5 : y === 29 ? 1 : slot ? 1 : y === 27 ? 4 : 3));
    }
  }
  // 손잡이 위쪽 (방아쇠 뒤). 앞쪽은 방아쇠울 안으로 둥글게 파인다
  for (let y = 28; y <= 45; y++) for (let x = Math.round(gripL(y)); x <= 50 - (y > 40 ? Math.min(6, (y - 40) * 2) : 0); x++) b.put(x, y, -7, 7, P(3));
  // 방아쇠울
  for (let y = 28; y <= 45; y++) for (let x = 46; x <= 80; x++) {
    const out = 80 - (y - 28) * 0.24 - (y > 43 ? (y - 43) * 2 : 0), inR = 75.5 - (y - 28) * 0.24, inL = 50 + (y === 40 ? 1 : 0);
    if (x > out || (x > inL && x < inR && y > 28 && y < 41) || (y === 45 && x < 52) || b.has(x, y)) continue;
    b.put(x, y, -4, 4, P(y === 41 ? 5 : y >= 44 ? 1 : y < 41 && x < inR + 1 ? 4 : x >= out - 1 ? 2 : 3));
  }
  // 손잡이
  for (let y = 28; y <= 71; y++) {
    const l = Math.round(gripL(y)), r = y < 44 ? 99 : Math.round(gripR(y));
    for (let x = l; x <= Math.min(r, l + 40); x++) {
      if (r === 99 && x > l + 2) break;
      const e = Math.min(x - l, r - x), h = [3, 5, 6, 7][Math.min(3, e)];
      b.put(x, y, -h, h, P(x - l < 1 ? 6 : x - l < 2 ? 5 : x - l < 4 ? 4 : r - x < 1 ? 1 : r - x < 3 ? 2 : 3));
    }
  }
  // 등받이 이음새와 점무늬 판 (작은 돌기를 엇갈려 놓는다)
  for (let y = 29; y <= 69; y++) { const l = Math.round(gripL(y)); b.paint(l + 5, y, P(1)); b.paint(l + 6, y, P(4)); }
  for (let y = 47; y <= 68; y++) {
    const x0 = Math.round(gripL(y)) + 8, x1 = Math.round(gripR(y)) - 4, last = y === 68 || y === 47;
    for (let x = x0; x <= x1; x++) {
      const p = (x + ((y >> 1) & 1) * 2) & 3, q = y & 1;
      b.paint(x, y, P(last ? 1 : x === x0 || x === x1 ? 2 : p === 0 && q === 0 ? 5 : p === 0 || (p === 1 && q === 0) ? 3 : q === 1 && p === 1 ? 1 : 2));
    }
  }
  for (let y = 40; y <= 66; y += 2) { const l = Math.round(gripL(y)); b.paint(l + 2, y, P(3)); b.paint(l + 3, y, P(2)); } // 등받이 가로 홈
  // 엄지 자리: 빛을 받는 둥근 홈
  for (let x = 17; x <= 38; x++) { const y = 33 + Math.round(((x - 28) / 11) ** 2 * -3); b.paint(x, y, P(2)); b.paint(x, y + 1, P(4)); }
  for (let x = 40; x <= 50; x++) for (let y = 41; y <= 44; y++) b.shade(x, y, -1);
  for (let y = 70; y <= 71; y++) for (let x = 1; x <= 36; x++) b.shade(x, y, y === 70 ? -1 : -2);
  // 슬라이드가 드리운 그늘 · 일련번호 판 · 핀
  for (let x = 8; x <= 106; x++) b.paint(x, 19, P(x < 12 ? 5 : 4));
  b.decal(['0000000000000', '0666666666650', '0424424244240', '0555555555540', '0000000000000'], 84, 20, 'bright');
  // 손잡이의 작은 메달: 덧댄 천 조각(핫픽스) 무늬
  b.decal(['..111..', '.15551.', '1511142', '1511142', '1511142', '.14441.', '..222..'], 25, 38, 'steel');
  b.decal(['5.5', '.6.', '5.5'], 27, 40, 'blue');
  const pin = (x: number, y: number) => b.decal(['010', '165', '043'], x, y, 'steel');
  pin(20, 23); pin(61, 21); pin(57, 25);
  b.top = (_x, y, z) => (y === 19 ? (Math.abs(z) < 5 ? S('void', 3) : P(5)) : y === 41 ? P(5) : y > 45 ? P(3) : P(4));
  b.right = (_x, y, z, c) => (y < 25 ? P(Math.abs(z) > 5 ? 2 : 1) : P(Math.max(1, (c & 7) - 1)));
  return b.bake();
}
/** 멈춤쇠 · 분해 레버 · 탄창 멈치 (몸통 위에 붙은 쇠붙이) */
function buildLevers(up: boolean): Sprite {
  const b = new Block(), d = up ? 2 : 0;
  const dec = (rows: string[], x: number, y: number, m: Mat) => rows.forEach((r, j) => Array.from(r).forEach((ch, i) => { if (ch !== '.') b.put(x + i, y + j, 7, 8, S(m, Number(ch))); }));
  // 슬라이드 멈춤쇠: 엄지로 누르는 넓은 끝 + 앞으로 뻗은 팔. 걸리면 위로 올라온다
  dec(['.6666.........', '.53535.......0', '.42424655555550', '.000003333333.', '......000000..'], 33, 20 - d, 'steel');
  // 분해 레버
  dec(['6666666', '5343435', '0222220'], 69, 20, 'steel');
  // 탄창 멈치
  dec(['.555.', '54340', '53430', '54340', '.000.'], 43, 32, 'steel');
  return b.bake();
}
/** 방아쇠: 당긴 정도 0~3 (1 = 가운데 안전날만 눌림) */
function buildTrigger(pull: number): Sprite {
  const b = new Block(), rows = ['5433', '5433', '.543', '.543', '.543', '.543', '.5433', '..5433', '..5443', '...55.'];
  rows.forEach((r, j) => {
    const sh = pull > 1 ? -Math.round(j / 9 * (pull === 2 ? 2 : 4)) : 0, y = 29 + j;
    Array.from(r).forEach((ch, i) => { if (ch !== '.') b.put(58 + i + sh, y, -2, 2, S('poly', Number(ch) + 1)); });
    // 안전날: 앞으로 한 점 튀어나온 얇은 날
    if (pull === 0 && j >= 3 && j <= 7) b.put(58 + r.length + sh, y, -1, 1, S('steel', j === 3 ? 6 : 5));
  });
  return b.bake();
}

const MAG_W = 22, MAG_H = 58, TILT = 0.26;
/** 탄창: 탄 한 발이 입에 물려 있다 (남은 수와 상관없이 늘 같은 모양). sh = 아래로 갈수록 왼쪽으로 기우는 정도 (손잡이 기울기) */
function buildMag(sh: number): Sprite {
  const b = new Block(), at = (x: number, y: number) => x - Math.round(y * sh);
  // 맨 위 탄
  CART.forEach((r, j) => Array.from(r).forEach((ch, i) => { const m = BRASS[ch]; if (m) b.put(at(1 + i, j), j, -CART_H[j], CART_H[j], S(m[0], m[1])); }));
  for (let y = 4; y <= 52; y++) for (let x = 0; x < MAG_W; x++) {
    if (y < 6 ? x < 1 || x > 16 : y < 9 && x > 12 + y) continue; // 입구는 좁고 앞 어깨가 비스듬하다
    const e = Math.min(x, MAG_W - 1 - x), h = [3, 4, 5][Math.min(2, e)];
    b.put(at(x, y), y, -h, h, S('mag', x === 0 ? 6 : x === 1 ? 5 : x < 4 ? 4 : x < 15 ? 3 : x < 19 ? 2 : 1));
  }
  // 입술(탄을 무는 얇은 턱) · 눌러 만든 세로 홈 · 멈치가 걸리는 홈
  for (let x = 1; x <= 16; x++) { b.paint(at(x, 4), 4, S('mag', 7)); b.paint(at(x, 5), 5, S('mag', 5)); }
  for (let y = 13; y <= 48; y++) { b.paint(at(6, y), y, S('mag', 1)); b.paint(at(7, y), y, S('mag', 5)); b.paint(at(14, y), y, S('mag', 1)); b.paint(at(15, y), y, S('mag', 4)); }
  b.decal(['000', '000', '555'], at(16, 11), 11, 'mag');
  // 바닥판
  for (let y = 53; y < MAG_H; y++) for (let x = -2; x <= MAG_W + 1; x++) {
    if (y === MAG_H - 1 && (x < 0 || x > MAG_W)) continue;
    b.put(at(x, y), y, -6, 6, S('poly', y === 53 ? 6 : x < 0 ? 5 : y >= MAG_H - 2 ? 2 : x > MAG_W - 2 ? 3 : 4));
  }
  return b.bake();
}
/** 탄 한 발 (옆모습, 오른쪽이 탄두) */
const CART = ['1.566666666665ab..', '55155555555555bcb.', '44144444444444cccc', '33133333333333cdd.', '2.122222222222dd..'];
const CART_H = [1, 2, 2, 2, 1];
type Paint = Record<string, [Mat, number]>;
/** 숫자 = 놋쇠의 밝기 단계, a~d = 구리(탄두) */
const BRASS: Paint = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(l => [l, ['brass', l] as [Mat, number]])),
  a: ['copper', 6], b: ['copper', 5], c: ['copper', 4], d: ['copper', 3], k: ['void', 0], s: ['bright', 5],
};

/** 탄창 속 비춰 보기 (점검 중에만): 위에서부터 n 발. 나머지 자리는 점선 */
function buildXray(n: number, sh: number): Sprite {
  const l: Dot[] = [], at = (x: number, y: number) => x - Math.round(y * sh);
  const put = (x: number, y: number, c: number) => l.push([at(x, y) + shX(5), y + shY(5), 100, c, 0]);
  for (let y = -1; y <= 52; y++) for (let x = 0; x < MAG_W; x++) {
    const edge = x === 0 || x === MAG_W - 1 || y === 52 || y === -1, i = Math.floor((y - 1) / 6), r = (y - 1) % 6;
    let c = S('sight', edge ? 4 : 0);
    if (!edge && y >= 1 && i < 8 && r < 5) {
      const ch = CART[r][x - 2], m = BRASS[ch];
      if (m && i < n) c = S(m[0], m[1]); else if (m && r === 2 && x % 4 < 2) c = S('sight', 1);
    }
    put(x, y, c);
  }
  return pack(l);
}
/** 약실 비춰 보기 */
function buildChamber(n: number): Sprite {
  const l: Dot[] = [];
  for (let y = -1; y <= 5; y++) for (let x = -1; x <= 18; x++) {
    const m = BRASS[CART[y]?.[x] ?? ''], edge = y === -1 || y === 5 || x === -1 || x === 18;
    l.push([54 + x, 8 + y, 101, edge ? S('sight', 4) : m && n ? S(m[0], m[1]) : S('sight', m && (x + y) % 2 === 0 && (y === 0 || y === 4) ? 2 : 0), 0]);
  }
  return pack(l);
}

// ---------- 파우치 · 날아가는 것 ----------
const POUCH_H = 42;
/** 탄창 파우치 (나일론 천). 뒤판은 탄창 뒤에, 앞판은 앞에 그린다. 비면 입구가 벌어진 채 처진다 */
function buildPouch(full: boolean): Sprite {
  const b = new Block(), N = (l: number) => S('nylon', l), W0 = -3, W1 = 24;
  for (let y = 0; y < POUCH_H; y++) for (let x = W0; x <= W1; x++) {
    const e = Math.min(x - W0, W1 - x), h = [4, 6, 7, 8][Math.min(3, e)] - (full ? 0 : 2);
    if (y < 2 && !full && Math.abs(x - 11) < 9 - y * 3) continue; // 처진 입구
    if (y >= POUCH_H - 2 && e < POUCH_H - y - 1 + (y - POUCH_H + 2) * 2) continue;
    let l = x - W0 < 1 ? 5 : x - W0 < 3 ? 4 : x < 13 ? 3 : x < 21 ? 2 : 1;
    if (y < 5) l += y === 4 ? -2 : 1;                                    // 윗단
    const w = y >= 13 && y <= 18 ? y - 13 : y >= 25 && y <= 30 ? y - 25 : -1; // 몰리 웨빙 두 줄
    if (w >= 0) l += w === 0 ? 2 : w === 5 ? -2 : 1;
    if (y > POUCH_H - 5) l -= 1;
    b.put(x, y, -h, h, N(Math.max(0, Math.min(6, l))));
    if (w > 0 && w < 5 && (x - W0) % 9 === 4) b.paint(x, y, N(w % 2 ? 1 : 5)); // 촘촘한 박음질
  }
  for (let x = W0 + 1; x < W1; x += 3) { if (b.has(x, 2)) b.paint(x, 2, N(6)); b.paint(x, POUCH_H - 4, N(4)); }
  for (let y = 6; y < POUCH_H - 5; y += 3) b.paint(W1 - 2, y, N(3));
  // 고무 손잡이 끈
  b.decal(['.111.', '16541', '16541', '16541', '.111.'], 8, 20, 'nylon');
  b.top = (_x, y, z) => (y <= 2 ? (Math.abs(z) < (full ? 6 : 4) ? S('void', 1) : N(5)) : N(4));
  b.right = (_x, _y, _z, c) => N(Math.max(0, (c & 7) - 1));
  return b.bake();
}
function buildPouchBack(): Sprite {
  const b = new Block(), N = (l: number) => S('nylon', l);
  for (let y = -6; y <= 3; y++) for (let x = -3; x <= 24; x++) if (y > -6 || (x > -2 && x < 23)) b.put(x, y, -8, -7, N(y < -4 ? 4 : y === -3 && x % 3 === 0 ? 4 : 2));
  for (let y = 0; y <= 3; y++) for (let x = -1; x <= 23; x++) b.paint(x, y, S('void', 1));
  return b.bake();
}
/** 빈 탄피가 구르는 모습: 옆 · 비스듬 · 뒤꽁무니(뇌관) · 비스듬히 입이 보임 */
const CASING = [
  flat(['51566666665', '61677777761', '51555555551', '41444444440', '31333333330'], BRASS, 5, 2),
  flat(['515666655', '616777761', '515555551', '414444441', '313333333'], BRASS, 4, 2),
  flat(['.565.', '64456', '54s45', '43334', '.343.'], BRASS, 2, 2),
  flat(['56667555.', '577765116', '55555k1k5', '44444k0k4', '33333443.'], BRASS, 4, 2),
];
const ROUND = flat(CART, BRASS, 9, 2);

// ---------- 뒤 벽: 연장걸이 판 · 선반 · 선반 위의 물건 (모두 어둡게, 총과 탄창 뒤에만) ----------
/** 둥근 통: 가운데 cx, 반지름 r, 줄 y0~y1 */
function barrelOf(b: Block, cx: number, r: number, y0: number, y1: number, m: Mat, hi: number) {
  for (let y = y0; y <= y1; y++) for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
    const u = (x - cx) / r, h = Math.max(1, Math.round(Math.sqrt(Math.max(0, 1 - u * u)) * r));
    b.put(x, y, -h, h, S(m, clamp(Math.round(hi - 0.4 - Math.abs(u + 0.45) * 1.9), 1, 7)));
  }
  return b;
}
/** 공: 고무 오리의 머리와 몸 */
function ballOf(b: Block, cx: number, cy: number, rx: number, ry: number, m: Mat) {
  for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
    const u = (x - cx) / rx, v = (y - cy) / ry, q = 1 - u * u - v * v; if (q < 0) continue;
    const h = Math.max(1, Math.round(Math.sqrt(q) * Math.min(rx, ry) * 0.8));
    b.put(x, y, -h, h, S(m, clamp(Math.round(2.6 - u * 1.1 - v * 1.7), 1, 4)));
  }
}
/** 식은 커피가 든 머그잔 ('NUL' 이라고 쓰여 있다) */
function buildMug(): Sprite {
  const b = new Block();
  for (let y = 7; y <= 20; y++) for (let x = 19; x <= 27; x++) { // 손잡이
    const u = (x - 19) / 8, v = (y - 13.5) / 7, d = u * u + v * v;
    if (d <= 1 && d > 0.42) b.put(x, y, -2, 2, S('paper', y < 10 ? 3 : x > 24 ? 1 : 2));
  }
  barrelOf(b, 10, 10.4, 0, 25, 'paper', 4);
  text('NUL', (x, y) => b.paint(5 + x, 10 + y, S('paper', 1)));
  b.top = (x, _y, z) => (Math.sqrt((x - 10) ** 2 + z * z) < 8.6 ? S('copper', 0) : S('paper', 4));
  return b.bake();
}
function buildDuck(): Sprite {
  const b = new Block();
  ballOf(b, 12, 17, 12, 7, 'duck'); for (let y = 11; y <= 14; y++) for (let x = 0; x <= 14 - y; x++) b.put(x, y, -2, 2, S('duck', 4));
  ballOf(b, 17, 7, 6.6, 6.6, 'duck');
  for (let x = 23; x <= 27; x++) for (let y = 7; y <= 9; y++) if (x < 27 || y === 8) b.put(x, y, -3, 3, S('copper', y === 7 ? 2 : 1));
  b.top = (_x, _y, _z, c) => lv(c, 1);
  b.decal(['04', '00'], 19, 5, 'void'); b.paint(20, 5, S('duck', 5));
  for (let x = 6; x <= 14; x++) b.paint(x, 16 + Math.round(Math.sin((x - 6) / 8 * Math.PI) * 3), S('duck', 1));
  return b.bake();
}
function buildOil(): Sprite {
  const b = new Block();
  barrelOf(b, 7, 1.4, 0, 9, 'paper', 4); barrelOf(b, 7, 3.2, 8, 12, 'wall', 5); barrelOf(b, 7, 7.2, 13, 34, 'wood', 5);
  for (let y = 18; y <= 29; y++) for (let x = 1; x <= 12; x++) b.paint(x, y, S('paper', y === 18 || y === 29 ? 4 : x < 4 ? 3 : 2));
  text('OIL', (x, y) => b.paint(2 + x, 21 + y, S('paper', 5)));
  return b.bake();
}
/** 호출기: 화면(35×12)은 살아 있다 */
function buildPager(): Sprite {
  const b = new Block();
  for (let y = 0; y <= 25; y++) for (let x = 0; x <= 44; x++) {
    if ((x === 0 || x === 44) && (y === 0 || y === 25)) continue;
    b.put(x, y, -5, 5, S('wall', y === 0 || x === 0 ? 6 : y > 22 ? 3 : 4));
  }
  for (let y = 3; y <= 17; y++) for (let x = 3; x <= 41; x++) b.paint(x, y, S('void', 0));
  b.decal(['5555', '4333', '0000'], 5, 20, 'wall'); b.decal(['5555', '4333', '0000'], 12, 20, 'wall'); b.decal(['444', '433'], 36, 20, 'copper');
  return b.bake();
}
/** 굵기가 다른 토막을 이어 만든 막대: [시작 줄, 끝 줄, 반지름, 재질, 밝기] */
function stem(rows: [number, number, number, Mat, number][]) { const b = new Block(); for (const [y0, y1, r, m, hi] of rows) barrelOf(b, 0, r, y0, y1, m, hi); return b; }
/** 걸어 둔 연장: 총열 솔 · 핀 펀치 · 육각 렌치 */
function buildTools(): Sprite[] {
  const brush = stem([[0, 2, 2.2, 'wall', 6], [3, 24, 2.6, 'wood', 6], [25, 27, 1.6, 'steel', 5], [28, 36, 0.8, 'steel', 4]]);
  for (let y = 37; y <= 54; y++) for (let x = -3; x <= 3; x++) if ((x + y) % 2 === 0 || Math.abs(x) < 2) brush.put(x, y, 0, 0, S('duck', y % 2 ? 2 : x < 0 ? 4 : 3));
  const punch = stem([[0, 2, 3, 'steel', 5], [3, 22, 2.4, 'steel', 4], [23, 26, 1.8, 'steel', 5], [27, 42, 1, 'steel', 4]]);
  for (let y = 5; y <= 20; y += 2) for (let x = -2; x <= 2; x++) punch.shade(x, y, -1);
  const hex = new Block();
  for (let y = 0; y <= 40; y++) for (let x = 0; x <= 2; x++) hex.put(x, y, -1, 1, S('steel', x === 0 ? 4 : x === 1 ? 3 : 1));
  for (let x = 0; x <= 13; x++) for (let y = 0; y <= 2; y++) if (x + y > 0) hex.put(x, y, -1, 1, S('steel', y === 0 ? 4 : y === 1 ? 3 : 1));
  return [brush.bake(), punch.bake(), hex.bake()];
}
/** 벽에 붙인 쪽지 */
function buildNote(): Sprite {
  const b = new Block();
  for (let y = 0; y <= 22; y++) for (let x = 0; x <= 42; x++) if (x + y < 62) b.put(x, y, 0, 0, S('paper', y < 2 ? 4 : x + y > 59 ? 2 : 3));
  text('NO DEPLOY', (x, y) => b.paint(4 + x, 5 + y, S('paper', 1))); text('ON FRIDAY', (x, y) => b.paint(4 + x, 13 + y, S('paper', 1)));
  for (let x = 16; x <= 27; x++) for (let y = -2; y <= 1; y++) b.put(x, y, 0, 1, S('paper', 5));
  return b.bake();
}
const BUCKLE = flat([
  '.6777777777776..', '65555555555554..', '65KKKKKKKKKK5444', '65K55555555K5443', '65K54444443KK5K4', '65K54333333K55K4', '65K54333333K55K4', '65K54333333K55K4',
  '65K54333333K55K4', '65K54333333K54K4', '65K54333333K54K4', '65K53333332KK4K3', '65KKKKKKKKKK4433', '54444444444443..', '.3333333333332..'],
  { ...Object.fromEntries([2, 3, 4, 5, 6, 7].map(l => [l, ['nylon', l - 1] as [Mat, number]])), K: ['void', 0] });

const PARTS = {
  slide: buildSlide(), barrel: buildBarrel(), rod: buildRod(), frame: buildFrame(), levers: [buildLevers(false), buildLevers(true)],
  trigger: [0, 1, 2, 3].map(buildTrigger), mag: buildMag(0), magIn: buildMag(TILT), pouch: [buildPouch(false), buildPouch(true)], pouchBack: buildPouchBack(),
  mug: buildMug(), duck: buildDuck(), oil: buildOil(), pager: buildPager(), tools: buildTools(), note: buildNote(),
};
const xrays = new Map<string, Sprite>();
const xray = (n: number, tilted: boolean) => { const k = `${n}${tilted}`; let s = xrays.get(k); if (!s) xrays.set(k, s = buildXray(n, tilted ? TILT : 0)); return s; };
const CHAMBER = [buildChamber(0), buildChamber(1)];

// ---------- 움직임 ----------
/** 꽂힌 탄창의 자리 (권총 좌표) */
const MAG_AT = { x: 19, y: 18 };
/**
 * 슬라이드 자리(점): 끝까지 물러난 곳 · 뒤로 멈춘 곳(멈춤쇠에 걸려 조금 앞) · 탄피가 끼어 덜 닫힌 곳.
 */
const SLIDE_BACK = -28, SLIDE_LOCK = -23, SLIDE_JAM = -10;
/** 총열은 슬라이드와 함께 이만큼만 물러났다가 멈춘다 (짧은 반동). 풀릴 때 뒤끝이 두 점 내려앉아 총구가 들린다 */
const BARREL_TRAVEL = 5, BARREL_TILT = 2;
/**
 * 슬라이드가 움직이는 시간(초, 총 기준 시간).
 * 쏘면 반동으로 끝까지 물러났다가(back) 용수철로 돌아온다(fwd): 다음 탄을 쏠 수 있는 0.14초 안에 끝난다.
 * 손으로 당기면 조금 천천히 물러나(pull) 잠깐 잡고 있다가(hold) 놓는다: 당기기 0.3초 안에 끝난다.
 */
const CYCLE = { back: 0.045, fwd: 0.08, pull: 0.09, hold: 0.12 };
/** 탄창 꽂기: 손에서 손잡이 아래로(to) → 쳐 넣는다(up) */
const INSERT = { to: 0.07, up: 0.1, from: 44 };
/**
 * 슬라이드가 갈 곳 하나. rest = 멈춰 있을 자리(닫힘 · 뒤로 멈춤 · 덜 닫힘). at = 도착했을 때 할 일.
 * rest 로 가는 시간은 거리에 따라 줄어든다 (끝에서 멈춤쇠까지 몇 점이면 금방 걸린다)
 */
interface SlideStep { to: number | 'rest'; dur: number; ease: 'out' | 'in'; at?: () => void }
/** 총 그림의 가운데 (돌리고 뒤집는 축) */
const GUN_C = { x: 56, y: 38 };
/** 떨어지는 것들의 중력 (점/초²) */
const GRAVITY = 430;

type FlyKind = 'casing' | 'round' | 'mag';
interface Fly { kind: FlyKind; x: number; y: number; vx: number; vy: number; ang: number; va: number; roll: number; vr: number; face: number; life: number; hits: number }
interface Puff { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number; seed: number }
/** 조각을 찍는 방법: 각도 · 돌리는 축 · 좌우 · 남는 정도 · 외곽선 · 벽에 드리우는 그림자 */
interface DrawOpts { ang?: number; cx?: number; cy?: number; sx?: number; keep?: number; line?: boolean; shade?: boolean }
/** 탄창이 옮겨 다니는 길: 칸 ↔ 손. t 0~1 */
interface Trip { x: number; y: number; t: number }

const damp = (v: number, to: number, rate: number, dt: number) => to + (v - to) * Math.exp(-rate * dt);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 점무늬(0~1). soft 는 단계의 경계에서만 좁게 섞는다 */
const bayer = (x: number, y: number) => { const a = (x ^ y) & 1, b = ((x >> 1) ^ (y >> 1)) & 1; return (a * 2 + (y & 1)) / 4 + (b * 2 + ((y >> 1) & 1)) / 16 + 1 / 32; };
const soft = (x: number, y: number) => 0.5 + (bayer(x, y) - 0.5) * 0.3;

/** 면 번호: 0 뒤 벽, 1 옆면, 2 윗면, 3 총구 쪽 면, 4 외곽선, 5 뒤 벽에 드리운 그림자 */
const F_LINE = 4, F_SHADE = 5;
/** 밝기 표의 줄: 0 보통, 1~4 총구 불빛, 5 그림자, 6 점검 빛줄기 */
const LIT = 4, ROW_SHADE = 5, ROW_SCAN = 6;
/** 면마다 총구 불빛을 받는 정도 */
const GLOW = [1.7, 3, 3.8, 5.4, 0, 0.6];

/** 그림 한 장: 점마다 색 번호와 면 번호. DOM 도 GPU 도 모른다 (시험하기 쉽게) */
export class RigPicture {
  W = 0; H = 0;
  /** 띠의 맨 윗줄 · 선반 윗줄 */
  bandTop = 0; shelf = 0;
  rgba = new Uint8Array(4);
  private c = new Uint8Array(1); private f = new Uint8Array(1); private bg = new Uint8Array(1);
  private out32 = new Uint32Array(1); private fog = new Float32Array(1);
  private lut = new Uint32Array(256 * 7); private act = -1;
  // 권총을 먼저 맞춰 두는 판 (깊이로 앞뒤를 가린다)
  private gw = 190; private gh = 160; private gx = 48; private gy = 24;
  private gc = new Uint8Array(190 * 160); private gf = new Uint8Array(190 * 160); private gz = new Int8Array(190 * 160);

  private face = 1; private turn = 1;
  private gunX = 0; private gunY = 0; private handX = 0; private handY = 0;
  private slotX = [0, 0, 0, 0]; private slotY = 0; private pager = { x: -1, y: 0 };
  /** 슬라이드 자리와, 지금 하고 있는 움직임 (앞에서부터 차례로) */
  slideX = 0; private slideFrom = 0; private slideT = 0; private slideSteps: SlideStep[] = [];
  private stove = false;
  private magGone = false; private insT = -1; private magPop = 0;
  private hand: Trip = { x: 0, y: 0, t: 1 }; private slotTrip: Trip[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, t: 1 }));
  private had = [false, false, false, false]; private lastGrip = false;
  private recoil = 0; private jx = 0; private jy = 0; private vx = 0; private vy = 0;
  private trigPull = 0; private ready = 0; private dodge = 0; private ang = 0;
  flash = 0; muzzle = { x: 0, y: 0 };
  /** 약실에 탄이 들어간 순간 슬라이드를 훑는 빛 (-1 = 없음) */
  private glint = -1;
  private smoking = 0; private puffs: Puff[] = []; private flies: Fly[] = [];
  /** 새 판 · 새 방: 다음 그림에서 슬라이드 · 탄창을 움직이지 않고 제자리에 둔다 */
  private fresh = true;
  layout = { slots: [] as { x: number; y: number }[], grip: { x: 0, y: 0 } };

  /** W · H: 그림의 크기(점), band: 아래 띠의 줄 수, label: 맨 아래 칸 이름이 놓일 줄 수 */
  resize(W: number, H: number, band: number, label: number) {
    this.W = W; this.H = H; this.bandTop = H - band; this.shelf = H - label;
    this.c = new Uint8Array(W * H); this.f = new Uint8Array(W * H); this.bg = new Uint8Array(W * H); this.fog = new Float32Array(W * H);
    this.rgba = new Uint8Array(W * H * 4); this.out32 = new Uint32Array(this.rgba.buffer);
    // 총은 오른쪽에 (총구 앞에 연기와 탄피가 지나갈 자리를 남긴다), 칸은 왼쪽에 나란히, 손은 총 바로 왼쪽에
    this.gunX = W - Math.round(clamp(W * 0.05, 14, 34)) - 114 + GUN_C.x;
    this.gunY = this.bandTop + Math.round((band - 80) / 2) + GUN_C.y;
    const left = this.gunX - GUN_C.x, pitch = Math.round(clamp((left - 60) / 4, 32, 46));
    this.handX = Math.max(left - 22, 10 + pitch * 4 + 12); this.handY = this.shelf - 34;
    this.slotX = [0, 1, 2, 3].map(i => 12 + i * pitch); this.slotY = this.shelf - 3 - POUCH_H;
    this.layout.slots = this.slotX.map(x => ({ x: x + 11, y: 0 })); this.layout.grip = { x: this.handX, y: 0 };
    this.paintWall(this.handX - 28);
  }

  /** 뒤 벽을 한 번 그려 둔다: 연장걸이 판 · 등 하나의 빛 웅덩이 · 선반 · 벨트. to = 물건을 놓을 수 있는 오른쪽 끝 */
  private paintWall(to: number) {
    const { W, bg, bandTop: T, shelf } = this;
    const set = (x: number, y: number, c: number) => { if (x >= 0 && x < W && y >= T && y < this.H) bg[y * W + x] = c; };
    const cx = this.gunX + 2, cy = this.gunY - 14;
    for (let y = T; y < shelf; y++) for (let x = 0; x < W; x++) {
      // 등이 권총 위를 비춘다. 넓은 단으로 끊고, 단의 경계에서만 점무늬로 잇는다
      const dx = (x - cx) / 150, dy = (y - cy) / 78, d = Math.sqrt(dx * dx + dy * dy);
      let l = clamp(Math.floor(1.9 + 2.4 * (1 - d) + soft(x, y)), 1, 4);
      const hx = x % 12, hy = (y - T) % 12; // 연장걸이 구멍: 어두운 구멍 + 아래 턱의 빛
      if (hx === 5 || hx === 6) { if (hy === 7 || hy === 8) l = 0; else if (hy === 9) l++; }
      if (y - T < 3) l = [6, 4, 0][y - T];
      if (y >= shelf - 2) l = y === shelf - 2 ? 5 : 3;
      set(x, y, S('wall', clamp(l, 0, 7)));
    }
    for (let x = 0; x < W; x++) { set(x, shelf, S('wall', 1)); set(x, shelf + 1, S('wall', 0)); }
    const stick = (sp: Sprite, X: number, Y: number) => { for (let i = 0; i < sp.n; i++) set(sp.x[i] + X, sp.y[i] + Y, sp.c[i]); };
    // 칸 뒤를 지나는 벨트와 버클
    const by = this.slotY + 17, bx = this.slotX[3] + 40;
    for (let x = 0; x < bx; x++) for (let j = 0; j < 15; j++) {
      const stitch = j === 2 || j === 12;
      set(x, by + j, S('nylon', j === 0 ? 5 : j === 14 ? 0 : stitch ? (x % 4 < 2 ? 4 : 2) : j < 7 ? 3 : 2));
    }
    if (to - bx > 16) stick(BUCKLE, bx - 2, by);
    // 선반 위의 물건 · 걸어 둔 연장. 자리가 되는 만큼만
    const y0 = shelf - 3, x0 = bx + 18, w = to - x0, spot = (k: number, size: number) => x0 + Math.round((w - size) * k);
    this.pager.x = -1;
    if (w >= 46) {
      this.pager = { x: spot(w > 170 ? 0.44 : 0.5, 45), y: y0 - 26 }; stick(PARTS.pager, this.pager.x, this.pager.y);
      if (w > 100) stick(PARTS.note, this.pager.x + 4, T + 12);
    }
    if (w > 170) { stick(PARTS.mug, spot(0, 28), y0 - 26); stick(PARTS.duck, spot(0.74, 28), y0 - 25); }
    if (w > 210) stick(PARTS.oil, spot(1, 15), y0 - 35);
    if (w > 150) PARTS.tools.forEach((t, i) => stick(t, spot(0.17, 40) + 4 + i * 13, T + 8));
  }

  /** 막마다 빛의 색이 다르다: 밤의 등불 → 서버실의 청록 → 새벽의 살구색. 밝은 단계에만 섞는다 */
  private light(act: number) {
    this.act = act;
    const key = [[255, 226, 178], [150, 226, 255], [255, 196, 158]][act], amt = [0.16, 0.2, 0.22][act];
    MATS.forEach((m, i) => RAMPS[m].split(' ').forEach((hex, l) => {
      const raw = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16)), own = m === 'sight' || m === 'lcd' || m === 'brass'; // 제 색을 지키는 것
      const k0 = own ? 0 : amt * clamp((l - 3) / 3, 0, 1) + (m === 'wall' ? 0.05 : 0);
      const [r, g, b] = raw.map((v, j) => mix(v, key[j] * Math.max(...raw) / 255, k0)), q = (v: number) => clamp(Math.round(v), 0, 255);
      const put = (row: number, R: number, G: number, B: number) => { this.lut[row * 256 + i * 8 + l] = (255 << 24 | q(B) << 16 | q(G) << 8 | q(R)) >>> 0; };
      put(0, r, g, b);
      for (let k = 1; k <= LIT; k++) put(k, r * (1 + 0.3 * k) + 19 * k, g * (1 + 0.2 * k) + 10 * k, b * (1 + 0.04 * k) + 1.5 * k);
      put(ROW_SHADE, r * 0.5, g * 0.5, b * 0.58);
      const lum = (r + g + b) / 3; put(ROW_SCAN, mix(r, 60 + lum * 0.5, 0.75), mix(g, 110 + lum * 0.7, 0.75), mix(b, 80 + lum * 0.45, 0.75));
    }));
  }

  // ---- 찍기 ----
  /** 한 점을 돌리고(가로 · 세로로 밀기만 세 번: 점이 겹치거나 비지 않는다) 뒤집어 옮긴다 */
  private tx = 0; private ty = 0;
  private spin(x: number, y: number, a: number, b: number) {
    x += Math.round(a * y); y += Math.round(b * x); x += Math.round(a * y);
    this.tx = x; this.ty = y;
  }
  private static turnOf(ang: number) { return { a: Math.tan(ang / 2), b: -Math.sin(ang) }; }
  /** 조각을 찍는다. ang > 0 이면 총구가 올라간다. (cx, cy) = 조각의 돌리는 축, sx = 좌우. keep < 1 이면 점무늬로 사라진다 */
  private draw(sp: Sprite, X: number, Y: number, o: DrawOpts = {}) {
    const { W, H, c, f, bandTop, shelf } = this, sx = o.sx ?? 1, keep = o.keep ?? 1; let cx = o.cx ?? 0, cy = o.cy ?? 0;
    if (o.ang !== undefined) { sp = turned(sp, o.ang, cx, cy); cx = cy = 0; }
    X = Math.round(X); Y = Math.round(Y);
    for (let p = o.line === false ? 2 : o.shade ? 0 : 1; p < 3; p++) for (let i = 0; i < sp.n; i++) {
      const x = X + (sp.x[i] - cx) * sx, y = Y + sp.y[i] - cy;
      if (p === 0) { const a = x + 5, b = y + 6; if (a >= 0 && a < W && b >= bandTop && b < shelf && !f[b * W + a]) f[b * W + a] = F_SHADE; continue; }
      if (keep < 1 && bayer(x, y) > keep) continue;
      if (p === 1) { this.edge(x - 1, y); this.edge(x + 1, y); this.edge(x, y - 1); this.edge(x, y + 1); continue; }
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const k = y * W + x; c[k] = sp.c[i]; f[k] = sp.f[i];
    }
  }
  private edge(x: number, y: number) { if (x >= 0 && y >= 0 && x < this.W && y < this.H) { const k = y * this.W + x; this.c[k] = MAT.void; this.f[k] = F_LINE; } }

  /** 권총 조각을 맞춤 판에 얹는다 (깊이가 앞선 점만). bend = 총열처럼 뒤끝이 내려앉는 정도 */
  private fit(sp: Sprite, dx: number, dy: number, dz = 0, bend = 0) {
    const { gw, gh, gx, gy, gc, gf, gz } = this;
    for (let i = 0; i < sp.n; i++) {
      const x = sp.x[i] + dx + gx, y = sp.y[i] + dy + gy + (bend ? Math.round(bend * clamp((112 - sp.x[i]) / 58, 0, 1)) : 0);
      if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
      const k = y * gw + x, z = sp.z[i] + dz; if (gc[k] && gz[k] > z) continue;
      gc[k] = sp.c[i]; gf[k] = sp.f[i]; gz[k] = z;
    }
  }
  /** 권총 좌표 → 그림 좌표 */
  private at(x: number, y: number) {
    const t = RigPicture.turnOf(this.ang); this.spin(Math.round(x - GUN_C.x), Math.round(y - GUN_C.y), t.a, t.b);
    return { x: this.px + Math.round(this.tx * this.turn), y: this.py + this.ty };
  }
  private px = 0; private py = 0;

  // ---- 사건 ----
  private fly(kind: FlyKind, at: { x: number; y: number }, vx: number, vy: number, ang = 0, va = 8 + Math.random() * 10) {
    // 바닥에 남은 탄피로 쏜 수를 셀 수 없게 몇 개만 남긴다
    const same = this.flies.filter(f => f.kind === kind), roll = Math.random() * 4, vr = 14 + Math.random() * 10;
    if (same.length >= (kind === 'casing' ? 5 : 3)) this.flies.splice(this.flies.indexOf(same[0]), 1);
    this.flies.push({ kind, x: at.x, y: at.y, vx, vy, ang, va: va * -this.face, roll, vr, face: this.face, life: 1.5, hits: 0 });
  }
  /** 배출구 자리 (탄피가 튀어나오는 곳) */
  private port() { return this.at(62, 4); }
  /** 슬라이드를 지금 자리에서 steps 대로 움직인다 (하던 움직임은 버린다) */
  private moveSlide(steps: SlideStep[]) { this.slideSteps = steps; this.slideFrom = this.slideX; this.slideT = 0; }
  /** 슬라이드가 멈춰 있을 자리: 뒤로 멈춤(빈 탄창으로 다 쏨) · 덜 닫힘(탄피가 낌) · 닫힘 */
  private slideRest(s: SnapMsg) { return s.gun.open ? SLIDE_LOCK : s.gun.jammed ? SLIDE_JAM : 0; }

  reset() {
    this.stove = false; this.slideX = this.slideFrom = this.slideT = 0; this.slideSteps = [];
    this.magGone = false; this.insT = -1; this.magPop = 0; this.recoil = this.jx = this.jy = this.vx = this.vy = 0;
    this.flash = 0; this.smoking = 0; this.glint = -1;
    this.lastGrip = false; this.fresh = true; this.flies = []; this.puffs = [];
  }
  trigger() { this.trigPull = 1; }

  private event(e: string) {
    const fx = this.face;
    if (e === 'fire' || e === 'jam') {
      // 반동: 슬라이드가 끝까지 물러나며 탄피를 튕겨 내고(걸리면 배출구에 끼고), 용수철로 돌아온다
      // (빈 탄창이면 뒤로 멈추고, 탄피가 끼면 덜 닫힌다). 튀어나가는 방향은 그 순간 총이 보는 쪽
      this.recoil = 1; this.flash = 1; this.smoking = 0.55;
      const m = this.at(114, 10);
      for (let i = 0; i < 9; i++) this.puff(m, fx * (20 + i * 17), -22 + i * 2 + Math.random() * 10, 0.4 + Math.random() * 1.1, 0.25 + Math.random() * 0.35);
      this.moveSlide([
        { to: SLIDE_BACK, dur: CYCLE.back, ease: 'out', at: () => {
          if (e === 'fire') this.fly('casing', this.port(), this.face * (55 + Math.random() * 40), -(125 + Math.random() * 40));
          else this.stove = true;
          this.puff(this.port(), 6 * this.face, -26, 1.4, 0.5);
        } },
        { to: 'rest', dur: CYCLE.fwd, ease: 'in' },
      ]);
    } else if (e === 'rack' || e === 'rack-waste' || e === 'unjam') {
      // 손으로 끝까지 당겨(약실의 탄 · 걸린 탄피가 튀어나감) 잠깐 잡았다가 놓는다
      this.moveSlide([
        { to: SLIDE_BACK, dur: CYCLE.pull, ease: 'out', at: () => {
          this.vx -= 50 * this.face;
          if (e === 'rack-waste') this.fly('round', this.port(), this.face * 62, -150, 0.3 * this.face, 7);
          if (e === 'unjam') { this.stove = false; this.fly('casing', this.port(), this.face * 75, -150); }
        } },
        { to: SLIDE_BACK, dur: CYCLE.hold, ease: 'out' },
        { to: 'rest', dur: CYCLE.fwd, ease: 'in', at: () => { this.vx += 70 * this.face; this.glint = 0; } },
      ]);
    } else if (e === 'eject') {
      this.magGone = true; this.insT = -1;
      this.fly('mag', this.at(MAG_AT.x + 3, MAG_AT.y + 33), -16 * fx, 70, this.ang - TILT, 0.9); this.vy -= 30;
    } else if (e === 'insert') {
      this.magGone = false; this.insT = 0;
    } else if (e === 'dry' || e === 'jammed') this.recoil = Math.max(this.recoil, 0.15);
  }
  private puff(p: { x: number; y: number }, vx: number, vy: number, r: number, life: number) {
    if (this.puffs.length < 60) this.puffs.push({ x: p.x, y: p.y, vx, vy, r, t: 0, life, seed: Math.random() * 9 });
  }

  update(s: SnapMsg, aim: number, dt: number, now: number, events: readonly string[]) {
    const act = clamp(Math.floor(s.room / 5), 0, 2); if (act !== this.act) this.light(act);
    // 왼쪽을 겨누면 좌우로 뒤집고, 위를 겨누면 어느 쪽이든 총구가 올라간다 (반동도 총구 쪽으로 튄다)
    this.face = Math.cos(aim) >= 0 ? 1 : -1;
    const g = s.gun;
    if (this.fresh) {
      this.fresh = false; this.slideX = this.slideFrom = this.slideRest(s); this.slideSteps = [];
      this.stove = g.jammed; this.magGone = !g.magIn; this.turn = this.face;
      g.slots.forEach((v, i) => { this.had[i] = v; this.slotTrip[i].t = 1; }); this.hand.t = 1; this.lastGrip = g.grip;
    }
    for (const e of events) this.event(e);
    // 슬로모션이면 총도 주인공처럼 느리게
    const gt = dt * (s.slowmo ? SLOWMO.player : 1);
    this.step(s, aim, dt, gt);
    this.trips(s, gt);
    this.compose(s);
    this.paint(s, now);
  }

  private step(s: SnapMsg, aim: number, dt: number, gt: number) {
    if (!s.gun.magIn && !this.magGone) { this.magGone = true; this.insT = -1; }
    if (s.gun.magIn && this.magGone) { this.magGone = false; this.insT = -1; }
    // 슬라이드: 움직임을 차례로 따라간다. 다 끝나면 멈출 자리에 머문다
    // (멈출 자리는 그때그때 다시 본다: 움직이는 도중에 탄피가 끼거나 뒤로 멈출 수 있다)
    let left = gt;
    while (this.slideSteps.length && left > 0) {
      const st = this.slideSteps[0], to = st.to === 'rest' ? this.slideRest(s) : st.to;
      if (st.to === 'rest' && this.slideT === 0) st.dur *= Math.sqrt(Math.min(1, Math.abs(to - this.slideFrom) / -SLIDE_BACK));
      const use = Math.min(left, st.dur - this.slideT);
      this.slideT += use; left -= use;
      const k = st.dur > 0 ? Math.min(1, this.slideT / st.dur) : 1;
      // out: 빠르게 출발해 끝에서 멈춤 (반동 · 손으로 당김)
      // in: 점점 빨라져 끝에 부딪힘 (용수철로 닫힘). 처음부터 조금씩은 움직여야 돌아오는 게 눈에 보인다
      this.slideX = this.slideFrom + (to - this.slideFrom) * (st.ease === 'out' ? 1 - (1 - k) * (1 - k) : k * (0.4 + 0.6 * k));
      if (this.slideT >= st.dur - 1e-9) { this.slideSteps.shift(); this.slideX = this.slideFrom = to; this.slideT = 0; st.at?.(); }
    }
    // 멈춰 있으면 보이는 상태(걸림 · 멈춤)를 따른다: 방을 옮기거나 다시 시작해 총이 돌아와도 맞게
    if (!this.slideSteps.length) { this.slideX += (this.slideRest(s) - this.slideX) * Math.min(1, dt * 22); this.stove = s.gun.jammed; }
    // 꽂기: 쳐 넣는 순간 손바닥의 힘이 총 전체를 밀어 올린다
    if (this.insT >= 0) {
      const t0 = this.insT; this.insT += gt; const seat = INSERT.to + INSERT.up;
      if (t0 < seat && this.insT >= seat) {
        this.vy -= 95; this.magPop = 1;
        const m = this.at(18, 76); for (const k of [-1, 1, -1.6, 1.6]) this.puff(m, k * 46, -4 - Math.random() * 8, 0.5, 0.22);
      }
      if (this.insT > seat + 0.02) this.insT = -1;
    }
    this.magPop = Math.max(0, this.magPop - gt * 14);
    this.trigPull *= Math.pow(0.0005, dt);
    this.recoil *= Math.pow(0.002, dt); this.flash *= Math.pow(0.00002, dt); if (this.flash < 0.02) this.flash = 0;
    for (let i = 0, h = dt / 4; i < 4; i++) { // 밀린 총이 용수철처럼 돌아온다
      this.vx += (-this.jx * 900 - this.vx * 34) * h; this.vy += (-this.jy * 900 - this.vy * 34) * h; this.jx += this.vx * h; this.jy += this.vy * h;
    }
    // 좌우 뒤집기: 짧게 접혔다 펴진다
    this.turn = Math.abs(this.face - this.turn) < 0.12 ? this.face : damp(this.turn, this.face, 34, dt);
    if (Math.abs(this.turn) < 0.25) this.turn = 0.25 * this.face;
    // 탄창이 빠져 있으면 장전하기 좋게 총구를 조금 든다
    this.ready = damp(this.ready, this.magGone || this.insT >= 0 ? 1 : 0, 12, dt);
    // 뒤로 멈춘 슬라이드가 손에 쥔 탄창을 가리지 않게 손이 조금 비켜난다
    this.dodge = damp(this.dodge, s.gun.open ? 9 : 0, 10, dt);
    const up = clamp(-Math.sin(aim) * 0.3, -0.3, 0.3), want = up * 0.5 + this.recoil * 0.25 + this.ready * 0.09;
    // 각도를 잘게 끊어, 가만히 겨눌 때 점이 자글거리지 않게 한다
    const Q = 0.027; if (Math.abs(want) < Q * 0.7) this.ang = 0; else if (Math.abs(want - this.ang) > Q * 0.8) this.ang = Math.round(want / Q) * Q;
    if (this.glint >= 0) { this.glint += dt / 0.3; if (this.glint > 1 || !s.gun.magIn || s.gun.open) this.glint = -1; }
    this.stepFlies(gt);
  }

  private stepFlies(dt: number) {
    const floor = this.shelf - 5;
    for (const f of this.flies) {
      f.life -= dt; f.vy += GRAVITY * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.ang += f.va * dt; f.roll += f.vr * dt;
      if (f.kind === 'mag') continue;
      if (f.y > floor && f.vy > 0) { // 선반에 튕긴다
        f.y = floor; f.hits++; f.vy *= -0.42; f.vx *= 0.6; f.va *= 0.55; f.vr *= 0.5;
        if (f.hits > 2 || f.vy > -22) { f.vy = 0; f.va = 0; f.vr = 0; f.vx *= 0.9; f.ang = Math.round(f.ang / Math.PI) * Math.PI; f.roll = 0; }
      }
    }
    this.flies = this.flies.filter(f => f.life > 0 && f.y < this.H + 50);
    // 쏜 뒤 잠깐 총구에서 실 같은 연기가 피어오른다
    this.smoking = Math.max(0, this.smoking - dt);
    if (this.smoking > 0 && Math.random() < dt * 34) this.puff(this.at(114, 10), this.face * (3 + Math.random() * 5), -16 - Math.random() * 10, 0.7 + Math.random() * 0.5, 0.6 + Math.random() * 0.5);
    for (const p of this.puffs) {
      p.t += dt; const d = Math.exp(-6 * dt); p.vx *= d; p.vy = mix(-20, p.vy, d);
      p.x += (p.vx + Math.sin(p.t * 7 + p.seed) * 7) * dt; p.y += p.vy * dt; p.r += 3.2 * dt;
    }
    this.puffs = this.puffs.filter(p => p.t < p.life);
  }

  /** 칸 ↔ 손: 쥐면 파우치에서 뽑혀 손으로, 넣으면(주우면) 위에서 떨어져 들어간다 */
  private trips(s: SnapMsg, dt: number) {
    const g = s.gun;
    for (let i = 0; i < 4; i++) {
      const x = this.slotX[i] + 11, stow = this.lastGrip && !g.grip; // 손에서 왔는가 (아니면 주운 것)
      if (g.slots[i] && !this.had[i]) this.slotTrip[i] = stow ? { x: this.handX, y: this.handY, t: 0 } : { x, y: this.bandTop - 40, t: 0 };
      if (!g.slots[i] && this.had[i] && g.grip && !this.lastGrip) this.hand = { x, y: this.slotY + 7, t: 0 };
      this.had[i] = g.slots[i]; this.slotTrip[i].t = Math.min(1, this.slotTrip[i].t + dt / 0.22);
    }
    if (g.grip && !this.lastGrip && this.hand.t >= 1) this.hand = { x: this.handX, y: this.bandTop - 40, t: 0 };
    this.lastGrip = g.grip; this.hand.t = Math.min(1, this.hand.t + dt / 0.24);
  }

  /** 권총을 맞춤 판에 조립한다 */
  private compose(s: SnapMsg) {
    this.gc.fill(0);
    const sx = Math.round(this.slideX), bx = Math.max(sx, -BARREL_TRAVEL), tilt = clamp((-this.slideX - 1.5) / 4, 0, 1) * BARREL_TILT;
    this.fit(PARTS.rod, 0, 0);
    this.fit(PARTS.barrel, bx, 0, 0, tilt);
    if (!this.magGone) {
      // d = 다 꽂힌 자리에서 아래로 떨어진 만큼. 손에서 손잡이 아래로 가는 동안은 여기서 그리지 않는다
      const k = (this.insT - INSERT.to) / INSERT.up, d = this.insT >= 0 ? Math.round(INSERT.from * (1 - clamp(k, 0, 1) ** 2)) : this.magPop > 0.5 ? -1 : 0;
      const x = MAG_AT.x - Math.round(d * TILT), y = MAG_AT.y + d;
      if (this.insT < 0 || k >= 0) { this.fit(PARTS.magIn, x, y, -3); if (s.ammo && s.ammo.mag !== null) this.fit(xray(s.ammo.mag, true), x, y); }
    }
    this.fit(PARTS.frame, 0, 0);
    this.fit(PARTS.slide, sx, 0);
    this.fit(PARTS.levers[s.gun.open && sx <= SLIDE_LOCK + 2 ? 1 : 0], 0, 0);
    // 닫히는 동안: 탄창 맨 위의 탄이 밀려 약실로 올라간다 (슬라이드가 닫혔다 = 장전됐다는 것과 같은 정보)
    const closing = this.slideSteps[0]?.to === 'rest' && s.gun.magIn && !s.gun.open && !s.gun.jammed;
    if (closing && sx < -6) this.fit(ROUND, 60 + sx, 9 + Math.round((-sx - 6) / 9), 2);
    // 배출구에 낀 탄피: 슬라이드가 움직이는 동안은 움직임이 정한다 (끝까지 물러난 순간 끼거나 튀어나감). 입이 위를 보고 조금 기울어 선다
    if (this.stove) this.fit(turned(CASING[0], 1.31, 0, 0), 56 + sx, 4, 60);
    const p = Math.min(1, this.trigPull * 1.5); this.fit(PARTS.trigger[p > 0.75 ? 3 : p > 0.42 ? 2 : p > 0.12 ? 1 : 0], 0, 0);
    if (s.ammo) this.fit(CHAMBER[s.ammo.chamber ? 1 : 0], bx, 0);
  }

  /** 그림 한 장을 찍고 색을 정한다 */
  private paint(s: SnapMsg, now: number) {
    const { W, H, c, f, bg } = this, g = s.gun;
    c.set(bg); f.fill(0);
    if (this.pager.x >= 0) this.lcd(s, now);
    // 파우치와 그 안의 탄창
    for (let i = 0; i < 4; i++) {
      const x = this.slotX[i], y = this.slotY, t = this.slotTrip[i], full = g.slots[i] && t.t > 0.55;
      this.draw(PARTS.pouchBack, x, y, { shade: true });
      if (g.slots[i]) {
        if (t.t < 0.55) { // 파우치 위로 날아와
          const k = t.t / 0.55, e = k * (2 - k);
          this.draw(PARTS.mag, mix(t.x, x + 11, e), mix(t.y, y - 20, e) - Math.sin(k * Math.PI) * 10, { cx: 11, cy: 29, shade: true });
        } else this.draw(PARTS.mag, x, y - 22 - Math.round(26 * (1 - ((t.t - 0.55) / 0.45) ** 2))); // 쑥 들어간다
      }
      this.draw(PARTS.pouch[full ? 1 : 0], x, y);
      const n = s.ammo?.slots[i] ?? null; if (n !== null && full) this.draw(xray(n, false), x, y - 22, { line: false });
    }
    // 떨어지는 탄창은 총 뒤로 빠진다
    for (const q of this.flies) if (q.kind === 'mag') this.draw(PARTS.mag, q.x, q.y, { ang: q.ang, cx: 11, cy: 29, sx: q.face, shade: true });
    this.px = this.gunX + Math.round(this.jx - this.recoil * 5 * this.face);
    this.py = this.gunY + Math.round(Math.sin(now / 700) + this.jy - this.ready * 8);
    this.muzzle = this.at(114, 10);
    // 손에 쥔 탄창 (꽂는 중이면 손잡이 아래로 간다)
    const sway = Math.sin(now / 620) * 1.4, rest = -0.2;
    if (g.grip) {
      const k = this.hand.t, e = k * k * (3 - 2 * k), ang = rest * e;
      const x = mix(this.hand.x, this.handX - (this.face > 0 ? this.dodge : 0), e), y = mix(this.hand.y, this.handY + sway, e) - Math.sin(k * Math.PI) * 26;
      this.draw(PARTS.mag, x, y, { ang, cx: 11, cy: 29, sx: this.face, shade: true });
      if (s.ammo && s.ammo.grip !== null) this.draw(xray(s.ammo.grip, false), x, y, { ang, cx: 11, cy: 29, sx: this.face, line: false });
    } else if (this.insT >= 0 && this.insT < INSERT.to) {
      const k = this.insT / INSERT.to, to = this.at(MAG_AT.x + 11 - TILT * (29 + INSERT.from), MAG_AT.y + 29 + INSERT.from);
      const ang = mix(rest, this.ang - TILT, k);
      this.draw(PARTS.mag, mix(this.handX - this.dodge, to.x, k), mix(this.handY, to.y, k), { ang, cx: 11, cy: 29, sx: this.face, shade: true });
    }
    this.drawGun();
    for (const q of this.flies) {
      if (q.kind === 'mag') continue;
      const keep = clamp(q.life / 0.3, 0, 1), sp = q.kind === 'round' ? ROUND : CASING[Math.floor(q.roll) & 3];
      this.draw(sp, q.x, q.y, { ang: q.ang, sx: q.face, keep });
    }
    this.resolve(s, W, H, c, f);
    if (this.puffs.length) this.haze();
  }

  /** 맞춘 권총의 점이 그림에서 놓일 자리 (한 번 계산해 그림자 · 외곽선 · 본그림에 돌려 쓴다) */
  private dx = new Int16Array(190 * 160); private dy = new Int16Array(190 * 160); private dk = new Int32Array(190 * 160);
  private drawGun() {
    const { W, H, c, f, gw, gh, gc, gf, dx, dy, dk, turn, px, py, bandTop, shelf } = this;
    const t = RigPicture.turnOf(this.ang), ox = this.gx + GUN_C.x, oy = this.gy + GUN_C.y;
    let n = 0;
    for (let j = 0, k = 0; j < gh; j++) for (let i = 0; i < gw; i++, k++) {
      if (!gc[k]) continue;
      let x = i - ox, y = j - oy; x += Math.round(t.a * y); y += Math.round(t.b * x); x += Math.round(t.a * y);
      dx[n] = px + Math.round(x * turn); dy[n] = py + y; dk[n++] = k;
    }
    for (let i = 0; i < n; i++) { const a = dx[i] + 6, b = dy[i] + 7; if (a < W && a >= 0 && b >= bandTop && b < shelf && !f[b * W + a]) f[b * W + a] = F_SHADE; }
    for (let i = 0; i < n; i++) { const x = dx[i], y = dy[i]; this.edge(x - 1, y); this.edge(x + 1, y); this.edge(x, y - 1); this.edge(x, y + 1); }
    const shine = this.glint < 0 ? -999 : this.gx + this.glint * 150, steel = MAT.steel >> 3;
    for (let i = 0; i < n; i++) {
      const x = dx[i], y = dy[i], k = dk[i]; if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const v = gc[k], on = shine > -900 && v >> 3 === steel && Math.abs(k % gw + (Math.floor(k / gw) - 24) * 0.9 - shine) < 4;
      c[y * W + x] = on ? lv(v, 2) : v; f[y * W + x] = gf[k];
    }
    if (Math.abs(this.turn) < 0.9) return;
    const sx = Math.round(this.slideX);
    ENGRAVE.forEach((e, n) => Array.from(e.word).forEach((_, i, w) => {
      const lx = e.x + i * 4 + 1 + (n ? Math.max(sx, -BARREL_TRAVEL) : sx), ly = e.y + 2, k = (ly + this.gy) * gw + lx + this.gx;
      if (gc[k] >> 3 !== MAT[e.on] >> 3) return; // 슬라이드에 가려진 글자
      this.spin(lx - GUN_C.x, ly - GUN_C.y, t.a, t.b);
      const X = this.px + this.tx * this.face - 1, Y = this.py + this.ty - 2;
      if (X < 0 || Y < 0 || X + 3 > W || Y + 5 > H) return;
      text(this.face > 0 ? w[i] : w[w.length - 1 - i], (x, y) => { const q = (Y + y) * W + X + x; if (c[q] >> 3 === MAT[e.on] >> 3) c[q] = e.c[y]; });
    }));
  }

  /** 호출기에 띄울 벽시계 시각 ('23:51' 꼴. 비우면 막의 첫 시각). 화면 흐름(main.ts)이 채운다 */
  clock = '';
  /** 호출기 화면: 막마다의 시각. 경보가 울리면 장애 등급이 깜빡인다 */
  private lcd(s: SnapMsg, now: number) {
    const { W, c } = this, X = this.pager.x + 5 + shX(5), Y = this.pager.y + 5 + shY(5);
    const hot = s.alarm === 'alarmed', on = Math.floor(now / 500) % 2 === 0;
    const m: Mat = hot ? 'copper' : 'lcd', word = hot ? (on ? `SEV-${3 - this.act}` : '') : this.clock || ['23:47', '03:12', '06:58'][this.act];
    for (let y = -1; y < 12; y++) for (let x = -1; x < 36; x++) c[(Y + y) * W + X + x] = S(m, y === -1 || hot ? 1 : 2);
    // 두 배로 키운 점 글씨 (가운데 글자는 폭이 좁다)
    let ox = 0;
    for (const ch of word) {
      const thin = ch === ':', put = (x: number, y: number) => { for (let q = 0; q < 4; q++) c[(Y + 1 + y * 2 + (q >> 1)) * W + X + ox + (thin ? 1 : x * 2) + (q & 1)] = S(m, 4); };
      if (!thin || on) text(ch, put);
      ox += thin ? 4 : 7 + (hot ? 0 : 1);
    }
  }

  /** 색 번호 → 색. 총구 불빛은 가까울수록 · 총구 쪽 면일수록 밝고, 단계 사이는 점무늬로 끊는다 */
  private resolve(s: SnapMsg, W: number, H: number, c: Uint8Array, f: Uint8Array) {
    const { lut, out32 } = this, fl = this.flash, R = 150, { x: mx, y: my } = this.muzzle;
    const scan = s.checking > 0 && !s.ammo ? Math.round(s.checking * (W + 10)) : -99;
    // 평소에는 표에서 색만 옮긴다. 불빛 · 점검 빛줄기가 닿는 네모 안만 다시 따진다
    for (let k = 0; k < W * H; k++) { const v = c[k]; out32[k] = v ? lut[f[k] === F_SHADE ? ROW_SHADE * 256 + v : v] : 0; }
    if (scan > -9) for (let x = Math.max(0, scan - 4); x <= Math.min(W - 1, scan); x++) for (let y = 0; y < H; y++) {
      const k = y * W + x; if (c[k] && f[k] > 0 && f[k] < F_LINE) out32[k] = lut[ROW_SCAN * 256 + c[k]];
    }
    if (!fl) return;
    for (let y = Math.max(0, my - R); y <= Math.min(H - 1, my + R); y++) for (let x = Math.max(0, mx - R); x <= Math.min(W - 1, mx + R); x++) {
      const k = y * W + x, v = c[k], face = f[k]; if (!v || face === F_LINE) continue;
      const d = Math.sqrt((x - mx) ** 2 + (y - my) ** 2); if (d >= R) continue;
      const n = Math.floor(fl * (1 - d / R) * GLOW[face] + soft(x, y)); if (n > 0) out32[k] = lut[Math.min(LIT, n) * 256 + v];
    }
  }

  /** 연기: 농도를 모아 세 단계로 끊는다 (점무늬로 잇는다) */
  private haze() {
    const { W, H, fog, rgba } = this;
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (const p of this.puffs) {
      const r = p.r + 1, a = Math.sin(Math.min(1, p.t / p.life * 1.15 + 0.12) * Math.PI) * 0.75;
      const ax = Math.max(0, Math.floor(p.x - r)), bx = Math.min(W - 1, Math.ceil(p.x + r));
      const ay = Math.max(0, Math.floor(p.y - r)), by = Math.min(H - 1, Math.ceil(p.y + r));
      for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) { const d = ((x - p.x) ** 2 + (y - p.y) ** 2) / (r * r); if (d < 1) fog[y * W + x] += a * (1 - d); }
      x0 = Math.min(x0, ax); x1 = Math.max(x1, bx); y0 = Math.min(y0, ay); y1 = Math.max(y1, by);
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * W + x, d = fog[k]; if (!d) continue; fog[k] = 0;
      const n = Math.min(3, Math.floor(d * 3.2 + bayer(x, y) * 0.9)); if (n < 1) continue;
      // 색은 미리 곱한 값(알파 포함)으로 섞는다: 띠 위의 투명한 곳에서도 게임 화면 위로 옅게 보인다
      const a = [0, 0.14, 0.26, 0.4][n], q = k * 4, col = [176, 180, 212];
      for (let i = 0; i < 3; i++) rgba[q + i] = rgba[q + i] * (1 - a) + col[i] * a;
      rgba[q + 3] = rgba[q + 3] * (1 - a) + 255 * a;
    }
  }
}

/** 화면의 캔버스에 붙은 총 리그. 그림(RigPicture)을 점이 고르게 보이게 크게 늘린다 */
export class GunRig {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene(); private camera = new THREE.Camera();
  private pic = new RigPicture();
  /** 작업대 호출기에 띄울 벽시계 시각 ('23:51' 꼴) */
  set clock(t: string) { this.pic.clock = t; }
  private tex: THREE.DataTexture | null = null;
  private u = {
    t: { value: null as THREE.Texture | null }, size: { value: new THREE.Vector2(1, 1) }, view: { value: new THREE.Vector2(1, 1) },
    scale: { value: 2 }, uFlash: { value: new THREE.Vector3() },
  };
  layout = { slots: [] as { x: number; y: number }[], grip: { x: 0, y: 0 } };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, depth: false, stencil: false });
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setClearAlpha(0);
    // 점의 경계만 아주 살짝 이어 어느 크기에서도 점이 고르게 보인다 (게임 화면과 같은 방법). 쏘는 순간의 불빛은 그 위에 부드럽게 번진다
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 size, view; uniform float scale; uniform vec3 uFlash;
        void main() {
          vec2 p = vec2( vUv.x * view.x, size.y - vUv.y * view.y ), f = fract( p );
          vec2 b = clamp( f * scale, 0.0, 0.5 ) + clamp( ( f - 1.0 ) * scale + 0.5, 0.0, 0.5 );
          vec4 c = texture2D( t, ( floor( p ) + b ) / size );
          vec2 d = ( p - uFlash.xy ) / 46.0; float g = uFlash.z * exp( -dot( d, d ) * 2.2 );
          gl_FragColor = vec4( c.rgb + ( 1.0 - c.rgb ) * vec3( 1.0, 0.62, 0.28 ) * g * 0.42, c.a );
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; this.scene.add(quad);
  }

  /** w · h: 그리는 영역 (띠보다 위로 넉넉하고 투명하다). band: 아래 레터박스 높이 (총 · 칸의 크기와 자리를 정한다) */
  resize(w: number, h: number, band = h) {
    w = Math.max(1, w); h = Math.max(1, h); band = Math.max(1, band);
    const dpr = Math.min(2, devicePixelRatio); this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    // 점 하나의 크기는 게임 화면과 같다. 다만 총이 띠 안에 들어가고(86줄) 칸 · 손 · 총이 나란히 놓일 만큼(400칸)은 작아진다
    const dot = Math.max(1, Math.min((innerHeight - band) / ROWS, band / 86, w / 400));
    const W = Math.ceil(w / dot), H = Math.ceil(h / dot);
    this.pic.resize(W, H, Math.round(band / dot), Math.ceil(24 / dot));
    this.tex?.dispose();
    const t = this.tex = new THREE.DataTexture(this.pic.rgba, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
    this.u.t.value = t; this.u.size.value.set(W, H); this.u.view.value.set(w / dot, h / dot); this.u.scale.value = Math.max(1, dot * dpr);
    const px = (p: { x: number; y: number }) => ({ x: p.x * dot, y: 10 });
    this.layout.slots = this.pic.layout.slots.map(px); this.layout.grip = px(this.pic.layout.grip);
  }

  /** 새 판 · 새 방: 애니메이션 상태를 처음으로 */
  reset() { this.pic.reset(); }
  /** 방아쇠: 클릭하는 순간 */
  trigger() { this.pic.trigger(); }
  /** events: 이번 프레임에 보여 줄 사건 */
  update(s: SnapMsg, aim: number, dt: number, now: number, events: readonly string[]) {
    this.pic.update(s, aim, dt, now, events);
    if (this.tex) this.tex.needsUpdate = true;
    this.u.uFlash.value.set(this.pic.muzzle.x, this.pic.muzzle.y, this.pic.flash);
    this.renderer.render(this.scene, this.camera);
  }
}
