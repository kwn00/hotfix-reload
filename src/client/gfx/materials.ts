// 재질: three 의 표준 재질(PBR)에 세 가지를 더한다.
// 1) 꼭짓점에 적은 재료값(거칠기 · 금속 · 빛남 · 깜빡임)  2) 미리 구운 빛(방) · 그 자리의 주변광(캐릭터)
// 3) 캐릭터 연출: 흐려짐(점무늬로 버리기) · 가려진 적의 흐린 모습 · 맞을 때 번쩍임 · 쓰러질 때 조각나 흩어짐 · 가장자리 빛
import * as THREE from 'three';
import { P } from './pixel.ts';

/** 모든 재질이 함께 쓰는 값 (매 프레임 scene.ts 가 고친다) */
export const G = {
  uTime: { value: 0 },
  /** 천장 등이 켜진 정도 (0~1) */
  uLit: { value: 1 },
  /** 화면에 보이는 반사(환경)의 세기 */
  uEnv: { value: 1 },
  uNoise: { value: null as THREE.Texture | null },
  /** 바닥 반사: 거울 카메라로 그린 그림과 그 행렬. uReflK 가 0 이면 쓰지 않는다 */
  uRefl: { value: null as THREE.Texture | null },
  uReflM: { value: new THREE.Matrix4() },
  uReflK: { value: 0 },
};

/** 더하는 반투명 (외곽선 표시인 알파는 건드리지 않는다). 새 반투명 재질은 모두 이것을 펼쳐 쓴다 */
export const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
/** 덮는 반투명 (유리 · 연기). 알파는 건드리지 않는다 */
export const OVER = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

/** 어디서나 이어지는 잡음 무늬 (R 고운 얼룩 · G 큰 얼룩 · B 알갱이) */
export function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  let s = 12345; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const layer = (cells: number) => { const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = rnd(); return { cells, g }; };
  const at = (l: { cells: number; g: Float32Array }, x: number, y: number) => {
    const fx = x * l.cells, fy = y * l.cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
    let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const v = (a: number, b: number) => l.g[(b % l.cells) * l.cells + (a % l.cells)];
    return (v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx) * (1 - ty) + (v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx) * ty;
  };
  const a = [8, 16, 32, 64].map(layer), b = [3, 6, 12].map(layer);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * 4;
    data[i] = 255 * (at(a[0], u, v) * 0.35 + at(a[1], u, v) * 0.3 + at(a[2], u, v) * 0.2 + at(a[3], u, v) * 0.15);
    data[i + 1] = 255 * (at(b[0], u, v) * 0.5 + at(b[1], u, v) * 0.3 + at(b[2], u, v) * 0.2);
    data[i + 2] = 255 * rnd(); data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const VERT_PARS = /* glsl */`
attribute vec4 aMat;
varying vec4 vMat; varying vec3 vWP;
#ifdef HR_STATIC
attribute vec3 aBakeL; attribute vec3 aBakeP; uniform float uLit; varying vec3 vBakeRaw;
#endif
#ifdef HR_REFLECT
uniform mat4 uReflM; varying vec4 vReflUv;
#endif
`;
const VERT_MAIN = /* glsl */`
{
  vec4 hrw = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
  hrw = instanceMatrix * hrw;
  #endif
  hrw = modelMatrix * hrw;
  vWP = hrw.xyz; vMat = aMat;
  #ifdef HR_STATIC
  vBakeRaw = aBakeL * uLit + aBakeP;
  #endif
  #ifdef HR_REFLECT
  vReflUv = uReflM * hrw;
  #endif
  #ifdef HR_ACTOR
  // 캐릭터는 원근 없이 z = 0 평면에 그대로 찍는다: 화면 어디에 있든 그림의 점이 화면의 점과 맞는다 (앞뒤 순서는 깊이로만)
  vec4 hrf = projectionMatrix * viewMatrix * vec4( hrw.xy, 0.0, 1.0 );
  gl_Position.xy = hrf.xy / hrf.w * gl_Position.w;
  #endif
}
`;
const FRAG_PARS = /* glsl */`
varying vec4 vMat; varying vec3 vWP;
uniform float uTime; uniform float uEnv; uniform float uLit; uniform sampler2D uNoise;
#ifdef HR_STATIC
varying vec3 vBakeRaw;
#endif
#ifdef HR_REFLECT
uniform sampler2D uRefl; uniform float uReflK; varying vec4 vReflUv;
#endif
#ifdef HR_ACTOR
uniform vec3 uCube[6]; uniform vec3 uRim; uniform vec4 uFlash; uniform float uFade; uniform float uGhost; uniform float uDissolve; uniform vec3 uEdge; uniform float uGlow; uniform vec3 uTint; uniform float uOutline;
#endif
float hrBayer( vec2 p ) {
  vec2 a = floor( mod( p, 4.0 ) );
  float v = mod( a.x * 2.0 + a.y * 3.0 + mod( a.x * a.y, 2.0 ) * 1.0, 4.0 ) * 4.0 + mod( a.x + a.y * 2.0, 4.0 );
  return ( v + 0.5 ) / 16.0;
}
// 외곽선의 알파: 0 = 검은 선, 1 = 선 없음, 그 사이(0.45 까지) = 가려진 적의 테두리 색 (빨강 · 초록 · 파랑을 8단씩 한 수에 적는다)
float hrLine( float no, vec3 c ) { c = floor( sqrt( clamp( c, 0.0, 1.0 ) ) * 7.0 + 0.5 ); return no > 0.5 ? no : dot( c, vec3( 64.0, 8.0, 1.0 ) ) / 1140.0; }
float hrHash( vec3 p ) { p = fract( p * 0.3183099 + vec3( 0.71, 0.113, 0.419 ) ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
vec3 hrDetail( vec3 wn ) {
  vec3 a = abs( wn );
  vec2 uv = a.y >= a.x && a.y >= a.z ? vWP.xz : ( a.x >= a.z ? vWP.zy : vWP.xy );
  uv = ( floor( uv / ${P.toFixed(5)} ) + 0.5 ) * ${P.toFixed(5)}; // 점 크기로
  return vec3( texture2D( uNoise, uv / 97.0 ).r, texture2D( uNoise, uv / 611.0 ).g, texture2D( uNoise, uv / 23.0 ).b );
}
`;

