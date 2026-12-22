// 창밖 · 옥상의 하늘과 도시: 점으로 찍은 그림 여러 장을 앞뒤로 세워, 카메라가 움직이면 층마다 다르게 흐른다.
// 하늘(별 · 달) → 구름 → 먼 도시와 다리 → 가운데 탑 → 가까운 탑. 그림의 점 하나가 화면의 점 하나와 같다.
// 건물 안의 창은 벽시계를 따라가는 전자 창문이다 (가로줄이 희미하게 보인다): 밤 → 새벽 → 6F · 7F · 8F 로 갈수록 밝은 아침.
// 옥상(roof)만 진짜 하늘이다: 한밤의 달과 도시 불빛, 그리고 월요일 아침이 데려온 살구색 띠.
import * as THREE from 'three';
import { G } from '../materials.ts';
import { P } from '../pixel.ts';
import { EYE } from '../engine.ts';
import { Paint, bayer, dot, mix, seeded } from './act3-px.ts';
import type { Mood, SkyKind } from './types.ts';

/** 건물 한 층(깊이)의 색: 몸 · 그늘진 옆 · 빛 받는 모서리 · 지붕 줄 · 꺼진 창 · 켜진 창 */
interface Tone { body: string; side: string; edge: string; unlit: string; lit: readonly string[]; on: number }
interface Look {
  /** 하늘: 꼭대기 → 지평선 */
  sky: readonly string[];
  stars: number;
  /** 달: 그림(1024점) 안의 자리와 크기 */
  moon?: { x: number; y: number; r: number };
  /** 구름: 그늘 → 빛 받은 가장자리. up = 아래에서 빛을 받는다 (해 뜰 때) */
  cloud: readonly [string, string, string, string]; up: boolean; clouds: number;
  haze: string; far: Tone; mid: Tone; near: Tone;
  /** 시내 전광판의 글 */
  clock: string;
  /** 창으로 들어오는 빛 */
  light: string; power: number;
  /** 이 하늘이 뜨는 방의 색 보정 (moods.ts · act3.ts): 그림의 색이 화면에 그대로 나오도록 거꾸로 푼다 */
  grade: Pick<Mood, 'exposure' | 'lift' | 'gain' | 'sat'>;
}

const WARM = ['#ffd08a', '#f2a65e', '#d98a56'], COOL = ['#a8c8ff', '#7fa8e8'], OFFICE: Look['grade'] = {
  exposure: 1.15, lift: [0.008, 0.008, 0.02], gain: [1.02, 1, 0.98], sat: 1.1 };
