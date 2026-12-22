// 7F · 비상계단: 콘크리트 계단통에 큰 페인트 글씨 '7F'. 층계참 사이를 진짜 계단이 잇고, 나트륨등 주황과 창의 보랏빛이 엇갈린다.
// 창은 6F 보다 조금 밝아진 전자 창문이다. 이야기 단서: 계단 밑 접이식 의자 줄에 하나가 비어 있다 (누군가 위로 들고 갔다).
import { MOODS } from './moods.ts';
import { halo } from './shell.ts';
import { Paint, mix, seeded } from './act3-px.ts';
import { WALL, art, arts, bevel, block, dots, face, flight, paint, pool, railing, screenFrame, shaft } from './act3-kit.ts';
import { BACK_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';

/** 콘크리트 · 바랜 크림색 페인트 · 황토색 안전띠 */
const C = ['#23263a', '#353a50', '#4b5168', '#666d86', '#8c93ab', '#b4bacd'] as const, CREAM = '#c8bfa8', OCHRE = ['#5a4424', '#94702e', '#d0a548'] as const;

/** 벗겨진 페인트 글씨: 굵은 획을 그리고 덩어리째 뜯어낸다 */
function stencil(w: number, h: number, col: string, seed: number, f: (p: Paint) => void) {
  const p = paint(w, h, f), r = seeded(seed), q = new Paint(p.w, p.h);
  const chips: [number, number, number, number][] = Array.from({ length: Math.round(w * h / 130) }, () => [r() * w, r() * h, 1 + r() * 2.6, 1 + r() * 1.8]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w;
    x++) if (p.has(x, y) && !chips.some(([a, b, m, n]) => ((x - a) / m) ** 2 + ((y - b) / n) ** 2 < 1)) q.p(x, y,
    !p.has(x, y - 1) || !p.has(x - 1, y) ? mix(col, '#ffffff', 0.12) : (x * 3 + y * 7) % 29 < 4 ? mix(col, C[2], 0.25) : col);
  return q;
}
const seven = (p: Paint, x: number, y: number, h: number, s: number, c: string) => { const w = Math.round(h * 0.52); p.r(x, y, w, s, c);
  for (let j = s - 1; j < h; j++) p.r(x + w - s - Math.round((j - s) / (h - s) * (w - s * 1.4)), y + j, s, 1, c); };
const eff = (p: Paint, x: number, y: number, h: number, s: number, c: string) => { const w = Math.round(h * 0.48);
  p.r(x, y, s, h, c).r(x, y, w, s, c).r(x, y + Math.round(h * 0.42), w - 5, s, c); };
const eight = (p: Paint, x: number, y: number, h: number, s: number, c: string) => { const w = Math.round(h * 0.5), m = Math.round(h * 0.45);
  p.r(x, y, w, s, c).r(x, y + m, w, s, c).r(x, y + h - s, w, s, c).r(x, y, s, h, c).r(x + w - s, y, s, h, c); };
const arrow = (p: Paint, x: number, y: number, s: number, c: string) => { for (let j = 0; j < s; j++) p.r(x + s - j, y + j, j * 2 + 1, 1, c);
  p.r(x + Math.round(s * 0.62), y + s, Math.round(s * 0.8), s, c); };

function solid(c: DressCtx, b: SolidBox): boolean {
  const top = { c: '#a9aec4', rough: 0.8 }, side = { c: '#3c4158', rough: 0.9 };
  if (b.kind === 'platform') { // 층계참: 콘크리트 슬래브 + 미끄럼막이 황토색 띠
    block(c, b, face(b, (p, w, h) => {
      const r = seeded(b.tx * 7); p.r(0, 0, w, h, C[2]); for (let i = 0; i < w * 0.7; i++) p.r(r() * w, 5 + r() * (h - 8), 1 + r() * 4, 1, r() > 0.5 ? C[1] : C[3]);
      p.r(0, 0, w, 2, C[5]).r(0, 2, w, 3, OCHRE[1]); for (let x = -4; x < w; x += 10) for (let j = 0; j < 3; j++) p.r(x + j + 2, 2 + j, 5, 1, '#20202e');
      p.r(0, 5, w, 1, C[0]);
      p.r(0, h - 6, w, 6, C[1]).r(0, h - 6, w, 1, C[0]).r(0, h - 1, w, 1, C[0]);
      for (let x = 12; x < w; x += 24) p.r(x, 7, 1, h - 14, C[1]).r(x + 1, 7, 1, h - 14, C[3]).r(x - 6, 11, 2, 2, C[0]);
      for (let i = 0; i < w / 26; i++) { const x = Math.floor(r() * w), l = 3 + r() * 8; p.r(x, 6, 2, l, mix(C[1], '#6a4a3a', 0.35)); }
    }), { top, side, z0: BACK_Z });
    for (let x = b.x0 + 24; x < b.x0 + b.w - 8;
      x += 88) c.kit.extrude([[0, 0], [0, -26], [26, 0]], 6, x, b.y0, BACK_Z + 6, { c: '#3c4158', rough: 0.8 }, 0, { ry: -Math.PI / 2 });
    return true;
  }
  if (b.kind === 'column' && b.tx === 8) { // 난간벽: 빗금 띠를 두른 낮은 콘크리트
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, C[2]).r(1, 5, w - 2, 1, C[1]).d(0, h - 16, w, 16, C[1], 0.5);
      for (let y = 0; y < 11; y++) for (let x = 0; x < w; x++) p.p(x, 10 + y, (x + y) % 12 < 6 ? OCHRE[2] : '#242230');
      p.r(0, 9, w, 1, C[0]).r(0, 21, w, 1, C[0]).r(5, 30, 1, 9, C[1]).r(6, 38, 5, 1, C[1]).r(10, 39, 1, 5, C[1]).t(8, 27, 'B7', C[4]);
      for (let j = 0; j < 4; j++) p.r(11 - j, 1 + j, j * 2 + 2, 1, CREAM); p.r(10, 5, 4, 3, CREAM); bevel(p, C[3], C[0], '#e6e9f4'); // 여기를 밟고 위로
    }), { top, side, z0: BACK_Z + 2 }); return true;
  }
  if (b.kind === 'column' && b.tx === 27) { // 소화전
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, '#7a3438').r(2, 4, 20, 17, '#3a1a22').r(3, 5, 18, 15, '#9a4644').r(3, 5, 18, 1, '#c46a5c').r(5, 7, 14, 7, '#e4dccb').r(6, 8, 12, 5, '#7a3438')
        .t(7, 8, 'H2O', '#f0e8d8').r(17, 16, 2, 2, '#e0c890').r(5, 16, 9, 1, '#6a2a30').r(5, 18, 9, 1, '#6a2a30'); bevel(p, '#a85850', '#401a22', '#f0c8b8');
    }), { top: { c: '#c88a80', rough: 0.5 }, side: { c: '#5a2830', rough: 0.6 }, z0: -52 }); return true;
  }
  if (b.kind === 'column') { // 쌓아 둔 상자
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, '#8a6a48').r(0, 0, w, 11, '#9c7a54').r(0, 11, w, 1, '#4a3428').r(10, 0, 4, 11, '#c8a878').r(9, 12, 5, 12, '#b8986a').r(2, 4, 5, 4, '#5a4230')
        .r(16, 15, 6, 5, '#e0d8c4').r(17, 16, 4, 1, '#5a4230').r(17, 18, 3, 1, '#5a4230').r(1, 21, 8, 1, '#745638'); bevel(p, '#b08c60', '#54402e', '#f0d8a8');
    }), { top: { c: '#d8b888', rough: 0.9 }, side: { c: '#6a5038', rough: 0.9 }, z0: -46 }); return true;
  }
  return false;
}