type Flavor = { static?: boolean; actor?: boolean; reflect?: boolean; own?: Record<string, THREE.IUniform> };

/** 표준 재질에 위의 기능을 끼워 넣는다 */
function patch(mat: THREE.MeshStandardMaterial, f: Flavor) {
  const defs = (f.static ? '#define HR_STATIC\n' : '') + (f.actor ? '#define HR_ACTOR\n' : '') + (f.reflect ? '#define HR_REFLECT\n' : '');
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, f.own ?? {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `${defs}#include <common>\n${VERT_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_MAIN}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `${defs}#include <common>\n${FRAG_PARS}`)
      .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
        #ifdef HR_ACTOR
        if ( uFade < 0.999 && hrBayer( gl_FragCoord.xy ) >= uFade ) discard;
        float hrD = 1.0;
        if ( uDissolve > 0.0 ) {
          // 픽셀 조각으로 흩어진다 (위에서부터 먼저)
          float n = hrHash( floor( vWP / 2.6667 ) ) * 0.8 + 0.2 * hrHash( floor( vWP / 8.0 ) );
          hrD = n - uDissolve * 1.15 + 0.12;
          if ( hrD < 0.0 ) discard;
        }
        #endif`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`
        vec3 hrWn = normalize( ( vec4( normalize( vNormal ), 0.0 ) * viewMatrix ).xyz );
        vec3 hrN = hrDetail( hrWn );
        diffuseColor.rgb *= 0.86 + 0.2 * hrN.r + 0.1 * hrN.g;
        float roughnessFactor = clamp( vMat.x + ( hrN.r - 0.5 ) * 0.22 + ( hrN.g - 0.5 ) * 0.18, 0.05, 1.0 );
        #ifdef USE_ROUGHNESSMAP
        roughnessFactor = clamp( roughnessFactor * ( 0.5 + texture2D( roughnessMap, vRoughnessMapUv ).g ), 0.05, 1.0 );
        #endif`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        float hrBlink = vMat.w > 0.0 ? smoothstep( -0.25, 0.1, sin( uTime * vMat.w + floor( vWP.x * 0.37 + vWP.y * 0.71 ) * 2.4 ) ) : ( vMat.w < 0.0 ? mix( 0.02, 1.0, uLit ) : 1.0 ); // 음수 = 천장 등과 함께 꺼진다
        totalEmissiveRadiance += diffuseColor.rgb * vMat.z * hrBlink
        #ifdef HR_ACTOR
          * uGlow
        #endif
        ;`)
      .replace('#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
        radiance *= uEnv; iblIrradiance *= uEnv;
        #ifdef HR_STATIC
        vec3 vBake = vBakeRaw;
        // 캐릭터의 그림자는 구운 빛도 가린다 (발밑이 떠 보이지 않게)
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        DirectionalLightShadow hrS = directionalLightShadows[ 0 ];
        vBake *= mix( 0.42, 1.0, receiveShadow ? getShadow( directionalShadowMap[ 0 ], hrS.shadowMapSize, hrS.shadowIntensity, hrS.shadowBias, hrS.shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0 );
        #endif
        irradiance += vBake * PI;
        radiance += vBake * ( 0.12 + 0.5 * metalnessFactor ) * ( 1.0 - 0.6 * roughnessFactor );
        #endif
        #ifdef HR_ACTOR
        // 같은 빛이라도 캐릭터에게는 세게: 방은 어둡고 사람은 또렷하게
        reflectedLight.directDiffuse *= 3.4; reflectedLight.directSpecular *= 2.4;
        vec3 hrNn = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), hrN2 = hrNn * hrNn;
        vec3 hrAmb = hrN2.x * ( hrNn.x > 0.0 ? uCube[0] : uCube[1] ) + hrN2.y * ( hrNn.y > 0.0 ? uCube[2] : uCube[3] ) + hrN2.z * ( hrNn.z > 0.0 ? uCube[4] : uCube[5] );
        irradiance += hrAmb * PI;
        radiance += hrAmb * ( 0.2 + 0.7 * metalnessFactor );
        #endif`)
      .replace('#include <opaque_fragment>', /* glsl */`
        #ifdef HR_REFLECT
        if ( uReflK > 0.0 && hrWn.y > 0.5 ) {
          vec2 ruv = vReflUv.xy / vReflUv.w + ( vec2( hrN.b, hrN.r ) - 0.5 ) * vec2( 0.004, 0.012 );
          vec3 rf = texture2D( uRefl, ruv ).rgb;
          float fr = 0.12 + 0.88 * pow( 1.0 - saturate( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 3.0 );
          outgoingLight += min( rf, vec3( 4.0 ) ) * fr * uReflK * ( 1.0 - 0.75 * roughnessFactor );
        }
        #endif
        #ifdef HR_ACTOR
        // 만화처럼 빛을 몇 단으로 끊는다 (픽셀 그림의 음영)
        float hrA = max( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ), 0.004 ), hrL = max( dot( outgoingLight - totalEmissiveRadiance, vec3( 0.3, 0.6, 0.1 ) ) / hrA, 0.0001 );
        float hrQ = hrL < 0.16 ? 0.1 : hrL < 0.38 ? 0.27 : hrL < 0.75 ? 0.56 : hrL < 1.5 ? 1.0 : 1.3;
        outgoingLight = ( outgoingLight - totalEmissiveRadiance ) * mix( 1.0, hrQ / hrL, 0.85 ) + totalEmissiveRadiance;
        float hrF = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.6 );
        outgoingLight += uRim * hrF * ( 0.35 + 0.65 * saturate( hrNn.y * 0.6 + 0.5 ) );
        outgoingLight *= uTint;
        // 가려진 적: 제 그림을 어둡고 옅게 남긴다. 신호색 테두리는 engine.ts 가 외곽선 자리에 두른다 (구멍을 뚫으면 그 자리가 검은 외곽선이 된다)
        if ( uGhost > 0.0 ) {
          vec3 gb = outgoingLight - totalEmissiveRadiance; float gl = dot( gb, vec3( 0.3, 0.6, 0.1 ) );
          outgoingLight = mix( outgoingLight, mix( vec3( gl ) * vec3( 0.86, 0.92, 1.2 ), gb, 0.5 ) * 0.3 + uEdge * 0.03 + totalEmissiveRadiance * 0.35, uGhost );
        }
        if ( uDissolve > 0.0 ) outgoingLight += uEdge * 5.0 * smoothstep( 0.16, 0.0, hrD );
        outgoingLight = mix( outgoingLight, uFlash.rgb, uFlash.a );
        #endif
        #include <opaque_fragment>
        #ifdef HR_ACTOR
        gl_FragColor.a = hrLine( uOutline, uEdge * uGhost ); // 외곽선을 그릴 자리 표시 (engine.ts 가 읽는다)
        #endif`);
  };
  mat.customProgramCacheKey = () => `hr:${defs}`;
  return mat;
}