const DARK: Tone = { body: '#0a1430', side: '#0a1430', edge: '#0a1430', unlit: '#0a1430', lit: ['#0a1430'], on: 0 };
const LOOK: Record<SkyKind, Look> = {
  night: {
    sky: ['#05060f', '#080a1a', '#0c1026', '#121535', '#1c1b47', '#2a2358', '#3c2c68', '#523874', '#6b477c'], stars: 150, moon: { x: 596, y: 84, r: 9.5 },
    cloud: ['#14142e', '#1f1d42', '#302a5a', '#4d3d74'], up: true, clouds: 9, haze: '#3a2b62', clock: '23:47',
    far: { body: '#251f4a', side: '#1e1a40', edge: '#352b60', unlit: '#2b2453', lit: ['#c98f6a', '#a87a78', '#8a8ac0'], on: 0.3 },
    mid: { body: '#14132c', side: '#0e0e22', edge: '#2a2650', unlit: '#1b1a38', lit: [...WARM, ...COOL], on: 0.34 },
    near: { body: '#0a0b19', side: '#07080f', edge: '#1d1d3a', unlit: '#11122a', lit: [...WARM, '#c8d8ff'], on: 0.26 }, light: '#7d8cff', power: 0.8, grade: OFFICE,
  },
  late: {
    sky: ['#05070f', '#070b18', '#0a1122', '#0e1930', '#13233e', '#1a304e', '#24405e', '#30526e', '#40687e'], stars: 220,
    cloud: ['#0e1728', '#152338', '#20344c', '#345068'], up: true, clouds: 7, haze: '#20364c', clock: '03:12',
    far: { body: '#182c48', side: '#13243c', edge: '#27425e', unlit: '#1d3350', lit: ['#8fb0cc', '#b0a890'], on: 0.12 },
    mid: { body: '#0c172b', side: '#081020', edge: '#1f3550', unlit: '#12223a', lit: ['#d8c090', '#9cc4f0', '#6c98cc'], on: 0.14 },
    near: { body: '#070c18', side: '#05080f', edge: '#15243a', unlit: '#0c1526', lit: ['#e8c080', '#a4ccf8'], on: 0.1 }, light: '#5f8ad8', power: 0.6, grade: OFFICE,
  },
  predawn: {
    // 6F: 처음 보는 새벽빛. 달은 졌고 별은 몇 개만, 지평선만 살구색으로 밝아 온다 (7F · 8F 로 갈수록 더 밝다)
    sky: ['#090e28', '#0e1638', '#15204b', '#1e2c5e', '#2a3a70', '#3b4a80', '#565a8c', '#7c6a90', '#a0788a', '#bc8a80'], stars: 18,
    cloud: ['#1a2248', '#2a3060', '#4c4a7a', '#a07888'], up: true, clouds: 9, haze: '#4e4a78', clock: '06:58',
    far: { body: '#39406e', side: '#313862', edge: '#5a5884', unlit: '#414876', lit: ['#c8a088', '#9a90a8'], on: 0.1 },
    mid: { body: '#1a2146', side: '#131938', edge: '#3a406e', unlit: '#212a54', lit: ['#ffcf90', '#e0a070', '#a8c0f0'], on: 0.12 },
    near: { body: '#0d122c', side: '#090d20', edge: '#262c54', unlit: '#151c3c', lit: ['#ffd59a', '#e8a86c', '#b4c8f8'], on: 0.1 }, light: '#7f9cf0', power: 1.0,
      grade: OFFICE,
  },
  violet: {
    sky: ['#0d1030', '#15173e', '#1e1d4c', '#2a255b', '#3a2f6a', '#4f3b78', '#684985', '#845a90', '#a26e98', '#c0869c'], stars: 46,
    cloud: ['#241f50', '#382b62', '#5a3f7a', '#a06a94'], up: true, clouds: 10, haze: '#5c4480', clock: '06:58',
    far: { body: '#4a3870', side: '#403064', edge: '#604884', unlit: '#523e78', lit: ['#e0a890', '#b88ca0'], on: 0.12 },
    mid: { body: '#231c44', side: '#1a1536', edge: '#46356c', unlit: '#2c2450', lit: ['#ffc890', '#e09a78'], on: 0.15 },
    near: { body: '#120f2a', side: '#0c0a1e', edge: '#302650', unlit: '#1a1636', lit: ['#ffce98', '#e8a47a'], on: 0.12 }, light: '#b294f4', power: 1.05, grade: OFFICE,
  },
  dawn: {
    sky: ['#1c2352', '#2b2c60', '#40376c', '#5b4578', '#7b5684', '#9e688a', '#c07c8a', '#dc9384', '#f0aa7e', '#fcc286', '#ffd898'], stars: 5,
    cloud: ['#574274', '#84567e', '#c4787e', '#ffc088'], up: true, clouds: 12, haze: '#a86c78', clock: '06:58',
    far: { body: '#7e5474', side: '#6e4a6a', edge: '#b27a80', unlit: '#885c7a', lit: ['#ffc898'], on: 0.05 },
    mid: { body: '#3c2a48', side: '#30223e', edge: '#94606a', unlit: '#483352', lit: ['#ffc48c'], on: 0.07 },
    near: { body: '#20172e', side: '#181124', edge: '#64404e', unlit: '#2a1f3a', lit: ['#ffcf9a'], on: 0.06 }, light: '#ffb27a', power: 1.5, grade: OFFICE,
  },
  moon: {
    sky: ['#0a1430', '#12224a', '#1c3468', '#2c4c8a', '#4268ac', '#6488c8'], stars: 0, cloud: ['#12224a', '#1c3468', '#2c4c8a', '#4268ac'], up: false, clouds: 0,
      haze: '#2c4c8a', clock: '',
    far: DARK, mid: DARK, near: DARK, light: '#7fa8ff', power: 1.2, grade: OFFICE,
  },
  roof: {
    sky: ['#04050f', '#070a1c', '#0a0f2a', '#0e1539', '#141c49', '#1d2458', '#2a2d66', '#3b3773', '#4f437e'], stars: 230, moon: { x: 366, y: 50, r: 15 },
    cloud: ['#10163a', '#1a2150', '#2c3570', '#6f7cb8'], up: false, clouds: 9, haze: '#2f2d66', clock: 'FRI',
    far: { body: '#2a2a5e', side: '#222252', edge: '#40407c', unlit: '#30306a', lit: ['#e0b088', '#b098b8', '#9cb0e8'], on: 0.32 },
    mid: { body: '#161840', side: '#101232', edge: '#353a74', unlit: '#1e2150', lit: [...WARM, ...COOL], on: 0.3 },
    near: { body: '#0b0d26', side: '#07091a', edge: '#23285a', unlit: '#13163a', lit: ['#e8b878', '#c08a58', '#8ea8d8'], on: 0.2 }, light: '#8fb0ff', power: 1.0,
      grade: OFFICE,
  },
};

/** 지평선의 자리 (점, 위에서). 눈높이가 여기에 있다 */
const HORIZON = 109, ROWS_DRAWN = 236;
/** 알파에 적는 표시: 255 = 그대로, 60~120 = 깜빡이는 등(값마다 때가 다르다), 130~200 = 이따금 꺼졌다 켜지는 창 */
const BLINK = 60, WINDOW = 130;

