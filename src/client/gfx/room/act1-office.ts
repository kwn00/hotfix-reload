// 1F · 오픈 오피스: 모두 퇴근했는데 모니터마다 99% 에서 멈춘 배포 막대가 똑같이 떠 있다. 큰 것 = 불 켜진 집중 부스와 칸반 벽 · '무사고 0일'.
// 내 모니터(19열) · 반납 확인서(31열) · 쪽지(42열)는 읽는 소품이 따로 선다: 그 자리의 책상 위를 비워 둔다.
import { MOODS } from './moods.ts';
import { BACK_Z, type Dress, type DressCtx } from './types.ts';
import { art, bloom, body, face, lamp, paper, pool, put, shade, shaft, tone, unit } from './act1-paint.ts';
import { carton, catArt, chairArt, cityNear, clockFace, deploy99, duckArt, entry, eWindow, exitLamp, fireBox, foreground, hangCables, joists, monitorArt, neon, notes,
  pizzaArt, plantArt } from './act1-props.ts';

const WALL = '#45426a', WOOD = '#a5805e';
const WINS = [64, 224, 384].map(x => ({ x, y: 80, w: 144, h: 192 })).concat([1120, 1248].map(x => ({ x, y: 160, w: 112, h: 112 })));
const NOTE = ['#9a86c9', '#6f93c9', '#6fa8a4', '#c99a7c'];

