// 3F · 서버실 입구: 불 꺼진 검문소. 유리벽 너머에 서버 불빛의 바다가 있고, 바닥 틈으로 따뜻한 바람(주황)이 새어 나온다.
// 이야기 단서: 어둠 속에서 벽시계 숫자만 빛난다, 03:12. 불을 켜면 벽에 "점검 중 · 사람 없음".
import { halo } from './shell.ts';
import { MOODS } from './moods.ts';
import { BACK_Z, SOLID_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';
import { catwalk, COLD, duct, exitSign, floorNo, hangSign, HOT, rackArt, rackRow, tray } from './act2-parts.ts';
import { body, dot, face, flank, lip, lite, mix, paint, put, shade, shaft, stick, wallClock } from './act2-pix.ts';

const CY = '#74c7ec', AMB = '#ffb066', GL = [[528, 288], [880, 208]] as const, GY = 32, GH = 208;

export const r5: Dress = {
  mood: { ...MOODS.server, fog: '#040a10', ambient: [0.017, 0.028, 0.044], key: '#cfe8ff', keyPower: 1.35, rim: '#74d0ec', rimPower: 0.9, exposure: 1.22, reflect: 0.45,
    gain: [0.97, 1.02, 1.04] },
  floor: { kind: 'raised', color: '#5c7484', rough: 0.45 }, wall: { kind: 'panel', color: '#4a6070', trim: '#5c7686' }, ceiling: { color: '#22303c' },
  platform: 'grate', column: 'rack', lamp: 'panel', desk: 'console', lampColor: '#c9e6ff', lampPower: 1.45,
  windows: GL.map(([x, w]) => ({ x, y: GY, w, h: GH })),
  solid(c, b) {
    if (b.kind === 'column') gate(c, b); else if (b.kind === 'platform') catwalk(c, b, { tone: '#66808f', tag: '3F' });
    else if (b.kind === 'desk') { if (b.tx < 20) guard(c, b); else crate(c, b); } else return false;
    return true;
  },
  build(c) { hall(c); wall(c); store(c); },
};

/** 유리벽 너머의 서버실: 줄지어 멀어지는 랙과 작은 불빛들 */
function hall(c: DressCtx) {
  const f = c.floorY, v = [0, 1, 2, 3].map(k => rackArt(34, 112, k === 2 ? HOT : COLD, c.rnd, { door: k & 1 }).map(i => stick(c, i)));
  const back = paint(c, 8, 48, i => i.bands(0, 0, 8, 48, ['#060f18', '#081622', '#0a1f2e', '#0e2b3c', '#15394a'], false));
  put(c, back, 800, f - 30, -760, { w: 1900, h: 560, glow: 0.9 });
  for (const [z, x0, n, g, l] of [[-640, 60, 13, 0.16, 0.7], [-440, 170, 11, 0.13, 1.0], [-270, 250, 11, 0.1, 1.5]] as const) {
    const step = 34 * dot(z) + 1;
    for (let i = 0, x = x0; i < n * 3 && x < 1420; i++, x += step) { if (i % 5 === 4) { x -= step * 0.3; continue; } const s = v[(i * 7 + (z & 3)) % 4];
      put(c, s[0], x, f, z, { glow: g, tint: '#a8dcf0' }); put(c, s[1], x, f, z + 0.5, { glow: l, blink: 1 + (i % 4) * 0.7 }); }
    halo(c.glow, 800, f + 40, z + 40, 1300, 260, CY, 0.06);
  }
  c.kit.plane(1300, 640, 800, f - 0.5, -440, { c: '#10222e', glow: 0.3 }, 0, { rx: -Math.PI / 2 });
  // 더운 바람이 나오는 바닥 틈
  for (const [z, d] of [[-176, 34], [-350, 60], [-540, 70]] as const) c.kit.plane(1200, d * 0.5, 800, f, z, { c: AMB, glow: 0.24 }, 0, { rx: -Math.PI / 2 });
  for (const [x, w] of GL) {
    const cx = x + w / 2; halo(c.glow, cx, f + 34, -150, w * 1.4, 110, '#ff9e64', 0.2);
    // 유리에 비친 빛 · 아래 문턱의 주황 살창
    shaft(c.glow, [[x + 20, f + 236, -112], [x + 60, f + 236, -112], [x + 6, f + 40, -112], [x - 20, f + 40, -112]], '#bfe9ff', 0.05);
    c.kit.box(w + 10, 26, 6, cx, f + 14, BACK_Z + 2, { c: '#3d5362', rough: 0.6, metal: 0.3 });
    for (let q = x + 10; q < x + w - 8; q += 26) c.kit.box(18, 5, 1, q + 8, f + 15, BACK_Z + 5.6, { c: '#ff9e64', glow: 0.9 });
    halo(c.glow, cx, f + 14, -100, w * 1.2, 70, '#ff9e64', 0.22);
    shaft(c.glow, [[x + 8, f + 0.8, -110], [x + w - 8, f + 0.8, -110], [x + w + 30, f + 0.8, 10], [x - 30, f + 0.8, 10]], '#ff9e64', 0.3);
    c.light({ x: cx, y: f + 130, z: -100, color: CY, power: 1.5, radius: 420, group: 'on', size: w * 0.8, dir: [0, -0.35, 1], cone: 0 });
    c.light({ x: cx, y: f + 14, z: -104, color: '#ff9e64', power: 1.5, radius: 260, group: 'on', size: w * 0.8, dir: [0, 0.3, 1], cone: 0 });
  }
}

/** 벽: 큰 층 번호 · 벽시계 · 분전함 · 감시 화면 */
function wall(c: DressCtx) {
  const f = c.floorY, z = BACK_Z + 1;
  wallClock(c, 400, f + 196, BACK_Z + 4, '03:12', '#d4f4ff', { glow: 1.25, power: 1.3 });
  // 큰 층 번호 (불을 켜야 또렷하다)
  floorNo(c, '3F', 128, f + 176, '#86a0b0');
  // 스위치를 품은 분전함: 문이 열려 있다
  const cab = paint(c, 40, 62, i => { const m = '#7890a2'; i.slab(0, 0, 40, 62, m, 0.2).r(3, 3, 34, 56, '#141f2a');
    for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) if (!(r === 1 && k > 0 && k < 4)) i.slab(6 + k * 6, 7 + r * 18, 5, 10,
    k === 4 && r === 0 ? '#a65a36' : '#3d5262', 0.2).r(7 + k * 6, 10 + r * 18, 3, 3, '#a9c2d2'); i.r(5, 56, 30, 1, '#5a7282'); }); put(c, cab, 176, f + 2, z); 
  // 감시 화면 네 칸: 하나에는 지금 이 방의 내가 찍혀 있다
  const W = 74, H = 52,
    cc = paint(c, W, H, i => { i.slab(0, 0, W, H, '#2a3946', 0.2); for (const [x, y] of [[3, 3], [38, 3], [3, 27], [38, 27]]) i.r(x, y, 33, 22, '#0a121a'); }),
    g = paint(c, W, H, i => {
    for (const [n, x, y] of [[0, 3, 3], [1, 38, 3], [2, 3, 27], [3, 38, 27]] as const) {
      i.r(x + 1, y + 1, 31, 20, '#1c4250').r(x + 1, y + 13, 31, 8, '#2a5a68').r(x + 2, y + 2, 5, 1, '#8fd0dc');
      if (n === 0) i.r(x + 6, y + 6, 6, 12, '#0e2630').r(x + 14, y + 6, 6, 12, '#0e2630').r(x + 22, y + 6, 6, 12, '#0e2630');
      else if (n === 1) i.r(x + 23, y + 8, 7, 9, '#10303a')
        .art(['..hhh.', '.hhhhh', '.ahsss', '..ssss', '.bbbb.', 'bbbbbg', 'bbbb..', '.bbb..', '.jjj..', '.j.j..', '.w.w..'], x + 11, y + 7,
        { h: '#7a5644', a: '#c8f6ff', s: '#f2c6a2', b: '#7fb0ff', j: '#46619a', w: '#eef4ff', g: '#0a121a' }).box(x + 9, y + 5, 11, 15, '#8fe6f8');
        else if (n === 2) i.r(x + 12, y + 4, 10, 14, '#0e2630').r(x + 16, y + 4, 2, 14, '#8fd0dc');
      else for (let k = 0; k < 24; k++) i.r(x + 2 + (k * 11) % 28, y + 2 + (k * 7) % 18, 3, 1, k % 2 ? '#5fa0ac' : '#0e2630');
    }
    for (let y = 4; y < H; y += 3) for (let x = 0; x < W; x++) if (i.has(x, y) && (x & 1) && !(x > 45 && x < 60 && y < 25)) i.px(x, y, '#16343e');
  });
  put(c, cc, 312, f + 92, BACK_Z + 6, { glow: 0.06 }); put(c, g, 312, f + 92, BACK_Z + 6.4, { glow: 0.95 });
  halo(c.glow, 312, f + 130, BACK_Z + 12, 220, 170, '#8fd8e4', 0.16);
  c.light({ x: 312, y: f + 130, z: -100, color: '#8fd8e4', power: 1.2, radius: 230, group: 'on', size: 80, dir: [0, -0.35, 1], cone: 0 });
  // 불을 켜야 보이는 벽 글씨
  const p1 = paint(c, 150, 60, i => { const m = '#c2a468'; i.box(0, 0, 150, 60, m).box(2, 2, 146, 56, m); i.text('점검 중', 14, 4, m, 'B', 2).text('사람 없음', 76, 34, m, 'B')
    .r(14, 42, 54, 2, m); });  put(c, p1, 1196, f + 200, z, { tint: '#d8c8a0' });
  hangSign(c, 672, f + 252, -60, '서버실', '#8fe6f8', { f: 'B' }); exitSign(c, 1530, f + 236);
  duct(c, 32, c.W - 32, f + 300, -96, 11, '#4a6070', { hang: true });
  tray(c, 32, c.W - 32, f + 282, -72, ['#2f6f94', '#3b5a86', '#2b7f8f', '#54487c'], { drop: [[492, f + 66], [1056, f + 200], [1336, f + 184]] });
}

