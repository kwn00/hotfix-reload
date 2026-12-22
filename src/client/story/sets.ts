// 그림판 장면들: 방으로 세울 수 없는 자리를 점으로 그린다. 이름은 Shot.set.
// watch 손목의 스톱워치 · glass 비상함 유리 · lift 엘리베이터 안 · booth · boothgo 옥상 통신실 (되돌리기 전 · 되돌리는 중) · tower 건물 밖 · desk 신입의 책상(밤) · deskday (월요일 아침) · morning 옥상의 해돋이 · cellar 레거시 지하실 · pane 6F 의 큰 창 · liftopen 열린 엘리베이터(방 8 에 붙인다)
import { FLOOR, MH, MW, type Paint, type SetDef } from './matte.ts';


const CX = MW / 2;
const cube = (r: number, l: number, u: number, d: number, f: number): SetDef['cube'] => { const g = (k: number): [number, number, number] => [k, k, k * 1.15];
  return [g(r), g(l), g(u), g(d), g(f), g(f * 0.4)]; };
const noise = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };

// ---------- 손목 ----------
const SLEEVE = ['#7aa0ee', '#5478d0', '#3c5caa', '#2c4384', '#1f2b58', '#151a38'], SKIN = ['#f0c4a0', '#e0a482', '#c4806a', '#965854', '#663a48', '#3e2434'];
/** 가로로 누운 둥근 팔. 위에서 빛을 받는다 */
const roundArm = (p: Paint, x0: number, x1: number, y0: (x: number) => number, y1: (x: number) => number, ramp: readonly string[], fold = 0) => {
  p.shade(x0, 0, x1 - x0, MH, ramp, (_u, _v, x, y) => { const a = y0(x), b = y1(x); if (y < a || y > b) return -1; const v = (y - a) / (b - a);
    return Math.min(1, Math.max(0, Math.abs(v - 0.28) * 1.25 + (fold ? 0.16 * Math.sin(x * 0.16 + v * 5) * Math.sin(x * 0.043) : 0))); });
};
const watch: SetDef = {
  cube: cube(0.3, 0.2, 0.6, 0.1, 0.4), rim: '#ff4060',
  still(p) {
    p.shade(0, 0, MW, MH, ['#2a1222', '#1d0d1c', '#130a16', '#0a0710'], (u, v) => 0.25 + Math.hypot(u - 0.62, (v - 0.1) * 0.6) * 1.1);
    for (let i = 0; i < 26; i++) { const x = noise(i, 1) * MW, y = noise(i, 2) * MH * 0.5; p.rect(x, y, 2 + noise(i, 3) * 5, 1, '#3d1a2c'); }
    roundArm(p, 0, 156, x => 58 - x * 0.02, x => 122 + x * 0.01, SLEEVE, 1);                     // 소매
    p.shade(150, 52, 12, 76, SLEEVE, (u, v) => (Math.floor(u * 12) % 3 === 0 ? 0.85 : 0.25 + Math.abs(v - 0.28)));   // 소맷부리
    roundArm(p, 162, 262, x => 63 - Math.sin((x - 162) / 34) * 2, x => 116 - Math.sin((x - 162) / 30) * 3, SKIN);     // 손목
    roundArm(p, 262, 330, x => 58 - Math.sin((x - 262) / 22) * 4, x => 120 - (x - 262) * 0.12, SKIN);                // 손등
    for (let i = 0; i < 4; i++) { const y = 64 + i * 13; p.shade(322, y, 26 - Math.abs(i - 1) * 3, 12, SKIN, (_u, v) => 0.15 + Math.abs(v - 0.3) * 1.2);
      p.line(300, y + 12, 346, y + 12, '#7a4650'); } // 말아 쥔 손가락
    // 시곗줄 · 몸통 · 위의 단추
    p.shade(164, 57, 76, 66, ['#565c87', '#333a63', '#232748', '#14162c'], (_u, v) => 0.15 + Math.abs(v - 0.3) * 1.2);
    for (let x = 166; x < 240; x += 5) p.rect(x, 58, 1, 64, '#171a33');
    p.rect(168, 50, 68, 80, '#0c0d18').rect(170, 52, 64, 76, '#7f89a6').rect(172, 54, 62, 74, '#454c70').rect(174, 56, 56, 68, '#232844').rect(170, 52, 64, 1, '#d4dcf2')
      .rect(170, 53, 1, 74, '#a9b2cf').rect(234, 76, 5, 12, '#0c0d18').rect(234, 78, 3, 8, '#7f89a6').rect(234, 98, 5, 12, '#0c0d18').rect(234, 100, 3, 8, '#7f89a6');
    p.num('1', 178, 58, 1, '#7f89a6', 0).rect(198, 59, 26, 1, '#5c6488');
  },
  live(p, t) {
    // 엄지가 위에서 내려와 단추를 누른다 → 숫자가 가기 시작한다
    const hit = t > 0.7, run = Math.max(0, t - 0.7), sink = hit && t < 0.95 ? 3 : 0, d = Math.floor(run * 10),
      txt = `${Math.floor(d / 600)}:${String(Math.floor(d / 10) % 60).padStart(2, '0')}.${d % 10}`;
    p.rect(202, 43 + sink, 16, 9 - sink, '#0c0d18').rect(204, 44 + sink, 12, 7 - sink, '#c2c8dc').rect(204, 44 + sink, 12, 1, '#ffffff');
    p.rect(177, 64, 50, 54, '#0b1513').shade(178, 65, 48, 52, hit ? ['#7fc89a', '#5fa880', '#47886a'] : ['#4c7466', '#3a5a50', '#2c4840'], (_u, v) => v * 0.8, hit ? 0.12 : 0);
    p.num(txt, 180, 84, 2, '#0a211a', 0).scribble(182, 72, 26, '#1f4a3a', 3).scribble(182, 104, 34, '#1f4a3a', 5).scribble(182, 109, 20, '#1f4a3a', 9);
    const y = -62 + Math.min(1, Math.max(0, (t - 0.3) / 0.35)) ** 2 * 32 + sink, x = 196; // 다른 손의 엄지
    p.shade(x - 6, y - 4, 42, 78, SKIN, (u, v) => {
      const w = v > 0.82 ? Math.sqrt(Math.max(0, 1 - ((v - 0.82) / 0.18) ** 2)) : 1, c = 0.5 + (1 - v) * 0.22, half = (0.33 + (1 - v) * 0.12) * w;
      return Math.abs(u - c) > half ? -1 : 0.12 + Math.abs((u - c) / half + 0.35) * 0.55; });
    p.shade(x + 6, y + 53, 16, 17, ['#ffe9dc', '#f7cdb4', '#d9987c'], (u, v) => (Math.abs(u - 0.5) > 0.5 * Math.sqrt(Math.max(0, 1 - (v * 0.95) ** 2)) ? -1 : u * 0.9));
    p.rect(x + 2, y + 36, 24, 1, '#b8755e').rect(x + 4, y + 33, 20, 1, '#c98a70');
    if (hit) p.light(204, 90, 84, 64, '#8ff0b4', 0.34 + 0.4 * Math.max(0, 1 - run * 2));
    p.light(330, 0, 220, 130, '#ff3b5c', 0.14 + 0.2 * Math.max(0, Math.sin(t * 3)));
  },
};

