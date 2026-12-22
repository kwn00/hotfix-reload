// RF · 옥상: 이 건물에서 처음 보는 진짜 하늘이다. 한밤의 달과 도시 불빛, 오른쪽 낮은 곳에만 월요일 아침이 데려온 살구색 띠.
// 왼쪽은 올라온 옥탑, 가운데는 물탱크와 헬기장, 오른쪽 끝은 통신실: 창에 비친 사람 그림자, 문 밑의 초록 빛, 하나뿐인 롤백 단말기.
// 이야기 단서: 단말기의 버튼은 두 개다. 하나는 이미 눌려 있다 (1/2).
import * as THREE from 'three';
import { ADD, G } from '../materials.ts';
import { MOODS } from './moods.ts';
import { halo } from './shell.ts';
import { addLive } from './sky.ts';
import { mix, seeded } from './act3-px.ts';
import { art, arts, bevel, block, face, paint, pool, railing } from './act3-kit.ts';
import { BACK_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';

/** 달빛 받은 금속 · 콘크리트 (어두움 → 밝음) */
const N = ['#0e1022', '#1c1f38', '#30344f', '#4a5070', '#70789a', '#a8b0cc', '#e6ecfc'] as const, AMBER = '#ffb454', GO = '#a6e3a1';

function solid(c: DressCtx, b: SolidBox): boolean {
  const m = { top: { c: '#9aa6cc', rough: 0.5, metal: 0.2 }, side: { c: '#2e3458', rough: 0.7, metal: 0.2 } };
  if (b.kind === 'platform') { // 물탱크 둘레의 점검 발판: 철망 + 보 + 노란 빗금
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, N[1]).r(0, 0, w, 1, N[6]).r(0, 1, w, 1, N[5]).r(0, 2, w, 4, N[2]); for (let x = 1; x < w; x += 4) p.r(x, 3, 2, 2, N[0]);
      p.r(0, 6, w, 1, N[0]).r(0, 7, w, 11, N[3]).r(0, 7, w, 1, N[5]).r(0, 8, w, 2, N[4]).r(0, 16, w, 2, N[2]).r(0, 18, w, 1, N[0]);
      for (let x = 6; x < w; x += 24) p.r(x, 7, 3, 11, N[2]).r(x, 7, 1, 11, N[4]).p(x + 5, 10, N[1]).p(x + 5, 14, N[1]).p(x - 3, 10, N[1]).p(x - 3, 14, N[1]);
      for (let y = 0; y < 5; y++) for (let x = 0; x < w; x++) p.p(x, h - 5 + y, (x + y) % 10 < 5 ? '#c09448' : N[0]);
    }), { ...m, z0: BACK_Z + 12 });
    for (const x of [b.x0 + 12, b.x0 + b.w - 12]) { c.kit.box(7, b.y0 - c.floorY, 7, x, (b.y0 + c.floorY) / 2, -86, { c: '#2c3258', rough: 0.6, metal: 0.2 })
      .box(16, 4, 16, x, c.floorY + 2, -86, { c: '#3a426c', rough: 0.6 });
      c.kit.rod([x, b.y0 - 34, -86], [x + (x < b.cx ? 34 : -34), b.y0, -86], 2.2, { c: '#2c3258', rough: 0.6 }, 5); }
    return true;
  }
  if (b.kind === 'column' && b.tall === false && b.h > 40) { // 환기탑: 갓을 쓴 두 칸짜리 굴뚝
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, N[2]).r(0, 0, w, 12, N[3]).r(0, 11, w, 2, N[0]).r(2, 13, w - 4, 16, N[0]);
      for (let y = 14; y < 29; y += 3) p.r(3, y, w - 6, 2, N[3]).r(3, y, w - 6, 1, N[4]);
      p.r(1, 30, w - 2, 1, N[1]).r(1, 31, w - 2, 1, N[4]).r(4, 35, 8, 8, '#c09448').r(7, 36, 2, 4, N[0]).r(7, 41, 2, 1, N[0]).r(15, 35, 5, 1, N[4]).r(15, 37, 5, 1, N[4])
        .r(3, 5, w - 6, 1, N[4]).r(3, 7, w - 6, 1, N[2]); bevel(p, N[5], N[0], N[6]);
    }), { ...m, z0: -56 }); return true;
  }
  if (b.kind === 'column') { // 실외기
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, N[3]).o(9.5, 12.5, 8.6, 8.6, N[0]).o(9.5, 12.5, 7.6, 7.6, '#0a0b1a');
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + b.tx;
        p.l(9, 12, 9 + Math.cos(a) * 6, 12 + Math.sin(a) * 6, N[3]).l(9, 13, 9 + Math.cos(a + 0.35) * 5, 13 + Math.sin(a + 0.35) * 5, N[2]); }
      p.o(9.5, 12.5, 1.8, 1.8, N[5]).r(2, 12, 15, 1, N[2]).r(9, 5, 1, 15, N[2]); for (let y = 5; y < 20; y += 2) p.r(19, y, 4, 1, N[1]); p.r(19, 20, 2, 2, AMBER);
      bevel(p, N[5], N[1], N[6]);
    }), { ...m, z0: -48 }); return true;
  }
  return false;
}