// ---------- 하늘 ----------
function heaven(k: Look) {
  const p = new Paint(1024, ROWS_DRAWN), n = k.sky.length - 1, r = seeded(7), at = (y: number) => Math.pow(Math.min(1, Math.max(0, y) / HORIZON), 1.25) * n;
  for (let y = 0; y < p.h; y++) p.row(y, k.sky, at(y), 0.26);
  // 별: 큰 별은 십자로 번진다. 지평선 가까이는 드물다
  for (let i = 0; i < k.stars; i++) {
    const x = 4 + Math.floor(r() * (p.w - 8)), y = Math.floor(Math.pow(r(), 1.5) * 84), big = r() > 0.88, c = r() > 0.75 ? '#ffe2c0' : '#cfdcff',
      base = k.sky[Math.round(at(y))];
    if (big) { p.p(x, y, '#f4f6ff', BLINK + Math.floor(r() * 60)); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.p(x + a, y + b, mix(base, c, 0.4)); }
    else p.p(x, y, mix(base, c, 0.35 + r() * 0.5), r() > 0.8 ? BLINK + Math.floor(r() * 60) : 255);
  }
  if (k.moon) {
    // 달무리(세 겹) → 달 → 그늘진 가장자리 → 얼룩
    const { x, y, r: R } = k.moon, H = Math.round(R * 3), s = R / 9.5;
    for (let j = -H; j <= H; j++) for (let i = -H; i <= H; i++) { const d = Math.hypot(i, j), a = (H - d) / (H - R); if (a <= 0) continue;
      const v = Math.min(2.99, a * 3 + bayer(x + i, y + j) - 0.5);
      if (v > 0) p.p(x + i, y + j, mix(k.sky[Math.round(at(y + j))], '#9aa8e8', [0.1, 0.2, 0.34][Math.max(0, Math.floor(v))])); }
    p.o(x, y, R, R, '#b8b0c8').o(x - s, y - s, R * 0.88, R * 0.88, '#f0e2da').o(x - 2.5 * s, y - 2.5 * s, R * 0.6, R * 0.58, '#fff6e8');
    for (const [a, b, q] of [[2, 1, 2], [-4, 3, 1.7], [4, -4, 1.5], [0.4, 5.4, 1.3], [-3, -3, 1.1], [5.6, 2.6, 1.1]]) p.o(x + a * s, y + b * s, q * s, q * s * 0.9,
      '#d4c4c8').o(x + (a - 0.4) * s, y + (b - 0.4) * s, q * s * 0.55, q * s * 0.5, '#c4b2bc');
  }
  return p;
}

/** 뭉게구름 하나: 큰 덩어리 몇 개에 작은 덩어리를 이어 붙이고, 덩어리마다 빛 받는 쪽부터 네 단으로 칠한다 */
function cloud(p: Paint, r: () => number, cx: number, base: number, hw: number, hh: number, k: Look, side = 1) {
  const puffs: [number, number, number, number][] = [], n = Math.max(3, Math.round(hw / 7)), [a, b, c, e] = k.cloud;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.2 + r() * 0.6) / n * 2 - 1, R = Math.max(1.6, hh * (1 - Math.abs(u) ** 1.7) * (0.6 + r() * 0.55));
    puffs.push([cx + u * hw, base - R * (0.45 + r() * 0.3), R * (1.25 + r() * 0.5), R * 0.85]);
  }
  for (let i = 0, m = n; i < m; i++) { const q = puffs[i];
    for (let j = 0; j < 2; j++) { const t = -Math.PI * (0.15 + r() * 0.7);
    puffs.push([q[0] + Math.cos(t) * q[2] * 0.85, q[1] + Math.sin(t) * q[3] * 0.8, q[2] * 0.42, q[3] * 0.45]); } }
  puffs.sort((q, w) => q[1] - w[1]);
  for (const [px, py, rx, ry] of puffs) for (let y = Math.floor(py - ry); y <= Math.min(base, py + ry); y++) for (let x = Math.floor(px - rx); x <= px + rx; x++) {
    const nx = (x + 0.5 - px) / rx, ny = (y + 0.5 - py) / ry; if (nx * nx + ny * ny > 1) continue;
    const low = (base - y) / (hh * 1.5), v = k.up ? 1.35 + ny * 0.85 + nx * side * 0.75 - low * 1.1 : 1.1 - ny * 1.0 + nx * side * 0.4;
    p.ramp(x, y, [a, b, c, e], Math.min(3, v), 0.24);
  }
  // 밑동: 빛이 스미는 끊긴 줄
  if (k.up) for (let x = -hw; x <= hw;
    x++) if (p.has(cx + x, base) && Math.sin((cx + x) * 0.23) + Math.sin((cx + x) * 0.071) > -0.5) p.p(cx + x, base + (Math.sin((cx + x) * 0.17) > 0.4 ? 1 : 0), e);
}
/** 가늘고 긴 새털구름: 어긋나게 겹친 줄 몇 가닥 */
function streak(p: Paint, r: () => number, cx: number, y: number, hw: number, k: Look, c: string, c2: string) {
  for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) {
    const w = Math.floor(hw * (0.35 + r() * 0.65)), x0 = Math.floor(cx + (r() - 0.5) * hw * 1.1), yy = Math.floor(y + i);
    for (let x = -w; x <= w; x++) if ((1 - Math.abs(x / w)) * 2.6 > bayer(x0 + x, yy)) p.p(x0 + x, yy, i === n - 1 && k.up ? c2 : c);
  }
}
function clouds(k: Look) {
  const p = new Paint(1280, ROWS_DRAWN, true), r = seeded(k.clouds * 91 + 5);
  for (let i = 0; i < k.clouds * 2; i++) { const y = 14 + r() * 84, t = y / 98;
    streak(p, r, r() * p.w, Math.floor(y), 24 + Math.floor(r() * 74), k, mix(k.cloud[1], k.cloud[2], t), mix(k.cloud[2], k.cloud[3], 0.2 + t * 0.8)); }
  for (let i = 0; i < k.clouds; i++) { const y = 34 + r() * 44, s = 0.5 + r() * 0.8;
    cloud(p, r, (i + r() * 0.8) / k.clouds * p.w, Math.floor(y), Math.floor(16 + s * 30), 5 + s * 9, k, r() > 0.5 ? 1 : -1); }
  // 지평선에 깔린 구름 둑
  for (let x = 0; x < p.w; x += 46) if (r() > 0.25) cloud(p, r, x + r() * 20, 106 + Math.floor(r() * 4), 22 + Math.floor(r() * 18), 2 + r() * 3.4, k);
  return p;
}

