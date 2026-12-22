// 3F · 서버실: 찬 통로(하늘빛)와 더운 통로(주황)가 번갈아 숨을 쉰다. 걸으면 랙 사이 통로가 안쪽까지 열렸다 닫힌다.
// 이야기 단서: 더운 통로 앞에 놓인 낡은 베이지색 컴퓨터 한 대. 건물의 전선이 거기로 모이고, 종이에는 "끄지 마세요!".
import { halo } from './shell.ts';
import { MOODS } from './moods.ts';
import type { Dress, DressCtx, SolidBox } from './types.ts';
import { aisle, catwalk, chimney, COLD, duct, FLAKE, FLAME, hangSign, HOT, ladder, rackColumn, rackRow, STEELY, tray } from './act2-parts.ts';
import { body, dot, face, Ink, lip, lite, mix, paint, put, shade, type Spr } from './act2-pix.ts';

const AISLES = [[336, 'cold'], [624, 'hot'], [944, 'cold'], [1264, 'hot'], [1424, 'cold']] as const, AW = 96, AH = 192;

export const r6: Dress = {
  mood: { ...MOODS.server, ambient: [0.024, 0.036, 0.052], exposure: 1.2, reflect: 0.28, key: '#cfeaff', rim: '#7fd8f0' },
  floor: { kind: 'raised', color: '#66808f', rough: 0.6 }, wall: { kind: 'server', color: '#3d5264', trim: '#4c6678' }, ceiling: { color: '#1c2833' },
  platform: 'grate', column: 'rack', lamp: 'tube', desk: 'console', lampColor: '#cfe9ff', lampPower: 1.25,
  windows: AISLES.map(([x]) => ({ x: x - AW / 2, y: 0, w: AW, h: AH })),
  solid(c, b) {
    if (b.kind === 'column') rackColumn(c, b, STEELY, 0.14);
    else if (b.kind === 'platform') catwalk(c, b, { tag: b.tx < 20 ? 'A-1' : b.tx < 40 ? 'B-2' : 'C-3' });
    else if (b.kind === 'desk') cart(c, b);
    else return false;
    return true;
  },
  build(c) {
    for (const [x, k] of AISLES) aisle(c, x, AW, AH, k);
    // 통로 사이는 랙이 벽을 이룬다 (더운 통로의 왼쪽 랙은 등을 돌려 붉은 불빛)
    let x = 34; const cold: Spr[][] = [], hot: Spr[][] = [];
    AISLES.forEach(([ax], i) => { rackRow(c, x, ax - AW / 2 - 2, AH - 6, -66, i % 2 ? HOT : COLD, { variants: i % 2 ? hot : cold }); x = ax + AW / 2 + 2; });
    rackRow(c, x, c.W - 34, AH - 6, -66, COLD, { variants: cold });
    const f = c.floorY, top = f + 186;
    tray(c, 32, c.W - 32, f + 226, -78, ['#2f6f94', '#3b5a86', '#2b7f8f', '#8a5a3c', '#54487c'],
      { drop: [[90, top], [250, top], [470, top], [760, top], [1080, top], [1352, top], [1560, top]] });
    duct(c, 32, c.W - 32, f + 276, -98, 15, '#4a6274', { hang: true }); duct(c, 32, c.W - 32, f + 298, -72, 6, '#8a5340', { rib: 90 });
    for (const [ax, k] of AISLES) {
      if (k === 'hot') chimney(c, ax, f + 200, f + 262, 92, -84);
      hangSign(c, ax, f + 202, -60, k === 'cold' ? '냉기' : '열기', k === 'cold' ? '#8fe6f8' : '#ffb066', { icon: k === 'cold' ? FLAKE : FLAME, pole: false });
    }
    ladder(c, 418, -58); oldPc(c, 1168); camp(c, 838); fatCable(c, 144);
  },
};

