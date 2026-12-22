// 그리는 기계: 작은 그림(세로 288점)으로 그리고 → 번짐 → 외곽선 · 색 보정 · 점무늬 → 크게 늘린다. 바닥 반사 · 그림 품질 단계도 여기서.
// 점은 또렷하게, 빛 번짐과 가장자리 어두움은 부드럽게: 픽셀 그림 위에 영화 같은 조명을 얹는다.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { G, noiseTexture } from './materials.ts';
import { MARGIN, P, ROWS } from './pixel.ts';

export type Quality = 'high' | 'medium' | 'low';
export interface Tier { dpr: number; shadow: number; reflect: number; bloom: number; dust: number }
/** 단계마다의 설정. 그리는 점의 수가 적어 낮은 사양에서도 가볍다. reflect = 바닥 반사 그림의 크기 비율 (0 = 끔), bloom = 번짐 단계 수 */
export const TIERS: Record<Quality, Tier> = {
  high: { dpr: 2, shadow: 2048, reflect: 1, bloom: 4, dust: 1 },
  medium: { dpr: 1.5, shadow: 1024, reflect: 0.5, bloom: 3, dust: 0.6 },
  low: { dpr: 1, shadow: 0, reflect: 0, bloom: 2, dust: 0.3 },
};

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, extra: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

/** 반짝이는 것에 비칠 가짜 방: 어두운 상자 안의 긴 등 몇 개 */
function envScene() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x05060a);
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, k: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m);
  };
  add(20, 0.1, 20, 0, -4, 0, 0x14151f, 1); add(20, 12, 0.1, 0, 0, -9, 0x1b1d2c, 1);
  for (const x of [-6, -2, 2, 6]) add(2.6, 0.12, 0.5, x, 4.6, 1.5, 0xdfe8ff, 9);
  add(0.15, 5, 3, -8.5, 0.5, 2, 0x7aa8ff, 3.4); add(0.15, 5, 3, 8.5, 0.5, 2, 0xffa56b, 2.6);
  add(5, 2.4, 0.1, 0, 1.2, 9, 0xaab4d8, 1.4);
  return s;
}

