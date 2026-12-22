// 9F · 옥상 출입구: 녹슨 기계실. 벽에 뚫린 큰 환풍기가 돌며 푸른 달빛을 자르고, 나트륨등 주황이 덕트를 비춘다.
// 창(화면)이 하나도 없는 방이다: 환풍기 구멍과 옥상 문틈의 푸른빛은 진짜 바깥에서 온다.
// 이야기 단서: '무사고 배포 000일' 안전판, 열쇠판에서 비어 있는 RF 고리.
import * as THREE from 'three';
import { MOODS } from './moods.ts';
import { ADD, G } from '../materials.ts';
import { halo } from './shell.ts';
import { addLive } from './sky.ts';
import { Paint, dot, mix, seeded } from './act3-px.ts';
import { FACE, WALL, art, arts, bevel, block, dots, face, paint, pool, shaft } from './act3-kit.ts';
import { BACK_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';

/** 아연 도금 · 녹 · 황토 (어두움 → 밝음) */
const Z = ['#1f222e', '#343846', '#4f5464', '#6f7484', '#969aa8', '#c4c6cc'] as const, R = ['#35201f', '#5a3329', '#80492f', '#a8683c'] as const,
  OCHRE = ['#5a4424', '#94702e', '#d0a548'] as const;

/** 덩어리진 녹: 이음매에서 아래로 번진다 */
function rust(p: Paint, r: () => number, x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) { const a = x + (r() - 0.5) * 9, b = y + r() * 7, w = 1 + r() * 3; p.o(a, b, w, w * 0.7, R[1]).o(a - 0.4, b - 0.4, w * 0.5, w * 0.4, R[2]);
  if (r() > 0.6) p.r(a, b, 1, 2 + r() * 5, R[1]); } }
const gauge = (a: number) => paint(13, 13, p => { p.o(6.5, 6.5, 6.5, 6.5, Z[1]).o(6.5, 6.5, 5.5, 5.5, '#d8cfb8').o(6.5, 6.5, 0.9, 0.9, Z[0])
  .l(6, 6, 6 + Math.cos(a) * 4, 6 + Math.sin(a) * 4, '#a04038').p(2, 6, Z[2]).p(6, 2, Z[2]).p(10, 6, Z[2]); });

