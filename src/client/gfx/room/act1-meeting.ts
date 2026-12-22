// 2F · 회의실: 어두운 복도에 유리 회의실 두 개만 환하다. 큰 것 = 불 켜진 유리방과 그 사이의 '사내 1호 서버' 진열장, 단서 = '현재'와 '목표'가 똑같은 구조도.
// 쪽지(7열) · 벽 포스터(14열) · 주말 온콜표(34열)는 읽는 소품이 따로 선다: 그 자리의 뒷벽을 비워 둔다.
import { MOODS } from './moods.ts';
import { BACK_Z, type Dress, type DressCtx } from './types.ts';
import { art, bloom, body, face, type Ink, lamp, paper, pool, put, ray, shade, shaft, tone } from './act1-paint.ts';
import { carton, chairArt, cityNear, clockFace, entry, eWindow, exitLamp, fireBox, foreground, glassEdge, joists, neon, plantArt, whiteboard } from './act1-props.ts';

const WALL = '#3a3356', SLAT = '#5a4454';
const WINS = [{ x: 208, y: 128, w: 160, h: 144 }, { x: 752, y: 176, w: 160, h: 96 }, { x: 1344, y: 128, w: 176, h: 144 }];

/** 구조도: 서로 얽힌 네모와 선 (현재 = 목표) */
const tangle = (i: Ink, x: number, y: number, k: string) => {
  const B: [number, number][] = [[0, 0], [10, 1], [21, 0], [2, 7], [13, 7], [22, 6], [7, 13], [17, 13]];
  for (const [a, b] of [[0, 4], [1, 3], [2, 6], [3, 7], [4, 2], [5, 6], [1, 7], [0, 6], [5, 3]]) i.l(x + B[a][0] + 2, y + B[a][1] + 1, x + B[b][0] + 2, y + B[b][1] + 1,
    '#9298b4');
  for (const [a, b] of B) i.r(x + a, y + b, 5, 3, k).r(x + a + 1, y + b + 1, 3, 1, '#eef0fa');
};