// ---------- 비상함 유리 ----------
const FACE = ['...A....A....', '..BBAAABBAB..', '.ABBMMMMMBBA.', '.BMNBABBBNMB.', '.CNBBBCBBBNC.', 'NNCCBCCBCCCNN', 'MOCCtCCtCCtOM', 'LOPtkettketOL', 'NOPtkttttktON',
  'OPPuttsttttPO', '..uuttvvttu..', '....uttttu...', '..22t2uu2t22.', '.32211221122.', '3221122221123', '3221122221123'];
/** 유리에 비친 색: 제 색보다 어둡고 푸르다 */
const FACE_PAL: Record<string, string> = { A: '#6d5a62', B: '#54444e', C: '#40343f', M: '#7c86a6', N: '#515a78', O: '#363c56', P: '#282c42', L: '#62c8e8', t: '#b09090',
  u: '#8f7078', v: '#6a5060', s: '#c4a09a', k: '#120e1c', e: '#d8dcea', 1: '#5878b8', 2: '#42609e', 3: '#2f4678' };
/** '비상함' */
const HANGUL = ['#..#..#.....#...#......####..#.', '####..#....#.#..##....######.##', '#..#..#...#...#.#......#..#..#.', '####..#..................##..#.',
  '......#.....####.......#######.', '......#....#....#......#.....#.', '......#.....####.......#######.'];
const GUN = ['mmmmmmmmmmmmmm.', 'nnnnnnnnnnnnnnm', 'dDDDDDDDDDDDDDd', 'dddddddddddddd.', '.ddDd..d.......', '.dDDd.dd.......', '.dDDdd.........', '.dDDd..........',
  '.dDDd..........', '.kkkk..........'];
const glass: SetDef = {
  cube: cube(0.2, 0.2, 0.4, 0.1, 0.3), rim: '#ff4060',
  still(p) {
    p.shade(0, 0, MW, MH, ['#3a4164', '#2b3150', '#1f233c', '#141728'], (u, v) => 0.2 + Math.hypot(u - 0.5, v - 0.4) * 1.3);
    for (let y = 6; y < MH; y += 22) p.rect(0, y, MW, 1, '#171a2e').rect(0, y + 1, MW, 1, '#3b4266');
    for (let x = 14; x < MW; x += 44) for (let y = 6; y < MH; y += 22) p.rect(x + (Math.floor(y / 22) % 2) * 22, y, 1, 22, '#171a2e');
    const x = CX - 78, y = 12; // 빨간 상자
    p.rect(x - 4, y - 4, 164, 126, '#12060c')
      .shade(x - 2, y - 2, 160, 122, ['#c8485a', '#a42c40', '#7c1c30', '#501020'], (u, v) => v * 0.75 + (u > 0.97 ? 0.3 : 0) - (v < 0.02 ? 0.6 : 0))
      .rect(x + 8, y + 18, 140, 92, '#4a0c1a').rect(x + 10, y + 20, 136, 88, '#0c0f1c');
    p.rect(x + 30, y + 3, 96, 11, '#d8ccc8').rect(x + 30, y + 13, 96, 1, '#7a6a70').grid(HANGUL, { '#': '#8a1c30' }, x + 63, y + 5); // 이름판: 비상함
    p.shade(x + 10, y + 20, 136, 88, ['#28304c', '#1c2238', '#121627'], (_u, v) => v);
    p.grid(GUN, { m: '#aab6d8', n: '#76829f', D: '#4c5678', d: '#343c5a', k: '#222840' }, x + 16, y + 24, 2);
    for (const [a, b] of [[x + 2, y + 2], [x + 152, y + 2], [x + 2, y + 114], [x + 152, y + 114]]) p.rect(a, b, 3, 3, '#ffb0a8').rect(a + 1, b + 1, 2, 2, '#5a1020');
  },
  live(p, t, k) {
    const x = CX - 68, y = 32, near = Math.min(1, k * 1.15), cx = x + 96 - near * 16, cy = y + 60 - near * 16, r = 15 + near * 14; // 뒤에서 다가오는 더듬이 그림자
    const inside = (a: number, b: number) => a > x && a < x + 136 && b > y && b < y + 88, blob = (px: number, py: number, rr: number) => {
      for (let j = -rr; j <= rr; j++) for (let i = -rr; i <= rr; i++) if (i * i + j * j < rr * rr && inside(px + i, py + j)) p.set(px + i, py + j, '#05060d'); };
    blob(cx, cy + 6, Math.round(r)); blob(cx, cy + r * 1.7, Math.round(r * 1.35));
    for (const s of [-1, 1]) for (let i = 0; i < r * 1.5;
      i++) blob(cx + s * (r * 0.4 + i * 0.42 + Math.sin(t * 5 + i * 0.2) * 1.4), cy - r * 0.6 - i * 0.85 + (i > r ? (i - r) * 0.9 : 0), 1 + (i < 6 ? 1 : 0));
    if (near > 0.35) for (const s of [-1, 1]) p.rect(cx + s * r * 0.42 - 2, cy + 2, 4 + near * 2, 3, '#ff3b5c', 0.6);
    const breathe = Math.sin(t * 2.4) > 0 ? 0 : 1, sh = near > 0.6 && Math.floor(t * 9) % 2 ? 1 : 0;
    for (let j = 0; j < FACE.length; j++) for (let i = 0; i < 13; i++) { const c = FACE_PAL[FACE[j][i]]; if (!c) continue;
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const px = x + 14 + i * 4 + a + sh, py = y + 26 + j * 4 + b + breathe;
      if (inside(px, py) && py % 4) p.set(px, py, c); } }
    for (let b = 0; b < 88; b++) for (const [o, w] of [[96, 9], [110, 3], [30, 5]]) for (let a = 0; a < w; a++) { const q = x + o - Math.floor(b * 0.6) + a;
      if (inside(q, y + b)) p.add(q, y + b, 26, 32, 48); } // 유리의 빛줄기
    p.light(CX, 60, 190, 110, '#ff3b5c', 0.18 + 0.32 * Math.max(0, Math.sin(t * 3.4)));
  },
};

