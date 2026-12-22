// 점을 찍는 붓: 하늘(sky.ts)과 3막 방의 그림(act3-*.ts)을 점 하나하나로 그린다.
// 그림의 점 하나 = 화면의 점 하나가 되도록, 놓을 자리의 깊이에 맞춰 크기를 정한다 (dot).
import * as THREE from 'three';
import { P } from '../pixel.ts';
import { EYE } from '../engine.ts';

/** 깊이 z 에 놓인 물건에서 화면 점 하나의 크기 (px) */
export const dot = (z: number) => P * (EYE - z) / EYE;
/** 점무늬(4 × 4) 문턱값 */
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x: number, y: number) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
/** 늘 같은 난수 */
export const seeded = (s: number) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

const RGB = new Map<string, [number, number, number]>();
const rgb = (c: string) => { let v = RGB.get(c); if (!v) { const n = parseInt(c.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; RGB.set(c, v); } return v; };
/** 두 색을 섞는다 (t = 0 이면 a) */
export const mix = (a: string, b: string, t: number) => { const p = rgb(a), q = rgb(b);
  return '#' + [0, 1, 2].map(i => Math.round(p[i] + (q[i] - p[i]) * t).toString(16).padStart(2, '0')).join(''); };

/** 3 × 5 글자: 숫자 하나 = 한 줄(점 세 개를 이진수로), 위에서 아래로 다섯 줄 */
const FONT: Record<string, string> = {
  0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', A: '75755', B: '65656', C: '74447', D: '65556', E: '74647', F: '74644', G: '74557', H: '55755', I: '72227', J: '11157', K: '55655', L: '44447', M: '57755', N: '65555', O: '75557', P: '75744', Q: '75571', R: '75655', S: '74717', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  '-': '00700', ':': '02020', '.': '00002', '/': '11244', '%': '51245', '!': '22202', '>': '42124', '<': '12421', '^': '25000', '+': '02720', '=': '07070', ' ': '00000', '#': '57575', '_': '00007',
};

/** 점 그림판. 색은 '#rrggbb', a = 알파 (sky.ts 는 깜빡임 표시로 쓴다) */
export class Paint {
  readonly data: Uint8Array;
  /** wrap = 가로로 이어지는 그림 */
  constructor(readonly w: number, readonly h: number, readonly wrap = false) { this.data = new Uint8Array(w * h * 4); }
  p(x: number, y: number, c: string, a = 255) {
    x = Math.floor(x); y = Math.floor(y); if (this.wrap) x = ((x % this.w) + this.w) % this.w;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    const i = (y * this.w + x) * 4, v = rgb(c); this.data[i] = v[0]; this.data[i + 1] = v[1]; this.data[i + 2] = v[2]; this.data[i + 3] = a; return this;
  }
  /** 네모 */
  r(x: number, y: number, w: number, h: number, c: string, a = 255) { x = Math.floor(x); y = Math.floor(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c, a); return this; }
  /** 점무늬 네모: k = 채우는 비율 */
  d(x: number, y: number, w: number, h: number, c: string, k: number) { x = Math.floor(x); y = Math.floor(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (bayer(x + i, y + j) < k) this.p(x + i, y + j, c); return this; }
  /** 위에서 아래로 바뀌는 색 (점무늬로 잇는다) */
  g(x: number, y: number, w: number, h: number, cs: readonly string[]) {
    x = Math.floor(x); y = Math.floor(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.ramp(x + i, y + j, cs, (j + 0.5) / h * (cs.length - 1));
    return this;
  }
  /** 색 단계 v (0 ~ 색 수 − 1) 를 점무늬로 끊어 찍는다 */
  ramp(x: number, y: number, cs: readonly string[], v: number, hard = 0.3) {
    v = Math.max(0, Math.min(cs.length - 1, v)); const i = Math.min(cs.length - 2, Math.floor(v)), f = (v - i - hard) / (1 - hard * 2);
    return this.p(x, y, cs[i + (f > bayer(x, y) ? 1 : 0)] ?? cs[0]);
  }
  /** 가로 한 줄을 색 단계 v 로 채운다 (점무늬는 네 점마다 되풀이되므로 그만큼만 셈한다) */
  row(y: number, cs: readonly string[], v: number, hard = 0.3) { for (let x = 0; x < 4; x++) this.ramp(x, y, cs, v, hard); const a = y * this.w * 4;
    for (let n = 16; n < this.w * 4; n *= 2) this.data.copyWithin(a + n, a, a + Math.min(n, this.w * 4 - n)); return this; }
  /** 줄 */
  l(x0: number, y0: number, x1: number, y1: number, c: string, a = 255) { const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.p(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c, a); return this; }
  /** 채운 타원 */
  o(cx: number, cy: number, rx: number, ry: number, c: string, a = 255) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx);
    x <= cx + rx; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.p(x, y, c, a); return this; }
  /** 테두리만 있는 네모 */
  f(x: number, y: number, w: number, h: number, c: string) { return this.r(x, y, w, 1, c).r(x, y + h - 1, w, 1, c).r(x, y, 1, h, c).r(x + w - 1, y, 1, h, c); }
  /** 3 × 5 글자 (s 배로 크게) */
  t(x: number, y: number, str: string, c: string, s = 1, a = 255) {
    for (const ch of str) { const g = FONT[ch] ?? FONT['-']; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if ((Number(g[j]) >> (2 - i)) & 1) this.r(x + i * s, y + j * s, s, s, c, a); x += 4 * s; }
    return this;
  }
  /** 글자 격자를 찍는다 (글자 하나 = 색 하나, '.' 과 빈칸은 투명) */
  m(x: number, y: number, rows: readonly string[], pal: Record<string, string>, flip = false) {
    rows.forEach((s, j) => { for (let i = 0; i < s.length; i++) { const c = pal[s[flip ? s.length - 1 - i : i]]; if (c) this.p(x + i, y + j, c); } }); return this;
  }
  /** 그 자리에 무엇이 찍혀 있는가 */
  has(x: number, y: number) { if (this.wrap) x = ((x % this.w) + this.w) % this.w;
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[(y * this.w + x) * 4 + 3] > 0; }
  /** 캔버스에 옮긴다 (같은 색이 이어지면 한 번에) */
  to(c: CanvasRenderingContext2D) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w;) {
      const i = (y * this.w + x) * 4, d = this.data; if (!d[i + 3]) { x++; continue; }
      let n = 1; while (x + n < this.w && d[i + n * 4] === d[i] && d[i + n * 4 + 1] === d[i + 1] && d[i + n * 4 + 2] === d[i + 2] && d[i + n * 4 + 3]) n++;
      c.fillStyle = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; c.fillRect(x, y, n, 1); x += n;
    }
  }
  /** 아래 줄부터 담은 사본 (텍스처의 순서) */
  flipped() { const { w, h } = this, out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) out.set(this.data.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4); return out; }
  texture() {
    const t = new THREE.DataTexture(this.flipped(), this.w, this.h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter;
    t.wrapS = this.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
  }
}