// ---------- 도시 ----------
/** 창 모양: [칸 폭, 칸 높이, 창 폭, 창 높이] */
type Win = readonly [number, number, number, number];
const WINS: Record<'far' | 'mid' | 'near', readonly Win[]> = {
  far: [[3, 3, 1, 1], [2, 3, 1, 1], [3, 4, 1, 2]], mid: [[4, 4, 2, 2], [3, 4, 2, 1], [3, 5, 1, 3], [5, 4, 3, 2]],
    near: [[6, 7, 3, 4], [5, 6, 3, 3], [7, 7, 5, 3], [5, 8, 2, 5]],
};
type Depth = keyof typeof WINS;
const LAMP = '#ffb454';

/** 탑 하나. sun = 빛이 오는 쪽 (오른쪽 1, 왼쪽 −1) */
function tower(p: Paint, r: () => number, d: Depth, x: number, w: number, top: number, t: Tone, sun: 1 | -1) {
  const base = p.h - top, S = d === 'far' ? 1 : d === 'mid' ? 2 : 3, sw = Math.max(1, Math.round(w * 0.2)), shape = Math.floor(r() * 7);
  const block = (bx: number, bw: number, by: number, bh: number) => {
    const s = Math.max(1, Math.min(sw, Math.floor(bw / 3)));
    p.r(bx, by, bw, bh, t.body).r(sun > 0 ? bx : bx + bw - s, by, s, bh, t.side).r(sun > 0 ? bx + bw - 1 : bx, by, 1, bh, t.edge).r(bx, by, bw, 1, t.edge);
    if (S > 1) p.r(bx, by + 1, bw, 1, t.side);
  };
  const mast = (mx: number, my: number, h: number) => { p.r(mx, my - h, 1, h, t.body);
    if (S > 1) p.r(mx - 1, my - Math.floor(h * 0.45), 3, 1, t.body).r(mx + (sun > 0 ? 1 : -1), my - Math.floor(h * 0.4), 1, Math.floor(h * 0.4), t.side);
    p.p(mx, my - h - 1, LAMP, BLINK + Math.floor(r() * 60)); if (S > 2) p.p(mx, my - h - 2, LAMP, BLINK + Math.floor(r() * 60)); };
  block(x, w, top, base);
  // 지붕
  if (shape === 0) { const a = Math.round(w * 0.64), h = 3 + Math.floor(r() * 3 * S), b = Math.round(w * 0.34), h2 = 2 + Math.floor(r() * 2 * S);
    block(x + ((w - a) >> 1), a, top - h, h); block(x + ((w - b) >> 1), b, top - h - h2, h2); mast(x + (w >> 1), top - h - h2, 4 * S + Math.floor(r() * 8)); }
  else if (shape === 1) mast(x + Math.floor(w * (0.3 + r() * 0.4)), top, 5 * S + Math.floor(r() * 7 * S));
  else if (shape === 2) { for (let i = 0; i < w; i++) { const h = Math.floor((sun > 0 ? w - i : i) * 0.45);
    p.r(x + i, top - h, 1, h + 1, t.body).p(x + i, top - h, t.edge); } }
  else if (shape === 3 && S > 1) { const a = 3 * S + 1, q = x + Math.floor(r() * (w - a)); for (const i of [0, a - 1]) p.r(q + i, top - S - 1, 1, S + 1, t.side);
    p.r(q, top - S * 3 - 1, a, S * 2, t.body).r(sun > 0 ? q + a - 1 : q, top - S * 3 - 1, 1, S * 2, t.edge).r(q + 1, top - S * 3 - 2, a - 2, 1, t.edge); }
  else if (shape === 4) { const a = Math.round(w * 0.4), q = x + Math.floor(r() * (w - a)); block(q, a, top - 2 * S, 2 * S);
    if (S > 1) for (let i = 2; i < a - 2; i += 2) p.p(q + i, top - S, t.side); }
  else if (shape === 5) { const R = w / 2; for (let i = 0; i < w; i++) { const h = Math.round(Math.sqrt(Math.max(0, 1 - ((i + 0.5 - R) / R) ** 2)) * R * 0.5);
    p.r(x + i, top - h, 1, h + 1, t.body).p(x + i, top - h, t.edge); } mast(x + (w >> 1), top - Math.round(R * 0.5), 3 * S); }
  // 창
  const W = WINS[d][Math.floor(r() * WINS[d].length)], m = Math.max(1, S), nx = Math.floor((w - m * 2 + W[0] - W[2]) / W[0]),
    x0 = x + ((w - (nx * W[0] - (W[0] - W[2]))) >> 1);
  const warm = r() > 0.3, busy = 0.5 + r();
  for (let y = top + 2 + S, f = 0; y < p.h - W[3]; y += W[1], f++) {
    const night = r(), pr = t.on * busy * (night > 0.86 ? 2.6 : night < 0.22 ? 0.15 : 1);
    if (S > 1 && f % 9 === 8) { p.r(x + 1, y, w - 2, 1, t.side); continue; } // 기계층
    for (let i = 0; i < nx; i++) {
      const on = r() < pr, c = on ? t.lit[warm ? Math.floor(r() * r() * t.lit.length) : t.lit.length - 1 - Math.floor(r() * r() * t.lit.length)] : t.unlit,
        wx = x0 + i * W[0];
      p.r(wx, y, W[2], W[3], c, on && r() > 0.94 ? WINDOW + Math.floor(r() * 70) : 255);
      if (on && S === 3) { p.r(wx, y + W[3] - 1, W[2], 1, mix(c, t.body, 0.45));
        if (r() > 0.6) p.r(wx + Math.floor(r() * W[2]), y + W[3] - 2, 1, 2, mix(c, t.body, 0.75)); } // 가구 · 사람 그림자
    }
  }
}
/** 아래로 갈수록 안개에 잠긴다: 네 단으로 끊는다 */
function sink(p: Paint, y0: number, y1: number, c: string, max: number) {
  const n = 5, hz = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  for (let y = y0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = (y * p.w + x) * 4; if (p.data[i + 3] < 250) continue;
    const v = Math.min(1, (y - y0) / (y1 - y0)) * n, q = (Math.floor(v) + (v % 1 > bayer(x, y) ? 1 : 0)) / n * max;
    for (let j = 0; j < 3; j++) p.data[i + j] += (hz[j] - p.data[i + j]) * q;
  }
}
/** 한 겹을 탑으로 채운다. lo · hi = 지붕 높이의 범위 (점, 위에서) */
function city(p: Paint, k: Look, d: Depth, seed: number, wide: readonly [number, number], lo: number, hi: number, tall: number,
  gaps: readonly (readonly [number, number])[] = []) {
  const w = p.w, r = seeded(seed), t = k[d], sun = (d === 'near' ? -1 : 1) as 1 | -1;
  // 뒷줄을 먼저 (사이가 비지 않게), 앞줄을 나중에
  for (const back of [true, false]) for (let x = 0; x < (back ? w : w - wide[0]);) {
    let ww = Math.min(w - x, Math.floor(wide[0] + r() * (wide[1] - wide[0]))); if (back && w - x - ww < wide[0]) ww = w - x; // 이음매까지 채운다
    const up = r() < tall ? (hi - lo) * 0.7 + r() * 16 : 0;
    const tt = back ? { ...t, body: mix(t.body, k.haze, 0.2), side: mix(t.side, k.haze, 0.2), edge: mix(t.edge, k.haze, 0.2), unlit: mix(t.unlit, k.haze, 0.2),
      on: t.on * 0.6 } : t;
    const open = gaps.some(g => x + ww > g[0] && x < g[1]), y = Math.floor((back ? lo : lo + (hi - lo) * 0.35) + r() * (hi - lo) * 0.65 - (back ? up : up * 0.5));
    if (!open) tower(p, r, d, x, ww, y, tt, sun); else if (!back && d !== 'far') tower(p, r, d, x, ww, Math.max(y, hi - 6), tt, sun);
    x += ww + (back ? 0 : Math.floor(r() * wide[0] * 1.3));
  }
  return p;
}
/** 현수교: 먼 강 위에 걸린 불빛 */
function bridge(p: Paint, x0: number, span: number, y: number, t: Tone, lamp: string) {
  const col = mix(t.body, t.side, 0.5), H = 30;
  for (let s = -1; s < 3; s++) for (let i = 0; i <= span; i++) { const u = i / span, sag = Math.round(H * (1 - 4 * u * (1 - u)) * 0.92); const x = x0 + s * span + i;
    p.r(x, y - 2 - sag, 1, 1, t.edge); if (i % 5 === 0) p.r(x, y - 1 - sag, 1, sag, mix(col, t.edge, 0.3)); if (i % 9 === 4) p.p(x, y - 3 - sag, lamp); }
  for (const s of [0, 1, 2]) { const x = x0 + s * span; p.r(x - 2, y - H - 5, 2, H + 24, col).r(x + 2, y - H - 5, 2, H + 24, col).r(x + 3, y - H - 5, 1, H + 24, t.edge);
    for (const q of [4, 14, 24]) p.r(x - 1, y - H - 5 + q, 4, 2, col); p.p(x, y - H - 7, LAMP, BLINK + s * 20); }
  p.r(x0 - span, y, span * 4, 3, col).r(x0 - span, y, span * 4, 1, t.edge); for (let x = x0 - span; x < x0 + span * 3; x += 6) p.p(x, y - 1, lamp);
}
/** 전광판을 인 건물 (글은 아래 board 가 그린다) */
function boardTower(p: Paint, x: number, y: number, t: Tone) {
  const r = seeded(x);
  p.r(x - 2, y + 18, 40, p.h, t.body).r(x - 2, y + 18, 8, p.h, t.side).r(x + 37, y + 18, 1, p.h, t.edge);
  for (let j = y + 24; j < p.h; j += 5) for (let i = 0; i < 7; i++) p.r(x + 1 + i * 5, j, 3, 2, r() < t.on * 0.6 ? t.lit[0] : t.unlit);
  p.r(x + 4, y + 14, 2, 5, t.side).r(x + 30, y + 14, 2, 5, t.side).r(x - 1, y - 1, 38, 16, t.edge).r(x, y, 36, 14, '#0b0912');
}
/** 전광판의 글: 시각이면 가운데 두 점이 깜빡인다 */
function board(p: Paint, str: string) {
  p.data.fill(0); p.r(0, 0, p.w, p.h, '#0b0912'); const w = [...str].reduce((n, ch) => n + (ch === ':' ? 3 : 7), -1); let q = (p.w - w) >> 1;
  for (const ch of str) { if (ch === ':') { p.r(q, 4, 2, 2, LAMP, BLINK + 30).r(q, 8, 2, 2, LAMP, BLINK + 30); q += 3; } else { p.t(q, 2, ch, LAMP, 2); q += 7; } }
}

