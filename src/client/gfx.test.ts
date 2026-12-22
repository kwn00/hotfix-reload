// 그림의 규칙 시험: 남은 탄을 짐작할 자국이 없는가 · 조준선이 화면을 번쩍이지 않는가 · 시내 전광판은 하나이고 건물의 시각으로 시작하는가
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ENEMY } from '../shared/game.ts';
import { Fx } from './gfx/fx.ts';
import { Aim, LAST_CALL } from './gfx/aim.ts';
import { buildSky, cityClock } from './gfx/room/sky.ts';
import { MOODS } from './gfx/room/moods.ts';
import type { SkyKind } from './gfx/room/types.ts';

const TILE = 32, W = 20, H = 12;
/** 사방이 벽인 빈 방 */
function fxRoom() {
  const tiles = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!x || !y || x === W - 1 || y === H - 1) tiles[y * W + x] = 1;
  const f = new Fx(); f.density = 0; f.setRoom(MOODS.office, W * TILE, H * TILE, -(H - 1) * TILE, { tiles, w: W }); return f;
}
const cam = new THREE.Vector3(320, -192, 0);
const run = (f: Fx, sec: number) => { for (let t = 0; t < sec; t += 1 / 30) f.update(1 / 30, t, 1, cam); };
/** 왼쪽 벽을 맞힌다 (y 위) */
const hitWall = (f: Fx, y: number, mine: boolean) => f.impact(TILE - 2, y, 2, 1, 0, 'wall', undefined, mine);

test('한 탄창을 다 쏴도 탄피와 내 탄 자국으로 쏜 수를 셀 수 없다', () => {
  const f = fxRoom();
  for (let i = 0; i < 9; i++) { f.casing(300, -300, 2, 1); hitWall(f, -290 + (i % 5) * 7, true); run(f, 0.15); }
  const n = f.traces(); assert.ok(n.casings <= 5, `탄피 ${n.casings}개`); assert.ok(n.holes <= 2, `자국 ${n.holes}개`);
});

test('내 탄 자국은 몇 초 뒤 사라지고, 적의 탄 자국은 방을 나갈 때까지 남는다', () => {
  const f = fxRoom(); for (const y of [-100, -200, -300]) { hitWall(f, y, true); hitWall(f, y + 40, false); }
  assert.equal(f.traces().holes, 6); run(f, 8); assert.equal(f.traces().holes, 3);
  f.clear(); assert.equal(f.traces().holes, 3, '되살아나도 싸운 자리는 남는다');
  f.setRoom(MOODS.office, W * TILE, H * TILE, -(H - 1) * TILE, {}); assert.equal(f.traces().holes, 0);
});

/** 쏘기 직전 0.2초 동안 선과 부채꼴의 색 · 굵기 */
function lastCall(kind: 'monolith' | 'bug', calm: boolean) {
  const d = ENEMY[kind], a = new Aim(d), wind = 1 - LAST_CALL * 0.5 / d.telegraph, seen = { line: new Set<string>(), fan: new Set<string>(), w: new Set<number>() };
  const meshes = a.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  for (let now = 0; now < 200; now += 15) {
    a.update(new THREE.Vector3(100, -100, 0), 0, wind, 1, now, calm, () => 300);
    for (const m of meshes) (m.geometry instanceof THREE.PlaneGeometry ? seen.line : seen.fan).add(m.material.color.toArray().map(v => v.toFixed(2)).join());
    seen.w.add(meshes[0].scale.y);
  }
  a.update(new THREE.Vector3(100, -100, 0), 0, 0.5, 1, 0, calm, () => 300); const before = meshes[0].scale.y; a.dispose();
  return { line: seen.line.size, fan: seen.fan.size, thick: Math.max(...seen.w) / before };
}
test('넓은 부채꼴은 하얗게 뒤집히지 않는다. 번쩍임 줄이기를 켜면 선도 깜빡이는 대신 굵어진다', () => {
  assert.deepEqual(lastCall('monolith', false), { line: 2, fan: 1, thick: 1 });
  assert.deepEqual(lastCall('monolith', true), { line: 1, fan: 1, thick: 2 });
  assert.equal(lastCall('bug', false).line, 2); assert.equal(lastCall('bug', true).line, 1);
});

test('시내 전광판은 방마다 하나이고, 건물 안에서는 벽시계의 시각으로 시작한다', () => {
  const START: Partial<Record<SkyKind, string>> = { night: '23:47', late: '03:12', predawn: '06:58', violet: '06:58', dawn: '06:58' };
  for (const [kind, text] of Object.entries(START)) {
    const s = buildSky(kind as SkyKind, 1664, 384, false), at = s.group.children.filter(q => Math.abs(q.position.z + 899) < 0.5) as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[];
    assert.equal(at.length, 1, kind); const t = at[0].material.uniforms.t.value as THREE.Texture, v = t.version;
    cityClock(text); assert.equal(t.version, v, `${kind} 은 이미 ${text}`); cityClock('12:34'); assert.ok(t.version > v); s.dispose();
  }
});
