// 1F · 로비: 전자 창문 속의 비 오는 네온 거리. 큰 것 = 통창과 안내데스크의 빛나는 간판, 단서 = 내려온 정문 셔터와 4층 · 5층 사이에 선 승강기.
import { MOODS } from './moods.ts';
import { BACK_Z, type Dress, type DressCtx } from './types.ts';
import { art, bloom, body, face, type Ink, lamp, paper, pool, put, shade, shaft, tone, unit } from './act1-paint.ts';
import { cityNear, clockFace, entry, eWindow, exitLamp, fireBox, foreground, glassEdge, joists, neon, plantArt } from './act1-props.ts';

const STONE = '#59668f', BRASS = '#c79a63', SLATE = '#3d4870';
const WINS = [64, 208, 352, 496, 640, 784].map(x => ({ x, y: 16, w: 128, h: 256 }));

/** 층별 안내: 앞으로 올라갈 층들 */
const FLOORS: [string, string][] = [['RF', 's 옥상'], ['9F', 's 출입구'], ['8F', 's 임원실'], ['7F', 's 비상계단'], ['6F', 's 대표실'], ['5F', 's 코어'], ['4F', 's 관제실'], ['3F', 's 서버실'],
  ['2F', 's 회의실'], ['1F', 's 로비'], ['B1', 's 탕비실']];

