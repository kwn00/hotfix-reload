// 소리를 굽는 도구: 잡음 · 필터 · 울림 조각. 숫자 배열만 다룬다 (WebAudio · DOM 없음 → node 로 시험한다).
export type Buf = Float32Array<ArrayBuffer>;
export const TAU = Math.PI * 2;

/** 소리용 난수 (-1 ~ 1). 게임 시드와 무관하고, 같은 seed 면 언제나 같은 소리가 구워진다 */
export function rand(seed: number) {
  let s = (seed * 2654435761) | 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 2147483648 - 1; };
}
export const mk = (sr: number, sec: number): Buf => new Float32Array(Math.ceil(sr * sec));
export const noise = (sr: number, sec: number, seed: number): Buf => { const r = rand(seed), b = mk(sr, sec); for (let i = 0; i < b.length; i++) b[i] = r(); return b; };

/** 상수이거나 시간(초)의 함수 */
export type Curve = number | ((t: number) => number);
const at = (c: Curve, t: number) => (typeof c === 'number' ? c : c(t));

/** 2차 필터 (RBJ). 주파수가 시간 함수면 32표본마다 계수를 다시 낸다 */
export function biquad(x: Buf, sr: number, type: 'lp' | 'hp' | 'bp', f: Curve, q = 0.707): Buf {
  const y: Buf = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  const set = (fr: number) => {
    const w = TAU * Math.min(sr * 0.45, Math.max(20, fr)) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
  };
  set(at(f, 0));
  const moving = typeof f === 'function';
  for (let i = 0; i < x.length; i++) {
    if (moving && (i & 31) === 0) set(f(i / sr));
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
/** 거른 잡음 (가장 자주 쓰는 조합) */
export const hiss = (sr: number, sec: number, seed: number, type: 'lp' | 'hp' | 'bp', f: Curve, q?: number) => biquad(noise(sr, sec, seed), sr, type, f, q);

export type Wave = 'sin' | 'tri' | 'saw' | 'sq';
/** 톱니 · 네모의 모서리를 다듬는다 (polyBLEP: 높은 음에서 생기는 찌꺼기 음을 줄인다) */
const blep = (p: number, d: number) => (p < d ? (p /= d, p + p - p * p - 1) : p > 1 - d ? (p = (p - 1) / d, p * p + p + p + 1) : 0);
/** 음 하나. 주파수가 시간 함수면 미끄러진다 */
export function tone(sr: number, sec: number, wave: Wave, f: Curve, duty = 0.5): Buf {
  const o = mk(sr, sec); let ph = 0, fr = at(f, 0);
  for (let i = 0; i < o.length; i++) {
    if ((i & 7) === 0 && typeof f === 'function') fr = f(i / sr);
    const d = Math.min(0.49, Math.max(1e-6, fr / sr));
    if (wave === 'sin') o[i] = Math.sin(TAU * ph);
    else if (wave === 'tri') o[i] = 1 - 4 * Math.abs(((ph + 0.25) % 1) - 0.5);
    else if (wave === 'saw') o[i] = 2 * ph - 1 - blep(ph, d);
    else o[i] = (ph < duty ? 1 : -1) + blep(ph, d) - blep((ph + 1 - duty) % 1, d);
    ph += d; if (ph >= 1) ph -= 1;
  }
  return o;
}
/** f0 → f1 로 T 초 동안 고르게(지수로) 미끄러지는 주파수 */
export const glide = (f0: number, f1: number, T: number) => (t: number) => f0 * Math.pow(f1 / f0, Math.min(1, t / T));

/** 더하기: t0 초부터 gain 배. a 초 만에 커지고 d 초 뒤 1/1000 로 줄어든다 */
export function add(o: Buf, sr: number, src: Buf | ((t: number) => number), t0: number, d: number, g: number, a = 0.0005): Buf {
  const s0 = Math.round(t0 * sr), n = Math.min(o.length - s0, Math.ceil(d * 1.1 * sr)), k = Math.pow(10, -3 / (d * sr)), na = Math.max(1, a * sr);
  const fn = typeof src === 'function';
  let env = g;
  for (let i = 0; i < n; i++) { o[s0 + i] += (fn ? src(i / sr) : src[i % src.length]) * env * (i < na ? i / na : 1); env *= k; }
  return o;
}
/** 더하기: 줄어들지 않고 a 초에 걸쳐 커졌다가 끝의 r 초 동안 사라진다 */
export function hold(o: Buf, sr: number, src: Buf, t0: number, d: number, g: number, a = 0.01, r = 0.03): Buf {
  const s0 = Math.round(t0 * sr), n = Math.min(o.length - s0, Math.round(d * sr), src.length), na = Math.max(1, a * sr), nr = Math.max(1, r * sr);
  for (let i = 0; i < n; i++) o[s0 + i] += src[i] * g * Math.min(1, i / na, (n - i) / nr);
  return o;
}
/** 쇳소리: 배음이 어긋난 사인 묶음 */
export function modes(o: Buf, sr: number, t0: number, fs: readonly number[], ds: readonly number[], gs: readonly number[], g: number): Buf {
  fs.forEach((f, i) => { if (f < sr * 0.45) ring(o, sr, t0, f, ds[i], gs[i] * g); });
  return o;
}
/** 줄어드는 사인 하나. 앞의 두 값으로 다음 값을 내므로 Math.sin 을 매번 부르는 것보다 훨씬 빠르다 */
export function ring(o: Buf, sr: number, t0: number, f: number, d: number, g: number, a = 0.0003): Buf {
  const s0 = Math.round(t0 * sr), n = Math.min(o.length - s0, Math.ceil(d * 1.1 * sr)), k = Math.pow(10, -3 / (d * sr)), w = TAU * f / sr, na = Math.max(1, a * sr);
  const c = 2 * Math.cos(w) * k, k2 = k * k; let y1 = -Math.sin(w) / k * g, y2 = -Math.sin(2 * w) / k2 * g;
  for (let i = 0; i < n; i++) { const y = c * y1 - k2 * y2; o[s0 + i] += i < na ? y * i / na : y; y2 = y1; y1 = y; }
  return o;
}
/** 부품이 맞부딪히는 소리: 짧은 잡음 + 쇠 울림. base 가 낮을수록 무겁다 */
export function clack(o: Buf, sr: number, t0: number, seed: number, base: number, g: number, ring = 1): Buf {
  add(o, sr, hiss(sr, 0.04, seed, 'bp', base * 1.6, 1.2), t0, 0.022, 1.6 * g, 0.0002);
  add(o, sr, hiss(sr, 0.01, seed + 7, 'hp', 4200), t0, 0.006, 0.5 * g, 0.0001);
  return modes(o, sr, t0, [base, base * 1.51, base * 2.34, base * 3.77], [0.05 * ring, 0.035 * ring, 0.028 * ring, 0.018 * ring], [0.5, 0.35, 0.25, 0.15], g);
}
/** 거꾸로 감기 */
export const reverse = (o: Buf): Buf => o.reverse();

/** 마무리: 일그러뜨리기(drive) → 직류 성분 빼기 → 가장 큰 값을 peak 로 → 양 끝을 0 으로 */
export function finish(o: Buf, peak: number, drive = 1): Buf {
  let x1 = 0, y1 = 0;
  for (let i = 0; i < o.length; i++) { const x = drive > 1 ? Math.tanh(o[i] * drive) : o[i]; y1 = x - x1 + 0.9975 * y1; x1 = x; o[i] = y1; }
  const head = Math.min(o.length >> 2, 6), tail = Math.min(o.length >> 2, 480);
  let m = 0;
  for (let i = 0; i < o.length; i++) { o[i] *= Math.min(1, i / head, (o.length - 1 - i) / tail); m = Math.max(m, Math.abs(o[i])); }
  if (m > 0) for (let i = 0; i < o.length; i++) o[i] *= peak / m;
  return o;
}