/** 다리가 보이는 자리의 강물: 하늘빛을 받은 물결 */
function river(p: Paint, y: number, k: Look) {
  const r = seeded(3), n = k.sky.length - 1, w = [mix(k.far.side, k.sky[n - 2], 0.35), mix(k.far.side, k.sky[n - 1], 0.55), k.sky[n]];
  for (let j = 0; y + j < p.h; j++) p.row(y + j, [w[1], w[0], k.far.side], j / 14, 0.2);
  for (let i = 0; i < 500; i++) { const j = Math.floor(r() * r() * 26), l = 2 + Math.floor(r() * (3 + j * 0.5)); p.r(r() * p.w, y + j, l, 1, r() > 0.55 ? w[2] : w[1]); }
}
/** 전광판을 인 건물의 자리 (가운데 탑 그림 안). 불이 들어오는 것은 첫째 하나뿐이고, 나머지와 되풀이되는 자리의 간판은 꺼져 있다 */
const BOARDS = [1130, 420], BOARD_Y = 86;
const paint = (k: Look, wide: boolean) => {
  const far = new Paint(1100, ROWS_DRAWN, true), mid = new Paint(1400, ROWS_DRAWN, true), near = new Paint(1500, ROWS_DRAWN, true);
  river(far, 112, k); city(far, k, 'far', 31, [6, 17], 88, 108, 0.1, [[118, 306]]); bridge(far, 170, 84, 109, k.far, mix(k.far.lit[0], '#ffe0b0', 0.4));
  sink(far, 112, 140, k.haze, 0.55);
  const low = wide ? 0 : k === LOOK.dawn ? 26 : 12; // 창으로는 하늘이 보여야 하므로 탑을 낮춘다 (8F 는 더)
  city(mid, k, 'mid', 58, [16, 34], (wide ? 84 : 76) + low, 128 + low, 0.13, wide ? [[1180, 1352], [96, 330]] : [[1180, 1352]]);
  for (const x of BOARDS) boardTower(mid, x, BOARD_Y, k.mid); sink(mid, 120, 200, mix(k.haze, k.mid.body, 0.35), 0.5);
  city(near, k, 'near', 77, [34, 66], (wide ? 132 : 122) + low * 1.4, 200, wide ? 0 : 0.08, [[1240, 1390]]); sink(near, 176, 226, mix(k.haze, k.near.body, 0.62), 0.5);
  return { far, mid, near };
};