// ---------- 엘리베이터 안 ----------
const lift: SetDef = {
  cube: [[1.5, 1.9, 2.6], [0.12, 0.1, 0.1], [0.55, 0.42, 0.24], [0.1, 0.12, 0.2], [0.5, 0.6, 0.85], [0.2, 0.2, 0.3]], rim: '#ffcf7a',
  still(p) {
    p.rect(0, 0, MW, MH, '#08080f'); const x0 = CX - 96, x1 = CX + 96, top = 14;
    p.shade(x0, top, x1 - x0, FLOOR - top - 12, ['#6c7392', '#525878', '#3c4160', '#2a2d47', '#1c1e33'], (u, v) => 0.35 + Math.abs(u - 0.55) * 0.7 + v * 0.12);
    for (let x = x0; x <= x1; x += 32) p.rect(x, top, 1, FLOOR - top - 12, '#14162a').rect(x + 1, top, 1, FLOOR - top - 12, '#6a7194');
    p.rect(x0, top + 44, x1 - x0, 1, '#14162a');
    for (let i = 0; i < 26; i++) { const x = x0 + noise(i, 4) * 180, y = top + 4 + noise(i, 5) * 84; p.rect(x, y, 3 + noise(i, 6) * 7, 1, i % 2 ? '#4a5072' : '#343858');
      } // 긁힌 자국
    p.rect(x0 + 6, 80, x1 - x0 - 12, 1, '#9aa3c2').rect(x0 + 6, 81, x1 - x0 - 12, 2, '#5c6488').rect(x0 + 6, 83, x1 - x0 - 12, 1, '#1c1e33');
    for (let x = x0 + 14; x < x1; x += 40) p.rect(x, 79, 3, 6, '#3c4160'); // 손잡이
    p.poly([[x0, FLOOR - 12], [x1, FLOOR - 12], [x1 + 26, FLOOR + 10], [x0 - 26, FLOOR + 10]], '#2c2e44');
    for (let i = 0; i < 8; i++) p.line(x0 + i * 27, FLOOR - 12, x0 - 26 + i * 34, FLOOR + 9, '#1f2134'); p.rect(x0, FLOOR - 13, x1 - x0, 1, '#0c0d18');
    p.rect(0, FLOOR + 10, MW, MH, '#07070c').rect(x0 - 26, FLOOR + 10, x1 - x0 + 52, 1, '#3a3d55');
    p.poly([[x0 - 26, 0], [x0, top], [x0, FLOOR - 12], [x0 - 26, FLOOR + 10]], '#23253c'); p.poly([[x1 + 26, 0], [x1, top], [x1, FLOOR - 12], [x1 + 26, FLOOR + 10]], '#1d1f34');
    p.poly([[x0 - 26, 0], [x1 + 26, 0], [x1, top], [x0, top]], '#171829'); p.rect(CX - 44, 5, 88, 4, '#4a3a22').rect(CX - 20, 4, 40, 4, '#ffcf7a', 0.7); // 비상등만 켜져 있다
    p.rect(x1 - 30, 40, 20, 44, '#14162a').rect(x1 - 29, 41, 18, 42, '#4b5170');
    for (let i = 0; i < 9; i++) p.disc(x1 - 24 + (i % 2) * 8, 58 + Math.floor(i / 2) * 5, 1, i === 3 ? '#ffcf7a' : '#8b93b4', i === 3 ? 0.7 : 0);
    p.rect(x0 + 22, 24, 26, 20, '#8f8b86').rect(x0 + 24, 26, 22, 3, '#8a3444').scribble(x0 + 25, 32, 18, '#4a4d66', 2).scribble(x0 + 25, 35, 20, '#4a4d66', 4)
      .scribble(x0 + 25, 38, 12, '#4a4d66', 7); // 점검표
    p.light(CX, 0, 130, 70, '#ffcf7a', 0.5);
  },
  live(p, t) {
    const x1 = CX + 96; p.rect(x1 - 27, 44, 14, 8, '#0a0606').num('99%', x1 - 26, 45, 1, Math.floor(t * 2) % 2 ? '#ff9a4d' : '#7a3c1c', 0.8);
    p.light(CX + 14, FLOOR - 22, 78, 52, '#7ab8ff', 0.62 + 0.06 * Math.sin(t * 9)); // 노트북 빛
  },
};