/** 점검 수레: 접힌 노트북과 공구. 앞면이 칸에 꼭 맞는다 */
function cart(c: DressCtx, b: SolidBox) {
  const s = paint(c, 24, 24, i => {
    const m = '#7890a2'; i.slab(0, 0, 24, 5, lite(m, 0.1), 0.25).r(1, 5, 2, 15, shade(m, 0.2)).r(21, 5, 2, 15, shade(m, 0.2)).r(3, 5, 18, 13, '#141f2b');
    i.slab(4, 6, 16, 5, '#a65a36', 0.2).r(10, 8, 4, 1, '#e8c89a').slab(4, 12, 16, 5, '#8b4a32', 0.2).r(10, 14, 4, 1, '#e8c89a'); i.slab(0, 18, 24, 3, m, 0.2);
    for (const x of [4, 19]) i.disc(x + 0.5, 22, 2, '#1a2430').px(x, 22, '#8fa5b5');
  });
  body(c, b, { c: '#26323e', rough: 0.7 }, -54); face(c, b, s, { glow: 0.12 });
  const top = b.y0 + b.h, sc = paint(c, 20, 13, i => { i.slab(0, 0, 20, 12, '#1c2733').r(1, 1, 18, 10, '#0c1822'); }),
    g = paint(c, 20, 13, i => { for (const [y, w] of [[3, 9], [5, 13], [7, 6]] as const) i.r(3, y, w, 1, '#8fe6f8'); i.r(11, 7, 3, 1, '#ffb066')
    .r(3, 9, 2, 1, '#eaffff'); });
  put(c, sc, b.cx - 2, top, -30, { glow: 0.1 }); put(c, g, b.cx - 2, top, -29.6, { glow: 1.2 });
  c.kit.box(24, 1.6, 16, b.cx - 2, top + 0.8, -22, { c: '#33465a', rough: 0.5 });
  halo(c.glow, b.cx - 2, top + 9, -24, 74, 56, '#8fe6f8', 0.12);
  c.light({ x: b.cx, y: top + 10, z: -20, color: '#8fe6f8', power: 0.6, radius: 120, group: 'on', dir: [0, 0, 1], cone: 0 });
  lip(c, b, 0.25);
}

/** 끄면 안 되는 낡은 컴퓨터: 앰버색 글자가 깜빡이고, 굵은 전선이 천장까지 이어진다 */
function oldPc(c: DressCtx, x: number) {
  const z = -52, B = '#c9bc9a', D = '#8d8270', s = paint(c, 48, 58, i => {
    i.slab(3, 38, 42, 20, '#6b5138', 0.18).r(3, 47, 42, 1, '#4a3828').r(6, 41, 6, 3, '#4a3828').r(36, 41, 6, 3, '#4a3828'); // 나무 상자
    i.slab(4, 28, 40, 10, B, 0.2).r(24, 30, 16, 2, '#4d4a4a').r(24, 33, 10, 1, D).r(37, 33, 3, 3, D).r(7, 31, 10, 1, D).r(7, 33, 10, 1, D); // 본체
    i.slab(8, 2, 32, 24, B, 0.2).r(10, 0, 26, 2, shade(B, 0.12)).r(16, 26, 16, 2, shade(B, 0.4)).dent(11, 5, 26, 17, '#1a1410', 0.3).r(33, 23, 4, 1, D); // 브라운관
  }), g = paint(c, 48, 58, i => { for (const [y, w] of [[8, 12], [11, 18], [14, 8], [17, 14]] as const) i.r(14, y, w, 1, '#ffb454'); i.r(38, 34, 2, 1, '#ffb454'); }),
    cur = paint(c, 3, 2, i => i.r(0, 0, 3, 2, '#ffd9a0'));
  // 뒤의 전선 다발이 본체에서 천장의 받침대까지
  ['#2f6f94', '#8a5a3c', '#54487c', '#2b7f8f', '#3b5a86', '#8a4a34'].forEach((col, i) => { const xx = x + 22 + i * 3.4;
    c.kit.rod([x + 8 + i, c.floorY + 40, z - 3], [xx, c.floorY + 66 + i * 4, z - 5], 1.7, { c: shade(col, 0.12), rough: 0.7 }, 6)
    .box(3.2, 160 - i * 4, 3.2, xx, c.floorY + 146 + i * 2, z - 5, { c: shade(col, 0.25), rough: 0.7 }); });
  for (const y of [96, 150]) c.kit.box(26, 4, 5, x + 30, c.floorY + y, z - 4.4, { c: '#1c2733', rough: 0.6 });
  put(c, s, x, c.floorY, z, { glow: 0.12 }); put(c, g, x, c.floorY, z + 0.4, { glow: 1.6 }); put(c, cur, x - 1, c.floorY + 50, z + 0.5, { glow: 2, blink: 4 });
  const t = '끄지 마세요!', w = Ink.width(t) + 10,
    note = paint(c, w, 19, i => { i.slab(0, 0, w, 19, '#d2cab2', 0.1).text(t, 5, 1, '#6a3038', 'M'); i.r(2, 0, 6, 2, '#8fa5b5').r(w - 8, 0, 6, 2, '#8fa5b5'); });
  put(c, note, x - 8, c.floorY + 94, z + 1, { glow: 0.2 });
  halo(c.glow, x - 1, c.floorY + 62, z + 8, 120, 96, '#ffb454', 0.16);
  c.light({ x: x - 2, y: c.floorY + 64, z: z + 16, color: '#ffb454', power: 1.0, radius: 150, group: 'on', dir: [0, -0.2, 1], cone: 0 });
}

