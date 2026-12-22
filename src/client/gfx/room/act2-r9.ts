// 5F · 데이터센터 코어: 기계 한 대를 모시는 성당. 검은 탑이 줄지어 서고, 바닥의 빛줄과 천장의 전선이 모두 오른쪽의 냉각 고리로 모인다.
// 이야기 단서: 벽의 판 셋(문 · 전기 · 시계)에서 나온 관이 전부 그 한 대에 물려 있다. 시계도 그 관에 매여 있다.
import { halo } from './shell.ts';
import { MOODS } from './moods.ts';
import { SOLID_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';
import { BOLT, catwalk, CLOCK, DOOR, duct } from './act2-parts.ts';
import { body, dot, face, flank, Ink, lip, lite, mix, paint, put, shade, shaft, stick, type Spr } from './act2-pix.ts';

const BLUE = '#35c0ee', ICE = '#aef0ff', RX = 1712, RY = 136, RR = 132, NOW = '03:41';
/** 탑과 탑 사이의 틈 (왼쪽 x, 폭 64) */
const GAPS = [336, 512, 688, 864, 1040, 1216, 1392];

export const r9: Dress = {
  mood: { ...MOODS.server, fog: '#040b12', ambient: [0.018, 0.037, 0.055], key: '#cfe6ff', rim: '#6fd0ff', rimPower: 0.85, exposure: 1.18, reflect: 0.6,
    gain: [0.95, 1.03, 1.03], dust: '#a9e8ff' },
  floor: { kind: 'raised', color: '#4b6e80', rough: 0.45 }, wall: { kind: 'panel', color: '#263e4c', trim: '#304c5b' }, ceiling: { color: '#12202a' },
  platform: 'grate', column: 'rack', lamp: 'spot', desk: 'console', lampColor: '#cfe4ff', lampPower: 0.95,
  windows: GAPS.map(x => ({ x, y: 0, w: 64, h: 272 })),
  solid(c, b) {
    if (b.kind === 'column') pylon(c, b);
    else if (b.kind === 'platform') catwalk(c, b, { tone: '#56748e', wires: ['#2a5f8a', '#33508a', '#2a7a96', '#2a5f8a'], led: BLUE, tag: b.tx < 30 ? 'N' : 'S' });
    else if (b.kind === 'desk') cooler(c, b); else return false;
    return true;
  },
  build(c) {
    const f = c.floorY, T = [0, 1, 2].map(k => tower(c, k)); ring(c);
    // 앞줄의 탑
    const at = (x: number, w: number, k: number) => {
      const z = -62, h = 262, s = T[k % 3], tone = 0.05;
      put(c, s[0], x, f, z, { w, h, glow: tone }); put(c, s[1], x, f, z + 0.4, { w, h, glow: k % 3 === 1 ? 1.15 : 1.25, blink: k % 3 === 1 ? 1.1 : 0 });
      if (k % 2 === 0) { const q = x + w * 0.42; c.kit.box(5, 4, 4, q, f + h - 4, z + 2, { c: '#ffcf8a', glow: 1.6 });
        halo(c.glow, q, f + h - 4, z + 5, 60, 50, '#ffb454', 0.2);
      c.light({ x: q, y: f + h - 8, z: z + 12, color: '#ffb454', power: 0.5, radius: 170, group: 'on', dir: [0, -1, 0.5], cone: 0 }); }
      for (const d of [-1, 1] as const) flank(c, s[2], x + d * w / 2, f, -118, z, h, d, { glow: 0.05 });
      c.kit.box(w, 2, 56, x, f + h - 1, -90, { c: '#1a2a3c', rough: 0.6 });
    };
    at(84, 100, 0); at(186, 100, 1); at(286, 96, 2); GAPS.slice(0, -1).forEach((g, i) => at((g + 64 + GAPS[i + 1]) / 2, 104, i)); at(1512, 104, 1);
    // 틈 너머: 끝없이 이어지는 탑의 그림자와 푸른 빛
    const abyss = paint(c, 8, 64, i => i.bands(0, 0, 8, 64, ['#071219', '#091d29', '#0c2c3c', '#114052', '#18586e', '#22728c'], false));
    put(c, abyss, c.W / 2 - 60, f - 20, -560, { w: 2400, h: 640, glow: 0.8 });
    for (let k = 0; k < 13; k++) { const x = -40 + k * 150; put(c, T[k % 3][0], x, f - 6, -300, { glow: 0.05, tint: '#7fc0d4' });
      put(c, T[k % 3][1], x, f - 6, -299.5, { glow: 0.8 }); }
    for (let k = 0; k < 10; k++) { const x = 30 + k * 190; put(c, T[(k + 1) % 3][0], x, f - 10, -440, { glow: 0.12, tint: '#4f92a8' });
      put(c, T[(k + 1) % 3][1], x, f - 10, -439.5, { glow: 0.45 }); }
    c.kit.plane(c.W + 400, 470, c.W / 2, f - 1, -353, { c: '#123644', glow: 0.35 }, 0, { rx: -Math.PI / 2 });
    for (const g of GAPS) {
      const x = g + 32; halo(c.glow, x, f + 110, -200, 130, 320, BLUE, 0.2); halo(c.glow, x, f + 4, -56, 170, 44, BLUE, 0.24);
      shaft(c.glow, [[x - 26, f + 250, -120], [x + 26, f + 250, -120], [x + 74, f, 30], [x - 34, f, 30]], BLUE, 0.1);
      c.light({ x, y: f + 90, z: -110, color: BLUE, power: 1.5, radius: 260, group: 'on', size: 50, dir: [0, -0.3, 1], cone: 0 });
    }
    lines(c); trunk(c); panels(c);
  },
};

/** 검은 탑: 광나는 판 + 방열 핀. 0 = 세로 빛줄, 1 = 작은 불빛 수백 개가 저마다 켜졌다 꺼지는 판, 2 = 눈금. [몸, 빛, 옆면] */
function tower(c: DressCtx, k: number): Spr[] {
  const W = 72, H = 178, a = new Ink(W, H), l = new Ink(W, H), m = '#345666', dk = shade(m, 0.62), hi = lite(m, 0.2);
  a.r(0, 0, W, H, shade(m, 0.4)).r(0, 0, 8, H, m).r(0, 0, 1, H, hi).r(8, 0, 1, H, dk).r(W - 8, 0, 8, H, shade(m, 0.3)).r(W - 9, 0, 1, H, dk).r(W - 1, 0, 1, H, dk);
  // 방열 핀
  const fx = k === 1 ? 50 : k === 2 ? 11 : 44; for (let x = fx; x < fx + (k === 1 ? 12 : 18); x += 3) a.r(x, 10, 2, H - 28, m).r(x, 10, 1, H - 28, lite(m, 0.1))
    .r(x + 2, 10, 1, H - 28, dk);
  for (const y of [34, 78, 122]) { a.r(0, y, W, 3, shade(m, 0.25)).r(0, y, W, 1, hi).r(0, y + 3, W, 1, dk); for (const x of [3, W - 5]) a.r(x, y + 1, 1, 1, dk); }
  for (const y of [14, 48, 92, 138]) a.r(3, y, 3, 12, dk).r(3, y + 12, 3, 1, hi).r(W - 6, y, 3, 12, dk);
  a.slab(0, 0, W, 6, m, 0.25).r(0, 6, W, 2, dk).slab(0, H - 13, W, 13, m, 0.2).r(0, H - 3, W, 3, dk); for (let x = 5; x < W - 6; x += 5) a.r(x, H - 9, 3, 4, dk);
  if (k === 1) { // 불빛 판
    a.r(13, 12, 32, H - 32, '#0a121c').box(12, 11, 34, H - 30, m); for (const y of [34, 78, 122]) a.r(13, y, 32, 3, m);
    for (let y = 14; y < H - 24; y += 4) for (let x = 15; x < 44; x += 4) { if ([34, 78, 122].some(q => y > q - 3 && y < q + 4)) continue; const r = c.rnd();
      if (r < 0.55) l.r(x, y, 2, 2, r < 0.05 ? '#ffcf8a' : r < 0.2 ? ICE : r < 0.38 ? BLUE : '#1c7a98'); else a.r(x, y, 2, 2, '#162a36'); }
  } else {
    const x0 = k ? 40 : 24; a.r(x0 - 3, 14, 8, H - 34, '#0a121c');
    for (let y = 16; y < H - 22; y++) if (![34, 35, 36, 78, 79, 80, 122, 123, 124].includes(y)) { if (!k) l.r(x0, y, 2, 1, y % 9 === 0 ? '#e8fbff' : BLUE);
      else if (y % 5 < 2) l.r(x0 - 1, y, 2 + ((y * 7) % 11 > 6 ? 3 : 0), 1, y % 3 ? BLUE : ICE); }
    for (let j = 0; j < 4; j++) l.r(x0 + 12, 52 + j * 4, 3 + ((j * 5) % 4), 1, j % 2 ? '#1f8aa8' : ICE);
  }
  a.text(['07', '11', '15'][k], 11, H - 11, dk, 'S'); l.r(3, 2, 12, 1, '#2f9fc4').r(W - 9, 2, 3, 1, '#ffcf8a');
  const s = new Ink(30, H); s.r(0, 0, 30, H, shade(m, 0.35)).r(0, 0, 30, 6, m).r(0, 6, 30, 2, dk).r(0, H - 13, 30, 13, shade(m, 0.2));
  for (const y of [34, 78, 122]) s.r(0, y, 30, 3, shade(m, 0.2)).r(0, y + 3, 30, 1, dk); for (let y = 14; y < H - 20; y += 4) s.r(6, y, 18, 1, dk);
  return [stick(c, a), stick(c, l), stick(c, s)];
}

/** 바닥 아래의 빛줄: 고리로 갈수록 밝아진다 */
function lines(c: DressCtx) {
  const y = c.floorY + 0.35, r = c.floorY;
  for (let x = 64; x < c.W - 40; x += 64) { const k = Math.max(0, 1 - Math.abs(x - RX) / 1500);
    c.kit.plane(2.2, 176, x, y, -28, { c: BLUE, glow: 0.22 + 0.85 * k * k }, 0, { rx: -Math.PI / 2 }); }
  for (const z of [-104, -46, 24]) for (let x = 64; x < c.W - 40; x += 64) { const k = Math.max(0, 1 - Math.abs(x + 32 - RX) / 1500);
    if (c.rnd() > 0.34 - k * 0.3) c.kit.plane(64, 6, x + 32, y, z, { c: BLUE, glow: 0.12 + 0.6 * k * k }, 0, { rx: -Math.PI / 2 }); }
  for (let x = 160; x < c.W; x += 220) c.light({ x, y: r + 6, z: 10, color: BLUE, power: 0.28 + 0.5 * Math.max(0, 1 - Math.abs(x - RX) / 900), radius: 240, group: 'on',
    size: 180, dir: [0, 1, 0], cone: 0 });
}

/** 천장과 바닥을 타고 고리로 흘러가는 전선 다발 */
function trunk(c: DressCtx) {
  const f = c.floorY, k = c.kit, cols = ['#2a4d6e', '#23425f', '#345f84', '#2c5a6e', '#3a4c7a', '#24506a', '#41668a'];
  duct(c, 32, 1500, f + 304, -92, 12, '#34506a', { rib: 88 });
  cols.forEach((col, i) => {
    const y = f + 292 - i * 5.5, z = -70 + (i % 3) * 8, x1 = 1330 + i * 26, a = Math.PI * (0.94 - i * 0.075), ex = RX + Math.cos(a) * (RR - 8),
      ey = f + RY + Math.sin(a) * (RR - 8);
    k.box(x1 - 32, 4.6, 4.6, (32 + x1) / 2, y, z, { c: col, rough: 0.6 });
    k.tube([[x1 - 4, y, z], [x1 + 60, y - 4, z], [ex - 70, (y + ey) / 2 + 10, -72], [ex - 14, ey + 3, -80], [ex + 6, ey, -86]], 2.5, { c: col, rough: 0.6 }, 6, 26);
    for (let x = 90 + i * 9; x < x1 - 30; x += 176) k.box(5, 7, 6.5, x, y, z, { c: '#16222f', rough: 0.6 });
  });
  for (let i = 0; i < 5; i++) { const z = -56 - i * 11, r = 4.4 - i * 0.4, x0 = 60 + i * 210;
    k.tube([[x0, f + r, z], [x0 + 260, f + r, z - 2], [1200, f + r, z + 3], [1480, f + r, z - 4], [1600 + i * 14, f + r + 2, -76], [1640 + i * 22, f + 18 + i * 4, -88]],
    r, { c: cols[i], rough: 0.55 }, 7, 60); }
}

/** 냉각 고리: 지름 264px. 바깥 코일 → 빛나는 안쪽 테 → 깊은 구멍. 보스가 그 앞에 선다 */
function ring(c: DressCtx) {
  const f = c.floorY, z = -96, R = Math.round(RR / dot(z)), N = R * 2 + 2, m = R + 1, base = '#4a6f82', q = (v: number) => Math.max(0, Math.min(3, Math.floor(v)));
  const Rh = Math.ceil(R * 0.655), hm = Rh + 1, a = new Ink(N, N), l = new Ink(N, N), hole = new Ink(Rh * 2 + 2, Rh * 2 + 2),
    T4 = [shade(base, 0.68), shade(base, 0.42), base, lite(base, 0.24)], SEG = 18;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - m, dy = m - y - 0.5, r = Math.hypot(dx, dy) / R, an = Math.atan2(dy, dx) / (Math.PI * 2) + 1; if (r > 1) continue;
    const u = (an * SEG) % 1, L = (dx * -0.45 + dy * 0.9) / (r * R), id = Math.floor(an * SEG) % SEG;
    if (r > 0.965) a.px(x, y, T4[q(1.4 + L * 1.5)]);
    else if (r > 0.735) { // 코일 마디
      if (u < 0.09) { a.px(x, y, '#0a121c'); if (r > 0.78 && r < 0.92) l.px(x, y, '#2f9fc4'); } else {
        const t = (r - 0.735) / 0.23, e = u < 0.17 ? 0.7 : u > 0.93 ? -0.9 : 0; a.px(x, y, T4[q(1.35 + (t - 0.5) * (L > 0 ? 1.5 : -1.5) + L * 0.7 + e)]);
        if (Math.abs(t - 0.5) < 0.05) a.px(x, y, T4[0]); if (id % 3 === 0 && t > 0.62 && t < 0.86 && u > 0.36 && u < 0.72) a.px(x, y, '#0c1622');
        if (id % 3 === 0 && t > 0.68 && t < 0.8 && u > 0.42 && u < 0.66) l.px(x, y, ICE);
      }
    } else if (r > 0.69) { a.px(x, y, '#0c1826'); if (r > 0.7 && r < 0.728) l.px(x, y, (an * 72) % 1 < 0.8 ? '#8fe0ff' : '#2f9fc4'); }
    else if (r > 0.655) a.px(x, y, T4[q(1.2 - L * 1.4)]);
    else { // 구멍 안: 뒤로 물러나는 테들 + 날개
      const s = r / 0.655, w = (an * 7 + s * 0.55) % 1, blade = s > 0.3 && s < 0.9 && w < 0.42;
      const hx = x - m + hm, hy = y - m + hm;
      hole.px(hx, hy, s < 0.24 ? (s < 0.17 ? '#2f7f96' : '#0c222c') : blade ? (L > 0.2 ? '#12303c' : '#0b1f28') : ['#2d8ba6', '#24728c', '#1b586e', '#154656',
        '#103642'][Math.min(4, Math.floor(s * 5))]); if ((s * 5) % 1 > 0.86 && !blade) hole.px(hx, hy, '#0e2c38');
    }
  }
  // 밑받침: 고리를 떠받치는 두꺼운 발
  const foot = paint(c, 150, 22, i => { i.slab(12, 0, 126, 9, '#33506a', 0.2).slab(0, 9, 150, 13, '#2a4258', 0.2);
    for (let x = 8; x < 144; x += 12) i.r(x, 13, 7, 4, '#0c1622'); i.r(12, 7, 126, 1, '#0c1622'); }), y0 = f + RY - RR;
  const sa = stick(c, a), sl = stick(c, l), sh = stick(c, hole); put(c, sh, RX, f + RY, z - 12, { glow: 0.42, ay: 0.5 });
  put(c, sa, RX, y0, z, { glow: 0.1, rough: 0.6, cell: 20 }); put(c, sl, RX, y0, z + 0.4, { glow: 1.05 }); put(c, foot, RX, f, z + 8, { glow: 0.05 });
  const cy = f + RY; halo(c.glow, RX, cy, z + 6, RR * 3.4, RR * 3.2, BLUE, 0.13); halo(c.glow, RX, f + 3, -40, 420, 60, BLUE, 0.24);
  for (const s of [-1, 1]) shaft(c.glow, [[RX + s * 30, cy + 60, z + 4], [RX + s * 80, cy + 40, z + 4], [RX + s * 230, f, 50], [RX + s * 60, f, 50]], BLUE, 0.1);
  c.light({ x: RX - 40, y: cy + 130, z: 60, color: '#cfeeff', power: 1.5, radius: 420, group: 'on', dir: [0.1, -0.5, -1], cone: 0 });
  c.light({ x: RX, y: cy, z: -70, color: '#7fd4ff', power: 2.6, radius: 560, group: 'on', size: 170, dir: [0, -0.15, 1], cone: 0 });
  c.light({ x: RX, y: f + 14, z: -60, color: BLUE, power: 1.2, radius: 260, group: 'on', size: 160, dir: [0, 0.4, 1], cone: 0 });
}