/** 오른쪽 창고 자리: 랙 셋 · 가스통 · 실려 온 서버 상자 */
function store(c: DressCtx) {
  const f = c.floorY; rackRow(c, 1300, 1448, 180, -66, COLD, { led: 1.3 });
  const tank = paint(c, 17, 64, i => { const m = '#7a90a0'; i.r(6, 0, 5, 4, '#a9c2d2').r(3, 3, 11, 2, '#5a7080').r(3, 7, 11, 3, m).r(1, 9, 15, 53, m)
    .r(1, 9, 3, 53, lite(m, 0.2)).r(11, 9, 5, 53, shade(m, 0.35)).r(1, 22, 15, 9, '#a65a36').r(1, 22, 3, 9, '#c47a50').r(11, 22, 5, 9, '#7a4028')
    .r(2, 62, 13, 2, shade(m, 0.6)); });
  for (let k = 0; k < 4; k++) put(c, tank, 1124 + k * 28, f, -80, { glow: 0.03 }); c.kit.box(116, 5, 3, 1166, f + 62, -72, { c: '#5a7080', rough: 0.5 });
  const pile = paint(c, 54, 58,
    i => { const k = '#8f7658', t = '#c2a67c'; const b = (x: number, y: number, w: number, h: number, q: string) => i.slab(x, y, w, h, q, 0.16)
    .r(x + Math.floor(w / 2) - 2, y, 4, h, mix(q, t, 0.5)); b(2, 34, 28, 18, k); b(31, 36, 21, 16, shade(k, 0.14)); b(6, 18, 24, 16, shade(k, 0.08));
  b(12, 4, 18, 14, k); i.r(0, 52, 54, 3, '#5a4a3c').r(3, 55, 6, 3, '#4a3c30').r(24, 55, 6, 3, '#4a3c30').r(45, 55, 6, 3, '#4a3c30'); });
    put(c, pile, 1512, f, -76, { glow: 0.02 });
  halo(c.glow, 1374, f + 180, -60, 220, 60, CY, 0.1);
}

