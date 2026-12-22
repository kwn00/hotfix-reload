// 2F · 대회의실: 불 꺼진 강당. 큰 것 = 배포 세 줄(주황 · 초록 · 하늘색)이 한 점에서 엉킨 큰 화면, 단서 = 아직도 걸려 있는 '전사 타운홀' 현수막.
// 큰 칠판(5열) · 발표 대본(12열) · 쪽지(20열 발판 위)는 읽는 소품이 따로 선다. 큰 벽시계는 (1150, 바닥 + 226)에 있다.
import { MOODS } from './moods.ts';
import { BACK_Z, type Dress, type DressCtx } from './types.ts';
import { art, bloom, body, face, Ink, paper, pool, put, ray, shade, tone, unit } from './act1-paint.ts';
import { entry, exitLamp, fireBox, foreground, hangCables, joists, seatArt } from './act1-props.ts';

const WINE = '#5a3044', GOLD = '#c99a5e', LINES = ['#fab387', '#7fc98a', '#89dceb'];

/** 엉킨 깃 그래프 (264 × 136점): 세 줄이 따로 오다가 한 점에서 뒤엉킨다 */
const graph = (i: Ink) => {
  i.r(0, 0, 264, 136, '#1b1730'); for (let y = 8; y < 136; y += 16) i.r(0, y, 264, 1, '#241f3e'); for (let x = 8; x < 264; x += 16) i.r(x, 0, 1, 136, '#241f3e');
  const [o, g, s] = LINES, dk = (k: string) => tone(k, -0.45);
  const way: [string, [number, number][]][] = [
    [o, [[0, 34], [46, 34], [66, 46], [92, 46], [112, 64], [128, 86], [150, 88], [162, 70], [150, 52], [130, 56], [122, 74], [136, 96], [168, 92], [184, 74]]],
    [g, [[0, 68], [60, 68], [84, 68], [104, 82], [124, 92], [146, 82], [158, 60], [142, 46], [124, 52], [118, 70], [132, 88], [160, 98], [178, 84], [184, 74]]],
    [s, [[0, 102], [38, 102], [72, 102], [98, 90], [116, 72], [138, 62], [160, 72], [162, 90], [144, 100], [124, 88], [120, 64], [140, 48], [170, 56], [184, 74]]],
  ];
  for (const [k, p] of way) i.path(p.map(([x, y]) => [x + 1, y + 2] as const), dk(k), 3);
  for (const [k, p] of way) i.path(p, k, 3);
  for (const [k, p] of way) for (const [x, y] of p.slice(1, 5)) i.o(x + 1, y + 1, 5, '#1b1730').o(x + 1, y + 1, 4, k).o(x + 1, y + 1, 2, '#1b1730');
  // 잘려 나간 끝
  i.o(186, 75, 8, '#1b1730').o(186, 75, 7, '#fff0e0', 5); i.l(182, 71, 190, 79, '#fff0e0', 2).l(190, 71, 182, 79, '#fff0e0', 2);
    for (let x = 200; x < 250; x += 9) i.r(x, 75, 5, 2, '#6b6090');
  i.t(6, 24, 'WEB/FRI', o).t(6, 58, 'LIFT/FIX', g).t(6, 92, 'LAST/ONE', s);
  i.t(98, 14, '<<<<<<< HEAD', '#cba6f7', 2).t(190, 100, 'CONFLICT', '#fff0e0', 2).t(190, 114, '3 FILES / 1 KNOT', '#a99fce');
  i.r(8, 124, 150, 4, '#332c52').r(8, 124, 148, 4, '#fab387').t(162, 123, '99%', '#fff0e0');
};