function solid(c: DressCtx, b: SolidBox): boolean {
  const zinc = { top: { c: '#a4a8b6', rough: 0.45, metal: 0.3 }, side: { c: '#3c4150', rough: 0.6, metal: 0.3 } };
  if (b.kind === 'platform') { // 굵은 네모 덕트: 마디 · 나사 · 녹
    block(c, b, face(b, (p, w, h) => {
      const r = seeded(b.tx * 31); p.r(0, 0, w, h, Z[2]).g(0, 3, w, h - 3, [Z[3], Z[2], Z[2], Z[1]]);
      for (let x = 0; x < w; x += 24) { p.l(x + 4, 4, x + 20, h - 4, Z[1]).l(x + 20, 4, x + 4, h - 4, Z[1]).l(x + 4, 3, x + 20, h - 5, mix(Z[2], Z[4], 0.4));
        p.r(x, 0, 4, h, Z[3]).r(x, 0, 1, h, Z[5]).r(x + 3, 0, 1, h, Z[0]); for (const y of [5, 12, 19]) p.p(x + 1, y, Z[0]).p(x + 2, y, Z[4]);
        rust(p, r, x + 4, 5 + r() * 12, 3); }
      p.r(w - 4, 0, 4, h, Z[3]).r(w - 4, 0, 1, h, Z[4]).r(w - 1, 0, 1, h, Z[0]).r(0, 0, w, 1, '#eef0f4').r(0, 1, w, 1, Z[4]).r(0, 2, w, 1, Z[1]).r(0, h - 2, w, 2, Z[0]);
    }), { ...zinc, z0: -84 });
    for (let x = b.x0 + 20; x < b.x0 + b.w; x += 72) c.kit.rod([x, b.y0 + b.h, -78], [x, c.ceilY, -92], 1.5, { c: '#5a5e6e', rough: 0.5, metal: 0.4 }, 5);
    return true;
  }
  if (b.kind === 'desk' && b.tall) { // 공조기: 둥근 팬 그릴 + 흡입구 살
    block(c, b, face(b, (p, w, h) => {
      const r = seeded(b.tx); p.r(0, 0, w, h, Z[2]).r(2, 3, w - 4, 21, Z[1]).o(12, 13.5, 9.5, 9.5, Z[0]).o(12, 13.5, 8.5, 8.5, '#12131b');
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5;
        p.l(12, 13, 12 + Math.cos(a) * 7, 13 + Math.sin(a) * 7, Z[2]).l(12, 14, 12 + Math.cos(a + 0.3) * 6, 14 + Math.sin(a + 0.3) * 6, Z[1]);
        } p.o(12, 13.5, 2, 2, Z[4]); for (const q of [5, 9, 15, 19]) p.r(q, 6, 1, 15, mix('#12131b', Z[3], 0.5)); p.r(4, 13, 17, 1, mix('#12131b', Z[3], 0.5));
      for (let y = 27; y < 40; y += 3) p.r(3, y, w - 6, 2, Z[0]).r(3, y, w - 6, 1, Z[1]);
      p.r(3, 42, 9, 4, OCHRE[1]).t(4, 41, 'AC', '#20202a').r(17, 42, 2, 2, '#8ad0ff').r(20, 42, 2, 2, OCHRE[2]); rust(p, r, 5, 36, 4); bevel(p, Z[4], Z[0], '#f0f2f6');
    }), { ...zinc, z0: -62 }); return true;
  }
  if (b.kind === 'desk' && b.tx === 6) { // 공구함
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, '#3c5a64'); for (const [y, hh] of [[4, 5], [10, 6], [17, 6]]) p.r(2, y, w - 4, hh, '#2a424c').r(3, y + 1, w - 6, hh - 1, '#54787f')
        .r(3, y + 1, w - 6, 1, '#7ea2a4').r(9, y + 2, 6, 1, Z[5]).r(9, y + 3, 6, 1, Z[0]); p.r(3, 20, 5, 2, R[2]); bevel(p, '#7a9ea0', '#1e323c', '#e0eeec');
    }), { top: { c: '#9ab4b4', rough: 0.5 }, side: { c: '#2c444e', rough: 0.6 }, z0: -46 }); return true;
  }
  if (b.kind === 'desk') { // 변압기
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, Z[2]); for (let x = 2; x < 9; x += 2) p.r(x, 5, 1, 15, Z[0]).r(x + 1, 5, 1, 15, Z[3]); p.r(11, 5, 11, 12, OCHRE[2]);
      for (let j = 0; j < 8; j++) p.r(16 - (j >> 1), 7 + j, 1 + (j >> 1) * 2, 1, '#22202a'); p.r(16, 9, 1, 3, OCHRE[2]).p(16, 13, OCHRE[2]).r(11, 18, 11, 2, Z[1]);
      bevel(p, Z[4], Z[0], '#f0f2f6');
    }), { ...zinc, z0: -50 }); return true;
  }
  if (b.kind === 'hang') { // 승강기 기계실 벽
    const d = FACE - BACK_Z, mz = (FACE + BACK_Z) / 2;
    c.kit.slab(b.w - 0.4, b.h, d - 1, b.cx, b.cy, mz - 0.5, { c: '#4a3c38', rough: 0.85 }, 20).box(b.w + 3, 5, d, b.cx, b.y0 + 2.5, mz, { c: '#94702e', rough: 0.6 });
    art(c, face(b, (p, w, h) => { p.r(0, 0, w, h, '#110d11').r(0, 0, 1, h, R[1]).r(w - 1, 0, 1, h, R[0]);
      for (let y = 0; y < 8; y++) for (let x = 0; x < w; x++) p.p(x, h - 8 + y, (x + y) % 10 < 5 ? OCHRE[2] : '#20202a'); }), b.cx, b.y0, FACE + 0.3, {
      w: b.w, h: b.h }); return true;
  }
  return false;
}