/** 검문 기둥: 출입증 판독기와 천천히 도는 호박색 등 */
function gate(c: DressCtx, b: SolidBox) {
  const H = Math.round(b.h / dot(SOLID_Z)), m = '#8098a8',
    s = paint(c, 24, H, i => { i.slab(0, 0, 24, H, m, 0.25).r(2, 3, 20, 2, shade(m, 0.45)).hazard(2, H - 9, 20, 6, '#8d8468', '#1a2632', 4)
    .r(0, H - 3, 24, 3, shade(m, 0.55)).dent(6, 9, 12, 16, '#0d1822', 0.25).slab(8, 28, 8, 5, shade(m, 0.4), 0.2);
  for (const [x, y] of [[2, 7], [21, 7], [2, H - 12], [21, H - 12]]) i.px(x, y, shade(m, 0.6)); });
  const g = paint(c, 24, H, i => { i.r(8, 11, 8, 1, '#8fe6f8').r(8, 14, 8, 6, '#2a6474').disc(12, 16, 1.6, '#c8f6ff').r(10, 18, 4, 2, '#c8f6ff').r(8, 22, 5, 1, '#8fe6f8')
    .r(10, 30, 4, 1, AMB); });
  body(c, b, { c: '#3d5260', rough: 0.55, metal: 0.4 }); face(c, b, s, { glow: 0.12 }); face(c, b, g, { glow: 1.5 }, SOLID_Z + 0.4);
  const p = paint(c, 30, H, i => { const q = shade(m, 0.32); i.r(0, 0, 30, H, q).r(0, 0, 30, 1, lite(q, 0.3)).r(0, 0, 1, H, lite(q, 0.2)).r(29, 0, 1, H, lite(q, 0.2))
    .box(6, 8, 18, 22, shade(q, 0.4)).hazard(1, H - 9, 28, 6, '#7a735c', '#1a2632', 5); });
    for (const d of [-1, 1] as const) flank(c, p, b.cx + d * (b.w / 2 + 0.15), b.y0, -84, SOLID_Z - 0.3, b.h, d, { glow: 0.05 });
  const y = b.y0 + b.h; c.kit.cyl(6, 7, 3, b.cx, y + 1.5, -30, { c: '#26343f', rough: 0.6 }, { seg: 8 })
    .cyl(4.4, 5, 9, b.cx, y + 7, -30, { c: AMB, glow: 1.9, blink: 3.2 }, { seg: 8 }); halo(c.glow, b.cx, y + 8, -24, 150, 110, AMB, 0.24);
  c.light({ x: b.cx, y: y + 16, z: -20, color: AMB, power: 1.5, radius: 230, group: 'on' }); lip(c, b, 0.3);
}