// ---------- 옥상 통신실 ----------
const boothOf = (go: boolean): SetDef => ({
  cube: [[0.75, 1.5, 0.8], [0.18, 0.26, 0.42], [0.42, 0.62, 0.5], [0.1, 0.16, 0.12], [0.62, 0.85, 0.66], [0.2, 0.3, 0.24]], rim: '#7fe0a0',
  still(p) {
    p.rect(0, 0, MW, MH, '#05080a'); const x0 = CX - 112, x1 = CX + 142, y1 = FLOOR - 8;
    p.shade(x0, 8, x1 - x0, y1 - 8, ['#3f6a58', '#2c4c44', '#1e3434', '#142326', '#0d1519'], (u, v) => 0.2 + Math.hypot(u - 0.64, (v - 0.5) * 0.7) * 1.35);
    for (let y = 20; y < y1; y += 16) p.rect(x0, y, x1 - x0, 1, '#122024');
    // 왼쪽: 열린 문 너머의 달밤
    p.rect(x0 + 4, 18, 46, y1 - 18, '#0a0d14').shade(x0 + 8, 22, 38, y1 - 22, ['#0a1030', '#131c4a', '#263466'], (_u, v) => v * 0.9);
    p.disc(x0 + 32, 36, 5, '#f4f1dc', 0.55).disc(x0 + 34, 35, 4, '#e2dcc0', 0.5);
    for (let i = 0; i < 12; i++) p.set(x0 + 9 + noise(i, 8) * 36, 23 + noise(i, 9) * 40, '#cfd8ff', 0.4);
    for (let i = 0; i < 7; i++) { const h = 14 + noise(i, 10) * 26, x = x0 + 8 + i * 5.6; p.rect(x, y1 - h, 6, h, '#0b0f22');
      for (let k = 0; k < 5; k++) if (noise(i, k + 20) > 0.45) p.rect(x + 1 + (k % 2) * 3, y1 - h + 3 + k * 4, 1, 1, '#ffcf7a', 0.5); } p.rect(x0 + 2, 16, 3, y1 - 16, '#4a6a60')
      .rect(x0 + 49, 16, 3, y1 - 16, '#4a6a60').rect(x0 + 2, 16, 50, 3, '#5d8276');
    // 장비 선반
    for (const [x, w] of [[x0 + 62, 30], [x1 - 34, 32]] as const) { p.rect(x, 26, w, y1 - 26, '#0c1216').rect(x + 1, 27, w - 2, y1 - 28, '#1b282c');
      for (let y = 30; y < y1 - 6; y += 7) { p.rect(x + 3, y, w - 6, 5, '#263a3c').rect(x + 3, y, w - 6, 1, '#3c5a58'); } }
    // 책상 · 단말기 · 단추 두 개
    const dx = CX - 8; p.rect(dx - 8, y1 - 26, 82, 4, '#7d9a86').rect(dx - 8, y1 - 22, 82, 2, '#2c4038').rect(dx - 4, y1 - 20, 3, 20, '#22322e')
      .rect(dx + 68, y1 - 20, 3, 20, '#22322e');
    p.rect(dx + 12, y1 - 66, 50, 38, '#0a0f12').rect(dx + 13, y1 - 65, 48, 36, '#8f9c8a').rect(dx + 13, y1 - 65, 48, 1, '#d4e0c8').rect(dx + 16, y1 - 62, 42, 29, '#050c08')
      .rect(dx + 26, y1 - 29, 22, 3, '#5c6a5e'); p.rect(dx - 4, y1 - 32, 15, 6, '#1a2624').rect(dx + 1, y1 - 34, 5, 2, '#c8ffc0', 0.9); // 첫 번째 단추는 켜져 있다
    p.rect(dx - 20, y1 - 26, 14, 4, '#7d9a86').rect(dx - 20, y1 - 22, 14, 2, '#2c4038').rect(dx - 17, y1 - 35, 7, 9, '#8f9ab0').rect(dx - 16, y1 - 38, 5, 3, '#5f6a86')
      .rect(dx - 17, y1 - 35, 1, 9, '#c2cce0'); // 빈 보온병
    p.rect(dx + 62, y1 - 32, 15, 6, '#1a2624'); // 두 번째 단추
    for (let i = 0; i < 5; i++) p.line(CX - 60 + i * 30, 8, CX - 44 + i * 34, 22 + (i % 3) * 5, '#0a1012', 2);
    p.poly([[x0 - 16, FLOOR + 10], [x0, y1], [x1, y1], [x1 + 16, FLOOR + 10]], '#182420');
    for (let i = 0; i < 9; i++) p.line(x0 + i * 28, y1, x0 - 16 + i * 32, FLOOR + 9, '#101a18');
    p.rect(0, FLOOR + 10, MW, MH, '#040607').rect(x0 - 16, FLOOR + 10, x1 - x0 + 32, 1, '#3a5a4c'); p.light(dx + 37, y1 - 48, 90, 62, '#a6e3a1', 0.55);
  },
  live(p, t, k) {
    const x0 = CX - 112, x1 = CX + 142, y1 = FLOOR - 8, dx = CX - 8;
    for (let i = 0; i < 44; i++) { const a = i % 2 ? x0 + 62 : x1 - 34, on = Math.sin(t * (2 + (i % 5)) + i * 1.7) > -0.2;
      p.rect(a + 5 + (i % 6) * 3, 32 + Math.floor(i / 4) * 7, 1, 1, on ? '#a6e3a1' : '#29443a', on ? 0.7 : 0); }
    p.num('$', dx + 20, y1 - 58, 2, '#a6e3a1', 0.75); if (Math.floor(t * 2) % 2) p.rect(dx + 29, y1 - 49, 6, 2, '#a6e3a1', 0.75);
    p.scribble(dx + 20, y1 - 44, 22, '#5fae78', 6, 0.4);
    if (go) p.rect(dx + 20, y1 - 39, 34, 3, '#173524').rect(dx + 20, y1 - 39, Math.round(33 * Math.min(0.97, k * 1.4)), 3, '#a6e3a1', 0.5)
      .rect(dx + 67, y1 - 34, 5, 2, '#c8ffc0', 0.9);
    else p.num('1/2', dx + 41, y1 - 57, 1, '#5fae78', 0.5).rect(dx + 67, y1 - 34, 5, 2, '#4a6a5c');
  },
});