/** 환풍기 구멍 (창이 아니라 진짜 바깥) */
const FAN = { x: 496, y: 96, w: 192, h: 192 }, FX = FAN.x + FAN.w / 2, FY = FAN.y + FAN.h / 2, SPIN = 1.15;
/** 돌아가는 날개 그림자: 점 단위로 끊은 회전 */
function blades(c: DressCtx) {
  const z = BACK_Z - 0.6, u = dot(z), n = Math.round(FAN.w / u) + 2, g = new THREE.PlaneGeometry(n * u, n * u);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uN: { value: n } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime, uN;
      void main() { vec2 p = floor( vUv * uN ) + 0.5 - uN * 0.5;
        float r = length( p ), a = atan( p.y, p.x ) + uTime * ${SPIN.toFixed(3)} - r * 0.011, s = fract( a / 6.28318 * 5.0 );
        float blade = step( s, 0.56 ) * step( r, uN * 0.46 ), hub = step( r, uN * 0.105 ),
          cage = step( abs( mod( r + 1.0, 16.0 ) - 1.0 ), 0.55 ) + step( min( abs( p.x ), abs( p.y ) ), 0.6 );
        if ( blade + hub + cage < 0.5 ) discard;
        vec3 c = vec3( 0.006, 0.008, 0.018 ); if ( hub < 0.5 && cage < 0.5 && ( s < 0.05 || s > 0.52 ) ) c = vec3( 0.045, 0.075, 0.16 ); // 날개 가장자리에 달빛
        if ( hub > 0.5 ) c = r > uN * 0.09 ? vec3( 0.05, 0.08, 0.16 ) : vec3( 0.014, 0.016, 0.03 );
        gl_FragColor = vec4( c, 1.0 ); }`,
  });
  const q = new THREE.Mesh(g, m); q.position.set(FX, c.floorY + FY, z); addLive(q, g, m);
}
/** 환풍기에서 쏟아지는 달빛: 날개가 지나갈 때마다 빛줄기와 바닥의 빛이 끊긴다 */
function moonbeam(c: DressCtx) {
  const F = c.floorY, mk = (pos: number[], uv: number[], k: number, floor: boolean) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, k: { value: k } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime, k;
        void main() { vec2 q = vUv * 2.0 - 1.0; float e, s;
          ${floor ? `e = 1.0 - smoothstep( 0.82, 1.0, length( q ) );
            s = step( 0.56, fract( ( atan( q.y, q.x ) + uTime * ${SPIN.toFixed(3)} ) / 6.28318 * 5.0 ) ) * step( 0.16, length( q ) );`
    : `e = smoothstep( 0.0, 0.3, 1.0 - abs( q.x ) ) * pow( vUv.y, 1.2 ); s = 0.25 + 0.75 * step( 0.5, fract( q.x * 0.9 + uTime * ${(SPIN * 5 / 6.28318).toFixed(4)} ) );`}
          gl_FragColor = vec4( vec3( 0.20, 0.38, 1.0 ) * e * s * k, 1.0 ); }`,
    }), q = new THREE.Mesh(g, m); q.renderOrder = 4; addLive(q, g, m);
  };
  const R0 = 84, dx = 120;
  mk([FX - R0, F + FY + 40, -108, FX + R0, F + FY + 40, -108, FX + dx + 104, F, -20, FX + dx - 104, F, -20], [0, 1, 1, 1, 1, 0, 0, 0], 0.17, false);
  mk([FX + dx - 118, F + 0.8, -104, FX + dx + 100, F + 0.8, -104, FX + dx + 136, F + 0.8, 52, FX + dx - 100, F + 0.8, 52], [0, 1, 1, 1, 1, 0, 0, 0], 0.55, true);
}

