// B1 · 탕비실: 지하인데 전자 창문으로 보랏빛 도시가 새어 들고, 주방 불만 따뜻하다. 큰 것 = 커피잔 네온과 자판기.
// 단서 = '금요일 배포 금지' 포스터, 송별 자리의 남은 풍선, 10년째 잠긴 녹슨 철문. 비상함(4열) · 케이크(12열) · 철문 표지(27열)는 읽는 소품이 따로 선다.
import { MOODS } from './moods.ts';
import { BACK_Z, type Dress, type DressCtx } from './types.ts';
import { art, body, bloom, face, type Ink, lamp, mix, paper, pool, put, shade, shaft, tone, unit } from './act1-paint.ts';
import { carton, clockFace, ductRun, entry, exitLamp, extinguisherArt, eWindow, foreground, hangCables, joists, pipeRun, stain } from './act1-props.ts';

const WALL = '#3a5560', TILE_C = '#6d929a', WOOD = '#8a6248';
const WINS = [{ x: 80, y: 208, w: 112, h: 64 }, { x: 432, y: 208, w: 112, h: 64 }, { x: 912, y: 208, w: 112, h: 64 }];

/** 자판기 40 × 60점 */
const vending = (i: Ink, hue: string, dead: boolean) => {
  const D = dead ? '#1d2433' : '#26344a';
  i.b(0, 0, 40, 60, dead ? '#39415c' : '#3f5f86', 0.25, 0.5).r(2, 2, 36, 5, dead ? '#20263a' : hue).r(3, 9, 25, 37, D).f(3, 9, 25, 37, '#10131f');
  for (let y = 0; y < 5; y++) {
    i.r(4, 15 + y * 7, 23, 1, dead ? '#2a3145' : '#8fb4cc');
    for (let x = 0; x < 6; x++) { if (dead && (x * 3 + y * 5) % 7 < 5) continue;
      const k = ['#c9516f', '#5a7fd6', '#d9a35c', '#4f9a96', '#8f6fd1', '#d8dfe8'][(x + y * 2) % 6], cc = dead ? mix(k, '#1d2433', 0.65) : k;
      i.r(5 + x * 4 - (x > 2 ? 0 : 0), 11 + y * 7, 2, 4, cc).p(5 + x * 4, 11 + y * 7, tone(cc, 0.6)); }
  }
  i.b(30, 10, 8, 12, '#1b2030').r(31, 12, 6, 3, dead ? '#2b3040' : '#7fd8d0').b(31, 25, 6, 8, '#6b7488').r(32, 27, 4, 1, '#0d0f18').r(33, 30, 2, 2, '#0d0f18');
  i.r(4, 49, 24, 7, '#0b0d16').r(5, 50, 22, 1, '#2c3448').r(0, 58, 40, 2, '#0e1019');
  if (dead) i.r(5, 21, 22, 13, '#d9d3bf').r(5, 33, 22, 1, '#a39c86').ko(8, 24, 's 고장', '#8f1d33').r(4, 20, 4, 2, '#b7b096').r(24, 20, 4, 2, '#b7b096');
};
const vendLit = (hue: string) => (i: Ink) => {
  i.r(2, 2, 36, 5, hue).t(12, 2, 'COLA', '#ffffff').r(4, 10, 23, 1, '#dff6ff').r(31, 12, 6, 3, '#7fd8d0');
  for (let y = 0; y < 5; y++) { i.r(4, 15 + y * 7, 23, 1, '#9fdcff'); for (let x = 0; x < 6; x++) i.r(5 + x * 4, 11 + y * 7, 2, 4,
    ['#e0708c', '#7f9ef0', '#e8b878', '#74c4bf', '#ab8ce8', '#f2f6ff'][(x + y * 2) % 6]); }
};
/** 커피잔 네온 46 × 46점 */
const neonCup = (i: Ink, on: boolean) => {
  const a = on ? '#ffb98a' : '#4a3438', b = on ? '#c9a2ff' : '#3a3050';
  i.path([[8, 20], [11, 38], [14, 41], [28, 41], [31, 38], [34, 20], [8, 20]], a, 2).path([[34, 24], [40, 24], [42, 27], [41, 32], [37, 35], [32, 35]], a, 2);
  for (const x of [14, 21, 28]) i.path([[x, 16], [x - 2, 13], [x + 1, 9], [x - 1, 5], [x, 2]], b, 2);
};
/** 주방 아래장 46 × 22점 */
const lower = (kind: number) => (i: Ink) => {
  const C = '#3f5a62'; i.r(0, 0, 46, 22, tone(C, -0.35)).r(0, 0, 46, 2, '#a89c8c').r(0, 2, 46, 1, '#1c2630');
  if (kind === 0) for (const x of [1, 24]) i.b(x, 4, 21, 15, C).f(x + 3, 7, 15, 9, tone(C, -0.25)).r(x === 1 ? 18 : 26, 9, 1, 4, '#d8c7a0');
  else if (kind === 1) for (let y = 0; y < 3; y++) i.b(1, 4 + y * 5, 44, 5, C).r(19, 6 + y * 5, 8, 1, '#d8c7a0');
  else { i.b(1, 4, 44, 15, '#4b5263').r(4, 5, 38, 1, '#8b94a8').b(8, 8, 30, 9, '#15161f').r(10, 10, 26, 5, '#5a2c1c').d(10, 10, 26, 5, '#d9773f', 0.2, 0.7);
    for (const x of [6, 10, 34, 38]) i.r(x, 6, 2, 1, '#d8dfe8'); }
  i.r(0, 20, 46, 2, '#0e131a');
};
/** 위장 (뒷벽) 47 × 22점 */
const upper = (i: Ink) => { const C = '#3a4f58'; i.r(0, 0, 47, 22, tone(C, -0.4));
  for (const x of [1, 24]) i.b(x, 1, 22, 20, C, 0.12).f(x + 3, 4, 16, 14, tone(C, -0.22)).r(x === 1 ? 19 : 26, 13, 1, 4, '#b3a07a'); };