export const hall: Dress = {
  mood: { ...MOODS.office, fog: '#120a14', ambient: [0.05, 0.034, 0.056], key: '#ffe0c0', keyPower: 1.4, rim: '#c79cff', rimPower: 0.95, exposure: 1.16,
    lift: [0.016, 0.004, 0.02], gain: [1.05, 0.98, 0.97], sat: 1.1, reflect: 0.4, dust: '#ffdcb8' },
  floor: { kind: 'wood', color: '#6a4648', rough: 0.45 }, wall: { kind: 'plaster', color: WINE, trim: '#8a6248' }, ceiling: { color: '#3a2434' },
  platform: 'mezz', column: 'cabinet', lamp: 'panel', desk: 'meeting', lampColor: '#000000', lampPower: 0, windows: [],

  solid(c, b) {
    const w = Math.round(b.w * 0.75);
    if (b.kind === 'platform' && b.ty < 6) { // 조명 트러스
      const a = art(c, w, 24, i => {
        i.r(0, 0, w, 24, '#17131f').r(0, 0, w, 4, '#b3b7cc').r(0, 0, w, 1, '#fbfbff').r(0, 3, w, 1, '#5a5c76').r(0, 19, w, 5, '#8f93ac').r(0, 19, w, 1, '#cfd2e4')
          .r(0, 23, w, 1, '#3a3b52');
        for (let x = 0; x < w; x += 24) { i.path([[x + 2, 18], [x + 12, 4], [x + 22, 18]], '#6f728c', 2).path([[x + 2, 17], [x + 12, 3]], '#a5a9c0')
          .r(x, 4, 2, 15, '#8f93ac').r(x, 4, 1, 15, '#cfd2e4').r(x - 1, 9, 4, 3, '#3a3b52'); } i.r(w - 2, 4, 2, 15, '#8f93ac');
      });
      body(c, b, '#33303f', '#5c5a6e', 84, '#ffffff'); face(c, b, a); for (const x of [b.x0 + 14, b.x0 + b.w - 14]) for (const z of [-10, -70]) c.kit.box(2, 130, 2, x,
        b.y0 + b.h + 64, z, { c: '#2a2636', rough: 0.6 });
      return true;
    }
    if (b.kind === 'platform') { // 발코니석
      const a = art(c, w, 24, i => {
        i.r(0, 0, w, 24, '#6d3a4e').r(0, 0, w, 3, '#e6b87a').r(0, 0, w, 1, '#ffeac2').r(0, 3, w, 1, '#3a1c28').d(0, 11, w, 8, '#3a1c30', 0, 0.7).r(0, 19, w, 2, GOLD)
          .r(0, 21, w, 3, '#22121c');
        for (let x = 0; x < w; x += 24) { i.r(x, 4, 1, 15, '#452232').r(x + 1, 4, 1, 15, '#8f5268');
          i.path([[x + 12, 6], [x + 17, 11], [x + 12, 16], [x + 7, 11], [x + 12, 6]], GOLD).r(x + 11, 10, 3, 3, '#e6b87a'); }
      }, i => i.r(3, 22, w - 6, 1, '#ffcf98'), 2.4);
      body(c, b, '#4a2836', '#7a4a54', -BACK_Z - 1, '#ffeac2'); face(c, b, a);
      const s = seatArt(c, '#7a3f58'); for (let k = 0; k < 4; k++) put(c, s, b.x0 + 28 + k * 44, b.y0 + b.h, -84); return true;
    }
    if (b.tall) { // 연단
      const a = art(c, 24, 48, i => {
        i.r(0, 0, 24, 48, '#8a5a44').r(0, 0, 24, 3, '#f0c894').r(0, 0, 24, 1, '#fff0d2').r(0, 3, 24, 1, '#3a2024').b(1, 4, 22, 41, '#a06c50', 0.25, 0.45);
          for (const x of [5, 18]) i.r(x, 6, 1, 38, '#6d4438').r(x + 1, 6, 1, 38, '#bb8662');
        i.b(5, 12, 14, 16, '#3a2430', 0.2).path([[12, 14], [8, 19], [10, 19], [10, 24], [14, 24], [14, 19], [16, 19], [12, 14]], '#e6b87a').r(1, 40, 22, 5, '#7d5040')
          .r(1, 34, 1, 11, '#d9a882').r(0, 45, 24, 3, '#2a171c');
      });
      body(c, b, '#5c3a30', '#b98a66', 48, '#fff0d2'); face(c, b, a); shade(c, b.cx, 40, 0, 12);
      put(c, art(c, 14, 9, i => i.l(4, 8, 8, 2, '#3a3648').r(8, 0, 4, 3, '#22202e').r(8, 0, 4, 1, '#6b6884').l(9, 8, 3, 4, '#3a3648').r(0, 2, 4, 3, '#22202e')), b.cx,
        b.y0 + b.h, -30); return true;
    }
    // 음향 조정석
    const a = art(c, 24, 24, i => i.b(0, 0, 24, 24, '#5f5a78', 0.5, 0.45).r(0, 0, 24, 1, '#f4eeff').r(2, 3, 20, 9, '#221e30').r(2, 14, 20, 7, '#474260')
      .f(2, 14, 20, 7, '#7d7798').r(0, 22, 24, 2, '#1c1826'), i => { for (let k = 0; k < 6; k++) i.r(4 + k * 3, 5, 1, 5, '#5a5480')
      .r(3 + k * 3, 6 + (k * 5) % 3, 2, 1, '#e8e2ff'); i.r(4, 16, 3, 1, '#fab387').r(9, 16, 3, 1, '#c9b8ff').r(14, 16, 3, 1, '#c9b8ff').r(4, 18, 8, 1, '#7a72a4'); }, 1.4);
    body(c, b, '#38344c', '#8a84a8', 50, '#f4eeff'); face(c, b, a); shade(c, b.cx, 40, 0, 12); return true;
  },

  build(c: DressCtx) {
    const F = c.floorY, W = c.W;
    // ---------- 벽: 세로 골이 진 흡음 패널과 금빛 띠 ----------
    const rib = [0, 1].map(v => art(c, 54, 74, i => { for (let x = 0; x < 54; x += 6) { const k = tone(WINE, [0, -0.1, 0.05, -0.16][(x / 6 * 3 + v) % 4]);
      i.r(x, 0, 6, 74, k).r(x, 0, 1, 74, tone(k, 0.16)).r(x + 5, 0, 1, 74, tone(k, -0.5)); } i.r(0, 0, 54, 2, tone(GOLD, -0.35)).r(0, 2, 54, 1, '#2a1420'); }));
    paper(c, rib, 32, W - 32, F + 84, F + 320, { up: 0.3 });
    const dado = art(c, 54, 49, i => { const K = '#6d4438'; i.r(0, 0, 54, 49, K).r(0, 0, 54, 3, '#b98a5e').r(0, 0, 54, 1, '#e6b87a').r(0, 3, 54, 1, '#2a171c')
      .b(3, 8, 48, 34, tone(K, -0.12), 0.05, 0.3).f(6, 11, 42, 28, tone(K, 0.12)).r(6, 36, 42, 3, tone(K, -0.24)).r(7, 38, 40, 1, tone(K, 0.2)).r(0, 45, 54, 4, '#2a171c');
      });
    paper(c, [dado], 32, W - 32, F + 6, F + 84, { up: 0.4 });
    // 벽등: 위아래로 번지는 불빛
    const sconce = art(c, 9, 16, i => i.b(1, 3, 7, 10, '#a87c4e', 0.4).r(3, 13, 3, 3, '#6d4c34'), i => i.r(2, 4, 5, 7, '#ffdcaa').r(3, 2, 3, 2, '#ffdcaa'), 2.4);
    for (const x of [96, 304, 730, 1020, 1266]) { put(c, sconce, x, F + 146, BACK_Z + 5); bloom(c, x, F + 160, BACK_Z + 9, 100, 190, '#ffb070', 0.3);
      for (const s of [-1, 1]) c.light({ x, y: F + 158 + s * 4, z: BACK_Z + 22, color: '#ffb87a', power: 1.9, radius: 210, group: 'on', dir: [0, s, -0.12], cone: 0.5 }); }

    // ---------- 큰 화면 ----------
    const X = 1512, zS = -108, u = unit(zS), sw = 264 * u, sh = 136 * u, yS = F + 84;
    const dark = art(c, 4, 4, i => i.r(0, 0, 4, 4, '#1b1730')); c.kit.slab(sw + 18, sh + 18, 8, X, yS + sh / 2, zS - 5, { c: '#15101c', rough: 0.6 }, 40);
    put(c, { ...dark, w: 264, h: 136, lit: c.atlas.draw(264, 136, q => graph(new Ink(q, 264, 136))), glow: 0.95 }, X, yS, zS);
    for (const [x, col] of [[X - 130, '#ff9f70'], [X, '#c9a0ff'], [X + 130, '#7fc4f0']] as const) c.light({ x, y: yS + sh * 0.45, z: zS + 34, color: col, power: 2.7,
      radius: 330, group: 'on', dir: [0, -0.45, 1], cone: 0, size: 110 });
    bloom(c, X, yS + sh / 2, zS + 10, sw * 1.3, sh * 1.5, '#a88cf0', 0.2); pool(c, X, 520, '#b48cf0', 0.24, 0, F, -30, 150);
    // 무대: 낮은 단과 발밑 등
    c.kit.slab(470, 12, 34, X, F + 6, -100, { c: '#4a2e34', rough: 0.6 }, 24).box(470, 2, 2, X, F + 12, -83, { c: GOLD, rough: 0.4 });
      for (let x = X - 215; x <= X + 215; x += 43) c.kit.box(6, 3, 2, x, F + 5, -82, { c: '#ffcf98', glow: 2.2 });
    // 무거운 커튼
    const drape = art(c, 40, 190, i => { const K = '#6a2f48'; for (let x = 0; x < 40; x++) { const k = [0.18, 0.06, -0.08, -0.26, -0.42, -0.3, -0.08, 0.08][x % 8];
      i.r(x, 0, 1, 190, tone(K, k)); } i.d(0, 120, 40, 70, '#3c1a30', 0, 0.6).r(0, 0, 40, 4, GOLD).r(0, 4, 40, 1, '#2a1420').r(0, 184, 40, 3, tone(GOLD, -0.25)); });
    put(c, drape, X - sw / 2 - 26, F + 12, zS + 6, { up: 0.3 }); put(c, drape, X + sw / 2 + 26, F + 12, zS + 6, { up: 0.3, flip: true });

    // ---------- 객석: 무대를 보는 빈 의자 두 줄 ----------
    const s1 = seatArt(c, '#6a3850'), s2 = seatArt(c, '#83445e'); for (let x = 540; x < 1230; x += 38) { put(c, s1, x + 14, F, -98);
      } for (let x = 520; x < 1220; x += 44) if (x < 600 || x > 660) put(c, s2, x, F, -66, { up: 0.5 }); shade(c, 870, 720, -76, -52);
    // ---------- 현수막 ----------
    const banner = art(c, 116, 46, i => { i.r(0, 0, 116, 46, '#d9cbb0').f(0, 0, 116, 46, '#a08c6c').r(2, 2, 112, 3, '#8f4a5c').r(2, 41, 112, 3, '#8f4a5c')
      .ko(-1, 10, 'l 전사 타운홀', '#4a2436').ko(-1, 28, 's 금요일 배포 0건', '#8f4a5c').r(1, 40, 114, 1, '#b8a684'); for (const x of [2, 111]) i.r(x, 2, 3, 3, '#6d5a48'); });
    put(c, banner, 400, F + 196, BACK_Z + 9, { up: 0.6 }); for (const x of [312, 488]) c.kit.box(1.5, 60, 1.5, x, F + 296, BACK_Z + 9, { c: '#1f141c' });
    const goal = art(c, 50, 58, i => { i.b(0, 0, 50, 58, '#8a6248', 0.3).r(3, 3, 44, 52, '#cfc3ac').ko(-1, 6, 's 분기 목표', '#4a2436').r(6, 15, 38, 1, '#a08c6c');
      [[20, 26, 1], [30, 14, 1], [40, 9, 0]].forEach(([y, w0, ok], k) => i.r(8, y, 4, 4, ok ? '#5f7f8c' : '#8f4a5c').r(15, y + 1, w0 + 4, 2, '#7a6f60')
      .r(k, 0, 0, 0, '#000')); i.l(38, 38, 44, 44, '#8f4a5c', 2).l(44, 38, 38, 44, '#8f4a5c', 2); });
    put(c, goal, 262, F + 104, BACK_Z + 5, { up: 0.5 });
    // ---------- 큰 벽시계 (보스가 쓰러지면 뛰는 시각) ----------
    const digit = art(c, 74, 34, i => i.b(0, 0, 74, 34, '#2a1c28', 0.25).r(3, 3, 68, 28, '#0f0a12').f(3, 3, 68, 28, '#4a3440'), i => i.t(7, 13, 'FRI', '#c98a5a')
      .t(23, 9, '23:51', '#ffb464', 2), 2.2);
    c.kit.box(126, 62, 10, 1150, F + 252, BACK_Z + 6, { c: '#1c121a', rough: 0.7 }); put(c, digit, 1150, F + 226, BACK_Z + 12);
      bloom(c, 1150, F + 252, BACK_Z + 16, 190, 110, '#ffa850', 0.24); c.light({ x: 1150, y: F + 250, z: BACK_Z + 40, color: '#ffb060', power: 1.1, radius: 170,
      group: 'on', size: 90 });

    // ---------- 조명 트러스의 등: 하나는 연단, 둘은 무대를 비춘다 ----------
    const can = (x: number, tx: number, col: string, p: number, cone = 0.86) => {
      const y = F + 146, ty = F, L = Math.hypot(tx - x, y - ty), a = Math.atan2(tx - x, y - ty);
      c.kit.at(x, y + 6, -30, () => { c.kit.box(13, 17, 13, 0, -2, 0, { c: '#2a2636', rough: 0.5, metal: 0.4 })
        .box(16, 3, 15, 0, -11, 0, { c: '#454058', rough: 0.5, metal: 0.4 }).box(10, 2, 10, 0, -13, 0, { c: col, glow: 5 }); }, { rz: a });
      ray(c, x + Math.sin(a) * 8, y - 8, 9, tx, ty, L * 0.36, -30, col, 0.3); pool(c, tx, L * 0.62, col, 0.42, 0, F, -20, 130); bloom(c, x, y - 6, -20, 70, 60, col, 0.4);
      c.light({ x, y: y - 8, z: -20, color: col, power: p, radius: L * 1.5, group: 'on', dir: [(tx - x) / L, (ty - y) / L, 0], cone });
    };
    can(790, 610, '#ffd9a0', 4.5); can(850, 850, '#d8b4ff', 2.6); can(910, 990, '#d8b4ff', 2.6); can(970, 1190, '#ffd9a0', 4.5);
    // 천장의 매입등: 연단 · 보스 자리에만 강하게
    const spot = (x: number, tx: number, col: string, p: number) => { const y = c.ceilY - 14, L = Math.hypot(tx - x, y - F), a = Math.atan2(tx - x, y - F);
      c.kit.at(x, y, -20, () => { c.kit.box(14, 16, 14, 0, 0, 0, { c: '#2a2030', rough: 0.5, metal: 0.4 }).box(10, 2, 10, 0, -9, 0, { c: col, glow: 5 }); }, { rz: a });
      ray(c, x, y - 8, 9, tx, F, 120, -20, col, 0.24); pool(c, tx, 190, col, 0.44, 0, F, -14, 130); bloom(c, x, y - 8, -10, 90, 60, col, 0.34);
      c.light({ x, y: y - 8, z: -8, color: col, power: p, radius: 480, group: 'on', dir: [(tx - x) / L, (F - y) / L, 0], cone: 0.9 }); };
    spot(380, 464, '#ffe0b0', 6); spot(150, 176, '#ffcf98', 4.5); spot(1560, 1648, '#ffd9a0', 6.5); spot(1330, 1420, '#d8b4ff', 4.5);

    // ---------- 작은 것들 ----------
    entry(c, '#6d4438', '#ffb87a'); joists(c, 192, '#2c1a28', 14); hangCables(c, 700, 1100, c.ceilY + 2, 30, 3); exitLamp(c, 1744, F + 118, BACK_Z + 26);
      fireBox(c, 330, F + 40, false);
    // 무대 스피커 탑 · 접힌 의자
    const amp = art(c, 24, 58, i => { i.b(0, 0, 24, 58, '#2a2432', 0.2); for (const [y, r] of [[13, 8], [38, 10]] as const) i.o(12, y, r, '#17121e')
      .o(12, y, r, '#5a4f68', r - 1).o(12, y, 3, '#4a4058'); i.r(4, 53, 16, 1, '#5a4f68'); }); put(c, amp, 1262, F, -78); shade(c, 1262, 44, -80, -66);
    foreground(c, [350, 760, 1010, 1380, 1580]);
  },
};