/** 퇴근 못 한 사람의 자리: 접이식 침대 · 담요 · 컵라면 */
function camp(c: DressCtx, x: number) {
  const s = paint(c, 62, 26, i => {
    const b = '#3f5a78'; i.r(3, 13, 56, 2, '#6d8294').line(8, 15, 14, 25, '#4a5d6c', 2).line(14, 15, 8, 25, '#33434f', 2).line(48, 15, 54, 25, '#4a5d6c', 2)
      .line(54, 15, 48, 25, '#33434f', 2);
    i.r(4, 9, 54, 4, '#8a97a4').slab(5, 5, 13, 6, '#b9c4cc', 0.2); // 매트 · 베개
    i.r(18, 6, 39, 8, b).r(20, 5, 30, 1, lite(b, 0.2)).r(26, 4, 12, 2, lite(b, 0.1)).line(24, 7, 30, 13, shade(b, 0.4)).line(38, 6, 42, 13, shade(b, 0.4))
      .r(18, 13, 39, 2, mix(b, '#101020', 0.5)).r(44, 13, 10, 5, shade(b, 0.2));
  }), cup = paint(c, 9, 10, i => { i.r(0, 1, 9, 2, '#e4ded0').r(1, 3, 7, 6, '#c96a4a').r(1, 5, 7, 2, '#efe6d2').r(2, 9, 5, 1, '#8a4030').r(5, 0, 5, 1, '#c9b88a'); });
  put(c, s, x, c.floorY, -54, { glow: 0.04 }); put(c, cup, x - 56, c.floorY, -53, { glow: 0.05 });
}

/** 랙 앞을 지나 바닥으로 들어가는 굵은 케이블 (꼬리표가 달리는 자리) */
function fatCable(c: DressCtx, x: number) {
  const z = -57, H = Math.round(228 / dot(z)), m = '#61788a', s = paint(c, 16, H, i => {
    i.r(4, 0, 8, H, m).r(5, 0, 2, H, lite(m, 0.28)).r(9, 0, 3, H, shade(m, 0.4)); for (let y = 3; y < H; y += 5) i.r(4, y, 8, 1, shade(m, 0.3));
    for (const y of [6, 48, 92]) i.slab(2, y, 12, 6, '#b06a42', 0.22).r(9, y + 1, 3, 4, '#7a4430'); i.slab(0, H - 6, 16, 6, '#7890a2', 0.25);
  });
  put(c, s, x, c.floorY, z, { glow: 0.08 }); c.kit.box(12, 226, 8, x + 1, c.floorY + 113, z - 5, { c: shade(m, 0.6), rough: 0.8 });
}
