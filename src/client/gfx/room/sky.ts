// 창밖 · 옥상의 하늘과 도시. 시간에 따라 색이 바뀐다 (밤 → 새벽 → 해 뜨기 직전).
import * as THREE from 'three';
import { G } from '../materials.ts';
import type { SkyKind } from './types.ts';

/** 하늘 위 · 가운데 · 지평선 색, 지평선 빛의 세기, 창으로 들어오는 빛 */
const SKY: Record<SkyKind, { top: string; mid: string; low: string; glow: number; light: string; power: number; tower: string; win: number }> = {
  night: { top: '#04050d', mid: '#0b1026', low: '#28204a', glow: 0.5, light: '#6d8cff', power: 0.8, tower: '#070914', win: 1 },
  late: { top: '#03040a', mid: '#070c1c', low: '#142442', glow: 0.35, light: '#5f8ad8', power: 0.6, tower: '#05070f', win: 0.45 },
  predawn: { top: '#0a1230', mid: '#28305e', low: '#a4587a', glow: 0.8, light: '#a58cf0', power: 1.0, tower: '#0b0d1e', win: 0.5 },
  dawn: { top: '#1a2756', mid: '#7a4f86', low: '#ffa25e', glow: 1.6, light: '#ffb27a', power: 1.6, tower: '#141126', win: 0.35 },
};

export function buildSky(kind: SkyKind, W: number, H: number, wide: boolean) {
  const s = SKY[kind], group = new THREE.Group(), trash: { dispose(): void }[] = [];
  const vert = 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const skyMat = new THREE.ShaderMaterial({
    depthWrite: false, fog: false, vertexShader: vert,
    uniforms: { a: { value: new THREE.Color(s.top) }, b: { value: new THREE.Color(s.mid) }, c: { value: new THREE.Color(s.low) }, k: { value: s.glow }, uNoise: G.uNoise, uTime: G.uTime },
    fragmentShader: `varying vec2 vUv; uniform vec3 a, b, c; uniform float k, uTime; uniform sampler2D uNoise;
      void main() { float y = vUv.y; vec3 col = mix( c * ( 1.0 + k ), b, smoothstep( 0.26, 0.5, y ) ); col = mix( col, a, smoothstep( 0.45, 0.95, y ) );
        float n = texture2D( uNoise, vUv * vec2( 3.0, 1.6 ) + vec2( uTime * 0.0012, 0.0 ) ).g; float cl = smoothstep( 0.5, 0.75, n ) * smoothstep( 0.25, 0.5, y );
        col = mix( col, mix( c, b, 0.4 ) * 1.1, cl * 0.35 );
        float st = step( 0.9965, texture2D( uNoise, vUv * vec2( 9.0, 5.0 ) ).b ) * smoothstep( 0.55, 0.9, y ); col += st * 0.5;
        gl_FragColor = vec4( col, 1.0 ); }`,
  });
  const sg = new THREE.PlaneGeometry(W + 4200, 2200); trash.push(skyMat, sg);
  const sky = new THREE.Mesh(sg, skyMat); sky.position.set(W / 2, -H / 2 + 250, -1900); sky.renderOrder = -2; group.add(sky);
  // 건물: 상자를 한 번에 찍고, 창의 불빛은 그림 계산으로
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const cityMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: new THREE.Color(s.tower) }, low: { value: new THREE.Color(s.low) }, win: { value: s.win }, uTime: G.uTime },
    vertexShader: 'varying vec3 vL; varying vec3 vN; varying vec3 vS; varying float vZ; varying float vId; void main(){ vN = normal; vec4 w = instanceMatrix * vec4( position, 1.0 ); vS = vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), 1.0 ); vL = position * vS; vZ = w.z; vId = instanceMatrix[3].x; w = modelMatrix * w; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vL; varying vec3 vN; varying vec3 vS; varying float vZ; varying float vId; uniform vec3 t, low; uniform float win, uTime;
      float h( vec2 p ) { p = fract( p * vec2( 0.1031, 0.11369 ) + vId * 0.017 ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
      void main() { float far = clamp( ( -vZ - 300.0 ) / 1300.0, 0.0, 1.0 ); vec3 c = mix( t, low * 0.32, far * 0.75 );
        c += low * 0.10 * smoothstep( 260.0, 0.0, vL.y ) * ( 0.5 + far );
        if ( vN.z > 0.5 ) { vec2 g = vec2( 11.0, 15.0 ) + far * 3.0, id = floor( ( vL.xy + 500.0 ) / g ), f = fract( ( vL.xy + 500.0 ) / g );
          float on = step( 1.0 - 0.34 * win, h( id ) ) * step( 0.22, f.x ) * step( f.x, 0.78 ) * step( 0.28, f.y ) * step( f.y, 0.76 ) * step( vL.y, vS.y - 12.0 );
          vec3 wc = h( id + 7.0 ) > 0.4 ? vec3( 1.0, 0.76, 0.42 ) : vec3( 0.5, 0.72, 1.0 );
          c += wc * on * ( 0.25 + 0.75 * h( id + 3.0 ) ) * ( 0.95 - 0.55 * far ); }
        gl_FragColor = vec4( c, 1.0 ); }`,
  });
  const N = wide ? 110 : 80, city = new THREE.InstancedMesh(box, cityMat, N), m = new THREE.Matrix4(); trash.push(box, cityMat, city);
  let q = 99; const r = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; };
  for (let i = 0; i < N; i++) {
    const layer = i % 4, z = -420 - layer * 330 - r() * 120, w = 70 + r() * 110, h = 150 + r() * (210 + layer * 130);
    m.compose(new THREE.Vector3(-900 + ((i + r()) / N) * (W + 1800), -H - 260 + layer * 26, z), new THREE.Quaternion(), new THREE.Vector3(w, h + 190, 60));
    city.setMatrixAt(i, m);
  }
  city.frustumCulled = false; group.add(city);
  return { group, light: s.light, power: s.power, dispose() { for (const t of trash) t.dispose(); } };
}