/** 무너진 계단의 끝 (x, 바닥에서 64px 위). s = 계단이 내려오던 쪽. heap = 그 아래에 잔해와 차단 띠를 놓는다 */
function ruin(c: DressCtx, x: number, s: 1 | -1, heap: boolean) {
  const F = c.floorY, k = c.kit, iron = { c: '#6a5a58', rough: 0.7, metal: 0.4 }, z = -70;
  // 휘어 나온 철근
  for (const [i, a, b] of [[0, 9, -15], [1, 15, -8], [2, 5, -22]] as const) k.rod([x, F + 60, z - 4 - i * 9], [x + s * a, F + 60 + b, z - 4 - i * 9], 0.9, iron, 5);
  k.rod([x, F + 100, z], [x + s * 13, F + 84, z], 1.6, iron, 6).rod([x + s * 13, F + 84, z], [x + s * 16, F + 70, z], 1.6, iron, 6); // 꺾인 난간
  if (!heap) return;
  const rock = paint(60, 17, p => { const r = seeded(x);
    for (const [a, b, w, h] of [[2, 11, 22, 6], [22, 9, 26, 8], [12, 5, 20, 5], [30, 2, 17, 5], [46, 12, 12, 5]])
      p.r(a, b, w, h, C[1]).r(a, b, w, 2, C[3]).r(a, b + h - 1, w, 1, C[0]).r(a + 2, b + 2, w - 5, 1, C[2]);
    for (let i = 0; i < 16; i++) p.r(r() * 58, 14 + r() * 3, 1 + r() * 2, 1, r() > 0.5 ? C[3] : C[2]); p.l(8, 6, 18, 0, '#6a5a58').l(40, 4, 52, 7, '#6a5a58'); });
  art(c, rock, x + s * 58, F, -84, { flip: s < 0 });
  // 차단 띠: 받침대 둘 사이에 늘어진 황토색 빗금
  art(c, paint(74, 26, p => { for (const q of [4, 67]) p.r(q, 2, 3, 22, C[2]).r(q, 2, 1, 22, C[4]).r(q - 3, 23, 9, 3, C[1]).r(q - 3, 23, 9, 1, C[3]);
    for (let q = 6; q < 68; q++) { const sag = Math.round(4 * Math.sin((q - 6) / 62 * Math.PI)); for (let j = 0; j < 4; j++) p.p(q, 5 + sag + j, (q + j) % 9 < 5 ? OCHRE[2] : '#242230'); }
  }), x + s * 60, F, -62);
}