export const office: Dress = {
  mood: { ...MOODS.office, fog: '#0c0b18', ambient: [0.044, 0.042, 0.08], key: '#dcdcff', keyPower: 1.3, rim: '#a794ff', rimPower: 0.9, exposure: 1.16,
    lift: [0.01, 0.006, 0.028], gain: [1.03, 0.99, 1], sat: 1.1, reflect: 0.16, dust: '#cfd4ff' },
  floor: { kind: 'carpet', color: '#4f4a72', rough: 0.95 }, wall: { kind: 'plaster', color: WALL, trim: '#5d587f' }, ceiling: { color: '#393656' },
  platform: 'mezz', column: 'cabinet', lamp: 'panel', desk: 'office', lampColor: '#000000', lampPower: 0, sky: 'night', windows: WINS,

  solid(c, b) {
    if (b.kind === 'platform' && b.tx < 30) { // 집중 부스의 지붕
      const w = Math.round(b.w * 0.75), a = art(c, w, 24, i => {
        i.r(0, 0, w, 24, '#6a5a78').r(0, 0, w, 2, '#f0dcc0').r(0, 2, w, 1, '#5c4a52').r(0, 3, w, 14, '#83708f');
          for (let x = 0; x < w; x += 6) i.r(x, 3, 1, 14, '#5d4d6c').r(x + 1, 3, 1, 14, '#9a86a6');
        i.d(0, 11, w, 6, '#3a3050', 0, 0.7).r(0, 17, w, 7, '#262036').r(0, 17, w, 1, '#4a3f5c');
        for (let k = 0; k < 3; k++) i.r(k * 64 + 21, 6, 22, 9, '#262036').f(k * 64 + 21, 6, 22, 9, '#b9a08a');
      }, i => { ['A', 'B', 'C'].forEach((s, k) => i.t(k * 64 + 26, 8, `P${k + 1}`, '#ffd9a8').r(k * 64 + 36, 9, 3, 3, k === 1 ? '#fab387' : '#8fd8e8').r(0, 0, 0, 0, s));
        i.r(3, 21, w - 6, 1, '#ffd0a0'); }, 2.2);
      body(c, b, '#463a58', '#7d6d8c', -BACK_Z - 1, '#ffeacb'); face(c, b, a); return true;
    }
    if (b.kind === 'platform') { // 천장에서 내린 전선 선반
      const w = Math.round(b.w * 0.75), a = art(c, w, 24, i => {
        i.r(0, 0, w, 24, '#1a1c2e').r(0, 0, w, 3, '#8f9ac4').r(0, 0, w, 1, '#eef1ff').r(0, 3, w, 1, '#3a4066');
          const cab = ['#5a7fb8', '#7a5a9a', '#4f8f8c', '#a0705a', '#5a7fb8', '#6b6f96'];
        cab.forEach((k, n) => { i.r(0, 6 + n * 2, w, 2, tone(k, -0.15)).r(0, 6 + n * 2, w, 1, tone(k, 0.12)); });
          for (let x = 5; x < w; x += 23) i.r(x, 5, 2, 14, '#d8dcef').r(x, 18, 2, 1, '#6b7296');
        i.r(0, 19, w, 4, '#7f8ab4').r(0, 19, w, 1, '#b7c0e4').r(0, 22, w, 2, '#2a2e4a'); for (let x = 2; x < w; x += 8) i.r(x, 20, 4, 1, '#3a4066');
          for (const x of [0, 62, 124, w - 6]) i.r(x, 0, 6, 24, '#a9b3d8').r(x + 5, 0, 1, 24, '#4a5078').r(x + 2, 4, 2, 2, '#4a5078').r(x + 2, 17, 2, 2, '#4a5078');
      });
      body(c, b, '#2a2e4a', '#4d5478', -BACK_Z - 1, '#eef1ff'); face(c, b, a);
      for (let x = b.x0 + 3; x < b.x0 + b.w; x += 83) for (const z of [-20, -100]) c.kit.box(2.4, 200, 2.4, x, b.y0 + b.h + 95, z, { c: '#2c304a', rough: 0.6 });
      return true;
    }
    if (b.tall) { // 철제 캐비닛
      const left = b.tx < 20, a = art(c, 24, 48, i => {
        const S = left ? '#8f97bd' : '#a08fb0'; i.b(0, 0, 24, 48, S, 0.5, 0.45).r(0, 0, 24, 1, '#f3f4ff');
        for (let k = 0; k < 4; k++) i.b(2, 2 + k * 11, 20, 10, tone(S, -0.06), 0.35, 0.4).r(8, 4 + k * 11, 8, 3, '#e6e2d6').r(9, 5 + k * 11, 5, 1, '#6b6457')
          .r(8, 9 + k * 11, 8, 1, '#e8ecff').r(8, 10 + k * 11, 8, 1, '#3a3f60');
        if (left) i.r(3, 25, 5, 5, '#c99a7c').r(4, 27, 3, 1, '#6d4a38').b(2, 24, 20, 10, tone(S, -0.06), 0.35, 0.4).r(2, 32, 20, 2, '#1c1f34').r(5, 30, 9, 3, '#ddd8c8')
          .r(12, 29, 6, 3, '#c9c3b0').r(8, 26, 8, 3, '#e6e2d6');
        else i.g(4, 13, ['.eee.', 'eeeee', 'ekeke', 'eeeee', '.eee.'], { e: '#94c9c2', k: '#23273c' }).r(16, 26, 4, 4, '#c98aa8').r(5, 36, 5, 3, '#6f93c9');
        i.r(0, 46, 24, 2, '#2a2d48');
      });
      body(c, b, left ? '#535a80' : '#5e5272', left ? '#b9c1e4' : '#c4b6d4', 54, '#f3f4ff'); face(c, b, a); shade(c, b.cx, 40, 0, 12);
      carton(c, b.cx - 4, b.y0 + b.h, -44, 15, 9, '#7a6248'); return true;
    }
    // 책상 (한 칸): 노트북 · 물건은 막히지 않는다
    const n = [6, 13, 21, 29, 40].indexOf(b.tx), P = ['#5a6da0', '#7a6aa8', '#4f8a8c', '#5a6da0', '#7a6aa8'][Math.max(0, n)], a = art(c, 24, 24, i => {
      i.r(0, 0, 24, 24, '#2a2c46').r(0, 0, 24, 3, '#e8cfa6').r(0, 0, 24, 1, '#fff1d6').r(0, 3, 24, 1, '#5c4433').b(1, 4, 13, 18, P, 0.25, 0.4)
        .r(2, 16, 11, 5, tone(P, -0.18));
      i.b(14, 4, 9, 6, WOOD, 0.3).b(14, 10, 9, 6, WOOD, 0.25).b(14, 16, 9, 6, WOOD, 0.2); for (const y of [6, 12, 18]) i.r(17, y, 3, 1, '#f3e2c4');
        i.r(0, 22, 24, 2, '#171726');
      if (n === 0) i.r(3, 6, 6, 5, '#d8d4c6').r(4, 8, 4, 1, '#6b6457'); if (n === 1) i.g(4, 7, ['.o.', 'ooo', 'o.o'], { o: '#e6c9f5' });
        if (n === 3) i.r(3, 6, 4, 4, '#c99a7c').r(8, 7, 4, 4, '#94c9c2'); if (n === 4) i.r(4, 7, 7, 2, '#e8dcff').r(4, 10, 4, 1, '#c4b2ec');
    });
    body(c, b, '#6e5642', '#c7a883', 60, '#fff1d6'); face(c, b, a); shade(c, b.cx, 40, 0, 12);
    const col = '#8ea2f5', lap = art(c, 17, 12, i => i.b(1, 0, 15, 10, '#2c3150', 0.3).r(0, 10, 17, 2, '#8f97bd'), i => deploy99(i, 2, 1, 13, 8), 1.3);
    put(c, lap, b.cx - 2, b.y0 + b.h, -40); c.light({ x: b.cx, y: b.y0 + b.h + 8, z: -30, color: col, power: 0.9, radius: 120, group: 'on', dir: [0, 0, 1], cone: 0 });
      bloom(c, b.cx - 2, b.y0 + b.h + 8, -34, 70, 56, col, 0.15);
    if (n === 1) put(c, duckArt(c), b.cx + 10, b.y0 + b.h, -28); if (n === 4) put(c, art(c, 7, 7, i => i.b(0, 0, 5, 7, '#d8dcef').r(5, 2, 2, 3, '#d8dcef')), b.cx + 11,
      b.y0 + b.h, -28); return true;
  },

  build(c: DressCtx) {
    const F = c.floorY, W = c.W;
    // ---------- 벽: 아래는 세로 흡음 패널, 위는 회벽 ----------
    const up = [0, 1].map(v => art(c, 72, 48, i => { i.r(0, 0, 72, 48, WALL).r(0, 0, 72, 1, tone(WALL, 0.1)).r(71, 0, 1, 48, tone(WALL, -0.35));
      for (let k = 0; k < 8; k++) i.r((k * 23 + v * 31) % 64, (k * 17 + v * 11) % 45, 5, 1, tone(WALL, k % 2 ? 0.07 : -0.1)); }));
    paper(c, up, 32, W - 32, F + 76, F + 320, { holes: WINS.map(w => ({ ...w, y: F + w.y })) });
    const felt = art(c, 48, 44, i => { for (let x = 0; x < 48; x += 6) { const t = [0, -0.1, 0.05, -0.16][(x / 6 * 3) % 4], k = tone('#544f7e', t);
      i.r(x, 0, 6, 44, k).r(x, 0, 1, 44, tone(k, 0.14)).r(x + 5, 0, 1, 44, tone(k, -0.45)); } i.r(0, 0, 48, 2, '#8a7a94').r(0, 2, 48, 1, '#2a2844'); });
    paper(c, [felt], 32, W - 32, F + 8, F + 76, { up: 0.25, holes: [] });
    // 창의 도시 빛과 창가 난방기
    for (const w of WINS) { const m = w.x + w.w / 2; shaft(c, m, F + w.y + w.h, w.w, m + 90, F, w.w + 70, BACK_Z + 5, '#7f6cf5', 0.13, 0, 110);
      pool(c, m + 84, 200, '#7a68f0', 0.13); c.light({ x: m, y: F + w.y + 70, z: BACK_Z + 12, color: '#7f70f5', power: 1.9, radius: 280, group: 'on',
      dir: [0.35, -0.6, 0.7], cone: 0.25, size: 90 }); }
    cityNear(c, [[-60, 1], [180, 0], [360, 2], [1040, 0], [1250, 1]]); neon(c, 210, F + 150, 40, 18, '#74c7ec', i => i.f(0, 0, 40, 18, '#74c7ec')
      .t(5, 4, '24H', '#c8f0ff', 2)); neon(c, 440, F + 190, 30, 19, '#c98cff', i => i.f(0, 0, 30, 19, '#c98cff').ko(7, 6, 's 라면', '#ffd0f0'));
      neon(c, 1290, F + 200, 14, 40, '#fab387', i => i.f(0, 0, 14, 40, '#fab387').t(4, 4, 'P', '#ffd9b0', 2).r(4, 20, 6, 2, '#fab387').r(4, 26, 6, 2, '#fab387'));
    for (const w of WINS) eWindow(c, w);
    const blind = art(c, 92, 40, i => { for (let y = 0; y < 40; y += 3) i.r(0, y, 92, 2, y % 2 ? '#3a3860' : '#444270').r(0, y, 92, 1, '#575488');
      i.r(12, 0, 1, 40, '#23223c').r(78, 0, 1, 40, '#23223c'); });
    put(c, blind, 136, F + 208, BACK_Z + 3); put(c, blind, 456, F + 208, BACK_Z + 3);

    // ---------- 창가 책상 줄: 밤새 켜진 모니터 ----------
    const zD = -84, bench = art(c, 96, 24, i => { i.r(0, 0, 96, 3, '#8a705a').r(0, 0, 96, 1, '#b3957a').r(0, 3, 96, 1, '#241f34');
      for (const x of [2, 47, 92]) i.r(x, 4, 2, 20, '#2c2e4a').r(x, 4, 1, 20, '#454868');
      i.b(8, 5, 14, 17, '#4a4768', 0.15).r(12, 9, 6, 1, '#7f7ca4').r(12, 14, 6, 1, '#7f7ca4').b(70, 5, 14, 17, '#4a4768', 0.15).r(74, 9, 6, 1, '#7f7ca4')
      .sag(30, 4, 44, 4, 5, '#1a1a2c'); });
    const mon = monitorArt(c, 24, 19), wide = monitorArt(c, 34, 19), off = art(c, 24, 19, i => i.b(0, 0, 24, 15, '#23273c', 0.3).r(1, 1, 22, 12, '#0f111e')
      .l(4, 11, 13, 2, '#1c2036').r(10, 15, 4, 3, '#23273c').r(7, 18, 10, 1, '#2e3350'));
    const seat = chairArt(c, '#55608f'), seat2 = chairArt(c, '#6a5688'), desks: [number, (0 | 1 | 2 | 3 | 4 | 5 | 6)[]][] = [[136, [0, 5]], [300, [6, 2]], [464, [1, 3]],
      [1190, [4, 0]], [1344, [6]]];
    for (const [x, m] of desks) {
      put(c, bench, x, F, zD, { up: 0.5 }); c.kit.slab(96 * unit(zD), 1.6, 32, x, F + 23.4 * unit(zD), zD - 16, { c: '#75604e', rough: 0.6 }, 20);
        shade(c, x, 140, zD - 6, zD + 14);
      m.forEach((k, n) => { const mx = x - 38 + n * 70, on = k !== 5; put(c, k === 5 ? off : k === 6 ? wide : mon, mx, F + 24 * unit(zD), zD - 8, { up: 0.2 });
        if (on) { const col = '#8ea2f5'; c.light({ x: mx, y: F + 52, z: zD + 14, color: col, power: 1.7, radius: 150, group: 'on', dir: [0, -0.4, 1], cone: 0 });
        bloom(c, mx, F + 52, zD - 2, 110, 90, col, 0.2); pool(c, mx, 110, col, 0.17, 0, F, -46, 70); } });
      put(c, x % 3 ? seat : seat2, x + 6, F, -66, { flip: x % 2 === 0 });
    }
    const dTop = F + 24 * unit(zD); put(c, catArt(c), 300, dTop, zD + 2, { up: 0.6 }); put(c, pizzaArt(c), 356, dTop, zD + 2, { up: 0.6 });
      put(c, duckArt(c), 136, dTop, zD + 2, { up: 0.5 });
    const stand = art(c, 16, 22, i => i.r(1, 20, 9, 2, '#4a3f5c').l(5, 19, 3, 11, '#6b5f80').l(3, 11, 9, 3, '#6b5f80').b(6, 2, 9, 5, '#8a6a58', 0.3),
      i => i.r(7, 7, 7, 1, '#ffd9a0'), 3);

    // ---------- 집중 부스 셋 ----------
    const zB = -70, booth = [0, 1, 2].map(v => art(c, 57, 64, i => {
      i.r(0, 0, 57, 64, '#3a3050').r(0, 0, 57, 2, '#6d5d7d').r(4, 4, 49, 58, v === 1 ? '#4a3c50' : '#96704e'); const wl = v === 1 ? '#3f3550' : '#a87f58';
        for (let x = 4; x < 53; x += 7) i.r(x, 4, 7, 58, x % 2 ? wl : tone(wl, -0.08)).r(x, 4, 1, 58, tone(wl, -0.25));
      i.r(4, 44, 49, 18, tone(wl, -0.28)).r(4, 54, 49, 8, tone(wl, -0.42)).b(6, 36, 45, 3, '#d9b88c').r(8, 39, 2, 22, '#3a2c40').r(47, 39, 2, 22, '#3a2c40'); // 안쪽 책상
      if (v === 0) i.b(18, 27, 16, 9, '#2c3150').r(16, 35, 20, 1, '#8f97bd').b(38, 31, 5, 5, '#d8dcef').b(9, 45, 12, 5, '#6f5b98').r(14, 50, 2, 10, '#2a2438');
        if (v === 1) i.l(20, 24, 24, 36, '#5c4a60').r(26, 33, 12, 3, '#8a7a94');
        if (v === 2) { i.b(12, 14, 20, 14, '#ddd8c8'); notes(i, 14, 16, 6, 3, NOTE, 5, 4);
        i.b(36, 29, 8, 7, '#7a8fc0').b(28, 44, 13, 6, '#6f5b98').r(33, 50, 2, 10, '#2a2438'); }
      // 유리문: 틀과 비스듬한 반사
      i.r(27, 3, 3, 60, '#2a2440').r(27, 3, 1, 60, '#7a6a90').r(25, 32, 1, 9, '#e8d3b0');
        for (const x of [8, 34]) for (let k = 0; k < 14; k++) i.p(x + 14 - k, 8 + k, '#e9d6bc').p(x + 17 - k, 8 + k, '#c9b098'); i.r(0, 62, 57, 2, '#1c1830');
    }, v === 0 ? i => deploy99(i, 19, 28, 14, 7) : undefined, 1.3));
    // 첫 칸은 내 자리: 스탠드가 켜진 책상, 뒤로 밀린 의자. 모니터(읽는 소품) 자리는 비워 둔다
    const nook = art(c, 57, 64, i => { i.r(0, 0, 57, 64, '#5a4a6e'); for (let x = 0; x < 57; x += 6) i.r(x, 0, 6, 64, x % 4 ? '#5a4a6e' : '#54456a')
      .r(x, 0, 1, 64, '#453a5a'); i.r(0, 0, 57, 2, '#3a3050').d(0, 44, 57, 20, '#2f2646', 0.1, 0.8); notes(i, 6, 10, 5, 3, NOTE, 5, 5);
      i.r(34, 8, 14, 11, '#cfc8b8').r(35, 9, 12, 7, '#7fa3d0').r(35, 13, 12, 3, '#6fa38c').r(38, 20, 6, 5, '#e4d5b8'); });
    put(c, nook, 651, F, BACK_Z + 3, { up: 0.4 });
    const mine = art(c, 48, 24, i => { i.r(0, 0, 48, 3, '#b8966e').r(0, 0, 48, 1, '#e0c093').r(0, 3, 48, 1, '#33263a').r(2, 4, 2, 20, '#3a3450').r(44, 4, 2, 20, '#3a3450')
      .b(32, 4, 12, 18, '#6a5a86', 0.2); for (const y of [6, 12, 18]) i.r(36, y, 4, 1, '#c9b8e0'); });
    put(c, mine, 640, F, -80, { up: 0.6 }); c.kit.slab(48 * unit(-80), 1.6, 34, 640, F + 23.4 * unit(-80), -97, { c: '#a8865e', rough: 0.6 }, 16);
      shade(c, 640, 80, -84, -64); put(c, stand, 664, F + 24 * unit(-80), -86, { flip: true }); put(c, chairArt(c, '#5f78b8'), 688, F, -58, { up: 0.5 });
    c.light({ x: 656, y: F + 66, z: -74, color: '#ffb86b', power: 3, radius: 190, group: 'on', dir: [-0.15, -1, 0.25], cone: 0.1 });
      bloom(c, 652, F + 54, -72, 130, 100, '#ffb86b', 0.36); pool(c, 650, 140, '#ffb873', 0.36, 0, F, -34, 90);
    booth.forEach((a, k) => { if (!k) return; const x = 651 + k * 85.2, on = k === 2; put(c, a, x, F, zB, { up: 0.4, self: on ? 0.12 : 0 });
      if (on) { c.light({ x, y: F + 88, z: zB + 16, color: '#ffc58a', power: 3, radius: 190, group: 'on', dir: [0, -1, 0.25], cone: 0.15, size: 50 });
      bloom(c, x, F + 52, zB + 6, 120, 120, '#ffb873', 0.3); pool(c, x, 130, '#ffb873', 0.34, 0, F, -34, 90); } });
    c.kit.box(4, 96, 48, 607, F + 48, -94, { c: '#3a3050', rough: 0.8 }).box(3, 96, 48, 693, F + 48, -94, { c: '#3a3050', rough: 0.8 })
      .box(4, 96, 48, 865, F + 48, -94, { c: '#3a3050', rough: 0.8 });

    // ---------- 칸반 벽 · 무사고 0일 ----------
    const board = art(c, 122, 86, i => {
      i.r(0, 0, 122, 86, '#7f86a8').r(1, 1, 120, 84, '#c4c8da').r(1, 1, 120, 1, '#eef0fa').r(1, 62, 120, 23, '#b6bad0');
        const H = ['s 할 일', 's 진행 중', 's 검토', 's 배포 완료'], X = [3, 31, 62, 84];
      X.forEach((x, k) => { if (k) i.r(x - 2, 4, 1, 78, '#8f95b4'); i.ko(x + (k === 2 ? 2 : 1), 6, H[k], k === 3 ? '#85344c' : '#3a3f60'); });
        i.r(3, 15, 116, 1, '#6b7296');
      notes(i, 4, 19, 18, 3, NOTE, 7, 6); notes(i, 33, 19, 8, 3, NOTE, 7, 6); notes(i, 62, 19, 3, 2, NOTE, 7, 6);
      i.r(88, 24, 24, 20, '#e8c9a8').r(88, 24, 24, 2, '#f8e4cc').t(90, 29, 'FRI', '#6d3a30').t(90, 36, '23:47', '#6d3a30').r(99, 22, 3, 3, '#85344c');
        i.path([[84, 58], [92, 52], [100, 60], [108, 50], [116, 58]], '#85344c').ko(92, 64, 'l ?', '#85344c');
    });
    c.kit.box(200, 142, 4, 966, F + 135, BACK_Z + 3, { c: '#2a2844', rough: 0.7 }); put(c, board, 966, F + 68, BACK_Z + 6, { up: 0.6, self: 0.05 });
    c.kit.box(190, 4, 10, 966, F + 214, BACK_Z + 22, { c: '#2a2844' }).box(180, 2, 6, 966, F + 211.4, BACK_Z + 22, { c: '#ffe2b8', glow: 3 });
      c.light({ x: 966, y: F + 210, z: BACK_Z + 34, color: '#ffdcb0', power: 2.8, radius: 230, group: 'on', dir: [0, -1, -0.3], cone: 0.2, size: 170 });
      bloom(c, 966, F + 170, BACK_Z + 12, 280, 120, '#ffd0a0', 0.16);
    const safe = art(c, 92, 26, i => i.b(0, 0, 92, 26, '#262440', 0.2).r(48, 4, 40, 18, '#0d0e1a'), i => i.ko(6, 8, 'l 무사고', '#e6defa').ko(57, 8, 'l 0일', '#fab387')
      .f(0, 0, 92, 26, '#5a5080'), 1.7);
    c.kit.box(2, 40, 2, 920, F + 284, BACK_Z + 6, { c: '#1a1a2c' }).box(2, 40, 2, 1012, F + 284, BACK_Z + 6, { c: '#1a1a2c' }); put(c, safe, 966, F + 226, BACK_Z + 8);
      bloom(c, 990, F + 246, BACK_Z + 12, 170, 90, '#fab387', 0.2);

    // ---------- 한 선배의 빈 책상과 이삿짐 (31열) ----------
    const bare = art(c, 58, 23, i => { i.r(0, 0, 58, 3, '#a58a70').r(0, 0, 58, 1, '#c9ae90').r(0, 3, 58, 1, '#2b2238').r(2, 4, 2, 19, '#3a3450').r(54, 4, 2, 19, '#3a3450')
      .r(4, 6, 50, 9, '#4d4870').r(4, 6, 50, 1, '#6a659a'); });
    put(c, bare, 1000, F, -82, { up: 0.6 }); c.kit.slab(58 * unit(-82), 1.6, 34, 1000, F + 22.4 * unit(-82), -99, { c: '#8f765e', rough: 0.6 }, 16);
      shade(c, 1000, 100, -84, -64); carton(c, 1056, F, -78, 24, 17, '#94724c'); carton(c, 1050, F + 25, -78, 17, 12, '#a07c52');
      c.light({ x: 1006, y: F + 120, z: -60, color: '#ffd9b0', power: 1.4, radius: 190, group: 'on', dir: [0, -1, -0.1], cone: 0.45 });
    // ---------- '나중에' 상자들 (계단 앞. 기술 부채가 걸어 나왔다) ----------
    const later = (w: number, h: number, open: boolean) => art(c, w, h, i => { const K = '#94724c';
      i.b(0, open ? 4 : 0, w, h, K, 0.2, 0.4).ko(Math.floor((w - 20) / 2), h - 11, 's 나중에', '#4a3424');
      if (open) i.cut(0, 0, w, 4).l(0, 4, 3, 0, tone(K, 0.2), 2).l(w - 2, 4, w - 5, 0, tone(K, 0.2), 2).r(2, 4, w - 4, 3, '#2a1c1c').r(5, 2, 7, 4, '#dcd6c4')
      .r(13, 3, 6, 3, '#c9c0a8'); else i.r(w / 2 - 2, 0, 4, 5, tone(K, 0.25)); });
    put(c, later(30, 21, false), 1424, F, -92, { up: 0.5 }); put(c, later(28, 22, true), 1428, F + 21 * unit(-92), -94, { up: 0.5 });
      put(c, later(26, 18, false), 1466, F, -88, { up: 0.5 }); fireBox(c, 1478, F + 58, false); shade(c, 1440, 90, -96, -76);

    // ---------- 등: 다섯 중 둘만 켜져 있다 ----------
    joists(c, 160, '#2f2c4a', 12); hangCables(c, 80, W - 60, c.ceilY + 2, 36, 6);
    const dead = (x: number) => c.kit.box(1.5, 28, 1.5, x - 20, c.ceilY - 14, -14, { c: '#23233a' }).box(1.5, 28, 1.5, x + 20, c.ceilY - 14, -14, { c: '#23233a' })
      .box(58, 4, 9, x, c.ceilY - 27, -14, { c: '#23233a' }).box(50, 2.4, 5, x, c.ceilY - 30, -14, { c: '#4a4a6c', rough: 0.6 });
    dead(176); dead(784); lamp(c, 464, { kind: 'tube', color: '#e4ecff', drop: 28, power: 2.7, cone: 0.5, beam: 0.1 });
      lamp(c, 1104, { kind: 'tube', color: '#e4ecff', drop: 28, power: 2.7, cone: 0.5, beam: 0.1 });
      lamp(c, 1392, { kind: 'tube', color: '#e4ecff', drop: 28, broken: true });

    // ---------- 작은 것들 ----------
    entry(c, '#5a5684'); exitLamp(c, 1420, F + 128); clockFace(c, 560, F + 196, BACK_Z + 3, 11, 49);
    plantArt(c, 44, F, -92, 44, '#5d587f', '#37665c'); plantArt(c, 1112, F, -92, 50, '#5d587f', '#37665c');
    // 큰 '1F' · 배관 대신 흐릿한 회사 다짐
    const motto = art(c, 60, 54, i => { i.t(0, 0, 'MOVE', '#6a659a', 3).t(0, 19, 'FAST', '#6a659a', 3).t(0, 38, 'AND..', '#4f4b78', 3); });
      put(c, motto, 736, F + 186, BACK_Z + 1.4);
    foreground(c, [250, 600, 1010, 1430]);
  },
};