export const b1: Dress = {
  mood: { ...MOODS.office, fog: '#0a1016', ambient: [0.05, 0.06, 0.088], key: '#ffe6c4', keyPower: 1.35, rim: '#8f9bff', rimPower: 0.8, exposure: 1.16,
    lift: [0.008, 0.008, 0.026], gain: [1.04, 1, 0.97], sat: 1.14, reflect: 0.5, dust: '#ffe2b8' },
  floor: { kind: 'tile', color: '#4c5a68', rough: 0.45 }, wall: { kind: 'plaster', color: WALL, trim: '#4f6a74' }, ceiling: { color: '#46545f' },
  platform: 'mezz', column: 'cabinet', lamp: 'panel', desk: 'counter', lampColor: '#000000', lampPower: 0, sky: 'night', windows: WINS,

  solid(c, b) {
    if (b.kind === 'platform') { // 주방 위장 + 환풍 후드
      const a = art(c, 72, 24, i => {
        i.r(0, 0, 72, 24, '#2a2230');
        for (const x of [0, 48]) { i.b(x, 1, 24, 20, WOOD, 0.3, 0.45); for (const s of [0, 1]) i.b(x + 1 + s * 11, 3, 11, 16, tone(WOOD, -0.08), 0.2, 0.35)
          .f(x + 3 + s * 11, 5, 7, 12, tone(WOOD, -0.28)).r(x + (s ? 13 : 10), 12, 1, 4, '#f0d9a8'); i.d(x + 1, 12, 22, 9, '#1c1428', 0, 0.45); }
        i.b(24, 1, 24, 20, '#8d9aab', 0.4, 0.45).d(25, 9, 22, 11, '#3a4258', 0, 0.5); for (let y = 4; y < 9; y += 2) i.r(28, y, 16, 1, '#4b5468');
          for (const x of [29, 33, 37]) i.r(x, 13, 2, 2, '#1c2030'); i.r(41, 13, 2, 2, '#fab387');
        i.r(0, 0, 72, 1, '#f3dfc0').r(0, 21, 72, 3, '#1a1622');
      }, i => i.r(3, 22, 66, 1, '#ffdca8').r(41, 13, 2, 2, '#fab387'), 2.6);
      body(c, b, '#5a4038', '#8d6c55', -BACK_Z - 1, '#ffe7c8'); face(c, b, a); return true;
    }
    if (b.tall) { // 냉장고
      const a = art(c, 24, 48, i => {
        const S = '#a3b8c2', L = '#d5e4ea', D = '#74909e'; i.r(0, 0, 24, 48, S).r(0, 0, 24, 1, '#f4fbfd').r(0, 1, 1, 44, L).r(20, 1, 3, 44, tone(S, -0.14))
          .r(23, 1, 1, 44, D);
        i.r(0, 15, 24, 1, '#2e3d48').r(0, 16, 24, 1, '#eaf3f6').r(1, 14, 22, 1, D).r(1, 44, 22, 1, D).r(1, 40, 19, 4, tone(S, -0.08)); // 문 두 짝
        i.r(3, 5, 2, 8, '#3f505c').r(2, 5, 1, 8, '#f4fbfd').r(3, 19, 2, 12, '#3f505c').r(2, 19, 1, 12, '#f4fbfd');
        i.r(8, 3, 9, 7, '#ece6d6').r(9, 4, 7, 3, '#7fa3d0').r(9, 6, 7, 2, '#6fa38c').r(9, 9, 7, 0, '#fff').p(12, 2, '#85344c').r(18, 5, 4, 4, '#cfa3c4')
          .r(18, 5, 4, 1, '#e6c4dc').r(19, 7, 2, 1, '#6d4a78');
        i.r(8, 19, 13, 16, '#f0eadb').r(8, 19, 13, 4, '#85344c').r(8, 34, 13, 1, '#a89f8c');
          for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) i.r(9 + x * 3, 24 + y * 3, 2, 2, x + y === 4 ? '#c98a6c' : (x * 5 + y * 3) % 4 ? '#c4bdab' : '#7fa3d0');
          i.r(14, 18, 2, 2, '#33497a').r(6, 37, 9, 4, '#a9c4de').r(7, 38, 6, 1, '#4a68a8').r(17, 37, 3, 3, '#c99a7c');
        i.r(0, 45, 24, 3, '#222c36'); for (let x = 3; x < 22; x += 3) i.r(x, 46, 2, 1, '#4d5f6b');
      });
      body(c, b, '#5c707c', '#c4d6de', 58, '#f1f8fb'); face(c, b, a); shade(c, b.cx, 40, 0, 12);
      return true;
    }
    // 분리수거함
    const a = art(c, 24, 24, i => {
      i.b(0, 0, 24, 24, '#6f7f92', 0.4, 0.45).r(0, 0, 24, 1, '#e6eefa');
      ['#5a7fd6', '#4f9a96', '#8f6fd1'].forEach((k, n) => { const x = 1 + n * 7 + (n > 1 ? 1 : 0);
        i.b(x, 2, 7, 21, mix(k, '#7a879c', 0.45)).r(x + 1, 4, 5, 3, '#11131f').r(x + 1, 7, 5, 1, tone(k, 0.4)).r(x + 1, 11, 5, 5, '#e4e8f0'); });
      i.r(4, 12, 1, 3, '#5a7fd6').r(3, 13, 3, 1, '#5a7fd6').r(10, 12, 3, 3, '#4f9a96').r(18, 12, 3, 1, '#8f6fd1').r(19, 13, 1, 2, '#8f6fd1').r(8, 2, 3, 2, '#dcd8c8')
        .r(16, 3, 2, 2, '#c9516f');
    });
    body(c, b, '#465368', '#8494a8', 44, '#e6eefa'); face(c, b, a); shade(c, b.cx, 40, 0, 12); return true;
  },

  build(c: DressCtx) {
    const F = c.floorY, W = c.W;
    // ---------- 벽: 위는 칠이 벗겨진 회벽, 아래는 네모 타일 ----------
    const tileArt = (v: number) => art(c, 48, 32, i => { for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { const k = [0, -0.1, 0.05,
      -0.18][(x * 7 + y * 3 + v * 5) % 4], t = tone(TILE_C, k); i.r(x * 8, y * 8, 8, 8, t).r(x * 8, y * 8, 8, 1, '#2c414b').r(x * 8, y * 8, 1, 8, '#2c414b')
      .r(x * 8 + 1, y * 8 + 1, 6, 1, tone(t, 0.2)).r(x * 8 + 1, y * 8 + 7, 7, 1, tone(t, -0.15));
      } if (v === 1) i.path([[13, 1], [15, 5], [14, 9], [18, 14]], '#2c414b').r(33, 9, 7, 7, '#4a4a48').r(33, 9, 7, 1, '#2c414b'); });
    paper(c, [tileArt(0), tileArt(1), tileArt(2)], 32, W - 32, F + 8, F + 110, { pick: (i, j) => (i * 5 + j) % 7 === 3 ? 1 : (i + j) % 2 * 2 });
    const top = (v: number) => art(c, 64, 44, i => { i.r(0, 0, 64, 44, WALL);
      for (let k = 0; k < 9; k++) { const x = (k * 23 + v * 17) % 58, y = (k * 13 + v * 7) % 40;
      i.r(x, y, 4 + (k % 3) * 2, 1, tone(WALL, 0.08)).r(x + 1, y + 1, 3, 1, tone(WALL, -0.12));
      } if (v) i.r(20, 12, 13, 8, tone(WALL, -0.22)).r(22, 10, 8, 3, tone(WALL, -0.22)).r(21, 20, 10, 1, tone(WALL, 0.2)).r(44, 0, 2, 26, tone(WALL, -0.12))
      .r(48, 0, 1, 14, tone(WALL, -0.12)); });
    paper(c, [top(0), top(1)], 32, W - 32, F + 113, F + 320, { holes: WINS.map(w => ({ ...w, y: F + w.y })), pick: (i, j) => (i * 3 + j * 5) % 4 === 1 ? 1 : 0 });
    c.kit.box(W - 64, 5, 4, W / 2, F + 111, BACK_Z + 2, { c: '#37505a', rough: 0.6 });
    // 창살
    const bars = art(c, 70, 40, i => { for (let x = 4; x < 70; x += 9) i.r(x, 0, 2, 40, '#0b0d16').r(x, 0, 1, 40, '#2a2c4a');
      i.r(0, 12, 70, 2, '#0b0d16').r(0, 28, 70, 2, '#0b0d16'); });
    for (const w of WINS) {
      put(c, bars, w.x + w.w / 2, F + w.y, BACK_Z + 1); eWindow(c, w);
      shaft(c, w.x + w.w / 2, F + w.y + 64, 110, w.x + w.w / 2 + 120, F, 190, BACK_Z + 6, '#8a78ff', 0.17, 0, 95);
      pool(c, w.x + w.w / 2 + 120, 260, '#7a68f0', 0.13);
      c.light({ x: w.x + w.w / 2, y: F + w.y + 30, z: BACK_Z + 12, color: '#7f6cf5', power: 2.4, radius: 340, group: 'on', dir: [0.45, -0.75, 0.55], cone: 0.35,
        size: 80 });
    }
    // ---------- 천장: 덕트와 배관 ----------
    ductRun(c, 40, W - 40, c.ceilY - 26, -88, 14, '#5b6a78');
    pipeRun(c, [[40, c.ceilY - 14], [312, c.ceilY - 14], [312, F + 210], [312, F + 100]], -108, 3, '#7a5a4c');
    pipeRun(c, [[420, c.ceilY - 48], [W - 40, c.ceilY - 48]], -104, 2.4, '#4f7a80');
    hangCables(c, 60, W - 60, c.ceilY + 4, 40, 5);

    // ---------- 왼쪽: 포스터 · 야근 식탁 ----------
    entry(c, '#4d6470');
    const poster = art(c, 60, 78, i => {
      i.r(0, 0, 60, 78, '#c9bea6').f(0, 0, 60, 78, '#a3987e').r(2, 2, 56, 16, '#85344c').r(2, 17, 56, 1, '#5c2338').ko(-1, 5, 'l 금요일', '#fff3df')
        .ko(-1, 61, 'l 배포 금지', '#85344c').r(5, 74, 50, 1, '#85344c');
      // 배포 단추에 금지 표시
      i.o(30, 39, 18, '#85344c', 15).r(20, 41, 20, 7, '#33364a').r(20, 41, 20, 1, '#6b7290').r(24, 34, 12, 7, '#c9516f').r(24, 34, 12, 2, '#f3a7b8')
        .r(24, 40, 12, 1, '#8f1d33').l(18, 27, 41, 50, '#85344c', 3);
      i.cut(54, 0, 6, 2).cut(56, 2, 4, 2).cut(58, 4, 2, 2).r(52, 2, 4, 2, '#b5aa90').r(54, 4, 4, 2, '#b5aa90').r(30, 19, 1, 58, '#c9bea4').r(2, 58, 56, 1, '#c9bea4')
        .r(-1, 0, 5, 4, '#8fa3ad').r(0, 73, 5, 5, '#8fa3ad');
    });
    put(c, poster, 252, F + 102, BACK_Z + 4.6, { up: 0.5, self: 0.04 });
    c.kit.box(34, 3, 5, 252, F + 232, BACK_Z + 6, { c: '#2a2c3a', rough: 0.5 }).box(28, 2, 4, 252, F + 230, BACK_Z + 6, { c: '#ffdca8', glow: 3 });
    c.light({ x: 252, y: F + 228, z: BACK_Z + 26, color: '#ffd9a0', power: 1.7, radius: 170, group: 'on', dir: [0, -1, -0.35], cone: 0.35 });
      bloom(c, 252, F + 216, BACK_Z + 9, 110, 60, '#ffcf90', 0.2);
    // 비상함 자리(4열)를 비추는 갓등
    c.kit.box(30, 4, 14, 144, F + 116, BACK_Z + 9, { c: '#2a2c3a', rough: 0.5 }).box(24, 2, 9, 144, F + 113, BACK_Z + 9, { c: '#ffdca8', glow: 3 });
    c.light({ x: 144, y: F + 112, z: BACK_Z + 26, color: '#ffd09a', power: 2.4, radius: 170, group: 'on', dir: [0, -1, -0.1], cone: 0.3 });
      bloom(c, 144, F + 98, BACK_Z + 12, 110, 70, '#ffc080', 0.24); shaft(c, 144, F + 112, 24, 144, F, 120, BACK_Z + 14, '#ffc988', 0.15);
    // 송별 자리: 풍선과 색종이 줄, 접시 하나만 남은 식탁 (12열)
    const table = art(c, 58, 24, i => i.b(0, 0, 58, 3, '#9a8880', 0.4).r(26, 3, 5, 18, '#3a3f52').r(26, 3, 1, 18, '#5c6480').r(16, 21, 25, 3, '#2c3042')
      .r(3, 3, 52, 2, '#5b4f58'));
    const seat = art(c, 14, 28, i => i.b(2, 0, 10, 12, '#5b6f8c', 0.15).r(6, 12, 2, 3, '#2c3042').b(0, 15, 14, 3, '#4d6080').r(1, 18, 1, 10, '#3a3f52')
      .r(12, 18, 1, 10, '#3a3f52').r(4, 18, 1, 8, '#2a2e40'));
    const cups0 = art(c, 14, 6, i => i.b(0, 1, 5, 5, '#d8c7a0').r(0, 1, 5, 1, '#5c3a28').b(8, 2, 6, 4, '#8f98a8')),
      flags = art(c, 92, 20, i => { i.sag(0, 1, 91, 1, 8, '#2a2c3a'); for (let k = 0; k < 11; k++) { const x = 4 + k * 8, t = k / 11 + 0.05, y = 2 + 32 * t * (1 - t),
      q = ['#c99a7c', '#7fa3d0', '#9a86c9', '#7fb0a8'][k % 4]; i.r(x, y, 5, 3, q).r(x + 1, y + 3, 3, 2, q).r(x + 2, y + 5, 1, 1, q).r(x, y, 5, 1, tone(q, 0.3)); } });
    const balloon = (k: string) => art(c, 13, 30, i => i.o(6, 7, 6, k).o(6, 7, 6, tone(k, -0.3), 5).r(3, 3, 2, 3, tone(k, 0.6)).r(5, 14, 3, 1, tone(k, -0.2))
      .l(6, 15, 5, 22, '#4a4e60').l(5, 22, 7, 29, '#4a4e60'));
    put(c, seat, 356, F, -86); put(c, table, 400, F, -74); put(c, seat, 446, F, -86, { flip: true }); put(c, cups0, 374, F + 24 * unit(-74), -78);
      shade(c, 400, 120, -96, -60);
    put(c, flags, 398, F + 126, BACK_Z + 6, { up: 0.6 }); put(c, balloon('#c98a6c'), 336, F + 74, -100, { up: 0.6 });
      put(c, balloon('#8f7cc4'), 350, F + 64, -98, { up: 0.6 });
    const bye = art(c, 66, 13, i => i.r(0, 0, 66, 13, '#e0d8c4').r(0, 12, 66, 1, '#a89f8c').ko(-1, 3, 's 수고하셨습니다', '#6d4a78'));
      put(c, bye, 398, F + 98, BACK_Z + 5, { up: 0.6 });
    c.light({ x: 400, y: F + 150, z: -70, color: '#ffcf98', power: 2, radius: 210, group: 'on', dir: [0, -1, -0.15], cone: 0.35, size: 40 });
      c.kit.box(1.5, c.ceilY - F - 158, 1.5, 400, (c.ceilY + F + 158) / 2, -70, { c: '#1c1f2c' }).box(26, 6, 20, 400, F + 155, -70, { c: '#6b5a52', rough: 0.5 })
      .box(19, 2.4, 13, 400, F + 151, -70, { c: '#ffdca8', glow: 3.4 });
    bloom(c, 400, F + 146, -64, 110, 60, '#ffc988', 0.24); shaft(c, 400, F + 150, 24, 400, F, 170, -66, '#ffc988', 0.15); pool(c, 400, 160, '#ffc07a', 0.2, 0, F, -50, 100);

    // ---------- 자판기 두 대 (하나는 고장) ----------
    const vOn = art(c, 40, 60, i => vending(i, '#b07a5c', false), vendLit('#f0a878'), 1.9), vOff = art(c, 40, 60, i => vending(i, '#5a7fd6', true));
    for (const [x, a] of [[214, vOff], [282, vOn]] as const) { c.kit.box(60, 90, 26, x, F + 45, -101, { c: '#2b3550', rough: 0.6 });
      put(c, a, x, F, -87, { up: 0.5, blink: 0 }); shade(c, x, 66, -88, -72); }
    c.light({ x: 282, y: F + 52, z: -66, color: '#a8dcff', power: 2.6, radius: 210, group: 'on', dir: [0, -0.25, 1], cone: 0, size: 50 });
    bloom(c, 282, F + 52, -80, 170, 160, '#9fd6ff', 0.2); pool(c, 286, 170, '#a8dcff', 0.32, 0, F, -34, 110);

    // ---------- B1 큰 글씨 ----------
    const b1a = art(c, 64, 46, i => { i.ko(2, 1, 'l B1', '#c9a37a', 4); for (let n = 0; n < 40; n++) i.cut((n * 17) % 63, (n * 11) % 45, 2 + (n % 3), 1); });
    put(c, b1a, 376, F + 196, BACK_Z + 1.2, { tint: '#77706a' });
    // 대걸레와 양동이
    put(c, art(c, 22, 44, i => i.l(17, 0, 9, 33, '#8a6a48').l(18, 0, 10, 33, '#5c4633').r(6, 33, 8, 2, '#33364a').r(4, 35, 12, 6, '#8f98a8')
      .d(4, 35, 12, 6, '#4b5266', 0.2, 0.7).b(0, 34, 13, 10, '#4a6fa0', 0.3).r(1, 34, 11, 2, '#1c2436')), 512, F, -96);
    // ---------- 주방 ----------
    const X0 = 574, zF = -76, u = unit(zF), mod = [art(c, 46, 22, lower(0)), art(c, 46, 22, lower(1)), art(c, 46, 22, lower(2))];
    [1, 0, 2, 1].forEach((k, n) => put(c, mod[k], X0 + n * 46 * u, F, zF, { left: true, up: 0.7 }));
    const X1 = X0 + 4 * 46 * u, cTop = F + 22 * u; c.kit.slab(X1 - X0, 2, -BACK_Z + zF + 1, (X0 + X1) / 2, cTop - 0.4, (BACK_Z + zF) / 2, { c: '#a89c8c', rough: 0.35 },
      16);
    c.kit.box(2, cTop - F, 40, X0 - 1, (cTop + F) / 2, -97, { c: '#2c3c44', rough: 0.8 }).box(2, cTop - F, 40, X1 + 1, (cTop + F) / 2, -97, { c: '#2c3c44', rough: 0.8 });
      shade(c, (X0 + X1) / 2, X1 - X0, zF, zF + 14);
    // 작은 벽돌 타일 (주방 불이 비친다)
    const brick = art(c, 48, 30, i => { for (let y = 0; y < 6; y++) for (let x = -1; x < 6; x++) { const xx = x * 9 + (y % 2) * 4,
      t = tone('#a9a093', [0, -0.08, 0.06, -0.14][(x + y * 3 + 8) % 4]); i.r(xx, y * 5, 9, 5, t).r(xx, y * 5, 9, 1, '#5e5a5c').r(xx, y * 5, 1, 5, '#5e5a5c')
      .r(xx + 1, y * 5 + 1, 7, 1, tone(t, 0.25)); } });
    paper(c, [brick], X0, X1, cTop, F + 130, { z: BACK_Z + 4.4, up: 0.6 });
    // 뒷벽 위장 + 아랫불
    const up1 = art(c, 47, 22, upper), zU = -96, uU = unit(zU);
    for (const x of [X0 + 2]) { c.kit.box(47 * uU, 22 * uU, 20, x + 47 * uU / 2, F + 128 + 11 * uU, zU - 11, { c: '#26343c', rough: 0.8 });
      put(c, up1, x, F + 128, zU, { left: true, up: 0.2 }); }
    for (const [x, w] of [[X0 + 52, 90], [736, 90], [824, 46]]) {
      c.kit.box(w, 2, 3, x, F + 126.5, -100, { c: '#ffd9a0', glow: 3.4 });
      c.light({ x, y: F + 122, z: -92, color: '#ffc98a', power: 2.3, radius: 210, group: 'on', dir: [0, -1, 0.15], cone: 0.1, size: w });
        bloom(c, x, F + 112, -98, w + 50, 74, '#ffbf78', 0.26);
    }
    // 후드 아래: 화구에 올려 둔 주전자, 김
    c.light({ x: 752, y: F + 122, z: -24, color: '#ffc988', power: 3, radius: 250, group: 'on', dir: [0, -1, 0.1], cone: 0.35, size: 80 });
    shaft(c, 752, F + 127, 76, 752, F, 170, -26, '#ffc988', 0.24); pool(c, 752, 210, '#ffc07a', 0.3);
    // 조리대 위의 물건 (왼쪽부터 개수대 · 식기 건조대 · 커피 기계 · 주전자 · 전자레인지 · 컵)
    const zC = -88;
    const sink = art(c, 24, 17, i => i.r(9, 2, 8, 2, '#aab8c4').r(9, 2, 2, 11, '#8a99a6').r(16, 4, 2, 3, '#aab8c4').r(16, 8, 1, 2, '#bfe6f5').r(6, 13, 9, 1, '#d8e4ea')
      .b(0, 14, 24, 3, '#7c8b98'));
    const rack = art(c, 26, 13, i => { i.r(0, 11, 26, 2, '#8a99a6'); for (const [x, k] of [[2, '#e4dccb'], [7, '#9fb4d8'], [12, '#d99a78'],
      [18, '#e4dccb']] as const) i.b(x, 4, 5, 7, k).r(x + 5, 6, 1, 3, k); i.r(0, 5, 1, 7, '#aab8c4').r(25, 5, 1, 7, '#aab8c4'); });
    const coffee = art(c, 22, 25, i => { i.b(0, 0, 22, 8, '#3b4054').r(2, 2, 7, 4, '#0d1018').b(12, 2, 3, 3, '#d8dfe8').b(17, 2, 3, 3, '#d8dfe8').b(0, 8, 5, 14, '#33374a')
      .b(17, 8, 5, 14, '#33374a').r(5, 8, 12, 14, '#12141d').b(0, 21, 22, 4, '#3b4054').r(9, 8, 4, 3, '#8a99a6').b(7, 14, 7, 7, '#e4dccb').r(14, 16, 2, 3, '#e4dccb')
      .r(8, 14, 5, 1, '#5c3a28'); }, i => i.t(3, 2, '88', '#fab387').r(10, 11, 1, 3, '#c98a5a').r(13, 11, 1, 3, '#c98a5a'), 1.5);
    const micro = art(c, 30, 17, i => i.b(0, 0, 30, 17, '#c3cad4', 0.3).b(2, 2, 18, 13, '#1c2030').d(3, 3, 16, 11, '#5a4a38', 0.25).r(19, 3, 1, 11, '#f0f4f8')
      .r(22, 9, 6, 1, '#7a8496').r(22, 11, 6, 1, '#7a8496').r(22, 13, 6, 1, '#7a8496').r(21, 2, 8, 5, '#11131f'), i => i.r(22, 3, 1, 3, '#7fe0d4').r(24, 3, 1, 3, '#7fe0d4')
      .r(26, 3, 1, 3, '#7fe0d4').r(28, 3, 1, 3, '#7fe0d4').p(25, 4, '#7fe0d4'), 2);
    const kettle = art(c, 18, 15, i => i.b(3, 4, 11, 9, '#c9516f', 0.35).r(5, 2, 7, 2, '#c9516f').r(7, 0, 3, 2, '#33364a').r(0, 5, 3, 2, '#85344c')
      .r(14, 4, 3, 1, '#33364a').r(16, 5, 1, 5, '#33364a').r(5, 5, 2, 5, '#f3a7b8').r(1, 13, 16, 2, '#23263a'), i => i.r(3, 13, 11, 1, '#ff9e64'), 1.4);
    const cups = art(c, 20, 14, i => { for (let y = 0; y < 4; y++) i.b(1, 1 + y * 3, 6, 4, '#e4dccb');
      i.r(1, 6, 6, 1, '#a0684a').b(10, 6, 8, 8, '#7a5a4c').r(11, 7, 6, 1, '#d8c7a0').r(12, 9, 4, 3, '#d8c7a0'); });
    put(c, sink, 598, cTop, zC); put(c, rack, 640, cTop, zC); put(c, coffee, 688, cTop, zC, { up: 0.6 }); put(c, kettle, 752, cTop, -84, { up: 0.6 });
      put(c, micro, 802, cTop, zC, { up: 0.6 }); put(c, cups, 836, cTop, -84, { up: 0.6 });
    for (let k = 0; k < 3; k++) bloom(c, 748 + k * 3, cTop + 32 + k * 16, -82, 26 + k * 8, 30, '#ffe2c0', 0.12 - k * 0.025);
    // 커피잔 네온
    const cup = art(c, 46, 46, i => neonCup(i, false), i => neonCup(i, true), 2.6);
    c.kit.box(3, 26, 2, 738, F + 262, BACK_Z + 4, { c: '#12131c' }).box(3, 26, 2, 770, F + 262, BACK_Z + 4, { c: '#12131c' });
    put(c, cup, 752, F + 174, BACK_Z + 7); bloom(c, 752, F + 206, BACK_Z + 9, 210, 170, '#ff9f6b', 0.3);
      c.light({ x: 752, y: F + 206, z: BACK_Z + 34, color: '#ffa478', power: 2.2, radius: 260, group: 'on', size: 40 });

    // ---------- 10년째 잠긴 녹슨 철문 (27열): 문 밑으로 희미한 빛이 샌다 ----------
    const rust = art(c, 50, 66, i => {
      const K = '#5c4a48'; i.r(0, 0, 50, 66, '#2a2028').b(3, 3, 44, 63, K, 0.25, 0.5).b(6, 7, 38, 24, tone(K, -0.12), 0.2).b(6, 34, 38, 28, tone(K, -0.12), 0.2);
        for (const x of [4, 24, 45]) for (const y of [4, 32, 63]) i.r(x, y, 2, 2, '#b08468').p(x + 1, y + 1, '#3a2620');
      const R = '#74493a', R2 = '#8a5a44'; // 위에서 아래로 흘러내린 녹
      for (const [x, y, n] of [[8, 8, 8], [27, 8, 15], [8, 35, 6], [36, 35, 7],
        [16, 46, 5]] as const) for (let k = 0; k < n; k++) { const h = 3 + (k * 5 + x) % 7 + (k % 3 === 1 ? 4 : 0); i.r(x + k, y, 1, h, R);
        if (k % 3 === 1) i.r(x + k, y, 1, h - 4, R2); }
      for (const x of [12, 20, 38]) i.r(x, 9, 1, 16, '#4a3a3c').r(x + 5, 36, 1, 20, '#4a3a3c');
      i.o(25, 33, 7, '#241a20', 5).o(25, 32, 7, '#a8968c', 6).l(20, 32, 30, 32, '#a8968c').l(25, 27, 25, 37, '#a8968c').r(24, 31, 3, 3, '#d8c7b8');
        i.r(3, 52, 44, 2, '#241a20').r(3, 51, 44, 1, '#8f7a70');
    }, i => i.r(4, 65, 42, 1, '#8fb8c9'), 1.6);
    c.kit.box(88, 112, 8, 886, F + 56, BACK_Z + 4, { c: '#232c36', rough: 0.9 }); put(c, rust, 886, F, BACK_Z + 9, { up: 0.5 });
      pool(c, 886, 100, '#8fc4d8', 0.3, 0, F, -92, 44); c.light({ x: 886, y: F + 3, z: -92, color: '#8fc4d8', power: 0.7, radius: 90, group: 'on' });
    c.light({ x: 886, y: F + 170, z: -64, color: '#ffd9a8', power: 1.8, radius: 230, group: 'on', dir: [0, -1, -0.25], cone: 0.4 });
    // ---------- 오른쪽 끝: 문 앞 ----------
    exitLamp(c, 1010, F + 138); extinguisherArt(c, 948, F + 40); clockFace(c, 566, F + 186);
    const cooler = art(c, 17, 42, i => i.b(3, 0, 11, 15, '#6f9cc4', 0.35, 0.4).r(5, 2, 2, 11, '#b9dcf0').r(5, 15, 7, 2, '#4a6f94').b(1, 17, 15, 25, '#b9c4d0', 0.3, 0.45)
      .r(4, 21, 9, 6, '#2a3444').r(5, 21, 2, 3, '#5a7fd6').r(10, 21, 2, 3, '#c98a6c').r(4, 27, 9, 1, '#dfe8f0')); put(c, cooler, 974, F, -90, { up: 0.5 });
      carton(c, 1026, F, -96, 26, 17); carton(c, 1032, F + 27, -96, 19, 13);
    // ---------- 등: 왼쪽 것은 지직거리고, 가운데는 꺼졌다 ----------
    lamp(c, 208, { kind: 'tube', color: '#ffe2b8', drop: 34, broken: true });
    lamp(c, 560, { kind: 'tube', color: '#ffe2b8', drop: 34, power: 2.6, radius: 440, cone: 0.42, beam: 0.1 });
    lamp(c, 880, { kind: 'tube', color: '#ffe2b8', drop: 34, power: 2.2, radius: 420, cone: 0.46, beam: 0.09 });
    joists(c, 128, '#3d4a55');
    // ---------- 바닥 ----------
    foreground(c, [120, 390, 640, 905]);
    stain(c, 520, 60, 12, '#1c2834'); stain(c, 970, 40, -60, '#22384a');
  },
};
