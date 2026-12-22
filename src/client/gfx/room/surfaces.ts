// 표면 무늬: 벽 · 바닥의 픽셀 그림. 한 장 = 48 × 48점 = 64px (타일 두 칸), 이어 붙여도 틈이 없다.
// 회색조로 그리고 색은 꼭짓점 색이 정한다. 음영은 단계를 끊어서(2~5단) 넣는다.
import * as THREE from 'three';
import { staticMaterial } from '../materials.ts';

const N = 48;
type Px = (x: number, y: number, v: number) => void;
type Draw = (p: Px, rect: (x: number, y: number, w: number, h: number, v: number) => void, rnd: () => number) => void;
/** v = 밝기 (0~1). 1 이 제 색, 작을수록 그늘 */
const DRAW: Record<string, Draw> = {
  plain: (_p, r) => r(0, 0, N, N, 0.94),
  /** 회벽: 드문드문 얼룩 */
  plaster: (p, r, q) => { r(0, 0, N, N, 0.92); for (let i = 0; i < 46; i++) { const x = Math.floor(q() * N), y = Math.floor(q() * N), v = q() > 0.5 ? 1 : 0.85; p(x, y, v); if (q() > 0.4) p((x + 1) % N, y, v); } },
  /** 사무실 벽판: 24점마다 이음매, 못 */
  panel: (p, r, q) => { DRAW.plaster(p, r, q); for (const x of [0, 24]) { r(x, 0, 1, N, 0.55); r(x + 1, 0, 1, N, 1.06); } r(0, 0, N, 1, 0.55); r(0, 1, N, 1, 1.06); for (const x of [3, 21, 27, 45]) for (const y of [4, 44]) p(x, y, 0.6); },
  /** 콘크리트: 거푸집 줄과 구멍, 금 */
  concrete: (p, r, q) => {
    r(0, 0, N, N, 0.88); for (let i = 0; i < 130; i++) p(Math.floor(q() * N), Math.floor(q() * N), q() > 0.5 ? 0.96 : 0.78);
    r(0, 0, N, 1, 0.58); r(0, 1, N, 1, 1); r(0, 24, N, 1, 0.68); for (const [x, y] of [[8, 12], [39, 12], [8, 36], [39, 36]]) { r(x, y, 2, 2, 0.45); p(x, y + 2, 1.02); p(x + 1, y + 2, 1.02); }
    let x = 30, y = 2; for (let i = 0; i < 15; i++) { p(x, y, 0.6); y++; if (q() > 0.5) x += q() > 0.5 ? 1 : -1; }
  },
  /** 네모 타일 (탕비실 · 화장실) */
  tile: (p, r, q) => { for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { const v = [0.88, 0.94, 1][Math.floor(q() * 3)]; r(x * 8, y * 8, 8, 8, v); r(x * 8, y * 8, 8, 1, 0.55); r(x * 8, y * 8, 1, 8, 0.55); p(x * 8 + 1, y * 8 + 1, 1.12); p(x * 8 + 2, y * 8 + 1, 1.12); } },
  /** 돌바닥 (로비) */
  marble: (p, r, q) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) r(x * 24, y * 24, 24, 24, (x + y) % 2 ? 0.8 : 0.98); for (let i = 0; i < 10; i++) { let x = Math.floor(q() * N), y = Math.floor(q() * N); for (let k = 0; k < 9; k++) { p((x + N) % N, (y + N) % N, 0.9); x += 1; if (q() > 0.55) y += q() > 0.5 ? 1 : -1; } } r(0, 0, N, 1, 0.55); r(0, 24, N, 1, 0.55); r(0, 0, 1, N, 0.55); r(24, 0, 1, N, 0.55); },
  /** 카펫 타일: 네 방향 결 */
  carpet: (p, r, q) => { r(0, 0, N, N, 0.86); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const b = (Math.floor(x / 24) + Math.floor(y / 24)) % 2, k = b ? x : y; if (k % 2 === 0) p(x, y, 0.78); if (q() > 0.93) p(x, y, 1); } r(0, 0, N, 1, 0.62); r(0, 24, N, 1, 0.62); r(0, 0, 1, N, 0.62); r(24, 0, 1, N, 0.62); },
  /** 마루: 6점 너비 널빤지 */
  wood: (p, r, q) => { for (let y = 0; y < 8; y++) { const v = [0.82, 0.9, 0.97, 0.87][Math.floor(q() * 4)]; r(0, y * 6, N, 6, v); r(0, y * 6, N, 1, 0.55); const j = Math.floor(q() * N); r(j, y * 6, 1, 6, 0.55); for (let i = 0; i < 5; i++) { const x = Math.floor(q() * N), l = 3 + Math.floor(q() * 8), yy = y * 6 + 2 + Math.floor(q() * 3); for (let k = 0; k < l; k++) p((x + k) % N, yy, v - 0.12); } } },
  /** 전산실 이중바닥: 구멍 난 판과 막힌 판 */
  raised: (p, r, q) => { DRAW.plaster(p, r, q); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { r(x * 24, y * 24, 24, 1, 0.45); r(x * 24, y * 24, 1, 24, 0.45); r(x * 24 + 1, y * 24 + 1, 22, 1, 1.08); if ((x + y) % 2) for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) r(x * 24 + 4 + i * 3, y * 24 + 4 + j * 3, 1, 1, 0.3); } },
  /** 전산실 벽: 환기 살 */
  server: (p, r, q) => { DRAW.panel(p, r, q); for (let y = 8; y < 41; y += 3) { r(5, y, 15, 1, 0.5); r(5, y + 1, 15, 1, 1.04); } r(29, 10, 13, 26, 0.86); r(29, 10, 13, 1, 0.6); r(29, 35, 13, 1, 1.06); },
};
export type SurfaceKind = keyof typeof DRAW;

const cache = new Map<string, THREE.MeshStandardMaterial>();
/** 표면 재질 (한 번 만들면 계속 쓴다. 방을 바꿀 때 버리지 않는다) */
export function surface(kind: SurfaceKind, reflect = false): THREE.MeshStandardMaterial {
  const key = `${String(kind)}:${reflect}`; let m = cache.get(key);
  if (!m) {
    const data = new Uint8Array(N * N * 4), put: Px = (x, y, v) => { const i = ((N - 1 - y) * N + x) * 4, k = Math.round(Math.max(0, Math.min(1, v * 0.9)) * 255); data[i] = data[i + 1] = data[i + 2] = k; data[i + 3] = 255; };
    let s = 7; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    DRAW[kind](put, (x, y, w, h, v) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i < N && j < N) put(i, j, v); }, rnd);
    const map = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestMipmapNearestFilter; map.generateMipmaps = true; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;
    m = staticMaterial({ map }, reflect); cache.set(key, m);
  }
  return m;
}