/** 방의 재질 (구운 빛을 받는다. bake.ts 로 구운 도형에만 쓴다) */
export function staticMaterial(p: THREE.MeshStandardMaterialParameters = {}, reflect = false) {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...p }), { static: true, reflect });
}


export interface ActorUniforms {
  /** 그 자리의 주변광: +x −x +y −y +z −z 쪽에서 오는 빛 */
  uCube: { value: THREE.Vector3[] };
  uRim: { value: THREE.Color }; uFlash: { value: THREE.Vector4 };
  uFade: { value: number }; uGhost: { value: number }; uDissolve: { value: number };
  /** 신호 · 흩어짐의 가장자리 색 */
  uEdge: { value: THREE.Color };
  /** 빛나는 부분의 밝기 배수 (눈 · 통풍구) */
  uGlow: { value: number };
  uTint: { value: THREE.Color };
  /** 외곽선: 0 = 있음, 1 = 없음 (그림의 알파에 적어 둔다) */
  uOutline: { value: number };
}
export type ActorMaterial = THREE.MeshStandardMaterial & { u: ActorUniforms };
/** 캐릭터 재질: 캐릭터마다 하나 (프로그램은 함께 쓰고 값만 따로) */
export function actorMaterial(edge: string | number = '#89dceb'): ActorMaterial {
  const u: ActorUniforms = {
    uCube: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0.2, 0.2, 0.25)) },
    uRim: { value: new THREE.Color(0.25, 0.3, 0.45) }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
    uFade: { value: 1 }, uGhost: { value: 0 }, uDissolve: { value: 0 }, uEdge: { value: new THREE.Color(edge) }, uGlow: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uOutline: { value: 0 },
  };
  const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true }), { actor: true, own: u as unknown as Record<string, THREE.IUniform> }) as ActorMaterial;
  m.u = u;
  return m;
}