function build(c: DressCtx) {
  const F = c.floorY, k = c.kit;
  // ---------- 환풍기 ----------
  const n = dots(FAN.w) + 12, m = n / 2;
  art(c, paint(n, n, p => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x + 0.5 - m, y + 0.5 - m) / (m - 6);
      if (d > 0.96) p.p(x, y, d < 1.0 ? Z[0] : d < 1.05 ? Z[4] : d < 1.12 ? Z[2] : d < 1.15 ? Z[0] : Z[1]); }
    p.f(0, 0, n, n, Z[0]).r(1, 1, n - 2, 1, Z[3]).r(1, 1, 1, n - 2, Z[2]);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; p.r(m + Math.cos(a) * (m - 6) * 1.085 - 1, m + Math.sin(a) * (m - 6) * 1.085 - 1, 2, 2, Z[5]); }
    const r = seeded(6); for (const [x, y] of [[6, 100], [100, 8], [108, 96], [10, 20]]) rust(p, r, x, y, 6);
  }), FX, F + FY, WALL + 2, { mid: true, w: FAN.w + 19, h: FAN.h + 19 });
  blades(c); moonbeam(c); halo(c.glow, FX, F + FY, BACK_Z + 14, 330, 320, '#5a8cff', 0.2);
  c.light({ x: FX, y: F + FY, z: BACK_Z + 20, color: '#6f9cff', power: 3.2, radius: 420, group: 'on', dir: [0.35, -0.5, 0.8], cone: 0 });
  // ---------- 벽의 굵은 덕트와 배관 ----------
  const run = (x0: number, x1: number, y: number, h: number, z: number) => {
    k.slab(x1 - x0, h, 34, (x0 + x1) / 2, F + y, z, { c: '#3c404c', rough: 0.6, metal: 0.25 }, 20);
    for (let x = x0; x <= x1; x += 58) k.box(5, h + 6, 38, x, F + y, z, { c: '#4c515e', rough: 0.55, metal: 0.3 }); };
  run(714, 1340, 262, 46, -96); k.slab(40, 150, 32, 830, F + 166, -98, { c: '#3a3e4a', rough: 0.6, metal: 0.25 }, 20);
  const pipes = (x0: number, x1: number, y: number, r: number, col: string, z = BACK_Z + 9) => {
    k.cyl(r, r, x1 - x0, (x0 + x1) / 2, F + y, z, { c: col, rough: 0.5, metal: 0.3 }, { rz: Math.PI / 2, seg: 8 });
    for (let x = x0 + 20; x < x1; x += 96) k.cyl(r + 1.8, r + 1.8, 5, x, F + y, z, { c: mix(col, '#b0b0b8', 0.3), rough: 0.5, metal: 0.3 }, { rz: Math.PI / 2, seg: 8 });
    };
  pipes(32, 480, 268, 5, '#6a4034'); pipes(32, 480, 252, 3.4, '#4a5a66'); pipes(710, 1340, 214, 5, '#6a4034'); pipes(870, 1340, 200, 3.4, '#4a5a66');
  pipes(870, 1340, 190, 3.4, '#7a642e');
  for (const [x, r, col] of [[222, 5, '#6a4034'], [446, 4, '#4a5a66'], [986, 5, '#6a4034'], [1244, 5, '#7a642e']] as const) k.cyl(r, r, 200, x, F + 168, BACK_Z + 11, {
    c: col, rough: 0.5, metal: 0.3 }, { seg: 8 });
  const valve = paint(17, 17, p => { p.o(8.5, 8.5, 8.5, 8.5, R[3]).o(8.5, 8.5, 6, 6, '#17141a').r(8, 1, 1, 15, R[3]).r(1, 8, 15, 1, R[3]).o(8.5, 8.5, 2.2, 2.2, Z[4]); });
  arts(c, valve, [[222, F + 124, BACK_Z + 19], [986, F + 88, BACK_Z + 19], [1244, F + 112, BACK_Z + 19]]);
  arts(c, gauge(-0.6), [[446, F + 92, BACK_Z + 17], [1210, F + 152, BACK_Z + 14]]); arts(c, gauge(-2.4), [[1180, F + 152, BACK_Z + 14], [892, F + 110, BACK_Z + 14]]);
  // ---------- 이야기 단서 ----------
  art(c, paint(70, 40, p => { // 무사고 배포 000일
    p.r(0, 0, 70, 40, OCHRE[0]).r(1, 1, 68, 38, OCHRE[2]).r(3, 3, 64, 9, '#22202a').t(5, 5, 'SAFE', '#e8dcc0').t(24, 5, 'DEPLOY', '#e8dcc0').t(51, 5, 'DAY', '#e8dcc0');
    for (let i = 0; i < 3; i++) p.r(8 + i * 19, 15, 16, 21, '#22202a').r(9 + i * 19, 16, 14, 19, '#e6dcc6').r(9 + i * 19, 25, 14, 1, '#a89c88')
      .t(11 + i * 19, 18, '0', '#7a2c34', 3); for (const [x, y] of [[4, 36], [65, 36]]) p.p(x, y, Z[1]);
  }), 322, F + 158, WALL + 3, { tint: '#cfc6bc' });
  art(c, paint(44, 30, p => { // 열쇠판: RF 고리만 비었다
    p.r(0, 0, 44, 30, R[0]).r(1, 1, 42, 28, '#6a4a34').r(1, 1, 42, 1, '#8a6444');
    ['6F', '7F', '8F', '9F', 'RF'].forEach((s, i) => { const x = 3 + i * 8; p.t(x, 4, s[0], '#e0d0b0').r(x + 1, 12, 2, 2, Z[4]);
      if (i < 4) p.r(x, 14, 4, 4, OCHRE[2]).r(x + 1, 15, 2, 2, '#6a4a34').r(x + 1, 18, 2, 7, OCHRE[2]).r(x + 3, 21, 1, 1, OCHRE[2]).r(x + 3, 23, 1, 1, OCHRE[2]);
      else p.f(x - 1, 11, 6, 15, '#c8b890'); });
  }), 1290, F + 96, WALL + 3, { tint: '#c8c0b8' });
  // ---------- 승강기 기계실 ----------
  art(c, paint(96, 96, p => { // 견인 바퀴와 모터
    p.r(4, 80, 88, 5, Z[1]).r(4, 80, 88, 1, Z[3]).r(10, 85, 6, 11, Z[1]).r(80, 85, 6, 11, Z[1]).r(50, 50, 38, 26, '#3c5a5a').r(50, 50, 38, 1, '#6e9490')
      .r(50, 73, 38, 3, '#22383a'); for (let x = 54; x < 86; x += 4) p.r(x, 53, 2, 18, '#2a4446').r(x, 53, 1, 18, '#54787a');
      p.r(54, 76, 6, 4, Z[1]).r(78, 76, 6, 4, Z[1]).r(44, 60, 8, 6, Z[3]).r(44, 60, 8, 1, Z[4]);
    p.o(30, 48, 29, 29, Z[0]).o(30, 48, 28, 28, Z[3]).o(29, 47, 27, 27, Z[2]).o(30, 48, 23, 23, Z[0]).o(30, 48, 22, 22, '#15151d');
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3;
      for (const o of [-1, 0, 1]) p.l(30 + o, 48, 30 + o + Math.cos(a) * 22, 48 + Math.sin(a) * 22, o < 0 ? Z[4] : Z[2]); } p.o(30, 48, 7, 7, Z[3]).o(29, 47, 4, 4, Z[5]);
    for (const x of [2, 5, 54, 57]) p.r(x, x < 10 ? 48 : 0, 1, x < 10 ? 48 : 48, Z[4]); p.r(24, 76, 12, 4, Z[1]);
  }), 1484, F, -92);
  for (const x of [1452, 1457]) k.rod([x, F + 78, -90], [x, F + 320, -90], 0.9, { c: '#7a7e8c', rough: 0.5 }, 4);
  art(c, paint(34, 58, p => { p.r(0, 0, 34, 58, Z[1]).r(1, 1, 32, 56, Z[2]).r(1, 1, 32, 1, Z[4]).r(3, 4, 28, 14, '#10131c').t(5, 6, '4F', '#d08a48', 1)
    .t(5, 12, '5F', '#5a4a3a', 1).r(16, 6, 13, 10, '#1c2030').l(17, 14, 22, 9, '#6a9ad8').l(22, 9, 28, 9, '#6a9ad8');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) p.r(5 + i * 7, 22 + j * 6, 4, 3, (i + j) % 3 ? Z[1] : OCHRE[1]).r(5 + i * 7, 22 + j * 6, 4, 1, Z[4]);
    p.r(5, 42, 24, 12, Z[1]); for (let y = 44; y < 53; y += 3) p.r(7, y, 20, 1, Z[0]); }), 1640, F + 40, WALL + 4);
  art(c, paint(60, 34, p => { p.t(1, 2, 'RF', '#b8ac98', 6).r(52, 6, 3, 22, '#b8ac98'); for (let j = 0; j < 6; j++) p.r(53 - j, 2 + j, 1 + j * 2, 1, '#b8ac98'); }),
    1640, F + 170, WALL, { tint: '#b0a8a4' });
  // ---------- 나트륨등 ----------
  const cage = paint(13, 17, p => p.r(1, 0, 11, 3, Z[1]).r(2, 3, 9, 12, '#ffc276').r(3, 4, 5, 8, '#ffe8bc').r(2, 15, 9, 2, Z[1]).r(4, 3, 1, 12, '#a0662e')
    .r(8, 3, 1, 12, '#a0662e').r(2, 8, 9, 1, '#a0662e'));
  const lamps: [number, number, number][] = [[104, 176, 1.1], [776, 78, 1], [930, 66, 0.9], [1100, 66, 0.9], [1290, 146, 1.1], [1560, 190, 1.1]];
  arts(c, cage, lamps.map(([x, y]): [number, number, number, object] => [x, F + y - 6, WALL + 3, { glow: 1.6 }]));
  for (const [x, y, w] of lamps) { c.light({ x, y: F + y, z: BACK_Z + 26, color: '#ff9c48', power: 2.3 * w, radius: 240, group: 'on' });
    halo(c.glow, x, F + y + 2, WALL + 8, 130, 110, '#ffa04c', 0.26 * w); }
  // ---------- 옥상 문틈의 푸른 달빛 ----------
  const X = c.W - 32; k.box(2, 2.4, 76, X - 2, F + 1.4, -3, { c: '#9cc0ff', glow: 2.4 }).box(2, 60, 2, X - 2, F + 32, -46, { c: '#9cc0ff', glow: 1.8 });
  pool(c, X - 92, F + 0.7, 190, -50, 46, -10, '#6f9cff', 0.5); shaft(c, X - 6, F + 62, 14, F, -120, 9, -20, '#6f9cff', 0.16);
  halo(c.glow, X - 14, F + 30, -10, 210, 150, '#6f9cff', 0.18);
  c.light({ x: X - 14, y: F + 26, z: 0, color: '#6f9cff', power: 3, radius: 320, group: 'on', dir: [-1, 0.1, 0], cone: 0 });
}

export const plant9: Dress = {
  mood: { ...MOODS.office, fog: '#120e16', ambient: [0.06, 0.048, 0.062], key: '#ffd0a0', keyPower: 1.4, rim: '#7fa8ff', rimPower: 1.0, exposure: 1.15, reflect: 0.3,
    dust: '#c8d8ff', sat: 1.12 },
  floor: { kind: 'raised', color: '#4a4448', rough: 0.55 }, wall: { kind: 'panel', color: '#5c4842', trim: '#5a4030' }, ceiling: { color: '#332c30' },
  platform: 'duct', column: 'vent', lamp: 'pendant', desk: 'crate', lampColor: '#ffb066', lampPower: 1.2, windows: [FAN], sky: 'moon', build, solid,
};