/** 그림의 색 → 엔진이 색 보정을 마쳤을 때 그 색이 나오는 빛의 양 (engine.ts 의 곡선을 거꾸로 푼다) */
const UNGRADE = /* glsl */`uniform float uExp, uSat; uniform vec3 uLift, uGain; uniform mat3 uIA, uIB;
  vec3 hrScene( vec3 s, float cap ) {
    vec3 c = mix( s / 12.92, pow( ( s + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, s ) ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c = ( c - uLift * ( 1.0 - l ) ) / uGain; l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); c = clamp( mix( vec3( l ), c, 1.0 / uSat ), 0.0, 0.94 );
    c = clamp( uIB * c, 0.0, 0.95 ); vec3 A = 1.0 - 0.983729 * c, B = 0.0245786 - 0.4329510 * c, D = 0.000090537 + 0.238081 * c;
    c = ( -B + sqrt( B * B + 4.0 * A * D ) ) / ( 2.0 * A ); c = max( uIA * c, vec3( 0.0 ) ) / ( uExp * 1.45 );
    return c * min( 1.0, cap / max( max( c.r, c.g ), max( c.b, 0.0001 ) ) );
  }`;
const IA = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777).invert();
const IB = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert();

/** 옥상의 살구색 띠: 1 = 월요일 아침이 와 있다, 0 = 돌아갔다 (온전한 밤). 화면(scene.ts)이 바꾼다 */
export const monday = { value: 1 };
/** 띠의 색: 바깥 → 가운데 */
const BAND = ['#3d3470', '#5e4078', '#8a4e78', '#bb6470', '#e6886a', '#ffb478',
  '#ffd8a0'].map(c => new THREE.Vector3(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)));