// ---------- 건물 밖 ----------
const tower: SetDef = {
  cube: cube(0.3, 0.3, 0.4, 0.1, 0.3), rim: '#8fb0ff',
  still(p) {
    p.shade(0, 0, MW, MH, ['#060918', '#0b1130', '#141c48', '#28305e', '#44406e'], (_u, v) => v * 0.98);
    for (let i = 0; i < 130; i++) p.set(noise(i, 1) * MW, noise(i, 2) * MH * 0.62, i % 5 ? '#8f9cd0' : '#ffffff', i % 5 ? 0.1 : 0.5);
    p.disc(92, 34, 10, '#d8d4c4', 0.2).disc(95, 32, 8, '#efeada', 0.22).disc(88, 38, 2, '#b8b4a8', 0.1).disc(97, 38, 1, '#c4c0b0', 0.1).disc(91, 29, 1, '#c4c0b0', 0.1)
      .light(92, 34, 60, 50, '#a8b8ff', 0.3);
    for (let q = 0; q < 2; q++) for (let i = 0; i < 26; i++) { const w = 12 + noise(i, 30 + q) * 16, h = (q ? 22 : 40) + noise(i, 40 + q) * 42, x = i * 16 - 10;
      p.rect(x, MH - h, w, h, q ? '#0a0d20' : '#141a3c');
      for (let y = MH - h + 4; y < MH; y += 5) for (let a = x + 2; a < x + w - 2;
      a += 4) if (noise(a, y) > 0.78) p.rect(a, y, 1, 2, noise(y, a) > 0.5 ? '#ffcf7a' : '#7fa8e8', 0.35); }
    const x = CX - 46; p.rect(x - 2, 22, 100, MH, '#04050c').shade(x, 24, 96, MH, ['#3a4064', '#2b3050', '#1f233c'], u => u * 0.9).rect(x, 24, 96, 1, '#7c86b4')
      .rect(x - 4, 21, 104, 4, '#232844').rect(x - 4, 21, 104, 1, '#6a74a2');
    p.rect(x + 62, 9, 26, 13, '#1a1e34').rect(x + 62, 9, 26, 1, '#5c6590').rect(x + 80, 12, 5, 10, '#c8ffc0', 0.75).rect(x + 14, 2, 1, 20, '#7c86b4')
      .rect(x + 9, 6, 11, 1, '#7c86b4').rect(x + 11, 11, 7, 1, '#7c86b4'); // 통신실 불빛 · 안테나
    for (let f = 0; f < 9; f++) p.rect(x, 40 + f * 13, 96, 1, '#151830');
  },
  live(p, t) {
    const x = CX - 46, done = Math.max(0, (t - 0.6) / 2.2) * 9; if (Math.floor(t * 1.4) % 2) p.rect(x + 14, 1, 2, 2, '#ff3b5c', 1);
    for (let f = 0; f < 9; f++) { const night = f < done, now = night && done - f < 0.8;
      for (let i = 0; i < 7; i++) { const a = x + 5 + i * 13, y = 29 + f * 13;
      p.rect(a - 1, y - 1, 11, 10, '#0c0e1c')
      .shade(a, y, 9, 8, night ? ['#0d1436', '#1b2658', '#2f3a78'] : ['#ffb878', '#f0885c', '#b8506e'], (_u, v) => v, now ? 0.8 : night ? 0.05 : 0.16);
      if (night && !now) p.set(a + 2 + (i * 3) % 5, y + 2, '#cfd8ff', 0.4); } }
    if (done < 9) p.light(CX + 2, 40 + done * 13 + (9 - done) * 6, 130, 90, '#ff9f68', 0.2);
  },
};