/** 문 · 전기 · 시계: 판마다 관이 하나씩 나와 고리로 간다 */
function panels(c: DressCtx) {
  const f = c.floorY, z = -58, it = [[1128, DOOR, '문', '#b9d8ea'], [1304, BOLT, '전기', '#ffcf8a'], [1476, CLOCK, '시계', '#c9b8ff']] as const;
  it.forEach(([x, icon, name, col], n) => {
    const clk = n === 2, W = clk ? 78 : 46, H = 54,
      p = paint(c, W, H, i => { i.slab(0, 0, W, H, '#3f5a74', 0.2).dent(3, 3, W - 6, H - 6, '#0e1a28', 0.2);
      for (const [a, b] of [[1, 1], [W - 2, 1], [1, H - 2], [W - 2, H - 2]]) i.px(a, b, '#0c1622'); }), g = paint(c, W, H, i => {
      if (clk) { i.text(NOW, Math.round((W - Ink.width(NOW, 'B', 2)) / 2), 1, '#e2d8ff', 'B', 2).r(6, 32, W - 12, 1, '#5a4f86').art(icon, 16, 38, { '#': col })
        .text(name, 32, 34, col, 'M'); return; }
      const w = icon[0].length * 3;
      icon.forEach((r, y) => { for (let k = 0; k < r.length; k++) if (r[k] === '#') i.r(Math.round((W - w) / 2) + k * 3, 8 + y * 3, 3, 3, col); });
      i.text(name, Math.round((W - Ink.width(name)) / 2), 34, col, 'M');
    }), y = f + 170;
    put(c, p, x, y, z, { glow: 0.08 }); put(c, g, x, y, z + 0.4, { glow: clk ? 0.9 : 0.85 }); halo(c.glow, x, y + 38, z + 3, clk ? 190 : 120, 120, col, 0.13);
    c.light({ x, y: y + 34, z: z + 14, color: col, power: 0.55, radius: 150, group: 'on', dir: [0, -0.2, 1], cone: 0 });
    // 판에서 나온 굵은 관: 아래로 내려가 오른쪽 고리로
    const py = f + 156 - n * 13, m = { c: mix(col, '#2c4258', 0.62), rough: 0.5, metal: 0.3 }, ex = RX - Math.sqrt(Math.max(0, (RR - 10) ** 2 - (py - f - RY) ** 2));
    c.kit.cyl(4, 4, y - py + 2, x, (y + py) / 2, z - 4, m, { seg: 8 }).sphere(5.4, x, py, z - 4, m, { seg: 8 })
      .cyl(4, 4, ex - x, (x + ex) / 2, py, z - 4, m, { rz: Math.PI / 2, seg: 8 });
    for (let q = x + 40; q < ex - 10; q += 74) c.kit.cyl(5.6, 5.6, 5, q, py, z - 4, { ...m, c: lite(m.c, 0.12) }, { rz: Math.PI / 2, seg: 8 });
    for (let q = x + 22; q < ex - 20; q += 37) c.kit.box(9, 1.5, 1, q, py + 1, z + 0.4, { c: col, glow: 1.5, blink: 2.2 });
  });
}

