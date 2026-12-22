// 개발용: 이야기 장면의 사람들을 자세마다 늘어놓고 본다. /dev/npc.html?list=sin:stand,han:mug&zoom=3
import * as THREE from 'three';
import { Engine } from '../src/client/gfx/engine.ts';
import { G } from '../src/client/gfx/materials.ts';
import { P, ROWS, snap } from '../src/client/gfx/pixel.ts';
import { Npc } from '../src/client/story/npc.ts';
import { portrait } from '../src/client/story/portraits.ts';
const q = new URLSearchParams(location.search), list = (q.get('list') ?? 'sin:stand,narae:stand,han:stand')
  .split(','), zoom = Number(q.get('zoom') ?? 3), CW = Number(q.get('cw') ?? 70), per = Number(q.get('per') ?? 6);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 10, 9000), eng = new Engine(document.getElementById('v') as HTMLCanvasElement, scene, cam);
scene.background = new THREE.Color(0x20243a);
const key = new THREE.DirectionalLight(0xdfe6ff, 0.65); key.position.set(-300, 520, 470); scene.add(key, new THREE.HemisphereLight(0xb4c4ff, 0x2a2438, 0.22));
list.forEach((n, i) => {
  const [id, pose, f] = n.split(':'), m = new Npc(id, pose, f === '-1' ? -1 : 1); m.frame(1.2);
  m.root.position.set(snap((i % per + 0.5) * CW), snap(-(Math.floor(i / per) + 1) * 76 + 4), 0); scene.add(m.root);
  [[0.5, 0.55, 0.75], [0.3, 0.3, 0.5], [0.75, 0.8, 1.0], [0.12, 0.12, 0.2], [0.35, 0.38, 0.5], [0.4, 0.35, 0.7]].forEach((v, k) => m.mat.u.uCube.value[k].set(v[0], v[1], v[2]));
  m.mat.u.uRim.value.set(0.3, 0.42, 0.75);
});
eng.resize(innerWidth, innerHeight); G.uEnv.value = 1; eng.u.uExposure.value = 1.1; const vh = ROWS * P;
eng.look({ cx: eng.viewW / 2, cy: -vh / 2, eyeX: eng.viewW / 2, eyeY: -vh / 2 + 46, zoom, focusX: 0, focusY: 0 });
let n = 0; const tick = () => { eng.render(null); if (++n < 3) requestAnimationFrame(tick); else Object.assign(window, { __ready: true }); }; tick();
if (q.has('faces')) { const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:#0b0b12;display:flex;flex-wrap:wrap;gap:16px;padding:16px;align-content:flex-start';
  for (const id of ['sin', 'narae', 'narae.auto', 'han', 'pa', 'sys', 'merge', 'monolith', 'monday', 'maru']) for (const k of [14, 4]) { const c = portrait(id);
  c.style.cssText = `width:${16 * k}px;height:${16 * k}px;image-rendering:pixelated`; d.append(c); } document.body.append(d); }