// ---------- 신입의 책상 ----------
const NOTE = ['#fff3b8', '#f9e2af', '#e4bf74', '#b98a4a'];
function desk(day: boolean): SetDef {
  const mx = CX - 46, my = 12;
  return {
    cube: cube(0.5, 0.4, 0.7, 0.2, 0.5), rim: day ? '#ffd9a0' : '#8fb0ff',
    still(p) {
      p.shade(0, 0, MW, MH, day ? ['#e8d8c0', '#c8b8b0', '#9c94a4', '#746f8c'] : ['#2c3254', '#212642', '#171a30', '#0f1120'],
        (u, v) => 0.1 + Math.hypot(u - (day ? 0.72 : 0.5), v - 0.35) * 1.1);
      const wx = CX + 66; p.rect(wx - 3, 8, 86, 62, day ? '#8a7f8c' : '#0d0f1c')
        .shade(wx, 11, 80, 56, day ? ['#a8dcff', '#d8eeff', '#fff2d8', '#ffdca8'] : ['#080c20', '#101838', '#1c2450'], (_u, v) => v); // 창
      for (let i = 0; i < 9; i++) { const h = 10 + noise(i, 60) * 24; p.rect(wx + i * 9, 67 - h, 8, h, day ? '#b8b4c8' : '#0a0e22');
        if (!day) for (let k = 0; k < 4; k++) if (noise(i, k + 70) > 0.5) p.rect(wx + i * 9 + 2 + (k % 2) * 3, 70 - h + k * 5, 1, 2, '#ffcf7a', 0.4);
        } p.rect(wx + 39, 11, 2, 56, day ? '#8a7f8c' : '#0d0f1c'); if (!day) p.disc(wx + 62, 22, 4, '#f4f1dc', 0.45);
      p.shade(0, 82, MW, MH - 82, day ? ['#f0d0a0', '#d8a878', '#b07c58', '#7c5444'] : ['#8a6450', '#6a4a3e', '#4a3430', '#302228'], (u, v) => v * 0.85 + Math.abs(u - 0.5) * 0.3)
        .rect(0, 81, MW, 1, day ? '#fff0d0' : '#b98a68');
        for (let i = 0; i < 26; i++) p.rect(noise(i, 12) * MW, 85 + noise(i, 13) * 66, 14 + noise(i, 14) * 30, 1, day ? '#c89868' : '#5c4038');
      p.rect(CX - 14, 74, 28, 10, '#12131c').rect(CX - 24, 84, 48, 3, '#1c1e2c').rect(mx - 3, my - 3, 98, 70, '#0b0c14').rect(mx - 2, my - 2, 96, 1, '#5c6488')
        .rect(mx, my, 92, 62, '#141829'); // 모니터
      const mug = (x: number, c: readonly string[]) => { p.shade(x, 92, 13, 14, c, u => u).rect(x + 1, 92, 11, 2, '#3a2018').rect(x + 13, 95, 3, 7, c[1])
        .rect(x + 13, 97, 2, 3, day ? '#d8a878' : '#5a4038').rect(x - 1, 106, 15, 1, day ? '#9a6c50' : '#1c1418'); };
      mug(CX + 74, ['#d8a070', '#a8683c', '#6e4030']); if (day) mug(CX + 98, ['#ffffff', '#d3d9ea', '#a3a9c0']);
      if (!day) { // 노란 쪽지 열 장, 그리고 빈 쪽지 한 장과 펜
        for (let i = 0; i < 10; i++) { const x = CX - 112 + (i % 5) * 25 + (i > 4 ? -4 : 0), y = 92 + Math.floor(i / 5) * 18;
          p.rect(x + 1, y + 15, 20, 1, '#241a20').shade(x, y, 20, 15, NOTE, (_u, v) => v * 0.55).rect(x, y, 20, 1, '#fffbe0');
          p.scribble(x + 3, y + 4, 13, '#7a5a38', i + 1).scribble(x + 3, y + 7, 10, '#7a5a38', i + 4).rect(x + 14, y + 11, 3, 1, '#7a5a38'); }
        p.rect(CX + 29, 116, 24, 1, '#241a20').shade(CX + 28, 98, 24, 18, ['#fffbe0', '#fff3b8', '#f9e2af'], (_u, v) => v, 0.12);
        p.line(CX + 44, 92, CX + 62, 114, '#c9516f', 2).line(CX + 44, 92, CX + 46, 95, '#eef2ff', 2);
      }
    },
    live(p, t) {
      if (!day) { // 빈 보고서: 제목 줄과 깜빡이는 자리
        p.rect(mx + 14, my + 4, 64, 58, '#ccd2e6', 0.12).rect(mx + 14, my + 4, 64, 5, '#6a94e0', 0.12).rect(mx + 20, my + 14, 34, 4, '#454a68', 0.1);
        for (let i = 0; i < 4; i++) p.rect(mx + 20, my + 24 + i * 8, 52, 1, '#c8cee4', 0.2); if (Math.floor(t * 2) % 2) p.rect(mx + 20, my + 22, 1, 6, '#30344e');
        p.light(CX, 92, 120, 40, '#a8c4ff', 0.32);
      } else {
        p.rect(mx + 12, my + 8, 68, 46, '#dfe3f2', 0.1).rect(mx + 12, my + 8, 68, 6, '#7cc487', 0.1).scribble(mx + 18, my + 20, 50, '#5a6080', 3)
          .scribble(mx + 18, my + 25, 44, '#5a6080', 5).scribble(mx + 18, my + 30, 54, '#5a6080', 8).rect(mx + 46, my + 42, 28, 8, '#4f9a5d', 0.3)
          .scribble(mx + 51, my + 45, 18, '#eafff0', 2);
        const wx = CX + 66, x = wx + 24, w = Math.floor(t * 3) % 2; // 창밖에서 손을 흔드는 정장
        p.poly([[x - 9, 67], [x - 7, 48], [x, 44], [x + 7, 48], [x + 9, 67]], '#4a4460').disc(x, 36, 7, '#4a4460').rect(x - 7, 27, 4, 3, '#4a4460')
          .rect(x + 3, 27, 4, 3, '#4a4460').line(x + 7, 50, x + 13, 42, '#4a4460', 3).line(x + 13, 42, x + 13 + (w ? 4 : -2), 32, '#4a4460', 3);
          p.rect(wx + 39, 11, 2, 56, '#8a7f8c');
        p.light(CX + 100, 40, 200, 110, '#ffdca8', 0.4);
        for (let i = 0; i < 6; i++) for (const m of [CX + 79, CX + 103]) { const y = 88 - ((t * 7 + i * 4) % 20); p.set(m + Math.sin(y * 0.5 + i) * 1.6, y, '#fff8ec', 0.2); }
      }
    },
  };
}