export const meeting: Dress = {
  mood: { ...MOODS.office, fog: '#0c0a16', ambient: [0.042, 0.036, 0.068], key: '#ffe9d2', keyPower: 1.3, rim: '#a08cff', rimPower: 0.85, exposure: 1.16,
    lift: [0.012, 0.006, 0.026], gain: [1.04, 0.99, 0.97], sat: 1.1, reflect: 0.34, dust: '#ffe2c4' },
  floor: { kind: 'wood', color: '#5a4652', rough: 0.5 }, wall: { kind: 'plaster', color: WALL, trim: '#6a5668' }, ceiling: { color: '#322c4a' },
  platform: 'mezz', column: 'cabinet', lamp: 'panel', desk: 'meeting', lampColor: '#000000', lampPower: 0, sky: 'night', windows: WINS,

  solid(c, b) {
    if (b.kind === 'platform') {
      const w = Math.round(b.w * 0.75), shelf = b.w < 200;
      const a = shelf ? art(c, w, 24, i => { // 진열장의 두꺼운 지붕
        i.r(0, 0, w, 24, '#6b4a42').r(0, 0, w, 2, '#f2d7ae').r(0, 2, w, 1, '#4a302e').r(0, 3, w, 6, '#8f6650').r(0, 3, w, 1, '#b98a68').r(0, 9, w, 2, '#3a2428')
          .r(0, 11, w, 10, '#7a5446').r(0, 21, w, 3, '#251820');
        for (let x = 3; x < w - 6; x += 9) i.r(x, 4, 5, 4, '#a5785c').r(x, 7, 5, 1, '#5c3c36');
          for (let x = 0; x < w; x += 36) i.r(x, 11, 1, 10, '#4a302e').r(x + 1, 11, 1, 10, '#a5785c');
          i.b(47, 12, 50, 9, '#c79a63', 0.4, 0.4).ko(-1, 13, 's 사내 1호', '#3a2428');
      }, i => i.r(8, 22, w - 16, 1, '#ffd29a'), 2.6) : art(c, w, 24, i => { // 유리 회의실의 지붕
        i.r(0, 0, w, 24, '#5f5a86').r(0, 0, w, 2, '#ece6ff').r(0, 2, w, 1, '#454068').r(0, 3, w, 14, '#746ea0').d(0, 10, w, 7, '#4d4774', 0, 0.7).r(0, 17, w, 7, '#2a2642')
          .r(0, 17, w, 1, '#4f496f');
        for (let x = 0; x < w; x += 27) i.r(x, 3, 1, 14, '#4a4570').r(x + 1, 3, 1, 14, '#908ac0'); i.r(84, 5, 48, 10, '#211d36').f(84, 5, 48, 10, '#9a92c4');
      }, i => i.r(3, 21, w - 6, 1, '#fff0dc').ko(92, 6, 's 회의 중', b.tx < 20 ? '#fab387' : '#c9b8ff').r(87, 9, 3, 3, b.tx < 20 ? '#fab387' : '#c9b8ff'), 2.2);
      body(c, b, shelf ? '#4a322e' : '#433e64', shelf ? '#8a6450' : '#7a74a4', -BACK_Z - 1, shelf ? '#ffe4bd' : '#f2ecff'); face(c, b, a); return true;
    }
    if (b.tall && b.tx < 20) { // 서류철 책장
      const a = art(c, 24, 48, i => {
        i.b(0, 0, 24, 48, '#8a6450', 0.5, 0.45).r(0, 0, 24, 2, '#f0d3ac'); const P = ['#7a5a9a', '#5a78b0', '#a0705a', '#4f8a86', '#8f8aa8'];
        for (let k = 0; k < 4; k++) { const y = 3 + k * 11; i.r(2, y, 20, 9, '#2a1c24').r(2, y + 9, 20, 1, '#c79a74');
          for (let x = 3, n = k * 3; x < 21; n++) { const w = 2 + (n * 5) % 3, h = 6 + (n * 7) % 3; if ((n * 3 + k) % 7 === 6) { x += 2; continue; } if (x + w > 22) break;
          const q = P[n % 5]; i.r(x, y + 9 - h, w, h, q).r(x, y + 9 - h, 1, h, tone(q, 0.3)).r(x, y + 11 - h, w, 1, '#ddd6c4'); x += w; } }
        i.r(0, 46, 24, 2, '#2a1c24');
      });
      body(c, b, '#5a4038', '#a87c62', 50, '#ffe7c4'); face(c, b, a); shade(c, b.cx, 40, 0, 12); return true;
    }
    if (b.tall) { // 복합기: 종이가 걸린 채 멈췄다
      const a = art(c, 24, 48, i => i.b(0, 0, 24, 48, '#aeb2ca', 0.5, 0.45).r(0, 0, 24, 1, '#f6f6ff').b(1, 1, 22, 8, '#c6cade', 0.4).r(2, 9, 20, 2, '#3a3c56')
        .b(12, 12, 10, 8, '#7f84a4').r(13, 13, 5, 4, '#1c2038').r(19, 13, 2, 2, '#ddd').r(19, 16, 2, 2, '#8f94b4').r(2, 13, 9, 5, '#22243a').r(3, 15, 8, 6, '#efe9da')
        .r(4, 17, 5, 1, '#8f8a7a').r(5, 21, 5, 1, '#c9c2b0').b(1, 23, 22, 7, '#9a9eb8').b(1, 30, 22, 7, '#9a9eb8').b(1, 37, 22, 7, '#9a9eb8').r(8, 25, 8, 1, '#3a3c56')
        .r(8, 32, 8, 1, '#3a3c56').r(8, 39, 8, 1, '#3a3c56').r(18, 26, 3, 2, '#5a78b0').r(18, 33, 3, 2, '#5a78b0').d(1, 38, 22, 7, '#4a4c6a', 0, 0.4)
        .r(0, 45, 24, 3, '#26273c'), i => i.r(13, 13, 5, 4, '#31457c').r(14, 14, 3, 1, '#ffb464').r(19, 13, 2, 1, '#ffb464'), 1.8);
      body(c, b, '#6a6e8c', '#d3d6ea', 54, '#f6f6ff'); face(c, b, a); shade(c, b.cx, 40, 0, 12); return true;
    }
    if (b.w > 40) { // 긴 회의 탁자
      const a = art(c, 48, 24, i => { i.r(0, 0, 48, 24, '#2c2234').r(0, 0, 48, 4, '#c48d68').r(0, 0, 48, 1, '#ffe0b8').r(0, 3, 48, 1, '#7a5244').r(0, 4, 48, 1, '#1a121e')
        .b(4, 5, 40, 17, '#7a5446', 0.18, 0.4); for (const x of [10, 22, 34]) i.r(x, 6, 1, 15, '#4d3430').r(x + 1, 6, 1, 15, '#93684f');
        i.r(5, 18, 38, 3, '#64443c').r(0, 22, 48, 2, '#1a121e').r(1, 5, 3, 17, '#4a4060').r(44, 5, 3, 17, '#4a4060'); });
      body(c, b, '#4d3430', '#a87454', 62, '#ffe0b8'); face(c, b, a); shade(c, b.cx, 84, 0, 12);
      const stuff = art(c, 40, 9, i => i.b(0, 1, 12, 7, '#2c3150', 0.3).r(-1, 8, 14, 1, '#8f97bd').b(16, 3, 4, 6, '#d8d0c0').r(20, 5, 1, 2, '#d8d0c0')
        .r(23, 7, 10, 2, '#e6e0d0').r(25, 6, 8, 1, '#cfc8b8').b(35, 4, 4, 5, '#7a5a9a')); put(c, stuff, b.cx, b.y0 + b.h, -36); return true;
    }
    const first = b.tx === 5, a = first ? art(c, 24, 24, i => i.r(0, 0, 24, 24, '#6b4a42').r(0, 0, 24, 3, '#d8a578').r(0, 0, 24, 1, '#ffe3bf').r(0, 3, 24, 1, '#3a2428')
      .b(2, 5, 20, 7, '#8f6650', 0.25).b(2, 13, 20, 7, '#8f6650', 0.25).r(9, 8, 6, 1, '#f0d3ac').r(9, 16, 6, 1, '#f0d3ac').r(0, 21, 24, 3, '#241820'))
      : b.tx === 35 ? art(c, 24, 24, i => i.r(0, 0, 24, 24, '#262238').r(0, 0, 24, 4, '#9a94c4').r(0, 0, 24, 1, '#f0ecff').r(0, 4, 24, 1, '#171426')
        .b(2, 5, 20, 17, '#5a5482', 0.2).r(6, 9, 12, 7, '#453f68').d(3, 14, 18, 7, '#2a2644', 0, 0.6).r(0, 22, 24, 2, '#171426'))
        : art(c, 24, 24, i => i.b(0, 0, 24, 24, '#8d88a8', 0.5, 0.45).r(0, 0, 24, 1, '#f6f2ff').b(2, 3, 9, 18, '#746f92').b(13, 3, 9, 18, '#746f92')
          .r(9, 11, 1, 4, '#f0ecff').r(14, 11, 1, 4, '#f0ecff').r(4, 5, 5, 3, '#ddd6c4').r(15, 5, 5, 3, '#ddd6c4').r(0, 22, 24, 2, '#26223a'));
    body(c, b, first ? '#4a322e' : '#4a4668', first ? '#b98a68' : '#a8a2cc', 50, '#fff0dc'); face(c, b, a); shade(c, b.cx, 40, 0, 12);
    if (first) { plantArt(c, b.cx + 7, b.y0 + b.h, -42, 20, '#8f8aa8', '#3c6b5c'); } if (b.tx === 43) carton(c, b.cx, b.y0 + b.h, -44, 15, 9, '#7a6248'); return true;
  },

  build(c: DressCtx) {
    const F = c.floorY, W = c.W, holes = WINS.map(w => ({ ...w, y: F + w.y }));
    // ---------- 복도의 벽: 위는 회벽, 아래는 세로 나무 살 ----------
    const up = [0, 1].map(v => art(c, 80, 50, i => { i.r(0, 0, 80, 50, WALL).r(0, 0, 80, 1, tone(WALL, 0.1)).r(79, 0, 1, 50, tone(WALL, -0.4))
      .r(0, 49, 80, 1, tone(WALL, -0.3)); for (let k = 0; k < 7; k++) i.r((k * 29 + v * 37) % 70, (k * 17 + v * 13) % 46, 6, 1, tone(WALL, k % 2 ? 0.07 : -0.1)); }));
    paper(c, up, 32, W - 32, F + 100, F + 320, { holes, up: 0.2 });
    const slat = art(c, 48, 60, i => { for (let x = 0; x < 48; x += 4) { const k = tone(SLAT, [0, -0.08, 0.05, -0.14][(x / 4 * 3) % 4]);
      i.r(x, 0, 3, 60, k).r(x, 0, 1, 60, tone(k, 0.16)).r(x + 3, 0, 1, 60, '#241a28'); } i.r(0, 0, 48, 2, '#9a7a68').r(0, 2, 48, 1, '#2c2030').r(0, 57, 48, 3, '#2c2030');
      });
    paper(c, [slat], 32, W - 32, F + 6, F + 101, { up: 0.3 });
    cityNear(c, [[70, 1], [270, 0], [640, 2], [860, 1], [1310, 0], [1500, 2]]);
      neon(c, 300, F + 210, 40, 18, '#74c7ec', i => i.f(0, 0, 40, 18, '#74c7ec').t(5, 4, '24H', '#c8f0ff', 2));
      neon(c, 820, F + 236, 34, 13, '#f58cc8', i => i.t(5, 2, 'BAR', '#ffb0d8', 2));
      neon(c, 1440, F + 180, 14, 40, '#fab387', i => i.f(0, 0, 14, 40, '#fab387').t(4, 4, 'P', '#ffd9b0', 2).r(4, 20, 6, 2, '#fab387').r(4, 26, 6, 2, '#fab387'));
    for (const w of WINS) { const m = w.x + w.w / 2; eWindow(c, w); shaft(c, m, F + w.y + w.h, w.w, m + 80, w.y > 150 ? F + 130 : F, w.w + 70, BACK_Z + 5, '#7f6cf5', 0.13,
      0, 100); if (w.y < 150) pool(c, m + 74, 220, '#7a68f0', 0.15); c.light({ x: m, y: F + w.y + 60, z: BACK_Z + 12, color: '#7f70f5', power: 2, radius: 300, group: 'on',
      dir: [0.35, -0.6, 0.7], cone: 0.25, size: 90 }); }

    // ---------- 유리 회의실 두 개 ----------
    const inside = (warm: boolean) => art(c, 88, 60, i => { const K = warm ? '#8a6a5a' : '#54507e'; i.r(0, 0, 88, 60, K);
      for (let x = 0; x < 88; x += 22) i.r(x, 0, 1, 60, tone(K, -0.35)).r(x + 1, 0, 1, 60, tone(K, 0.14));
      for (let y = 0; y < 60; y += 20) i.r(0, y, 88, 1, tone(K, -0.3)).r(0, y + 1, 88, 1, tone(K, 0.1));
      i.r(0, 45, 88, 1, tone(K, 0.2)).r(0, 46, 88, 14, tone(K, -0.2)).r(0, 57, 88, 3, tone(K, -0.55)); });
    const zI = BACK_Z + 3, inA = inside(true), inB = inside(false);
    paper(c, [inA], 386, 670, F + 1, F + 97, { z: zI, up: 0.3 }); paper(c, [inB], 1026, 1310, F + 1, F + 97, { z: zI, up: 0.3 });
    // 방 A: 결론이 두 개 나온 회의실
    whiteboard(c, 588, F + 20, 76, 33, i => { i.ko(10, 3, 's 현재', '#33497a').ko(47, 3, 's 목표', '#85344c').r(37, 4, 1, 25, '#aab0c8'); tangle(i, 5, 13, '#5a78b0');
      tangle(i, 43, 13, '#a8607a'); });
    whiteboard(c, 402 + 30, F + 24, 26, 30, i => { i.ko(5, 3, 's 결론', '#3a3f60').t(5, 13, '1.O', '#33497a').t(5, 20, '2.X', '#85344c').r(18, 15, 4, 1, '#33497a')
      .r(18, 22, 4, 1, '#85344c'); });
    // 방 B: 찬성 반 · 반대 반인 화면
    const slide = art(c, 78, 34, i => i.b(0, 0, 78, 34, '#c9cbe0', 0.2, 0.3),
      i => { i.r(2, 2, 74, 30, '#39427c').r(2, 2, 74, 8, '#4d58a0').t(12, 4, 'FRIDAY DEPLOY?', '#eef0ff'); i.o(17, 21, 9, '#8fa6ec');
      for (let y = -9; y <= 9; y++) for (let x = 0; x <= 9; x++) if (Math.hypot(x, y) <= 9.3) i.p(17 + x, 21 + y, '#d99a7c');
      i.ko(35, 12, 's 찬성', '#ffd9c0').t(55, 14, '50%', '#ffd9c0').ko(35, 22, 's 반대', '#c8d4ff').t(55, 24, '50%', '#c8d4ff'); }, 0.95);
    put(c, slide, 1204, F + 19, BACK_Z + 5); c.light({ x: 1204, y: F + 48, z: BACK_Z + 26, color: '#93a4ff', power: 2.6, radius: 230, group: 'on', dir: [0, -0.2, 1],
      cone: 0, size: 80 }); bloom(c, 1204, F + 46, BACK_Z + 14, 200, 120, '#8fa0ff', 0.22);
    c.kit.box(18, 8, 16, 1090, F + 90, -56, { c: '#c6cade', rough: 0.5 }).box(4, 4, 3, 1100, F + 88, -50, { c: '#dfe6ff', glow: 3 });
      ray(c, 1100, F + 86, 5, 1200, F + 48, 74, -56, '#b4c0ff', 0.34, 0, BACK_Z + 12);
    // 안쪽 등: 지붕 밑의 긴 등
    for (const [x, w, col, p] of [[470, 92, '#ffe0b8', 2.6], [590, 92, '#ffe0b8', 2.6], [1110, 80, '#d4d8ff', 1.7], [1236, 80, '#d4d8ff', 1.3]] as const) { c.kit.box(w,
      2.4, 6, x, F + 94.6, -52, { c: col, glow: 3.6 }); c.light({ x, y: F + 91, z: -46, color: col, power: p, radius: 260, group: 'on', dir: [0, -1, 0], cone: 0.12,
      size: w }); bloom(c, x, F + 86, -46, w + 60, 56, col, 0.2); shaft(c, x, F + 94, w, x, F, w + 90, -44, col, p > 2 ? 0.13 : 0.08);
      pool(c, x, 180, col, p > 2 ? 0.24 : 0.14, 0, F, -30, 130); }
    // 의자들 (하나는 넘어졌다) · 흩어진 회의록
    const seat = chairArt(c, '#6a5fa0'), seat2 = chairArt(c, '#8a6a72'), over = art(c, 30, 18, i => i.b(15, 2, 14, 13, '#8a6a72', 0.16, 0.4).r(17, 4, 10, 9, '#6d5460')
      .b(11, 1, 4, 16, '#8a6a72', 0.12).r(4, 8, 7, 2, '#343a56').r(2, 2, 2, 14, '#343a56').r(0, 1, 3, 3, '#14161f').r(0, 14, 3, 3, '#14161f'));
    put(c, seat2, 452, F, -78); put(c, seat2, 556, F, -80, { flip: true }); put(c, over, 612, F, -74); put(c, seat, 1090, F, -80);
      put(c, seat, 1160, F, -82, { flip: true }); put(c, seat, 1238, F, -80); for (const x of [505, 1130]) shade(c, x, 190, -92, -66);
    const sheet = art(c, 12, 7, i => i.r(0, 1, 9, 6, '#cfc9ba').r(3, 0, 9, 6, '#e4decf').r(5, 2, 5, 1, '#9a9484').r(5, 4, 4, 1, '#9a9484'));
      for (const [x, z] of [[430, -60], [580, -40], [640, 22], [905, 30], [1070, -30], [1250, 24]] as const) c.sign.decal(sheet.uv, 15, 13, x, F + 0.3, z, 0,
      { rx: -Math.PI / 2, rough: 0.9 });
    for (const x of [380, 676, 1020, 1316]) c.kit.box(6, 96, 40, x, F + 48, -98, { c: '#433e64', rough: 0.6 });

    // ---------- 사내 1호 서버 (진열장) ----------
    const old = art(c, 48, 40, i => {
      const K = '#b3a68a', D = '#5c5048'; i.b(20, 2, 26, 38, K, 0.28, 0.45).r(23, 5, 20, 7, tone(K, -0.14)).b(23, 5, 20, 3, tone(K, -0.1)).r(25, 6, 12, 1, D)
        .b(23, 9, 20, 4, tone(K, -0.1)).r(25, 11, 9, 1, D).r(38, 10, 3, 2, '#7a9a7c');
        for (let y = 16; y < 32; y += 2) i.r(24, y, 18, 1, '#75694f').r(24, y + 1, 18, 1, '#c9bc9e');
        i.r(24, 34, 7, 3, '#e0d6bd').r(25, 35, 5, 1, D).r(44, 4, 1, 34, '#8a7d66'); // 누런 본체
      i.b(0, 12, 21, 17, K, 0.34, 0.4).r(3, 14, 15, 11, '#171d1a').r(2, 27, 17, 1, D).r(6, 29, 9, 3, tone(K, -0.25)).b(1, 32, 19, 3, K).b(0, 36, 20, 4, tone(K, -0.08), 0.3)
        .r(2, 37, 16, 1, D); // 볼록한 화면과 자판
      i.l(0, 14, 5, 10, '#d8d0c0').l(1, 13, 6, 9, '#8f867a').l(38, 0, 46, 5, '#d8d0c0');
    }, i => { for (let y = 0; y < 4; y++) i.r(4, 16 + y * 2, [9, 12, 6, 3][y], 1, '#ffb464'); i.r(8, 22, 2, 1, '#ffb464').r(39, 10, 1, 1, '#a9e0b0'); }, 1.8);
    c.kit.slab(120, 13, 40, 832, F + 6.5, -92, { c: '#4a322e', rough: 0.7 }, 18).box(124, 3, 44, 832, F + 13, -92, { c: '#b98a68', rough: 0.5 });
      put(c, old, 832, F + 14, -88, { up: 0.6 });
    const plate = art(c, 60, 11, i => i.b(0, 0, 60, 11, '#c79a63', 0.35).ko(-1, 2, 's 만지지 마시오', '#3a2428')); put(c, plate, 832, F + 0.5, -58, { up: 0.6 });
    const pane = art(c, 80, 46, i => { i.f(0, 0, 80, 46, '#8f86b4').r(0, 0, 80, 1, '#cfc8ee').r(79, 0, 1, 46, '#4a4468');
      for (let k = 0; k < 16; k++) i.p(6 + 16 - k, 5 + k, '#cfc8ee').p(10 + 16 - k, 5 + k, '#8f86b4'); for (let k = 0; k < 12; k++) i.p(64 + 12 - k, 30 + k, '#8f86b4');
      }); put(c, pane, 832, F + 14, -69);
    for (const x of [746, 918]) c.kit.slab(12, 96, 14, x, F + 48, -66, { c: '#5a4038', rough: 0.6 }, 16);
    c.light({ x: 832, y: F + 92, z: -62, color: '#ffc98a', power: 3.2, radius: 200, group: 'on', dir: [0, -1, -0.2], cone: 0.35 });
      shaft(c, 832, F + 95, 24, 832, F, 150, -62, '#ffc988', 0.24); pool(c, 832, 190, '#ffc07a', 0.3, 0, F, -30, 110);
      bloom(c, 832, F + 52, -60, 130, 110, '#ffc07a', 0.14);

    // ---------- 벽 위 ----------
    [[466, 11, 50], [528, 3, 50], [590, 14, 50]].forEach(([x, h, m], n) => { clockFace(c, x, F + 214, BACK_Z + 4, h, m);
      put(c, art(c, 15, 7, i => i.r(0, 0, 15, 7, '#241f3a').t(2, 1, ['SEL', 'SFO', 'LON'][n], '#c9b8ff')), x, F + 198, BACK_Z + 4, { self: 0.2 }); });
    const big = art(c, 66, 46, i => { i.ko(2, 1, 'l 2F', '#7a6fae', 4); for (let n = 0; n < 24; n++) i.cut((n * 17) % 63, (n * 13) % 45, 2 + (n % 2), 1); });
      put(c, big, 1120, F + 190, BACK_Z + 1.4, { up: 0.3 });
    joists(c, 160, '#2a2440', 12);
    lamp(c, 112, { kind: 'pendant', color: '#ffcf98', drop: 116, power: 2.4, radius: 300, cone: 0.4, beam: 0.15 });
      lamp(c, 196, { kind: 'pendant', color: '#ffcf98', drop: 92, power: 1.6, radius: 260, cone: 0.45, beam: 0.1, z: -60 });
      lamp(c, 528, { kind: 'can', color: '#ffd9b0', power: 2, cone: 0.6, beam: 0.08, radius: 330 });
      lamp(c, 1168, { kind: 'can', color: '#ffd9b0', power: 2, cone: 0.6, beam: 0.08, radius: 330 });
      lamp(c, 1488, { kind: 'pendant', color: '#ffcf98', drop: 116, power: 2.5, radius: 300, cone: 0.4, beam: 0.15 });
    lamp(c, 704, { kind: 'can', color: '#ffd9b0', power: 1.8, cone: 0.7, beam: 0.07 }); lamp(c, 984, { kind: 'can', color: '#ffd9b0', power: 1.8, cone: 0.7, beam: 0.07 });

    // ---------- 작은 것들 ----------
    glassEdge(c, '#d8d0f4'); entry(c, '#5a4a5c'); exitLamp(c, 1530, F + 108); fireBox(c, 1424, F + 48, false); plantArt(c, 86, F, -92, 46, '#6a5668', '#37665c');
      plantArt(c, 964, F, -96, 48, '#6a5668', '#37665c'); plantArt(c, 1534, F, -92, 44, '#6a5668', '#37665c');
    const bench = art(c, 60, 16, i => i.b(0, 0, 60, 5, '#7a6a9c', 0.25).r(4, 5, 3, 11, '#2c2438').r(53, 5, 3, 11, '#2c2438').r(4, 10, 52, 1, '#2c2438'));
      put(c, bench, 1440, F, -90); shade(c, 1440, 90, -92, -76);
    foreground(c, [300, 700, 1000, 1420]);
  },
};