/** 경비 책상: 비어 있다. 켜 둔 화면과 아직 따뜻한 등 */
function guard(c: DressCtx, b: SolidBox) {
  const s = paint(c, 24, 24, i => { const m = '#7890a0'; i.slab(0, 0, 24, 4, lite(m, 0.12), 0.25).slab(1, 4, 22, 20, shade(m, 0.3), 0.16)
    .dent(4, 8, 16, 9, shade(m, 0.45), 0.2).r(7, 11, 10, 3, '#a9c2d2').r(0, 22, 24, 2, shade(m, 0.6)); });
  body(c, b, { c: '#3a4d5a', rough: 0.7 }, -62); face(c, b, s, { glow: 0.12 }); const top = b.y0 + b.h,
    mon = paint(c, 24, 18, i => i.slab(0, 0, 24, 15, '#1c2833', 0.2).r(10, 15, 4, 3, '#1c2833')),
    g = paint(c, 24, 18,
    i => { i.r(2, 2, 20, 11, '#123440'); for (const [y, w, q] of [[4, 12, '#8fe6f8'], [6, 8, '#4a94a4'], [8, 14, '#4a94a4'], [10, 5, AMB]] as const) i.r(4, y, w, 1, q);
    });
  put(c, mon, b.cx - 1, top, -36, { glow: 0.08 }); put(c, g, b.cx - 1, top, -35.6, { glow: 1.3 }); halo(c.glow, b.cx, top + 14, -28, 110, 80, '#8fe6f8', 0.17);
  c.light({ x: b.cx, y: top + 14, z: -24, color: '#8fe6f8', power: 0.9, radius: 160, group: 'on', dir: [0, -0.1, 1], cone: 0 });
  lip(c, b, 0.3);
}
/** 서버가 든 나무 상자 (엄폐물) */
function crate(c: DressCtx, b: SolidBox) {
  const s = paint(c, 24, 24, i => { const m = '#a48a68'; i.r(0, 0, 24, 24, shade(m, 0.2));
    for (let y = 0; y < 24; y += 6) i.r(0, y, 24, 5, shade(m, 0.08 + ((y / 6) & 1) * 0.1)).r(0, y + 5, 24, 1, shade(m, 0.55)); i.slab(0, 0, 4, 24, m, 0.2)
    .slab(20, 0, 4, 24, m, 0.2).r(0, 0, 24, 3, lite(m, 0.12)).r(0, 21, 24, 3, shade(m, 0.2)); i.r(8, 8, 8, 7, '#2a3a48').r(9, 9, 6, 1, '#8fa5b5')
    .r(9, 11, 6, 1, '#8fa5b5').r(9, 13, 6, 1, '#8fa5b5'); });
  body(c, b, { c: '#66543f', rough: 0.9 }, -50); face(c, b, s, { glow: 0.12 }); lip(c, b, 0.28);
}