// ---------- 옥상의 해돋이 ----------
const morning: SetDef = {
  cube: [[1.5, 0.95, 0.6], [0.35, 0.25, 0.4], [0.7, 0.6, 0.7], [0.4, 0.25, 0.25], [0.6, 0.45, 0.5], [0.6, 0.4, 0.4]], rim: '#ffb27a',
  still(p) { p.shade(0, 0, MW, MH, ['#3a3f7c', '#6a5a9c', '#a86c9c', '#e88a80', '#ffb878', '#ffe0a0'], (u, v) => Math.max(0, v * 1.4 - Math.abs(u - 0.58) * 0.3));
    for (let i = 0; i < 22; i++) { const y = 16 + noise(i, 1) * 66;
    p.rect(noise(i, 2) * MW, y, 18 + noise(i, 3) * 60, 1 + Math.floor(noise(i, 4) * 2), y > 50 ? '#ffd0a0' : '#c88aa8'); } },
  live(p, t) {
    const sy = 92 - Math.min(1, t / 6) * 16, sx = 224, deck = FLOOR - 20;
    p.light(sx, sy, 170, 80, '#ffb878', 0.34).disc(sx, sy, 17, '#ffc97e', 0.12).disc(sx, sy, 14, '#ffe6a8', 0.3).rect(180, 95, 78, 14, '#8a5a80').rect(180, 95, 78, 1, '#e89a88');
    for (let q = 0; q < 2; q++) for (let i = 0; i < 28; i++) { const w = 12 + noise(i, 30 + q) * 12, h = (q ? 26 : 40) + noise(i, 44 + q) * 34, x = i * 15 - 12;
      if (q && x > 186 && x < 252) continue; if (x > 200 && x < 238) continue;
      p.rect(x, 126 - h, w, h, q ? '#4a3560' : '#8a5a80').rect(x, 126 - h, w, 1, q ? '#8a5a80' : '#d88a88');
      if (q) for (let y = 130 - h; y < 122; y += 6) if (noise(x, y) > 0.72) p.rect(x + 3 + (y % 3), y, 2, 2, '#ffd9a0', 0.2); }
    p.rect(0, deck, MW, MH, '#2a2140').rect(0, deck, MW, 3, '#ffb27a').rect(0, deck + 3, MW, 1, '#6a4a6c')
      .shade(0, deck + 4, MW, 60, ['#4a3a5c', '#33284a', '#1e1830'], (_u, v) => v * 1.4); for (let x = 20; x < MW; x += 58) p.rect(x, deck + 7, 1, 60, '#221a36');
    p.rect(68, 40, 2, deck - 40, '#33284a').rect(58, 52, 22, 1, '#33284a').rect(62, 62, 14, 1, '#33284a'); if (Math.floor(t * 1.2) % 2) p.rect(67, 37, 4, 3, '#ff5d7d', 0.8);
  },
};

// ---------- 6F 의 큰 창 ----------
/** 창 가득 새벽빛. 자세히 보면 화면이다: 테두리 불빛과 가로줄 (복선) */
const pane: SetDef = {
  cube: [[0.5, 0.35, 0.3], [0.5, 0.35, 0.3], [0.6, 0.45, 0.4], [0.2, 0.14, 0.14], [0.16, 0.12, 0.16], [1.3, 0.8, 0.6]], rim: '#ffb27a',
  still(p) {
    p.shade(0, 0, MW, MH, ['#2c1c24', '#22161e', '#180f17'], (_u, v) => v); const x0 = CX - 118, x1 = CX + 118, y0 = 12, y1 = FLOOR - 34, sun = CX + 48;
    p.shade(x0, y0, x1 - x0, y1 - y0, ['#4a3a78', '#8a5a94', '#cc6e7e', '#f29a68', '#ffcf88'], (u, v) => Math.max(0, v * 1.15 - Math.abs(u - 0.64) * 0.35), 0.12);
    p.disc(sun, y1 - 20, 9, '#ffe6ac', 0.45);
    for (let q = 0; q < 3; q++) for (let i = 0; i < 22; i++) { const w = 10 + noise(i, 80 + q) * 12, h = [46, 32, 18][q] * (0.4 + noise(i, 90 + q)), x = x0 + i * 11 - 4;
      for (let k = 0; k < w; k++) if (x + k >= x0 && x + k < x1 && !(q < 2 && Math.abs(x + k - sun) < 13)) p.rect(x + k, y1 - h, 1, h, ['#a86078', '#74456c', '#3c2850'][q]);
      if (q > 0) for (let y = y1 - h + 3; y < y1 - 3; y += 5) if (noise(x, y) > 0.7 && x + 4 < x1 && x + 3 > x0) p.rect(x + 3, y, 2, 2, '#ffd9a0', 0.2); }
    for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x++) p.add(x, y, -14, -12, -8); // 화면의 가로줄
    p.rect(x0 - 5, y0 - 5, x1 - x0 + 10, 4, '#3a2430').rect(x0 - 5, y1 + 1, x1 - x0 + 10, 5, '#5c3a3c').rect(x0 - 5, y1 + 1, x1 - x0 + 10, 1, '#d88a6c')
      .rect(x0 - 5, y0 - 1, 4, y1 - y0 + 2, '#3a2430').rect(x1 + 1, y0 - 1, 4, y1 - y0 + 2, '#3a2430').rect(x0 - 1, y0 - 1, x1 - x0 + 2, 1, '#9fc4ff', 0.5)
      .rect(x0 - 1, y1, x1 - x0 + 2, 1, '#9fc4ff', 0.5).rect(x0 - 1, y0, 1, y1 - y0, '#9fc4ff', 0.5).rect(x1, y0, 1, y1 - y0, '#9fc4ff', 0.5);
    for (let i = 1; i < 5; i++) p.rect(x0 + i * 47, y0, 3, y1 - y0, '#24141e').rect(x0 + i * 47, y0, 1, y1 - y0, '#8a5250'); p.rect(x1 - 12, y1 + 3, 3, 1, '#7dffb0', 0.8);
    for (const s of [-1, 1]) for (let k = 0; k < 22; k++) { const x = s < 0 ? x0 - 28 + k : x1 + 6 + k;
      p.shade(x, 4, 1, FLOOR - 16, ['#8a2c44', '#5c1c34', '#341024'], (_u, v) => (k % 5) / 7 + v * 0.35); } // 커튼
    p.rect(0, y1 + 6, MW, FLOOR - 14 - y1 - 6, '#2c1a20'); for (let x = 6; x < MW; x += 34) p.rect(x, y1 + 10, 28, 14, '#38222a').rect(x, y1 + 10, 28, 1, '#5a3438');
    p.shade(0, FLOOR - 14, MW, 60, ['#4a2a30', '#351e28', '#1c1018'], (_u, v) => v * 1.3);
    for (let i = 0; i < 5; i++) { const x = x0 + 4 + i * 47;
      for (let k = 0; k < 30; k++) for (let a = 0; a < 40; a++) if ((a + k) % 2) p.add(x + a - k * 0.7, FLOOR - 13 + k, 74 - k * 1.8, 40 - k, 22 - k * 0.6); } // 바닥에 떨어진 빛
  },
};