/** 막힌 기둥: 밝은 틀을 두른 작은 탑 */
function pylon(c: DressCtx, b: SolidBox) {
  const W = 24, H = Math.round(b.h / dot(SOLID_Z)), m = '#6f8ea8', a = new Ink(W, H), l = new Ink(W, H);
  a.slab(0, 0, W, H, m, 0.25).r(3, 3, W - 6, H - 8, '#101c2a').r(4, 4, 5, H - 10, '#1b2c3e').r(0, H - 4, W, 4, shade(m, 0.4));
  for (const y of [15, 32]) a.r(3, y, W - 6, 2, shade(m, 0.45)); for (const [x, y] of [[1, 1], [W - 2, 1], [1, H - 6], [W - 2, H - 6]]) a.px(x, y, '#0c1622');
  l.r(14, 6, 2, 7, '#8fe0ff').r(14, 19, 2, 11, '#8fe0ff').r(14, 36, 2, 7, '#8fe0ff').r(18, 8, 2, 1, ICE).r(18, 22, 2, 1, '#ffcf8a').r(18, 25, 2, 1, ICE)
    .r(18, 39, 2, 1, ICE);
  body(c, b, { c: '#30475e', rough: 0.45, metal: 0.5 }); face(c, b, stick(c, a), { glow: 0.12, metal: 0.25, rough: 0.5 });
  face(c, b, stick(c, l), { glow: 1.9 }, SOLID_Z + 0.4);
  const s = paint(c, 30, H, i => { i.r(0, 0, 30, H, '#3b5670').r(0, 0, 30, 1, '#7fa0ba').r(0, 0, 1, H, '#54738e').r(29, 0, 1, H, '#54738e');
    for (const y of [15, 32]) i.r(0, y, 30, 1, '#1a2a3a'); i.r(6, 5, 18, 1, '#1a2a3a').r(0, H - 4, 30, 4, '#22364a'); });
  for (const d of [-1, 1] as const) flank(c, s, b.cx + d * (b.w / 2 + 0.15), b.y0, -84, SOLID_Z - 0.3, b.h, d, { glow: 0.05 });
  halo(c.glow, b.cx, b.cy, SOLID_Z + 2, 62, 90, BLUE, 0.1); lip(c, b, 0.3, '#a9dcf4');
}