/** 화면에 보여 줄 창 (z = 0 평면의 세계 좌표). cx · cy = 가운데, eye = 눈높이를 가운데보다 얼마나 위에 둘지 */
export interface View { cx: number; cy: number; eyeX: number; eyeY: number; zoom: number; focusX: number; focusY: number }
/** 눈에서 z = 0 평면까지의 거리 */
export const EYE = 600;

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  /** 작은 그림의 크기 (점, 여분 포함) */
  cols = 512 + MARGIN * 2; readonly rows = ROWS + MARGIN * 2;
  private low: THREE.WebGLRenderTarget; private pix: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private reflRT: THREE.WebGLRenderTarget | null = null;
  private mirror = new THREE.PerspectiveCamera();
  quality: Quality = 'high'; tier: Tier = TIERS.high;
  /** 번짐의 세기 */
  bloom = 0.6;
  private w = 1; private h = 1;
  /** 지금 보여 주는 창의 왼쪽 위 · 점보다 잘게 밀린 만큼 */
  private win = { x0: 0, y1: 0, ox: 0, oy: 0, zoom: 1, fx: 0.5, fy: 0.5 };
  private quad = new FullScreenQuad();

  private bright = pass({ t: { value: null }, px: { value: new THREE.Vector2() } }, /* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
    void main() { vec3 c = vec3( 0.0 ); for ( int j = 0; j < 2; j++ ) for ( int i = 0; i < 2; i++ ) { vec3 s = texture2D( t, vUv + ( vec2( i, j ) - 0.5 ) * px ).rgb; float l = max( s.r, max( s.g, s.b ) ); c += s * smoothstep( 1.05, 2.0, l ); } gl_FragColor = vec4( min( c * 0.25, vec3( 12.0 ) ), 1.0 ); }`);
  private down = pass({ t: { value: null }, px: { value: new THREE.Vector2() } }, /* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
    void main() { vec3 c = texture2D( t, vUv ).rgb * 4.0; c += texture2D( t, vUv + px ).rgb + texture2D( t, vUv - px ).rgb + texture2D( t, vUv + vec2( px.x, -px.y ) ).rgb + texture2D( t, vUv + vec2( -px.x, px.y ) ).rgb; gl_FragColor = vec4( c / 8.0, 1.0 ); }`);
  private up = pass({ t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, /* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k;
    void main() { vec3 c = vec3( 0.0 ); for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) c += texture2D( t, vUv + vec2( i, j ) * px ).rgb * ( i == 0 ? 2.0 : 1.0 ) * ( j == 0 ? 2.0 : 1.0 ); gl_FragColor = vec4( c / 16.0 * k, 1.0 ); }`, { blending: THREE.AdditiveBlending, transparent: true });

  /** 색 보정 값 (scene.ts 가 방 · 상황에 맞춰 바꾼다) */
  readonly u = {
    t: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, px: { value: new THREE.Vector2() }, uBloom: { value: 0.6 }, uTime: G.uTime,
    uExposure: { value: 1 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1.08 }, uSlow: { value: 0 }, uHurt: { value: 0 }, uFade: { value: 1 },
    uLine: { value: new THREE.Color(0x05050a) }, uOrigin: { value: new THREE.Vector2() },
  };
  /** 작은 그림 → 색을 정한 작은 그림: 외곽선 · 밝기 곡선 · 색조 · 점무늬로 끊은 색 단계 */
  private pixel = pass(this.u, /* glsl */`varying vec2 vUv; uniform sampler2D t, tBloom; uniform vec2 px, uOrigin; uniform float uBloom, uTime, uExposure, uSat, uSlow, uHurt; uniform vec3 uLift, uGain, uLine;
    vec3 fit( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }
    vec3 aces( vec3 c ) {
      const mat3 A = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 );
      const mat3 B = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
      return clamp( B * fit( A * c ), 0.0, 1.0 );
    }
    vec3 srgb( vec3 c ) { return mix( c * 12.92, 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
    float bayer( vec2 p ) { vec2 a = mod( floor( p ), 2.0 ), b = mod( floor( p / 2.0 ), 2.0 ), c = mod( floor( p / 4.0 ), 2.0 );
      return ( ( mod( a.x + a.y, 2.0 ) * 2.0 + a.y ) * 16.0 + ( mod( b.x + b.y, 2.0 ) * 2.0 + b.y ) * 4.0 + ( mod( c.x + c.y, 2.0 ) * 2.0 + c.y ) + 0.5 ) / 64.0; }
    void main() {
      vec4 s = texture2D( t, vUv ); vec3 c = s.rgb;
      // 색 틀어짐: 슬로모션 · 다쳤을 때만, 점 하나씩
      float ca = step( 0.5, uSlow ) + step( 0.45, uHurt ); if ( ca > 0.0 ) { c.r = texture2D( t, vUv + vec2( px.x, 0.0 ) ).r; c.b = texture2D( t, vUv - vec2( px.x, 0.0 ) ).b; }
      // 외곽선: 캐릭터(알파 0) 바로 옆의 바탕 한 점을 어둡게. 가려진 적(0 과 0.45 사이)은 그 알파에 적힌 신호색으로 (materials.ts 의 hrLine)
      if ( s.a > 0.5 ) {
        vec2 X = vec2( px.x, 0.0 ), Y = vec2( 0.0, px.y );
        float m = min( min( texture2D( t, vUv + X ).a, texture2D( t, vUv - X ).a ), min( texture2D( t, vUv + Y ).a, texture2D( t, vUv - Y ).a ) );
        if ( m < 0.0004 ) c = mix( uLine, c, 0.12 );
        else if ( m < 0.48 ) {
          float n = floor( m * 1140.0 + 0.5 ); vec3 e = vec3( floor( n / 64.0 ), mod( floor( n / 8.0 ), 8.0 ), mod( n, 8.0 ) ) / 7.0; c = mix( e * e * 0.3, c, 0.2 );
        }
      }
      c += texture2D( tBloom, vUv ).rgb * uBloom * 0.55;
      c = aces( c * uExposure * 1.45 );
      float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
      c = mix( vec3( l ), c, uSat * ( 1.0 - 0.42 * uSlow ) ); c = c * uGain + uLift * ( 1.0 - l );
      c = mix( c, pow( max( c, vec3( 0.0 ) ), vec3( 1.12 ) ) * vec3( 0.80, 1.02, 1.18 ), uSlow );
      c = mix( c, c * vec3( 1.0, 0.45, 0.5 ) + vec3( 0.05, 0.0, 0.006 ), uHurt );
      c = srgb( clamp( c, 0.0, 1.0 ) );
      // 색을 몇 단계로 끊고 점무늬로 잇는다 (어두운 곳일수록 촘촘하게)
      float lv = 26.0; c = floor( c * lv + bayer( gl_FragCoord.xy + uOrigin ) ) / lv;
      gl_FragColor = vec4( c, 1.0 );
    }`);
  private fu = { t: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, size: { value: new THREE.Vector2() }, off: { value: new THREE.Vector2() }, view: { value: new THREE.Vector2() }, zoom: { value: 1 }, focus: { value: new THREE.Vector2(0.5, 0.5) }, scale: { value: 2 }, uGlow: { value: 0.3 }, uSlow: this.u.uSlow, uHurt: this.u.uHurt, uFade: this.u.uFade, uVignette: { value: 0.5 } };
  /** 크게 늘리기: 점의 경계만 아주 살짝 이어 어느 크기에서도 점이 고르게 보인다. 그 위에 부드러운 번짐 · 가장자리 어두움 */
  private final = pass(this.fu, /* glsl */`varying vec2 vUv; uniform sampler2D t, tBloom; uniform vec2 size, off, view, focus; uniform float zoom, scale, uGlow, uSlow, uHurt, uFade, uVignette;
    void main() {
      vec2 q = ( vUv - focus ) / zoom + focus;
      vec2 p = q * view + off, f = fract( p ), b = clamp( f * scale, 0.0, 0.5 ) + clamp( ( f - 1.0 ) * scale + 0.5, 0.0, 0.5 );
      vec3 c = texture2D( t, ( floor( p ) + b ) / size ).rgb;
      vec3 g = texture2D( tBloom, p / size ).rgb * uGlow; g = g / ( 1.0 + g ); c = 1.0 - ( 1.0 - c ) * ( 1.0 - g );
      vec2 d = vUv - 0.5; float r = dot( d, d );
      c *= 1.0 - ( uVignette + 0.25 * uSlow ) * smoothstep( 0.10, 0.62, r );
      c = mix( c, vec3( 0.62, 0.05, 0.12 ), uHurt * smoothstep( 0.12, 0.5, r ) * 0.8 );
      gl_FragColor = vec4( c * uFade, 1.0 );
    }`);

  constructor(canvas: HTMLCanvasElement, readonly scene: THREE.Scene, readonly camera: THREE.PerspectiveCamera) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 밝기 맞춤 · 색 공간은 위의 pixel 에서
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearAlpha(1);
    this.bake();
    // 그래픽 장치가 끊겼다가 돌아오면 (절전 · 드라이버 재시작) 그려 만든 그림은 사라져 있다: three 가 되살린 다음에 다시 만든다
    canvas.addEventListener('webglcontextlost', () => { this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.bake(); this.lost = false; });
    this.low = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    this.pix = new THREE.WebGLRenderTarget(8, 8, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false });
    camera.matrixAutoUpdate = true;
  }

  /** 그래픽 장치가 끊겨 있다 (화면이 검다) */
  lost = false;
  /** 잡음 무늬와, 반짝이는 것에 비칠 방을 만든다 (끊긴 장치의 것은 이미 사라졌으므로 버리지 않는다) */
  private bake() {
    G.uNoise.value = noiseTexture(); if (!this.tier.reflect) G.uRefl.value = G.uNoise.value;
    const pm = new THREE.PMREMGenerator(this.renderer), es = envScene();
    this.scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
    es.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }

  setQuality(q: Quality) { this.quality = q; this.tier = TIERS[q]; this.reflRT?.dispose(); this.reflRT = null; this.resize(this.w, this.h); }

  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.tier.dpr)); this.renderer.setSize(this.w, this.h, false);
    this.cols = Math.ceil(ROWS * this.w / this.h) + MARGIN * 2;
    this.low.setSize(this.cols, this.rows); this.pix.setSize(this.cols, this.rows);
    for (const m of this.mips) m.dispose(); this.mips = [];
    for (let i = 0, a = this.cols, b = this.rows; i < this.tier.bloom; i++) { a = Math.max(2, Math.round(a / 2)); b = Math.max(2, Math.round(b / 2)); this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); }
    if (this.tier.reflect) { this.reflRT ??= new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }); this.reflRT.setSize(Math.round(this.cols * this.tier.reflect), Math.round(this.rows * this.tier.reflect)); G.uRefl.value = this.reflRT.texture; } else G.uRefl.value = G.uNoise.value;
  }
  /** 화면에 보이는 폭 (시뮬레이션 px) */
  get viewW() { return ROWS * P * this.w / this.h; }

  /** 카메라를 점 격자에 맞춰 놓는다. 남는 만큼은 늘릴 때 밀어서 부드럽게 움직인다 */
  look(v: View) {
    const vw = this.viewW, vh = ROWS * P, x0 = v.cx - vw / 2, y1 = v.cy + vh / 2, sx = Math.floor(x0 / P), sy = Math.ceil(y1 / P), c = this.camera;
    const L = (sx - MARGIN) * P, T = (sy + MARGIN) * P, R = L + this.cols * P, B = T - this.rows * P, ex = v.eyeX, ey = v.eyeY, n = c.near, k = n / EYE;
    c.position.set(ex, ey, EYE); c.rotation.set(0, 0, 0); c.updateMatrixWorld();
    c.projectionMatrix.makePerspective((L - ex) * k, (R - ex) * k, (T - ey) * k, (B - ey) * k, n, c.far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    Object.assign(this.win, { x0, y1, ox: x0 / P - sx + MARGIN, oy: sy - y1 / P + MARGIN, zoom: v.zoom, fx: v.focusX, fy: v.focusY });
    this.u.uOrigin.value.set(((sx % 8) + 8) % 8, (((sy - this.rows) % 8) + 8) % 8); // 점무늬가 화면이 아니라 세계에 붙어 있게
  }
  /** 화면(0~1, 왼쪽 위 기준) → z = 0 평면의 세계 좌표 (y 위) */
  toWorld(u: number, v: number) { const w = this.win, a = (u - w.fx) / w.zoom + w.fx, b = (v - w.fy) / w.zoom + w.fy; return { x: w.x0 + a * this.viewW, y: w.y1 - b * ROWS * P }; }
  toScreen(x: number, y: number) { const w = this.win, a = (x - w.x0) / this.viewW, b = (w.y1 - y) / (ROWS * P); return { u: (a - w.fx) * w.zoom + w.fx, v: (b - w.fy) * w.zoom + w.fy }; }

  /** 바닥(y = planeY)에 비친 모습을 그린다. hide: 비치지 않게 숨길 것 */
  private reflect(planeY: number, k: number, hide: readonly THREE.Object3D[]) {
    if (!this.reflRT || k <= 0) { G.uReflK.value = 0; return; }
    const c = this.camera, m = this.mirror;
    // 눈을 바닥 아래로 뒤집고, 보이는 창도 함께 뒤집는다 (위아래가 뒤집힌 그림이 된다)
    m.position.set(c.position.x, 2 * planeY - c.position.y, c.position.z); m.rotation.set(0, 0, 0); m.updateMatrixWorld();
    const e = c.projectionMatrix.elements; m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrix.elements[9] = -e[9];
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(planeY + 0.4)).applyMatrix4(m.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pe = m.projectionMatrix.elements;
    G.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const q = new THREE.Vector4((Math.sign(cp.x) + pe[8]) / pe[0], (Math.sign(cp.y) + pe[9]) / pe[5], -1, (1 + pe[10]) / pe[14]); cp.multiplyScalar(2 / cp.dot(q));
    pe[2] = cp.x; pe[6] = cp.y; pe[10] = cp.z + 1; pe[14] = cp.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    const was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    const sh = this.renderer.shadowMap.autoUpdate; this.renderer.shadowMap.autoUpdate = false; G.uReflK.value = 0;
    this.renderer.setRenderTarget(this.reflRT); this.renderer.clear(); this.renderer.render(this.scene, m);
    this.renderer.shadowMap.autoUpdate = sh; hide.forEach((o, i) => { o.visible = was[i]; }); G.uReflK.value = k;
  }

  private blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true) { const r = this.renderer; r.setRenderTarget(to); r.autoClear = clear; this.quad.material = m; this.quad.render(r); r.autoClear = true; }

  render(floor: { y: number; k: number; hide: readonly THREE.Object3D[] } | null) {
    const r = this.renderer, M = this.mips;
    if (floor) this.reflect(floor.y, floor.k, floor.hide); else G.uReflK.value = 0;
    r.setRenderTarget(this.low); r.clear(); r.render(this.scene, this.camera);
    // 번짐: 밝은 곳만 뽑아 점점 작게 → 다시 크게 더한다
    let src = this.low;
    M.forEach((m, i) => { const mat = i ? this.down : this.bright; mat.uniforms.t.value = src.texture; mat.uniforms.px.value.set(1 / src.width, 1 / src.height); this.blit(mat, m); src = m; });
    for (let i = M.length - 1; i > 0; i--) { this.up.uniforms.t.value = M[i].texture; this.up.uniforms.px.value.set(1 / M[i].width, 1 / M[i].height); this.up.uniforms.k.value = 0.9; this.blit(this.up, M[i - 1], false); }
    this.u.t.value = this.low.texture; this.u.tBloom.value = M[0].texture; this.u.px.value.set(1 / this.cols, 1 / this.rows); this.u.uBloom.value = this.bloom;
    this.blit(this.pixel, this.pix);
    const f = this.fu, w = this.win; f.t.value = this.pix.texture; f.tBloom.value = M[0].texture; f.size.value.set(this.cols, this.rows); f.view.value.set(ROWS * this.w / this.h, ROWS);
    f.off.value.set(w.ox, this.rows - ROWS - w.oy); f.zoom.value = w.zoom; f.focus.value.set(w.fx, 1 - w.fy); f.scale.value = Math.max(1, this.h * this.renderer.getPixelRatio() / ROWS * w.zoom); f.uGlow.value = this.bloom * 0.6;
    this.blit(this.final, null);
  }
}