/** 굴뚝에서 오르는 김 (점무늬로 끊는다) */
function steam(c: DressCtx, x: number, y: number, z: number, w: number, h: number, k: number) {
  const g = new THREE.PlaneGeometry(w, h, 1, 1), m = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uNoise: G.uNoise, k: { value: k } }, transparent: true, depthWrite: false, ...ADD,
    vertexShader: 'varying vec2 vUv; varying vec2 vP; void main(){ vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 vUv, vP; uniform float uTime, k; uniform sampler2D uNoise;
      void main() { vec2 p = floor( vP / 2.6 ) * 2.6;
        float t = uTime, n = texture2D( uNoise, vec2( p.x / 210.0, ( p.y - t * 21.0 ) / 250.0 ) ).r * 0.7 + texture2D( uNoise,
        vec2( ( p.x - p.y * 0.12 ) / 90.0, ( p.y - t * 34.0 ) / 130.0 ) ).g * 0.5;
        float u = vUv.y, side = 1.0 - abs( vUv.x - 0.5 - u * u * 0.22 ) / ( 0.10 + 0.24 * u );
        float a = smoothstep( 0.0, 0.6, side ) * smoothstep( 1.0, 0.35, u ) * smoothstep( 0.50, 0.72, n );
        a = floor( a * 4.0 + 0.4 ) / 4.0; gl_FragColor = vec4( vec3( 0.42, 0.50, 0.86 ) * a * k, 1.0 ); }`,
  }), q = new THREE.Mesh(g, m); q.position.set(x, y + h / 2, z); q.renderOrder = 4; addLive(q, g, m);
}

/** 한글 간판: 통신실 */
const SIGN = [
  '.#######....#...#....#...#.', '.#..........#...#...#.#..#.', '.#######...#.#..#..#...#.#.', '.#........#...#.#.#.....##.', '.#######.#.....##..........',
    '....#...........#..#######.', '#########..#.............#.', '..#####....#.......#######.', '.#.....#...#.......#.......', '..#####....######..#######.',
];

function build(c: DressCtx) {
  const F = c.floorY, k = c.kit, steel = { c: '#2c3258', rough: 0.55, metal: 0.25 }, X = c.W - 32;
  // ---------- 달빛과 도시의 반사광 ----------
  for (const x of [180, 620, 1060, 1500]) c.light({ x, y: -70, z: 150, color: '#94a8e6', power: 1.4, radius: 760, group: 'on' });
  c.light({ x: 1640, y: F + 210, z: -70, color: '#ff9a5c', power: 2.6, radius: 560, group: 'on' });
  // ---------- 난간: 콘크리트 턱 위의 쇠 난간과 배관 ----------
  railing(c, 160, 1700, F + 42, BACK_Z + 2, 22, { c: '#39406a', rough: 0.5, metal: 0.3 }, 48);
  k.cyl(3, 3, 1500, 930, F + 9, BACK_Z + 16, { c: '#3a426c', rough: 0.6 }, { rz: Math.PI / 2, seg: 7 });
  for (let x = 220; x < 1660; x += 120) k.box(6, 10, 8, x, F + 5, BACK_Z + 16, steel);
  // ---------- 왼쪽: 올라온 옥탑 ----------
  k.slab(150, 132, 40, 52, F + 66, -96, { c: '#343a62', rough: 0.85 }, 20).box(162, 6, 50, 52, F + 134, -94, { c: '#4a5282', rough: 0.7 });
  art(c, paint(90, 88, p => {
    const r = seeded(12); p.r(0, 0, 90, 88, N[2]).r(0, 0, 90, 2, N[1]);
    for (let i = 0; i < 34; i++) p.r(r() * 86, 4 + r() * 80, 2 + r() * 4, 1, r() > 0.5 ? N[1] : N[3]);
    for (const y of [30, 58]) p.r(0, y, 90, 1, N[1]).r(0, y + 1, 90, 1, N[3]);
    p.r(38, 24, 34, 64, N[0]).r(40, 26, 30, 62, '#4a5a78').r(40, 26, 30, 1, '#7a8cb0').r(40, 26, 1, 62, '#6a7ca0').r(69, 26, 1, 62, N[1]).r(44, 32, 22, 16, '#ffc27a')
      .r(44, 32, 22, 1, N[0]).r(55, 32, 1, 16, N[0]).r(45, 33, 9, 6, '#ffe0ae').r(42, 60, 3, 6, N[5]).r(42, 60, 3, 1, N[6]).r(46, 78, 18, 4, '#3a4660');
    p.r(6, 34, 24, 20, '#22305a').f(6, 34, 24, 20, N[4]).t(10, 37, '9F', N[5], 2).r(12, 50, 12, 1, N[4]).r(12, 49, 1, 3, N[4]);
  }), 60, F, -75.4);
  art(c, paint(16, 9, p => p.r(0, 0, 16, 4, N[3]).r(0, 0, 16, 1, N[5]).r(2, 4, 12, 3, '#ffd89a').r(4, 7, 8, 1, '#ffeccc')), 76, F + 98, -73, { glow: 1.4 });
  c.light({ x: 76, y: F + 96, z: -50, color: '#ffb866', power: 2.4, radius: 200, group: 'on', dir: [0, -1, 0.35], cone: 0 });
  halo(c.glow, 76, F + 92, -68, 130, 110, '#ffb866', 0.22);
  // ---------- 물탱크 ----------
  art(c, paint(84, 142, p => {
    const T = [N[1], N[2], '#3a426c', N[3], N[4]];
    for (let y = 0; y < 16; y++) { const w = Math.round(6 + y * 2.35); for (let x = -w; x < w; x++) p.ramp(42 + x, 4 + y, T, 3.2 - (x + w) / (w * 2) * 3.4); }
    for (let y = 20; y < 104; y++) for (let x = 0; x < 80; x++) { const u = (x - 40) / 40, v = 3.7 - Math.abs(u + 0.62) * 2.5; p.ramp(2 + x, y, T, v, 0.22); }
    for (const y of [22, 48, 76, 102]) p.r(1, y, 82, 2, N[3]).r(1, y, 82, 1, N[4]).r(1, y + 2, 82, 1, N[0]);
    for (let y = 24; y < 102; y += 7) p.p(20, y, N[1]).p(52, y, N[0]).p(72, y, N[0]);
    p.t(23, 57, 'H2O', '#8a96c0', 3).r(23, 73, 35, 1, '#8a96c0'); p.r(41, 0, 3, 5, N[3]).r(41, 0, 1, 5, N[5]); for (let y = 10; y < 140; y += 5) p.r(64, y, 7, 1, N[4]);
    p.r(64, 8, 1, 134, N[4]).r(70, 8, 1, 134, N[2]);
    for (const x of [6, 38, 74]) p.r(x, 105, 4, 37, N[2]).r(x, 105, 1, 37, N[4]);
    p.l(9, 106, 39, 140, N[2]).l(40, 106, 10, 140, N[2]).l(42, 106, 75, 140, N[2]).l(75, 106, 43, 140, N[2]);
  }), 858, F, -98);
  // ---------- 헬기장 ----------
  const paintM = { c: '#7a81a4', rough: 0.8 }, hx = 1310, hz = -26;
  k.add(new THREE.RingGeometry(70, 80, 44), paintM, hx, F + 0.5, hz, { rx: -Math.PI / 2 })
    .add(new THREE.RingGeometry(84, 87, 44), { c: '#a88a4a', rough: 0.8 }, hx, F + 0.5, hz, { rx: -Math.PI / 2 });
  for (const s of [-1, 1]) k.plane(14, 84, hx + s * 25, F + 0.6, hz, paintM, 0, { rx: -Math.PI / 2 }); k.plane(38, 15, hx, F + 0.6, hz, paintM, 0, { rx: -Math.PI / 2 });
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39;
    k.box(4, 2.6, 4, hx + Math.cos(a) * 96, F + 1.3, hz + Math.sin(a) * 80, { c: AMBER, glow: 2.2, blink: 2.4 }); }
  // ---------- 안테나 탑: 격자 기둥 · 접시 · 항공등(호박색) ----------
  art(c, paint(44, 200, p => {
    const wd = (y: number) => 3 + (y / 200) * 13; for (let y = 14; y < 200; y++) { const w = wd(y); p.r(22 - w, y, 2, 1, N[4]).r(22 + w - 1, y, 2, 1, N[2]); }
    for (let y = 18; y < 190; y += 17) { const a = wd(y), b = wd(y + 17);
      p.r(22 - a, y, a * 2, 1, N[3]).l(22 - a, y, 22 + b, y + 17, N[2]).l(22 + a, y, 22 - b, y + 17, N[3]); }
    p.r(22, 0, 1, 16, N[4]);
    for (const [x, y, s] of [[10, 62, 8], [34, 84, 7], [9, 112, 9]] as const) p.o(x, y, s * 0.62, s, N[1]).o(x - 0.6, y - 0.4, s * 0.5, s * 0.86, N[4])
      .o(x + 0.6, y + 0.6, s * 0.4, s * 0.72, N[3]).r(x, y, x < 22 ? 8 : -8, 1, N[3]).p(x, y, N[6]);
  }), 1650, F + 40, -108);
  for (const [y, b] of [[348, 2.1], [250, 2.1], [150, 2.1]]) { k.box(4.6, 4.6, 4, 1650, F + Math.min(y, 340), -104, { c: AMBER, glow: 3.2, blink: b });
    halo(c.glow, 1650, F + Math.min(y, 340), -100, 70, 70, AMBER, 0.2); }
  // 큰 접시 안테나
  art(c, paint(62, 66, p => {
    p.r(27, 46, 8, 16, N[2]).r(27, 46, 2, 16, N[4]).r(18, 60, 26, 6, N[2]).r(18, 60, 26, 1, N[4]);
    for (let y = -26; y <= 26; y++) for (let x = -26; x <= 26; x++) { const u = x * 0.8 + y * 0.6, v = -x * 0.6 + y * 0.8;
      if ((u / 14) ** 2 + (v / 26) ** 2 <= 1) { const e = (u / 12) ** 2 + (v / 24) ** 2;
      p.ramp(31 + x, 27 + y, [N[2], N[3], N[4], N[5]], e > 0.94 ? 3 : 1.2 - u * 0.09 - v * 0.045, 0.2); } }
    p.l(31, 27, 14, 12, N[4]).l(22, 40, 14, 12, N[3]).l(38, 12, 14, 12, N[3]).o(13.5, 11.5, 2.6, 2.6, N[5]);
  }), 1564, F, -94, { tint: '#b4b8cc' });
  // ---------- 통신실 ----------
  const H0 = 1716, HW = X - H0;
  k.slab(HW + 60, 138, 30, H0 + (HW + 60) / 2, F + 69, -104, { c: '#333a60', rough: 0.8 }, 20)
    .box(HW + 70, 7, 40, H0 + (HW + 60) / 2 - 4, F + 141, -102, { c: '#525c8e', rough: 0.6 });
  k.slab(6, 72, 70, X + 2, F + 100, -84, { c: '#333a60', rough: 0.8 }, 20);
  art(c, paint(56, 88, p => {
    const r = seeded(21); p.r(0, 0, 56, 88, N[2]).r(0, 0, 56, 2, N[0]);
    for (let i = 0; i < 22; i++) p.r(r() * 52, 4 + r() * 80, 2 + r() * 4, 1, r() > 0.5 ? N[1] : N[3]); p.r(0, 0, 1, 88, N[4]).r(0, 80, 56, 8, N[1]);
    // 간판
    p.r(12, 7, 33, 14, '#16283a').f(12, 7, 33, 14, N[4]); SIGN.forEach((s, j) => { for (let i = 0; i < s.length; i++) if (s[i] === '#') p.p(15 + i, 9 + j, '#d4e4e0'); });
  }), 1760, F, -88.4);
  // 창: 안쪽의 초록 불빛에 비친 사람 그림자 (머그컵을 들고 앉아 있다)
  art(c, paint(40, 33, p => {
    p.r(0, 0, 40, 33, N[0]).f(0, 0, 40, 33, N[4]).g(2, 2, 36, 29, ['#5f9a70', '#8fcf94', '#b4e8b0', '#8fcf94']); const s = '#16302c', e = '#2c5a48';
    p.o(16, 10, 5, 5.6, s).r(14, 14, 5, 5, s).r(20, 9, 2, 3, s).o(16, 27, 10.5, 9, s).r(6, 24, 21, 7, s).l(24, 27, 26, 18, s).l(25, 27, 27, 18, s).l(26, 28, 28, 19, s)
      .l(23, 28, 25, 19, s); // 옆모습 · 팔
    p.r(24, 11, 6, 7, s).r(30, 12, 2, 1, s).r(31, 13, 1, 2, s).r(30, 15, 2, 1, s).l(11, 8, 11, 12, e).l(7, 22, 11, 19, e).r(26, 7, 1, 2, '#d8f4d4')
      .r(28, 5, 1, 3, '#d8f4d4').r(26, 5, 1, 1, '#d8f4d4'); // 머그 · 김
    p.r(2, 2, 36, 1, '#4a7a5c').r(19, 2, 2, 29, N[0]).r(2, 16, 36, 1, mix(N[0], '#5f9a70', 0.35)); p.r(0, 31, 40, 2, N[3]).r(0, 31, 40, 1, N[5]);
  }), 1760, F + 42, -87.6, { glow: 0.85 });
  c.light({ x: 1760, y: F + 68, z: -60, color: '#8fe0a0', power: 1.3, radius: 170, group: 'on', dir: [0, -0.3, 1], cone: 0 });
  halo(c.glow, 1760, F + 68, -82, 130, 100, GO, 0.14);
  // 롤백 단말기: 큰 초록 화면과 버튼 두 개 (하나는 이미 켜졌다)
  k.box(84, 134, 14, 1842, F + 67, -88, { c: '#262c4e', rough: 0.6, metal: 0.2 });
  art(c, paint(54, 88, p => {
    p.r(0, 0, 54, 88, N[2]).r(0, 0, 54, 1, N[5]).r(0, 1, 54, 1, N[4]).r(0, 0, 1, 88, N[4]).r(53, 0, 1, 88, N[0]).r(3, 5, 48, 36, N[0]).f(3, 5, 48, 36, N[4]);
    p.r(4, 45, 46, 16, N[1]).f(4, 45, 46, 16, N[3]).o(16, 53, 6.4, 6.4, N[0]).o(38, 53, 6.4, 6.4, N[0]).o(38, 53, 5, 5, '#39426c').o(37, 52, 3.4, 3.4, '#4c568a')
      .t(37, 51, '2', N[1]);
    for (let y = 66; y < 80; y += 3) p.r(8, y, 38, 1, N[0]).r(8, y + 1, 38, 1, N[3]); p.r(0, 83, 54, 5, N[1]).r(2, 63, 50, 1, N[1]);
  }), 1842, F, -80.6);
  art(c, paint(44, 32, p => {
    p.r(0, 0, 44, 32, '#0d2418'); for (let y = 0; y < 32; y += 2) p.r(0, y, 44, 1, '#12301f'); const g = GO, d = '#5fa068';
    // $_
    p.r(6, 6, 9, 2, g).r(5, 7, 2, 4, g).r(6, 11, 8, 2, g).r(13, 12, 2, 5, g).r(5, 17, 9, 2, g).r(9, 4, 2, 17, g).r(18, 18, 9, 2, '#d8ffd2');
    p.t(29, 6, '1/2', d).t(4, 24, 'ROLLBACK', g).r(37, 23, 4, 6, d);
  }), 1842, F + 72, -79.6, { glow: 1.35 });
  art(c, paint(11, 11, p => p.o(5.5, 5.5, 5, 5, '#7fd088').o(4.8, 4.8, 3.6, 3.6, '#c8f6c0').t(4, 3, '1', '#1c4a2c')), 1842 - 16.8, F + 45.6, -79.4, { glow: 1.5 });
  c.light({ x: 1842, y: F + 96, z: -50, color: GO, power: 2.2, radius: 230, group: 'on', size: 40, dir: [-0.2, -0.35, 1], cone: 0 });
  halo(c.glow, 1842, F + 96, -74, 190, 150, GO, 0.2);
  // 문 밑으로 새는 초록 빛
  k.box(2, 2.4, 74, X - 2, F + 1.4, -3, { c: GO, glow: 2 }); pool(c, X - 56, F + 0.7, 110, -46, 44, -8, '#7fd088', 0.3);
  // 전선: 안테나 탑 → 통신실, 옥탑 → 물탱크
  const wire = (a: [number, number, number], b: [number, number, number], s: number) => k.tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - s, (a[2] + b[2]) / 2], b],
    0.9, { c: '#1b1f3c', rough: 0.7 }, 4, 22);
  wire([1656, F + 230, -104], [1740, F + 142, -96], 18); wire([1654, F + 180, -104], [1770, F + 143, -96], 26); wire([1646, F + 280, -104], [1240, F + 64, BACK_Z], 60);
  // 작은 버섯 환기구
  arts(c, paint(18, 22, p => p.r(5, 8, 8, 14, N[1]).r(5, 8, 2, 14, N[3]).o(9, 6, 9, 5.5, N[1]).o(8, 5.4, 7, 3.8, N[2]).r(4, 2, 6, 1, N[3]).r(1, 8, 16, 1, N[0])),
    [[430, F, -98], [480, F, -90], [1080, F, -96], [1210, F, -100]]);
  steam(c, 752, F + 62, -30, 90, 150, 0.34); steam(c, 1488, F + 62, -30, 90, 150, 0.34); steam(c, 484, F + 28, -88, 70, 120, 0.24);
}

export const roof: Dress = {
  mood: { ...MOODS.roof, fog: '#0c0f2a', ambient: [0.05, 0.06, 0.125], key: '#bccdff', keyPower: 1.55, rim: '#a9c2ff', rimPower: 1.05, exposure: 1.15,
    lift: [0.004, 0.006, 0.02], gain: [1, 1, 1], sat: 1.12, reflect: 0.6, dust: '#c9d6ff' },
  floor: { kind: 'concrete', color: '#4e5270', rough: 0.42 }, wall: { kind: 'concrete', color: '#3a4068', trim: '#5a648f' }, ceiling: { color: '#1b1f3c', open: true },
  platform: 'grate', column: 'vent', lamp: 'flood', desk: 'crate', lampColor: '#e2c08c', lampPower: 1.7, sky: 'roof', build, solid,
};