interface PaintOpt { /** 1초에 흐르는 점 */ drift?: number; /** 밝기의 끝 (1 을 크게 넘으면 번진다) */ cap?: number; /** 가로줄 (전자 창문) */ scan?: boolean;
  /** 살구색 띠의 가운데 (점). sky 면 띠 자체를, 아니면 그 빛을 받은 그림을 그린다 */ warm?: number; sky?: boolean }
/** 점 그림을 그대로 보여 주는 재질. n = 판 하나에 놓인 점의 수 */
function paintMaterial(t: THREE.Texture, w: number, h: number, n: number, g: Look['grade'], o: PaintOpt) {
  return new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      t: { value: t }, uTime: G.uTime, uSize: { value: new THREE.Vector3(w, h, n) }, uDrift: { value: o.drift ?? 0 }, uCap: { value: o.cap ?? 1.12 }, uScan: {
        value: o.scan ? 1 : 0 }, uWarm: { value: o.warm ?? -1 }, uMonday: monday, uBand: { value: BAND },
      uExp: { value: g.exposure }, uSat: { value: g.sat }, uLift: { value: new THREE.Vector3(...g.lift) }, uGain: { value: new THREE.Vector3(...g.gain) }, uIA: {
        value: IA }, uIB: { value: IB },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec3 uSize, uBand[ 7 ]; uniform float uTime, uDrift, uCap, uScan, uWarm, uMonday; ${UNGRADE}
      float bay( vec2 p ) { vec2 a = mod( p, 2.0 ), b = mod( floor( p / 2.0 ), 2.0 );
        return ( ( mod( a.x + a.y, 2.0 ) * 2.0 + a.y ) * 4.0 + mod( b.x + b.y, 2.0 ) * 2.0 + b.y + 0.5 ) / 16.0; }
      void main() {
        vec2 q = floor( vec2( vUv.x * uSize.z, ( 1.0 - vUv.y ) * uSize.y ) );
        vec4 s = texture2D( t, vec2( ( q.x + 0.5 + floor( uTime * uDrift ) ) / uSize.x, 1.0 - ( q.y + 0.5 ) / uSize.y ) ); float a = s.a * 255.0; if ( a < 20.0 ) discard;
        ${o.sky ? `if ( uWarm >= 0.0 ) {
          float x = ( q.x - uWarm ) / 184.0, y = ( q.y - 108.0 ) / 40.0;
          float f = exp( - x * x ) * exp( - max( 0.0, - y - 0.3 ) * 2.6 ) * ( 1.0 + 0.16 * sin( q.y * 0.62 + sin( q.x * 0.021 ) * 2.2 ) ) * uMonday,
            v = f * 7.4 - 0.7 + ( bay( q ) - 0.5 ) * 0.9;
          for ( int i = 0; i < 7; i++ ) if ( v >= float( i ) + 0.5 ) s.rgb = uBand[ i ];
        }` : ''}
        vec3 c = hrScene( s.rgb, uCap );
        if ( a < 125.0 ) c *= mix( 0.22, 1.6, step( 0.45, fract( uTime * 0.42 + a / 61.0 ) ) );
        else if ( a < 220.0 ) c *= mix( 0.12, 1.0, step( 0.3, fract( uTime * 0.03 + a / 71.0 ) ) );
        ${o.sky ? '' : `if ( uWarm >= 0.0 ) { vec2 e = vec2( ( q.x - uWarm ) / 170.0, ( q.y - 100.0 ) / 60.0 );
          float k = floor( exp( - dot( e, e ) ) * uMonday * 4.0 + bay( q ) ) / 4.0; c = c * ( 1.0 + k * vec3( 2.4, 0.9, 0.2 ) ) + k * vec3( 0.034, 0.010, 0.006 ); }`}
        c *= 1.0 - uScan * ( 0.17 * step( 3.0, mod( q.y, 4.0 ) ) - 0.10 * step( fract( q.y / 150.0 - uTime * 0.06 ), 0.10 ) );
        gl_FragColor = vec4( c, 1.0 );
      }`,
  });
}

/** 지금 짓는 방의 하늘 묶음 (방의 꾸밈이 움직이는 것을 더할 수 있다) */
let now: { group: THREE.Group; trash: { dispose(): void }[] } | null = null;
/** 움직이는 것(환풍기 날개 …)을 지금 짓는 방에 더한다. 방을 버릴 때 함께 버려진다 */
export function addLive(o: THREE.Object3D, ...res: { dispose(): void }[]) { now?.group.add(o); now?.trash.push(...res); }
/** 지금 보이는 전광판 */
let led: { p: Paint; t: THREE.DataTexture; str: string } | null = null;
/** 시내 전광판의 글을 바꾼다 (다섯 글자까지). 옥상에서는 벽시계가 아니라 진짜 시각을 알려 줄 수 있다 */
export function cityClock(str: string) { if (!led || led.str === str) return; led.str = str; board(led.p, str); (led.t.image.data as Uint8Array).set(led.p.flipped());
  led.t.needsUpdate = true; }

/** 그려 둔 하늘: 같은 하늘을 쓰는 방이 이어지면 다시 그리지 않는다 */
interface Sheet { t: THREE.DataTexture; w: number; h: number; wrap: boolean }
let kept: { key: string; sheets: Record<'sky' | 'clouds' | 'far' | 'mid' | 'near', Sheet | null> } | null = null;
function sheets(kind: SkyKind, k: Look, wide: boolean) {
  const key = `${kind}:${wide}`; if (kept?.key === key) return kept.sheets;
  if (kept) for (const q of Object.values(kept.sheets)) q?.t.dispose();
  const s = (p: Paint): Sheet => ({ t: p.texture(), w: p.w, h: p.h, wrap: p.wrap }), c = kind === 'moon' ? null : paint(k, wide);
  kept = { key, sheets: { sky: s(heaven(k)), clouds: c && s(clouds(k)), far: c && s(c.far), mid: c && s(c.mid), near: c && s(c.near) } };
  return kept.sheets;
}

export function buildSky(kind: SkyKind, W: number, H: number, wide: boolean) {
  const k = LOOK[kind], group = new THREE.Group(), trash: { dispose(): void }[] = [], eye = -H / 2 + 46, scan = !wide && kind !== 'moon'; now = { group, trash };
  led = null;
  /** 깊이 z 에 그림 한 장을 세운다: 그림의 row 줄이 화면의 row 줄에 온다. dx = 가운데에서 옆으로 (점) */
  const put = (p: Sheet, z: number, order: number, o: PaintOpt & { dx?: number; row?: number } = {}) => {
    const u = dot(z), s = EYE / (EYE - z), n = p.wrap ? 2600 : p.w, g = new THREE.PlaneGeometry(n * u, p.h * u);
    const m = paintMaterial(p.t, p.w, p.h, n, k.grade, { scan, ...o, warm: kind === 'roof' ? n / 2 + 124 + 464 * s : undefined }), q = new THREE.Mesh(g, m);
    trash.push(g, m);
    q.position.set(W / 2 + ((o.dx ?? 0) + 0.137) * u, eye + (-eye - ((o.row ?? 0) + p.h / 2) * P) / s, z); q.renderOrder = order; q.frustumCulled = false; group.add(q);
    return m;
  };
  const c = sheets(kind, k, wide); put(c.sky!, -2700, -5, { sky: true }).depthWrite = false;
  if (c.clouds && c.far && c.mid && c.near) {
    const p = new Paint(36, 14), t = p.texture(); trash.push(t); led = { p, t, str: '' }; cityClock(k.clock);
    put(c.clouds, -2150, -4, { drift: 1.1 }); put(c.far, -1500, -3); put(c.mid, -900, -2); put(c.near, -470, -1);
    // 전광판은 글이 바뀌므로 따로 세운다. 방의 가운데에서 살짝 왼쪽 하나만: 옥상에서는 들어온 자리부터 단말기 앞까지 보이고, 넓은 화면에서도 둘이 되지 않는다
    put({ t, w: 36, h: 14, wrap: false }, -899, -2, { dx: BOARDS[0] + 18 - 1300, row: BOARD_Y, cap: 1.5 });
  }
  return { group, light: k.light, power: k.power, dispose() { for (const t of trash) t.dispose(); if (now?.group === group) { now = null; led = null; } } };
}