const WINS = [{ x: 384, y: 144, w: 144, h: 144 }, { x: 912, y: 160, w: 240, h: 128 }];
function build(c: DressCtx) {
  const F = c.floorY, k = c.kit, M = { tread: { c: '#5a6078', rough: 0.85 }, riser: { c: '#34394e', rough: 0.9 }, rail: { c: '#4a5a6a', rough: 0.5, metal: 0.4 } };
  // ---------- 벽: 아랫단 페인트와 큰 글씨 ----------
  const low = paint(96, dots(92), p => { const h = p.h;
    p.r(0, 0, 96, h, '#3c5058').d(0, h - 18, 96, 18, '#2c3a46', 0.5).r(0, 0, 96, 2, '#8a9a98').r(0, 2, 96, 1, '#22303a'); const r = seeded(5);
    for (let i = 0; i < 26; i++) { const x = r() * 96, y = r() * h; p.o(x, y, 1.5 + r() * 3, 1 + r() * 1.6, r() > 0.4 ? '#34464e' : C[3]); } for (let i = 0; i < 7;
    i++) p.r(r() * 94, 3, 2, 6 + r() * 26, '#33444c'); });
  const u = 1536 / 10; arts(c, low, Array.from({ length: 10 }, (_, i) => [u * (i + 0.5), F, WALL - 0.4, { w: u, h: 92 }]));
  art(c, stencil(100, 92, CREAM, 3, p => { seven(p, 2, 2, 88, 15, CREAM); eff(p, 56, 2, 88, 15, CREAM); }), 176, F + 150, WALL);
  art(c, stencil(30, 30, CREAM, 9, p => arrow(p, 0, 2, 13, CREAM)), 296, F + 210, WALL);
  art(c, stencil(66, 58, mix(CREAM, C[2], 0.2), 5, p => { eight(p, 2, 2, 52, 9, CREAM); eff(p, 36, 2, 52, 9, CREAM); }), 1262, F + 214, WALL);
  // 창 아래로 흐른 물 자국
  const stain = paint(150, 40, p => { const r = seeded(8);
    for (let i = 0; i < 26; i++) { const x = r() * 150, l = 8 + r() * 30; for (let y = 0; y < l; y++) if (r() > y / l * 0.7) p.r(x, y, 1 + (i % 3), 1, C[1]); } });
  arts(c, stain, [[456, F + 74, WALL + 0.2, { w: 150 }], [1032, F + 92, WALL + 0.2]]);
  // ---------- 진짜 계단 (바닥에서 오르는 두 곳은 아래쪽이 무너져 매달려 있다: 길은 B7 콘크리트를 밟고 뛰는 것뿐이다) ----------
  const L = (h: number) => F + h;
  flight(c, 249, L(64), 322, L(128), -88, M, 34); flight(c, 500, L(128), 612, L(192), -88, M, 34); flight(c, 944, L(128), 830, L(192), -88, M, 34);
  flight(c, 1106, L(128), 1220, L(192), -88, M, 34); flight(c, 1293, L(64), 1182, L(128), -88, M, 34); flight(c, 1300, L(192), 1470, L(326), -96, M, 28);
  ruin(c, 249, -1, false); ruin(c, 1293, 1, true); // 왼쪽 밑에는 의자 줄이 있다
  railing(c, 322, 498, L(128), -66, 38, M.rail, 44); railing(c, 726, 826, L(192), -66, 38, M.rail, 50); railing(c, 948, 1104, L(128), -66, 38, M.rail, 52);
  // ---------- 배관 ----------
  for (const [x, r, col] of [[592, 5, '#7a4440'], [606, 3, '#5a6278'], [1196, 5, '#7a4440']] as const) {
    k.cyl(r, r, 320, x, F + 160, BACK_Z + 9, { c: col, rough: 0.5, metal: 0.3 }, { seg: 8 });
    for (const h of [40, 150, 262]) k.cyl(r + 1.8, r + 1.8, 5, x, F + h, BACK_Z + 9, { c: mix(col, '#c8c8d8', 0.25), rough: 0.5, metal: 0.3 }, { seg: 8 }); }
  art(c, paint(15, 15, p => p.o(7.5, 7.5, 7.5, 7.5, '#b0605a').o(7.5, 7.5, 5, 5, C[0]).r(7, 1, 1, 13, '#b0605a').r(1, 7, 13, 1, '#b0605a').o(7.5, 7.5, 2, 2, '#e0a090')),
    592, F + 74, BACK_Z + 17);
  // ---------- 층계참마다의 나트륨등 ----------
  const cage = paint(13, 17, p => p.r(1, 0, 11, 3, C[1]).r(2, 3, 9, 12, '#ffce8a').r(3, 4, 5, 8, '#fff0cc').r(2, 15, 9, 2, C[1]).r(4, 3, 1, 12, '#a8703a')
    .r(8, 3, 1, 12, '#a8703a').r(2, 8, 9, 1, '#a8703a'));
  arts(c, cage, [[92, F + 96, WALL + 3, { glow: 1.7 }], [338, F + 206, WALL + 3, { glow: 1.7 }], [790, F + 262, WALL + 3, { glow: 1.7 }],
    [1176, F + 206, WALL + 3, { glow: 1.7 }], [1390, F + 150, WALL + 3, { glow: 1.7 }], [560, F + 66, WALL + 3, { glow: 1.7 }], [800, F + 66, WALL + 3, { glow: 1.7 }]]);
  for (const [x, y, w] of [[92, 102, 1], [338, 212, 1], [790, 268, 1.1], [1176, 212, 1], [1390, 156, 1], [560, 72, 0.9], [800, 72, 0.9]]) {
    c.light({ x, y: F + y, z: BACK_Z + 26, color: '#ffa552', power: 2.3 * w, radius: 230, group: 'on' });
    halo(c.glow, x, F + y + 2, WALL + 8, 130, 110, '#ffa552', 0.26 * w); }
  // ---------- 창(화면)에서 드는 보랏빛 ----------
  for (const w of WINS) screenFrame(c, w, '#4c5474', '#a58cf0');
  for (const w of WINS) for (let i = 0; i * 48 < w.w;
    i++) { shaft(c, w.x + 24 + i * 48, F + w.y + w.h - 6, 40, F + (w.x > 800 ? 0 : 128), 96, 1.2, -56 + i * 7, '#a58cf0', 0.13);
    if (w.x > 800) pool(c, w.x + 130 + i * 48, F + 0.6, 40, -70, 34, 40, '#b8a0ff', 0.26); else pool(c, w.x + 80 + i * 48, F + 128.6, 36, -60, 0, 20, '#b8a0ff', 0.3); }
  // ---------- 계단 밑: 접이식 의자 줄 (하나가 비었다) · 청소 도구 ----------
  art(c, paint(52, 32, p => {
    p.r(0, 4, 52, 2, '#6a7088').r(0, 6, 52, 1, C[0]);
    for (const x of [1, 11, 31, 41]) p.r(x, 2, 8, 12, '#5f7894').r(x, 2, 8, 1, '#94b0cc').r(x + 1, 4, 6, 8, '#475e7a').r(x, 14, 1, 17, '#8c93ab')
      .r(x + 7, 14, 1, 17, '#666d86').l(x, 30, x + 7, 15, '#666d86').r(x, 20, 8, 2, '#5f7894').r(x, 31, 2, 1, C[0]).r(x + 6, 31, 2, 1, C[0]);
    p.r(23, 3, 4, 2, '#d0a545').r(24, 5, 2, 3, '#d0a545'); // 빈 고리
  }), 214, F, -62);
  art(c, paint(26, 46, p => p.l(19, 0, 13, 34, '#9a8058').l(20, 0, 14, 34, '#6a563a').r(2, 30, 18, 14, OCHRE[1]).r(2, 30, 18, 1, OCHRE[2]).r(2, 31, 3, 13, OCHRE[2])
    .r(16, 31, 4, 13, OCHRE[0]).r(9, 26, 10, 6, '#8c93ab').r(9, 26, 10, 1, '#b4bacd').r(4, 44, 3, 2, C[0]).r(15, 44, 3, 2, C[0])), 640, F, -80);
  // '물건을 쌓지 마시오' (상자 그림에 빗금)
  art(c, paint(26, 26, p => { p.r(0, 0, 26, 26, '#2a2430').r(1, 1, 24, 24, OCHRE[2]).r(7, 10, 12, 9, '#2a2430').r(8, 11, 10, 7, OCHRE[1]).r(12, 11, 2, 7, '#2a2430');
    for (let i = 0; i < 20; i++) p.r(3 + i, 22 - i, 2, 1, '#a03c3c'); p.o(13, 13, 0.1, 0.1, '#000000'); }), 1330, F + 250, WALL + 0.4, { tint: '#d0c8c0' });
  // 비상구 안내 (문은 오른쪽 위)
  for (const x of [1398, 1442]) k.rod([x, F + 268, -79], [x, c.ceilY, -79], 0.8, M.rail, 5); // 계단 앞에 매단다 (뒷벽에 붙이면 8F 계단에 가린다)
  art(c, paint(40, 15, p => p.r(0, 0, 40, 15, '#1c3a30').f(0, 0, 40, 15, '#4a7a64')
    .m(4, 2, ['...ww......', '...ww..w...', '..wwwww....', '.w.ww......', '...www.....', '..w...w....', '.w.....w...', '.w.........', '...........'], { w: '#c8e8d0' })
    .r(20, 7, 12, 2, '#c8e8d0').r(29, 5, 2, 6, '#c8e8d0').r(31, 6, 2, 4, '#c8e8d0').r(33, 7, 1, 2, '#c8e8d0')), 1420, F + 250, -78, { glow: 0.5 });
  // 위 문에서 새는 아침 빛
  shaft(c, 1490, F + 262, 24, F + 192, -110, 3.2, -30, '#f2b8a0', 0.1);
  c.light({ x: 1488, y: F + 250, z: 0, color: '#f2b8a0', power: 1.6, radius: 260, group: 'on', dir: [-1, -0.35, 0], cone: 0.1 });
}

export const stairs: Dress = {
  mood: { ...MOODS.office, fog: '#120f24', ambient: [0.055, 0.05, 0.095], key: '#d8ccff', keyPower: 1.45, rim: '#ffac60', rimPower: 0.85, exposure: 1.15, reflect: 0.3,
    dust: '#e0c8ff', sat: 1.12 },
  floor: { kind: 'concrete', color: '#555b74', rough: 0.6 }, wall: { kind: 'concrete', color: '#676d88', trim: '#4a5a6a' }, ceiling: { color: '#3c4058' },
  platform: 'ledge', column: 'wall', lamp: 'tube', desk: 'crate', lampColor: '#ffd8a8', lampPower: 0.95, windows: WINS, sky: 'violet', build, solid,
};