/** 냉각기: 큰 팬과 서리. 숙이면 몸이 가려진다 */
function cooler(c: DressCtx, b: SolidBox) {
  const s = paint(c, 24, 24, i => {
    const m = '#86a3b8'; i.slab(0, 0, 24, 24, m, 0.25).disc(10, 13, 8.6, shade(m, 0.55)).disc(10, 13, 7.6, '#0d1826');
    for (const [x, y] of [[-5, -3], [4, -5], [5, 3], [-3, 5]]) i.line(10, 13, 10 + x, 13 + y, '#3d5a72', 2); i.disc(10, 13, 2, m);
    // 서리
    i.r(20, 6, 3, 1, '#22364a').r(20, 9, 3, 1, '#22364a').r(20, 12, 3, 1, '#22364a').r(0, 22, 24, 2, shade(m, 0.45));
    for (const [x, n] of [[1, 3], [4, 2], [7, 1], [15, 1], [19, 3], [22, 2]]) i.r(x, 1, 1, n, '#e8f8ff');
  }), g = paint(c, 24, 24, i => i.r(20, 16, 3, 2, '#8fe0ff').r(20, 19, 2, 1, '#ffcf8a'));
  body(c, b, { c: '#4a6478', rough: 0.55, metal: 0.4 }, -60); face(c, b, s, { glow: 0.12 }); face(c, b, g, { glow: 1.8 }, SOLID_Z + 0.4);
  const y = b.y0 + b.h;
  halo(c.glow, b.cx, y + 4, -10, 74, 34, ICE, 0.16); lip(c, b, 0.3, '#c4ecfa');
}