// ---------- 4F 엘리베이터: 열린 문 ----------
/** 위의 22줄은 문 위의 표시등: 방 그림의 '99%' 를 덮고, 이제 도착한 층을 보인다 */
const liftopen: SetDef = {
  cube: cube(0.5, 0.5, 0.6, 0.2, 0.5), rim: '#ffcf7a', at: { x: 1008, up: 0, z: -101, w: 60, h: 102 },
  still(p) {
    const y = 22; p.rect(7, 1, 46, 13, '#0a0e18').num('4F', 23, 3, 2, '#ffc46a', 0.7);
    p.shade(0, y, 60, 80, ['#ffe9b8', '#f0c884', '#c8945c', '#8a6048'], (u, v) => 0.1 + Math.abs(u - 0.5) * 0.7 + v * 0.25, 0.12);
    for (const x of [15, 30, 45]) p.rect(x, y + 6, 1, 62, '#a87850'); p.rect(6, y + 40, 48, 2, '#8a6048').rect(6, y + 40, 48, 1, '#ffe9b8');
    p.poly([[6, y + 68], [54, y + 68], [60, y + 80], [0, y + 80]], '#7a5844').rect(6, y + 68, 48, 1, '#4a3430');
    p.rect(16, y + 2, 28, 3, '#fff6dc', 0.7).rect(44, y + 24, 7, 18, '#6a7090').rect(45, y + 26, 5, 4, '#1a0e08').rect(46, y + 27, 3, 1, '#ff9a4d', 0.8);
    for (const x of [0, 55]) p.rect(x, y, 5, 80, '#5a5470').rect(x + (x ? 0 : 4), y, 1, 80, '#c2b48c');
  },
};

// ---------- 레거시 지하실 ----------
const cellar: SetDef = {
  cube: cube(0.2, 0.2, 0.3, 0.1, 0.25), rim: '#a6e3a1',
  still(p) {
    p.shade(0, 0, MW, MH, ['#4a5270', '#353b56', '#242840', '#171a2c'], (u, v) => 0.2 + Math.hypot(u - 0.42, v - 0.4) * 1.2);
    for (let y = 4; y < FLOOR; y += 12) p.rect(0, y, MW, 1, '#171a2c');
    for (let y = 4; y < FLOOR; y += 12) for (let x = (y % 24 ? 0 : 9); x < MW; x += 18) p.rect(x, y, 1, 12, '#171a2c');
    const x = CX - 44, y = 14, h = FLOOR - 14; p.rect(x - 6, y - 6, 100, h + 6, '#0c0d14').rect(x - 5, y - 5, 98, h + 5, '#6a4a3c').rect(x - 3, y - 3, 94, h + 3, '#2c1e1e')
      .rect(x, y, 88, h, '#020306'); // 문틀과 어둠
    p.poly([[x, y], [x + 24, y + 8], [x + 24, FLOOR - 7], [x, FLOOR]], '#5c4034'); p.line(x + 23, y + 8, x + 23, FLOOR - 7, '#a87850', 1);
    for (let i = 0; i < 40; i++) p.rect(x + 1 + noise(i, 1) * 20, y + 8 + noise(i, 2) * 90, 2 + noise(i, 3) * 3, 1 + noise(i, 4) * 3, i % 3 ? '#8a5638' : '#402c28');
    p.rect(x + 17, 74, 3, 9, '#c2a070'); // 안쪽으로 열린 녹슨 문
    for (let i = 0; i < 6;
      i++) p.poly([[x + 26 + i * 3, FLOOR - i * 5], [x + 86 - i * 3, FLOOR - i * 5], [x + 85 - i * 3, FLOOR - 3 - i * 5], [x + 27 + i * 3, FLOOR - 3 - i * 5]],
      ['#1c1f2c', '#161823', '#10121b', '#0b0c13', '#07080d', '#04050a'][i]); // 내려가는 계단
    p.rect(x + 104, 34, 34, 22, '#d9a441').rect(x + 106, 36, 30, 18, '#1a1620').scribble(x + 109, 41, 24, '#d9a441', 3).scribble(x + 109, 46, 18, '#d9a441', 6);
    p.rect(0, FLOOR, MW, MH, '#1a1c2a').rect(0, FLOOR, MW, 1, '#4a5270'); for (let i = 0; i < 12; i++) p.line(i * 36, FLOOR, i * 40 - 24, MH, '#11131e');
  },
  live(p, t) {
    const x = CX - 14, y = 48, on = !(t > 2.2 && t < 2.32), c = on ? '#46d98a' : '#1c3a2a', g = on ? 0.4 : 0;
    p.rect(x - 3, y - 4, 50, 24, '#060a08').rect(x - 3, y - 4, 50, 1, '#1e2c26').num('1999-12-31', x + 2, y - 1, 1, c, g).num('23', x + 4, y + 7, 2, c, g)
      .num('59', x + 26, y + 7, 2, c, g); if (Math.floor(t * 2) % 2) p.rect(x + 21, y + 10, 2, 2, c, g).rect(x + 21, y + 14, 2, 2, c, g);
    if (on) p.light(x + 22, y + 10, 60, 48, '#7dffb0', 0.42);
    if (t > 2.8) { const o = Math.floor(t * 2.2) % 7 === 0 ? 0 : 1; if (o) for (const s of [0, 9]) p.rect(x + 34 + s, 92, 3, 2, '#ff3b5c', 0.9); } // 어둠 속에서 무언가 이쪽을 본다
  },
};

export const SETS: Record<string, SetDef> = { watch, glass, lift, booth: boothOf(false), boothgo: boothOf(true), tower, desk: desk(false), deskday: desk(true), morning, cellar,
  pane, liftopen };