export const lobby: Dress = {
  mood: { ...MOODS.office, fog: '#0b0f20', ambient: [0.05, 0.055, 0.1], key: '#dfe0ff', keyPower: 1.4, rim: '#b79cff', rimPower: 0.95, exposure: 1.16,
    lift: [0.01, 0.006, 0.03], gain: [1.03, 0.99, 1], sat: 1.08, reflect: 0.95, dust: '#cfd4ff' },
  floor: { kind: 'marble', color: '#59648a', rough: 0.2 }, wall: { kind: 'plaster', color: SLATE, trim: '#8a7560' }, ceiling: { color: '#3a4266' },
  platform: 'mezz', column: 'cabinet', lamp: 'panel', desk: 'counter', lampColor: '#000000', lampPower: 0, sky: 'night', windows: WINS,

  solid(c, b) {
    if (b.kind === 'platform') { // 중이층 다리
      const w = Math.round(b.w * 0.75), a = art(c, w, 24, i => {
        i.r(0, 0, w, 24, '#4d5880').r(0, 0, w, 2, '#e9d3ae').r(0, 2, w, 1, '#7a6248').r(0, 3, w, 12, '#6b78a3').d(0, 9, w, 6, '#3a4468', 0, 0.8).r(0, 15, w, 1, '#28304e')
          .r(0, 16, w, 5, '#3d4870').r(0, 21, w, 3, '#171b2e');
        for (let x = 0; x < w; x += 36) i.r(x, 3, 1, 12, '#3a4468').r(x + 1, 3, 1, 12, '#8d9ac6').r(x + 17, 17, 3, 3, BRASS).p(x + 17, 17, '#f3dcb0');
      }, i => i.r(2, 22, w - 4, 1, '#ffd7a0'), 2.8);
      body(c, b, '#39436a', '#8791b6', -BACK_Z - 1, '#ffeccb'); face(c, b, a);
      return true;
    }
    if (b.tall) { // 층별 안내판
      const a = art(c, 24, 48, i => {
        i.b(0, 0, 24, 48, '#7c88ad', 0.55, 0.45).r(0, 0, 24, 1, '#f2f5ff').r(2, 3, 20, 38, '#12162a').f(2, 3, 20, 38, '#2c3556').r(4, 43, 16, 2, '#4a5478');
        for (let k = 0; k < 7; k++) i.r(12, 6 + k * 5, 7 - (k % 3), 2, '#3c4874');
      }, i => { ['RF', '8F', '6F', '5F', '3F', '2F'].forEach((s, k) => i.t(3, 5 + k * 6, s, '#9db4f5').r(12, 6 + k * 6, 8 - (k * 3) % 4, 2, '#5f74b8'));
        i.r(3, 35, 18, 0, '#fff'); }, 1.5);
      body(c, b, '#46507a', '#aab4d8', 30, '#f2f5ff'); face(c, b, a); shade(c, b.cx, 40, 0, 12); return true;
    }
    if (b.w > 40) { // 안내데스크
      const a = art(c, 48, 24, i => {
        i.r(0, 0, 48, 24, '#8a6a50').r(0, 0, 48, 3, '#f4ead8').r(0, 3, 48, 1, '#3a2a28');
          for (let x = 0; x < 48; x += 4) i.r(x, 4, 1, 17, '#5c4438').r(x + 1, 4, 1, 17, '#b58c68');
        i.r(14, 7, 20, 11, '#2a2030').f(14, 7, 20, 11, BRASS).r(0, 21, 48, 3, '#171422').d(0, 12, 48, 9, '#2a1c2c', 0, 0.4).r(15, 8, 18, 9, '#241a2a');
      }, i => i.r(1, 20, 46, 1, '#ffd7a0').ko(16, 9, 's 안내', '#ffe6bf'), 2.2);
      body(c, b, '#5c4438', '#efe4d2', 58, '#fff6e2'); face(c, b, a); shade(c, b.cx, 84, 0, 12); bloom(c, b.cx, b.y0 + 5, 6, 110, 26, '#ffc98a', 0.4);
      const scr = art(c, 18, 14, i => i.b(0, 0, 18, 12, '#23283c').r(7, 12, 4, 2, '#23283c'), i => i.r(2, 2, 14, 8, '#33477e').r(3, 3, 7, 1, '#a9c0ff')
        .r(3, 5, 10, 1, '#7f9ae0').r(3, 7, 5, 1, '#7f9ae0'), 1.2);
      put(c, scr, b.cx - 14, b.y0 + b.h, -50); c.light({ x: b.cx - 14, y: b.y0 + b.h + 12, z: -40, color: '#89a4fa', power: 0.8, radius: 110, group: 'on', dir: [0, 0, 1],
        cone: 0 });
      return true;
    }
    if (b.tx < 10) { // 돌 화분
      const a = art(c, 24, 24, i => { i.b(0, 0, 24, 24, '#8791b3', 0.5, 0.45).r(0, 0, 24, 2, '#dfe5fa').r(0, 2, 24, 1, '#4a5276').r(3, 6, 18, 14, '#78829f')
        .f(3, 6, 18, 14, '#5c6688').d(1, 15, 22, 8, '#3a4264', 0.05, 0.55); });
      body(c, b, '#4f5a80', '#2c2a34', 40, '#eef2ff'); face(c, b, a); shade(c, b.cx, 40, 0, 12); plantArt(c, b.cx - 6, b.y0 + b.h - 13, -54, 34, '#2c2a34', '#35685a');
        plantArt(c, b.cx + 10, b.y0 + b.h - 13, -60, 26, '#2c2a34', '#2d5a58'); return true;
    }
    // 쌓인 택배
    const a = art(c, 24, 24, i => i.b(0, 0, 24, 13, '#b08a5e', 0.4, 0.4).r(9, 0, 5, 13, '#d9bd8c').r(2, 5, 6, 4, '#ece6d6').r(3, 6, 4, 1, '#6b6457')
      .b(0, 13, 15, 11, '#9c774f', 0.3).r(5, 13, 4, 11, '#c9a876').b(15, 13, 9, 11, '#7f93b8', 0.3).r(17, 17, 5, 3, '#e4e8f4').r(0, 0, 24, 1, '#f7e3bd')
      .t(16, 3, 'FR', '#6d4f30'));
    body(c, b, '#6d5238', '#c9a876', 40, '#f7e3bd'); face(c, b, a); shade(c, b.cx, 40, 0, 12); return true;
  },

  build(c: DressCtx) {
    const F = c.floorY, W = c.W;
    // ---------- 창밖: 비 오는 거리와 네온 ----------
    const street = art(c, 220, 62, i => {
      const K = '#0c0d1e', K2 = '#15172e'; i.r(0, 44, 220, 18, '#14162c'); i.d(0, 44, 220, 8, '#3a3566', 0.5, 0.1);
      for (const [x, w, h] of [[0, 40, 30], [40, 26, 40], [66, 50, 26], [116, 34, 38], [150, 40, 28], [190, 30, 42]] as const) { i.r(x, 44 - h, w, h, K2)
        .r(x, 44 - h, w, 1, '#2c2d55').r(x + w - 1, 44 - h, 1, h, K); for (let k = 3; k < w - 6; k += 7) i.r(x + k, 44 - h + 5, 4, 5, (k + x) % 3 ? '#22244a' : '#8f7550')
        .r(x + k, 34, 5, 9, (k + x) % 4 ? '#1b1d3c' : '#5a4668'); }
      // 가로등 · 세워 둔 차 · 우산 쓴 사람
      i.r(58, 6, 1, 38, '#08091a').r(52, 6, 7, 1, '#08091a').r(178, 6, 1, 38, '#08091a').r(178, 6, 7, 1, '#08091a');
      i.r(84, 38, 34, 7, '#090a18').r(91, 33, 19, 6, '#090a18').r(93, 34, 7, 4, '#2c3160').r(102, 34, 6, 4, '#2c3160').o(91, 45, 3, '#05060f').o(111, 45, 3, '#05060f')
        .r(84, 38, 34, 1, '#31346a');
      i.r(150, 34, 3, 10, '#07081a').r(146, 31, 11, 2, '#07081a').r(148, 30, 7, 1, '#07081a').r(151, 32, 1, 3, '#07081a');
    }, i => { for (const x of [51, 183]) i.r(x, 7, 4, 2, '#ffe0a8'); i.r(116, 39, 2, 2, '#ffe9c0').r(84, 39, 1, 3, '#d9773f');
      for (let k = 0; k < 220; k += 3) if ((k * 7) % 11 < 3) i.r(k, 47 + (k * 5) % 9, 2, 1, (k % 2) ? '#6f5fb0' : '#5a86b8'); }, 1.5);
    const zS = -230, uS = unit(zS); for (let x = -20; x < 1000; x += 220 * uS) put(c, street, x, F - 6, zS, { left: true, self: 0.8, up: 0 });
    cityNear(c, [[-120, 1], [110, 0], [330, 2], [600, 1], [820, 0], [1080, 2]]);
    const signs: [number, number, number, number, (i: Ink) => void][] = [
      [40, 150, 30, 19, i => i.f(0, 0, 30, 19, '#c98cff').ko(7, 6, 's 라면', '#ffd0f0')],
      [385, 140, 40, 18, i => i.f(0, 0, 40, 18, '#74c7ec').t(5, 4, '24H', '#c8f0ff', 2)],
      [690, 190, 38, 15, i => i.t(2, 2, 'BAR', '#ffb0d8', 2).g(28, 2, ['ooooooo', '.o...o.', '..ooo..', '...o...', '...o...', '..ooo..'], { o: '#ffb0d8' })],
      [905, 110, 14, 52, i => i.f(0, 0, 14, 52, '#fab387').t(4, 4, 'P', '#ffd9b0', 2).r(4, 20, 6, 2, '#fab387').r(4, 26, 6, 2, '#fab387').r(4, 32, 6, 2, '#fab387')],
    ];
    const cols = ['#c98cff', '#74c7ec', '#f58cc8', '#fab387'];
    signs.forEach(([x, y, w, h, f], n) => { neon(c, x, F + y, w, h, cols[n], f); bloom(c, x, F - 4, -226, 190, 50, cols[n], 0.4); });
    const rain = [0, 1].map(v => art(c, 80, 80, i => { for (let k = 0; k < 17; k++) { const x = (k * 37 + v * 19) % 80, y = (k * 53 + v * 31) % 74, l = 3 + (k * 7) % 7;
      i.r(x, y, 1, l, '#4a5490'); if (k % 5 === 0) i.r(x, y + l, 1, 1, '#8f9cd8'); } }));
    for (const w of WINS) for (let j = 0; j < 2; j++) put(c, rain[j], w.x, F + w.y + j * 128, BACK_Z - 5, { left: true, self: 0.7 });

    WINS.forEach((w, n) => eWindow(c, w, n === 1));

    // ---------- 벽 · 기둥 ----------
    const slab = [0, 1].map(v => art(c, 60, 40, i => { i.r(0, 0, 60, 40, SLATE).r(0, 0, 60, 1, tone(SLATE, 0.16)).r(0, 39, 60, 1, tone(SLATE, -0.5))
      .r(0, 0, 1, 40, tone(SLATE, 0.1)).r(59, 0, 1, 40, tone(SLATE, -0.45)); const p = tone(SLATE, 0.09);
      i.path(v ? [[4, 30], [18, 22], [26, 24], [44, 9], [58, 5]] : [[2, 8], [14, 12], [30, 28], [48, 31]], p).path(v ? [[20, 38], [28, 25]] : [[31, 28], [36, 38]], p); }));
    paper(c, slab, 912, W - 32, F + 8, F + 320, { up: 0.3, pick: (i, j) => (i + j * 2) % 3 ? 0 : 1 }); paper(c, slab, 32, 912, F + 274, F + 320, {});
    for (const x of [56, 200, 344, 488, 654, 792, 920]) {
      c.kit.slab(18, 320, 30, x, F + 160, BACK_Z + 15, { c: STONE, rough: 0.5 }, 20).slab(24, 14, 36, x, F + 7, BACK_Z + 17, { c: '#3a4468', rough: 0.5 })
        .box(22, 5, 34, x, F + 282, BACK_Z + 16, { c: BRASS, rough: 0.4, metal: 0.3 });
      c.kit.box(9, 3, 5, x, F + 15, BACK_Z + 35, { c: '#ffcf98', glow: 3 }); c.light({ x, y: F + 18, z: BACK_Z + 46, color: '#ffbb78', power: 2.6, radius: 230,
        group: 'on', dir: [0, 1, -0.35], cone: 0.5 }); bloom(c, x, F + 34, BACK_Z + 36, 60, 90, '#ffb870', 0.24);
    }
    // 창의 보랏빛이 바닥으로
    for (const w of WINS) { const m = w.x + w.w / 2, col = w.x < 340 || w.x > 700 ? '#8f78ff' : '#7a86ff';
      shaft(c, m, F + 270, 120, m + 70, F, 190, BACK_Z + 4, col, 0.13, 0, 110); pool(c, m + 60, 200, col, 0.16, 0, F, -40, 150);
      c.light({ x: m, y: F + 150, z: BACK_Z + 10, color: col, power: 2.2, radius: 300, group: 'on', dir: [0.3, -0.5, 0.8], cone: 0.2, size: 90 }); }

    // ---------- 정문: 셔터가 내려왔다 (전광판은 읽는 소품으로 따로 선다) ----------
    const gateUp = art(c, 72, 92, i => {
      i.r(0, 0, 72, 92, '#39426a').b(0, 0, 72, 20, '#4a5480', 0.25).r(4, 20, 64, 72, '#5d678f');
        for (let y = 20; y < 88; y += 4) i.r(4, y, 64, 1, '#8590ba').r(4, y + 2, 64, 1, '#4a5380').r(4, y + 3, 64, 1, '#2c3357');
      i.r(0, 20, 4, 72, '#4a5480').r(3, 20, 1, 72, '#20264a').r(68, 20, 4, 72, '#4a5480').r(68, 20, 1, 72, '#8590ba').b(4, 86, 64, 5, '#7f8ab4', 0.3)
        .r(30, 87, 12, 2, '#20264a').b(32, 80, 8, 7, '#a08a5c', 0.3).r(34, 77, 4, 3, '#c9b27c').r(35, 82, 2, 3, '#2c2434');
      // 안에서 두드린 자국 (버그도 퇴근하고 싶다)
      for (const [x, y] of [[14, 60], [22, 66], [48, 58], [55, 68]] as const) i.r(x, y, 6, 4, '#3f4874').r(x, y, 6, 1, '#2c3357').r(x + 1, y + 4, 5, 1, '#8590ba');
        i.l(18, 72, 24, 78, '#a9b3d8').l(20, 71, 26, 77, '#a9b3d8').l(50, 73, 45, 79, '#a9b3d8');
    });
    c.kit.slab(116, 146, 20, 724, F + 73, -104, { c: '#2c3357', rough: 0.7 }, 18); put(c, gateUp, 724, F, -93, { up: 0.5 }); shade(c, 724, 120, -92, -74);
    c.light({ x: 724, y: F + 150, z: -60, color: '#ffcf98', power: 2.2, radius: 220, group: 'on', dir: [0, -1, -0.25], cone: 0.3, size: 60 });

    // ---------- 안내데스크 뒤 간판 벽 ----------
    c.kit.slab(166, 172, 12, 578, F + 86, -106, { c: '#3a2b34', rough: 0.7 }, 16);
    const back = art(c, 106, 112, i => { for (let x = 0; x < 106; x += 4) i.r(x, 0, 3, 112, x % 12 ? '#6b4d42' : '#75564a').r(x, 0, 1, 112, '#86655a')
      .r(x + 3, 0, 1, 112, '#2c1f2a'); i.r(0, 0, 106, 2, BRASS).r(0, 110, 106, 2, '#2c1f2a').r(6, 26, 94, 44, '#2a1f30').f(6, 26, 94, 44, '#4d3a40'); });
    put(c, back, 578, F, -99.5, { up: 0.5 });
    const logo = art(c, 92, 44, i => i.r(0, 0, 1, 1, '#2a1f30'), i => { const k = '#ffe2b4', o = '#ffb070';
      i.path([[16, 5], [8, 15], [12, 15], [12, 26], [21, 26], [21, 15], [25, 15], [16, 5]], o, 2).r(12, 30, 11, 2, o).r(14, 34, 7, 2, o).ko(34, 9, 'l DEPLOY', k)
      .t(35, 26, 'SINCE 1998', '#c99a78'); }, 2.3);
    put(c, logo, 578, F + 62, -98); bloom(c, 578, F + 98, -94, 220, 130, '#ffb878', 0.26);
    c.light({ x: 578, y: F + 176, z: -78, color: '#ffc98a', power: 3, radius: 260, group: 'on', dir: [0, -1, -0.12], cone: 0.2, size: 150 });
      c.kit.box(158, 4, 14, 578, F + 176, -92, { c: '#2a2030' }).box(150, 2, 8, 578, F + 173.4, -90, { c: '#ffd7a0', glow: 3 });

    // ---------- 출입 게이트 (G 자리의 유리 날개) ----------
    const gate = (ok: boolean) => art(c, 20, 30, i => i.b(0, 0, 20, 30, '#8a95ba', 0.35, 0.5).r(0, 0, 20, 2, '#8f9ac0').r(3, 5, 14, 9, '#141830').r(3, 18, 14, 1, '#5a6590')
      .d(1, 16, 18, 13, '#39426a', 0, 0.6), i => ok ? i.r(5, 9, 8, 1, '#8fd8e8')
      .g(11, 7, ['o..', 'oo.', 'ooo', 'oo.', 'o..'], { o: '#8fd8e8' }) : i.l(7, 7, 12, 12, '#fab387').l(12, 7, 7, 12, '#fab387'), 2);
    for (const [x, ok] of [[336, true], [656, false]] as const) { const g = gate(ok);
      for (const s of ok ? [-1, 1] : [-1]) { c.kit.box(26, 44, 20, x + s * 30, F + 22, -96, { c: '#39426a', rough: 0.5 }); put(c, g, x + s * 30, F, -84, { up: 0.5 });
      } c.kit.box(5, 50, 4, x, F + 25, -84, { c: '#7f8cba', rough: 0.4 }); }

    // ---------- 중이층 아래: 4층과 5층 사이에 선 승강기 ----------
    const lift = art(c, 56, 52, i => { i.b(0, 0, 56, 52, '#6d7699', 0.1, 0.5).r(4, 4, 48, 48, '#808bb0').r(27, 4, 2, 48, '#23294a').r(4, 4, 1, 48, '#b7c0e0')
      .r(29, 4, 1, 48, '#b7c0e0').d(5, 22, 21, 30, '#5f6a92', 0.1, 0.7).d(30, 22, 21, 30, '#5f6a92', 0.1, 0.7).r(0, 50, 56, 2, '#171b2e'); });
    const panel = art(c, 20, 32, i => i.b(0, 0, 20, 32, '#39426a').r(1, 2, 18, 11, '#0f1222').r(7, 17, 6, 4, '#8f9cd0').r(7, 23, 6, 4, '#8f9cd0'),
      i => i.t(2, 5, '4-5F', '#fab387').r(8, 18, 4, 2, '#ffd9b0'), 2.2);
    for (const x of [996, 1132]) put(c, lift, x, F, BACK_Z + 6, { up: 0.6 }); put(c, panel, 1064, F + 21, BACK_Z + 6, { up: 0.6 });
      bloom(c, 1064, F + 61, BACK_Z + 10, 80, 50, '#fab387', 0.25);
    for (const x of [976, 1060, 1150]) { c.kit.box(14, 2.5, 12, x, F + 94.6, -50, { c: '#ffd7a0', glow: 3 });
      c.light({ x, y: F + 92, z: -50, color: '#ffcb90', power: 2.3, radius: 200, group: 'on', dir: [0, -1, -0.1], cone: 0.42 });
      shaft(c, x, F + 94, 14, x, F, 104, -50, '#ffcb90', 0.17); pool(c, x, 120, '#ffc07a', 0.26, 0, F, -46, 90); }
    for (const x of [944, 1200]) c.kit.slab(12, 96, 12, x, F + 48, -96, { c: STONE, rough: 0.5 }, 16);
    // 다리 위 난간 (뒤쪽)
    const rail = art(c, 48, 24, i => { i.r(0, 0, 48, 2, '#8a7560').r(0, 0, 48, 1, '#c7ab86').r(0, 2, 2, 22, '#4d5680').r(24, 2, 1, 22, '#4d5680')
      .r(0, 22, 48, 2, '#39426a'); i.d(3, 3, 20, 18, '#4a5a98', 0.22, 0.05).d(26, 3, 21, 18, '#4a5a98', 0.22, 0.05); });
    const zR = -72; for (let x = 930, u = unit(zR); x < 1214; x += 48 * u) put(c, rail, x, F + 128, zR, { left: true });
    // 다리 뒤 벽: 층별 안내 큰 판
    const big = art(c, 100, 82, i => { i.r(0, 0, 100, 82, '#1a1f38').f(0, 0, 100, 82, BRASS).r(2, 2, 96, 13, '#2c3458');
      FLOORS.forEach(([f, n], k) => { const x = k < 6 ? 5 : 53, y = 19 + (k % 6) * 10, on = k === 9; if (on) i.r(x - 2, y - 2, 46, 11, '#4a3440');
      i.t(x, y + 1, f, on ? '#ffe2b4' : '#8f9fd8').ko(x + 10, y, n, on ? '#ffe2b4' : '#a9b2d8'); }); }, i => i.ko(-1, 4, 'm 층별 안내', '#ffd9a0'), 1.4);
    put(c, big, 1290, F + 168, BACK_Z + 4, { up: 0.5, self: 0.16 }); c.light({ x: 1290, y: F + 300, z: BACK_Z + 40, color: '#ffd0a0', power: 2, radius: 220, group: 'on',
      dir: [0, -1, -0.4], cone: 0.3, size: 60 });
    // 전광판: 장애 소식이 멈추지 않는다
    const tick = art(c, 172, 18, i => i.b(0, 0, 172, 18, '#14172a', 0.2).r(3, 3, 166, 12, '#0b0d18'), i => i.t(6, 4, 'LOGIN 500 * PAY 502', '#ffb464', 2), 2);
    put(c, tick, 1068, F + 218, BACK_Z + 5); bloom(c, 1068, F + 232, BACK_Z + 9, 330, 80, '#ffb050', 0.2);
      c.light({ x: 1068, y: F + 226, z: BACK_Z + 30, color: '#ffb464', power: 1.2, radius: 190, group: 'on', size: 220 });

    // ---------- 고리 등 (안내데스크 위) ----------
    const ring = art(c, 96, 26, i => i.o(48, 13, 47, '#1a1d34', 44, 0.24).o(48, 16, 30, '#1a1d34', 27, 0.24), i => i.o(48, 12, 46, '#e8ecff', 45, 0.24)
      .o(48, 16, 29, '#ffe6c4', 28, 0.24), 2.2);
    const yR = F + 232; put(c, ring, 612, yR, -60); for (const x of [-44, 0, 44]) c.kit.box(1.4, c.ceilY - yR - 14, 1.4, 612 + x, (c.ceilY + yR + 14) / 2, -60,
      { c: '#2a2e4c' });
    bloom(c, 612, yR + 18, -56, 250, 110, '#dfe4ff', 0.2); c.light({ x: 612, y: yR + 6, z: -30, color: '#e4e6ff', power: 3, radius: 420, group: 'lamp', size: 120,
      dir: [0, -1, 0.05], cone: 0.4 }); c.light({ x: 612, y: yR + 20, z: -40, color: '#e4e6ff', power: 1, radius: 200, group: 'lamp', size: 100, dir: [0, 1, 0], cone: 0 });
    shaft(c, 612, yR, 130, 612, F, 290, -40, '#dfe4ff', 0.1, -1); pool(c, 612, 330, '#dfe4ff', 0.16, -1);
    lamp(c, 160, { kind: 'can', color: '#ffd9a8', power: 2, cone: 0.72, beam: 0.09 }); lamp(c, 432, { kind: 'can', color: '#ffd9a8', power: 2, cone: 0.72, beam: 0.09 });
      lamp(c, 816, { kind: 'can', color: '#ffd9a8', power: 2, cone: 0.72, beam: 0.09 });
      lamp(c, 1300, { kind: 'can', color: '#ffd9a8', power: 2.6, cone: 0.62, beam: 0.1 });

    // ---------- 작은 것들 ----------
    glassEdge(c); entry(c, '#5a6690'); joists(c, 144, '#323a5e', 12); exitLamp(c, 1330, F + 118); clockFace(c, 920, F + 236, BACK_Z + 32, 11, 48);
      fireBox(c, 1290, F + 40, true);
    plantArt(c, 92, F, -96, 46, '#4a5276', '#2f6256'); plantArt(c, 806, F, -84, 40, '#4a5276', '#2f6256'); plantArt(c, 1330, F, -92, 44, '#4a5276', '#356a58');
    const sofa = art(c, 58, 20, i => i.b(3, 0, 52, 11, '#5a4a78', 0.2).b(0, 5, 7, 13, '#665488').b(51, 5, 7, 13, '#665488').b(7, 9, 44, 7, '#705e94', 0.25)
      .r(28, 1, 1, 14, '#40345c').r(3, 18, 3, 2, '#1a1626').r(52, 18, 3, 2, '#1a1626'));
    put(c, sofa, 268, F, -88); shade(c, 268, 90, -88, -72); put(c, sofa, 856, F, -88, { flip: true }); shade(c, 856, 90, -88, -72);
    // 우산 꽂이 (젖은 우산)
    put(c, art(c, 14, 26, i => i.l(4, 1, 5, 15, '#3a4a80', 2).l(8, 3, 8, 15, '#7a4a68', 2).r(3, 0, 1, 4, '#8a6a48').r(9, 1, 2, 1, '#8a6a48').b(1, 13, 12, 13, '#5a6488')),
      206, F, -84);
    foreground(c, [470, 1080, 1290]);
  },
};