/**
 * 빛 번짐 · 빛줄기: 더해지는 반투명 판. 색 × glow 가 밝기, rough 가 모양 (0 = 둥글게, 1 = 위에서 아래로 옅어지는 빛줄기, 2 = 가로로 긴 띠)
 * blink 가 음수면 천장 등과 함께 꺼진다
 */
export function glowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uLit: G.uLit, uNoise: G.uNoise }, transparent: true, depthWrite: false, ...ADD, side: THREE.DoubleSide,
    vertexShader: /* glsl */`attribute vec4 aMat; attribute vec3 color; varying vec4 vMat; varying vec3 vC; varying vec2 vUv; varying vec3 vWP;
      void main() { vMat = aMat; vC = color; vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`varying vec4 vMat; varying vec3 vC; varying vec2 vUv; varying vec3 vWP; uniform float uTime, uLit; uniform sampler2D uNoise;
      void main() {
        vec2 q = vUv * 2.0 - 1.0; float a;
        if ( vMat.x < 0.5 ) { a = 1.0 - clamp( length( q ), 0.0, 1.0 ); a = a * a * ( 3.0 - 2.0 * a ); }
        else if ( vMat.x < 1.5 ) {
          float e = 1.0 - abs( q.x ); a = smoothstep( 0.0, 0.55, e ) * pow( clamp( vUv.y, 0.0, 1.0 ), 1.35 );
          a *= 0.72 + 0.56 * texture2D( uNoise, vWP.xy / 420.0 + vec2( uTime * 0.006, uTime * 0.012 ) ).g; // 먼지가 흐르는 결
        } else { a = ( 1.0 - q.y * q.y ) * smoothstep( 0.0, 0.25, 1.0 - abs( q.x ) ); }
        float k = vMat.w < 0.0 ? uLit : vMat.w > 0.0 ? smoothstep( -0.25, 0.1, sin( uTime * vMat.w + floor( vWP.x * 0.02 ) * 2.4 ) ) : 1.0;
        gl_FragColor = vec4( vC * vMat.z * a * k, 1.0 );
      }`,
  });
}
