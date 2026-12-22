// 효과음 · 악기 · 울림: 소리 파일 없이 순수 함수로 굽는다. 재생하는 쪽(engine.ts)은 배열을 버퍼에 넣고 틀기만 한다.
// 소리 고치기: 아래 표에서 이름을 찾아 층(add · tone · clack)을 바꾼다. 표의 수 = 변형 개수 (되풀이가 티 나지 않게 돌려 쓴다).
// 총 소리의 시간은 화면의 총(rig.ts CYCLE)에 맞춘다. 남은 탄 수에 따라 달라지는 소리는 만들지 않는다 (직접 세는 게임).
import { TAU, add, biquad, clack, finish, glide, hiss, hold, mk, modes, noise, rand, reverse, ring, tone, type Buf } from './dsp.ts';

export const BAKE_RATE = 48000;
/** 낮은 소리가 주인 긴 소리는 절반의 표본으로 굽는다 (시간 · 메모리 절반) */
const HALF = BAKE_RATE / 2;
type Make = (sr: number, v: number) => Buf;
/** 변형 개수 · 만드는 법 · 표본 수 (없으면 BAKE_RATE) */
type Def = readonly [number, Make, number?];

/** 미끄러지는 사인을 더한다 */
const drop = (o: Buf, sr: number, t0: number, f0: number, f1: number, T: number, d: number, g: number, a = 0.0008) => add(o, sr,
  tone(sr, d * 1.15, 'sin', glide(f0, f1, T)), t0, d, g, a);
/** 종소리 · 전기 피아노처럼 배음이 흔들리는 음 (주파수 변조). d 초 뒤 사라지고, 흔들림은 1초에 e^-k 배로 준다 */
function bell(o: Buf, sr: number, t0: number, f: number, d: number, g: number, ratio = 2, idx = 1, k = 8, a = 0.003) {
  const b = mk(sr, d * 1.1), kk = Math.exp(-k / sr), w = TAU * f / sr; let x = idx;
  for (let i = 0; i < b.length; i++) { b[i] = Math.sin(w * i + x * Math.sin(w * ratio * i)); x *= kk; }
  return add(o, sr, b, t0, d, g, a);
}
const note = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** 총열을 떠나는 소리의 공통 뼈대 (주인공 · 저격 · 산탄이 나눠 쓴다) */
function blast(o: Buf, sr: number, seed: number, low: number, bright: number, tail: number) {
  const n = noise(sr, 0.25, seed);
  add(o, sr, tone(sr, 0.004, 'sin', glide(1600, 500, 0.003)), 0, 0.004, 1.5, 0.0001);
  add(o, sr, biquad(n, sr, 'hp', 3000), 0, 0.05, bright, 0.0001);
  add(o, sr, biquad(n, sr, 'bp', t => 1700 * Math.exp(-t * 13) + 480, 0.6), 0, 0.17, 3.6, 0.0003);
  drop(o, sr, 0, 420 * low, 150 * low, 0.035, 0.08, 1.1, 0.0004);
  drop(o, sr, 0.001, 165 * low, 50 * low, 0.08, 0.17, 0.85);
  add(o, sr, hiss(sr, tail * 1.1, seed + 3, 'lp', t => 2600 * Math.exp(-t * 8) + 420), 0.012, tail, 0.8, 0.01);
}

export const SOUNDS = {
  // ---------- 내 총 ----------
  shot: [5, (sr, v) => { const o = mk(sr, 0.5); blast(o, sr, 11 + v * 7, 1 + (v - 2) * 0.015, 1.25, 0.46); return finish(o, 0.93, 2); }],
  /** 반동으로 끝까지 물러남 · 용수철로 닫힘 · 멈춤쇠에 걸림 · 탄피가 끼어 덜 닫힘 */
  slideBack: [3, (sr, v) => {
    const o = mk(sr, 0.1); clack(o, sr, 0, 31 + v, 1450 + v * 40, 1); add(o, sr, hiss(sr, 0.03, 35 + v, 'bp', 4200, 1.5), 0, 0.025, 0.5); return finish(o, 0.5);
  }],
  slideFwd: [3, (sr, v) => {
    const o = mk(sr, 0.16); clack(o, sr, 0, 41 + v, 1050 + v * 30, 1, 1.3); clack(o, sr, 0.007, 44 + v, 2350, 0.35);
    drop(o, sr, 0, 260, 120, 0.03, 0.06, 0.8); return finish(o, 0.6);
  }],
  slideLock: [2, (sr, v) => { const o = mk(sr, 0.2); clack(o, sr, 0, 51 + v, 820, 1, 1.6); clack(o, sr, 0.018, 53 + v, 1900, 0.55, 1.5); return finish(o, 0.62); }],
  slideJam: [2, (sr, v) => {
    const o = mk(sr, 0.14); clack(o, sr, 0, 56 + v, 520, 1, 0.6); add(o, sr, hiss(sr, 0.07, 58 + v, 'bp', 2100, 3), 0.004, 0.06, 0.8, 0.004); return finish(o, 0.55);
  }],
  /** 손으로 당김: 긁히며 물러나 0.09초에 끝에 닿는다 */
  rackBack: [3, (sr, v) => {
    const o = mk(sr, 0.2), n = hiss(sr, 0.1, 21 + v, 'bp', t => 1700 + 16000 * t, 1.4);
    for (let i = 0; i < n.length; i++) n[i] *= 0.6 + 0.4 * Math.sin(TAU * 95 * i / sr);
    hold(o, sr, n, 0, 0.09, 0.55, 0.012, 0.004); clack(o, sr, 0.09, 24 + v, 1300, 1, 1.2); return finish(o, 0.5);
  }],
  rackScrape: [2, (sr, v) => { const o = mk(sr, 0.13); hold(o, sr, hiss(sr, 0.12, 27 + v, 'bp', t => 3400 - 12000 * t, 2.5), 0, 0.12, 1, 0.01, 0.03); return finish(o, 0.34); }],
  dry: [2, (sr, v) => { const o = mk(sr, 0.07); clack(o, sr, 0, 61 + v, 2600, 1); drop(o, sr, 0, 700, 400, 0.01, 0.02, 0.5); return finish(o, 0.42); }],
  trigger: [3, (sr, v) => { const o = mk(sr, 0.03); clack(o, sr, 0, 65 + v, 3400, 1); return finish(o, 0.14); }],
  magOut: [3, (sr, v) => {
    const o = mk(sr, 0.24); clack(o, sr, 0, 71 + v, 1700, 0.9); add(o, sr, hiss(sr, 0.16, 73 + v, 'bp', t => 1200 + 9000 * t, 1.5), 0.02, 0.14, 0.7, 0.02);
    return finish(o, 0.45);
  }],
  /** 빠진 탄창이 바닥에서 튄다 (속이 찼는지 비었는지는 소리로 알 수 없게 언제나 같다) */
  magDrop: [3, (sr, v) => {
    const o = mk(sr, 0.45);
    [0, 0.11, 0.17].forEach((t, i) => { const g = [1, 0.45, 0.2][i]; clack(o, sr, t, 81 + v * 3 + i, 640 + i * 90, g, 1.4); drop(o, sr, t, 190, 90, 0.04, 0.07, 0.9 * g); });
    return finish(o, 0.42);
  }],
  /** 꽂기: 긁히며 들어가 0.14초에 딱 걸린다 (화면의 탄창이 올라오는 시간) */
  magIn: [3, (sr, v) => {
    const o = mk(sr, 0.36); hold(o, sr, hiss(sr, 0.15, 101 + v, 'bp', t => 900 + 6000 * t, 1.6), 0, 0.14, 0.4, 0.06, 0.01);
    clack(o, sr, 0.14, 103 + v, 980, 1.2, 1.2); clack(o, sr, 0.152, 106 + v, 2200, 0.4); drop(o, sr, 0.14, 230, 85, 0.05, 0.09, 1.3); return finish(o, 0.62);
  }],
  magGrab: [4, (sr, v) => {
    const o = mk(sr, 0.16); add(o, sr, hiss(sr, 0.14, 91 + v, 'bp', t => 2100 + 5000 * t, 0.7), 0, 0.12, 0.8, 0.03);
    clack(o, sr, 0.075, 93 + v, 1250 + v * 60, 0.6); return finish(o, 0.32);
  }],
  /** 안 되는 동작: 손이 옷만 스친다 */
  pat: [3, (sr, v) => {
    const o = mk(sr, 0.12); add(o, sr, hiss(sr, 0.1, 95 + v, 'bp', 1100, 0.7), 0, 0.07, 1, 0.004); add(o, sr, hiss(sr, 0.1, 97 + v, 'lp', 420), 0.03, 0.06, 1, 0.004);
    return finish(o, 0.24);
  }],
  pickup: [3, (sr, v) => {
    const o = mk(sr, 0.24); clack(o, sr, 0, 99 + v, 900, 0.8, 1.3); add(o, sr, hiss(sr, 0.12, 100 + v, 'bp', 2600, 0.8), 0.03, 0.1, 0.5, 0.03);
    add(o, sr, tone(sr, 0.16, 'tri', 880), 0.07, 0.13, 0.28, 0.003); return finish(o, 0.38);
  }],
  /** 탄피: 바닥에서 다섯 번 튄다 (간격 · 크기가 줄어든다). 카펫에서는 두 번, 먹먹하게 */
  casing: [4, (sr, v) => {
    const o = mk(sr, 0.75), b = 2870 * (1 + (v - 1.5) * 0.045); let t = 0, gap = 0.17, g = 1;
    for (let i = 0; i < 5; i++) { modes(o, sr, t, [b, b * 1.5, b * 2.13, b * 2.74], [0.11, 0.08, 0.06, 0.04], [0.6, 0.45, 0.3, 0.2], g); t += gap; gap *= 0.6; g *= 0.62; }
    return finish(o, 0.22);
  }],
  casingSoft: [3, (sr, v) => {
    const o = mk(sr, 0.34), b = 2300 * (1 + (v - 1) * 0.06);
    [0, 0.13, 0.2].forEach((t, i) => {
      const g = [1, 0.4, 0.18][i]; modes(o, sr, t, [b, b * 1.5, b * 2.13], [0.05, 0.035, 0.02], [0.6, 0.3, 0.12], g);
      add(o, sr, hiss(sr, 0.03, 85 + v, 'lp', 900), t, 0.03, g);
    });
    return finish(o, 0.15);
  }],
  /** 장전된 채 튕겨 나온 탄: 탄피보다 무겁다 */
  round: [2, (sr, v) => {
    const o = mk(sr, 0.5); let t = 0, gap = 0.13, g = 1;
    for (let i = 0; i < 4; i++) {
      modes(o, sr, t, [1480, 2290, 3410], [0.07, 0.05, 0.03], [0.7, 0.4, 0.2], g); drop(o, sr, t, 420, 260, 0.02, 0.03, 0.5 * g); t += gap; gap *= 0.6; g *= 0.55;
    }
    return finish(biquad(o, sr, 'lp', 7000 - v * 600), 0.28);
  }],

  // ---------- 내 몸 ----------
  // 발소리: 뒤꿈치 → 앞꿈치. 노트북 스피커에서도 들리게 1~1.5kHz 를 꼭 섞는다
  stepCarpet: [6, (sr, v) => {
    const o = mk(sr, 0.15), t1 = 0.034 + v * 0.002; add(o, sr, hiss(sr, 0.1, 111 + v, 'lp', 650), 0, 0.07, 0.9, 0.004);
    add(o, sr, hiss(sr, 0.1, 121 + v, 'bp', 1450, 0.8), 0.003, 0.05, 0.9, 0.005);
    drop(o, sr, 0, 135, 78, 0.04, 0.05, 0.3, 0.002); add(o, sr, hiss(sr, 0.08, 131 + v, 'bp', 1100, 0.7), t1, 0.05, 0.6, 0.006); return finish(o, 0.2);
  }],
  stepHard: [6, (sr, v) => {
    const o = mk(sr, 0.17), t1 = 0.045 + v * 0.002; add(o, sr, hiss(sr, 0.05, 141 + v, 'bp', 1900 + v * 90, 1), 0, 0.028, 1.2, 0.0006);
    drop(o, sr, 0, 230, 110, 0.02, 0.05, 0.7, 0.001);
    add(o, sr, hiss(sr, 0.07, 151 + v, 'bp', 900, 0.8), t1, 0.05, 0.55, 0.004); return finish(o, 0.22);
  }],
  stepMetal: [6, (sr, v) => {
    const o = mk(sr, 0.26), b = 410 + v * 23; modes(o, sr, 0, [b, b * 1.71, b * 2.63, b * 4.1], [0.13, 0.09, 0.06, 0.03], [0.5, 0.4, 0.3, 0.15], 0.8);
    add(o, sr, hiss(sr, 0.04, 161 + v, 'bp', 1600, 1), 0, 0.03, 1, 0.0006); drop(o, sr, 0, 150, 85, 0.05, 0.07, 0.5); clack(o, sr, 0.05, 171 + v, b * 2.2, 0.22);
    return finish(o, 0.23);
  }],
  stepGravel: [6, (sr, v) => {
    const o = mk(sr, 0.18), r = rand(181 + v);
    for (let i = 0; i < 12; i++) add(o, sr, hiss(sr, 0.02, 191 + v * 13 + i, 'bp', 2100 + 1100 * r(), 1), Math.abs(r()) * 0.09, 0.02, 0.35 + 0.3 * Math.abs(r()));
    add(o, sr, hiss(sr, 0.1, 271 + v, 'lp', 500), 0, 0.06, 0.7, 0.003); return finish(o, 0.22);
  }],
  jump: [3, (sr, v) => {
    const o = mk(sr, 0.2); add(o, sr, hiss(sr, 0.18, 281 + v, 'bp', t => 500 + 4200 * t, 0.8), 0, 0.16, 1, 0.03);
    add(o, sr, hiss(sr, 0.05, 285 + v, 'lp', 800), 0, 0.04, 0.8); return finish(o, 0.2);
  }],
  land: [3, (sr, v) => {
    const o = mk(sr, 0.28); drop(o, sr, 0, 170, 55, 0.07, 0.13, 0.8, 0.001); add(o, sr, hiss(sr, 0.12, 291 + v, 'lp', 900), 0, 0.09, 1.3);
    add(o, sr, hiss(sr, 0.07, 295 + v, 'bp', 1400, 0.8), 0.004, 0.06, 1.6); return finish(o, 0.45);
  }],
  grapple: [2, (sr, v) => {
    const o = mk(sr, 0.32); add(o, sr, hiss(sr, 0.3, 301 + v, 'bp', t => 700 + 3000 * t, 0.9), 0, 0.26, 1, 0.05);
    add(o, sr, hiss(sr, 0.08, 305 + v, 'bp', 1300, 0.8), 0.06, 0.07, 1, 0.003); return finish(o, 0.34);
  }],
  takedown: [3, (sr, v) => {
    const o = mk(sr, 0.45); add(o, sr, hiss(sr, 0.12, 311 + v, 'lp', 1300), 0, 0.09, 1.2, 0.0008);
    add(o, sr, hiss(sr, 0.1, 313 + v, 'bp', 1100, 0.7), 0, 0.08, 1.8, 0.0006); drop(o, sr, 0.002, 230, 60, 0.07, 0.16, 0.9); clack(o, sr, 0.012, 315 + v, 700, 1);
    add(o, sr, tone(sr, 0.22, 'sq', glide(880, 90, 0.18)), 0.09, 0.2, 0.16); return finish(o, 0.66, 1.5);
  }],
  /** 맞음: 둔탁한 충격 + 짧은 이명 */
  hurt: [2, (sr, v) => {
    const o = mk(sr, 0.6); drop(o, sr, 0, 240, 70, 0.1, 0.22, 0.95, 0.001); add(o, sr, hiss(sr, 0.2, 321 + v, 'bp', 800, 0.7), 0, 0.14, 2.2);
    add(o, sr, hiss(sr, 0.02, 325 + v, 'hp', 2500), 0, 0.012, 1);
    ring(o, sr, 0.03, 3150, 0.5, 0.13, 0.03); return finish(o, 0.72, 1.6);
  }],
  /** 쓰러짐: 테이프가 늘어지듯 가라앉는다 */
  dead: [1, sr => {
    const o = mk(sr, 1.3), f = glide(330, 38, 1); add(o, sr, biquad(tone(sr, 1.25, 'saw', f), sr, 'lp', t => 2600 * Math.exp(-t * 3) + 90), 0, 1.7, 0.55, 0.004);
    add(o, sr, biquad(tone(sr, 1.25, 'sq', t => f(t) * 1.012), sr, 'lp', t => 1800 * Math.exp(-t * 3) + 90), 0, 1.5, 0.35, 0.004);
    add(o, sr, hiss(sr, 0.7, 331, 'lp', t => 3000 * Math.exp(-t * 6) + 120), 0, 0.7, 0.9, 0.002); drop(o, sr, 0, 120, 34, 0.3, 0.5, 0.6); return finish(o, 0.6, 1.4);
  }, HALF],
  /** 되감아 다시 시작 (0.6초) */
  restore: [1, sr => {
    const o = mk(sr, 0.6); add(o, sr, tone(sr, 0.55, 'sin', t => glide(180, 900, 0.55)(0.55 - Math.min(0.55, t))), 0, 0.6, 0.4, 0.002);
    add(o, sr, noise(sr, 0.5, 341), 0, 0.5, 0.22);
    return finish(biquad(reverse(o), sr, 'bp', 1300, 0.5), 0.34);
  }],
  heart: [1, sr => {
    const o = mk(sr, 0.5);
    // 두 번 뛴다. 60Hz 만으로는 노트북에서 들리지 않아 150 → 80Hz 와 둔한 잡음을 섞는다
    for (const [t, g] of [[0, 1], [0.2, 0.7]] as const) {
      drop(o, sr, t, 66, 42, 0.08, 0.2, 0.8 * g, 0.006); drop(o, sr, t, 190, 85, 0.05, 0.1, 0.9 * g, 0.004);
      add(o, sr, hiss(sr, 0.06, 345, 'bp', 340, 0.8), t, 0.05, 0.9 * g, 0.004);
    }
    return finish(o, 0.6, 1.3);
  }],
  slowIn: [1, sr => {
    const o = mk(sr, 0.55); add(o, sr, tone(sr, 0.5, 'sin', glide(420, 70, 0.35)), 0, 0.5, 1, 0.01);
    add(o, sr, hiss(sr, 0.5, 351, 'lp', glide(3000, 200, 0.35)), 0, 0.45, 0.6, 0.02); return finish(o, 0.42);
  }],
  slowOut: [1, sr => {
    const o = mk(sr, 0.35); hold(o, sr, tone(sr, 0.3, 'sin', glide(90, 480, 0.26)), 0, 0.3, 0.8, 0.06, 0.08);
    hold(o, sr, hiss(sr, 0.3, 353, 'bp', glide(300, 2600, 0.28), 0.7), 0, 0.3, 0.7, 0.2, 0.05); return finish(o, 0.34);
  }],
  focusOut: [1, sr => { const o = mk(sr, 0.12); clack(o, sr, 0, 355, 1900, 0.6); clack(o, sr, 0.05, 357, 1300, 0.5); return finish(o, 0.3); }],
  /** 탄이 귀 옆을 스친다 */
  whiz: [3, (sr, v) => {
    const o = mk(sr, 0.24); hold(o, sr, hiss(sr, 0.22, 361 + v, 'bp', glide(3800 + v * 300, 900, 0.2), 3), 0, 0.22, 1, 0.05, 0.14);
    hold(o, sr, tone(sr, 0.22, 'sin', glide(1900, 700, 0.2)), 0, 0.22, 0.12, 0.05, 0.14); return finish(o, 0.4);
  }],

  // ---------- 적 ----------
  bugShot: [3, (sr, v) => {
    const o = mk(sr, 0.24); add(o, sr, tone(sr, 0.16, 'sq', glide(640, 260, 0.12)), 0, 0.12, 0.42); add(o, sr, hiss(sr, 0.2, 401 + v, 'bp', 1300, 0.7), 0, 0.1, 1.5);
    drop(o, sr, 0, 240, 90, 0.05, 0.09, 0.8); return finish(o, 0.5, 1.4);
  }],
  npeShot: [4, (sr, v) => {
    const o = mk(sr, 0.14); add(o, sr, hiss(sr, 0.1, 411 + v, 'bp', 2400, 0.8), 0, 0.055, 1.5, 0.0002);
    add(o, sr, tone(sr, 0.09, 'sq', glide(980, 260, 0.045)), 0, 0.06, 0.35); drop(o, sr, 0, 300, 130, 0.03, 0.05, 0.6); return finish(o, 0.45, 1.5);
  }],
  spreadShot: [3, (sr, v) => {
    const o = mk(sr, 0.5), n = noise(sr, 0.3, 421 + v);
    for (const t of [0, 0.006, 0.013]) add(o, sr, biquad(n, sr, 'bp', t2 => 1100 * Math.exp(-t2 * 10) + 380, 0.6), t, 0.22, 1.7);
    drop(o, sr, 0, 150, 46, 0.1, 0.22, 0.9); add(o, sr, hiss(sr, 0.03, 425 + v, 'hp', 2600), 0, 0.03, 1.1); return finish(o, 0.7, 2);
  }],
  debtShot: [2, (sr, v) => {
    const o = mk(sr, 0.42); add(o, sr, tone(sr, 0.3, 'saw', glide(330, 95, 0.2)), 0, 0.24, 0.5);
    add(o, sr, hiss(sr, 0.3, 431 + v, 'bp', t => 900 * Math.exp(-t * 8) + 320, 0.7), 0, 0.22, 2.2); drop(o, sr, 0, 150, 52, 0.09, 0.2, 0.8);
    return finish(o, 0.58, 1.8);
  }],
  legacyShot: [2, (sr, v) => {
    const o = mk(sr, 0.4); add(o, sr, tone(sr, 0.2, 'sq', glide(420, 200, 0.12)), 0, 0.14, 0.4); add(o, sr, hiss(sr, 0.2, 441 + v, 'bp', 1000, 0.7), 0, 0.12, 1.5);
    clack(o, sr, 0.05, 445 + v, 560, 0.5);
    add(o, sr, tone(sr, 0.35, 'saw', 60), 0, 0.4, 0.22, 0.01); return finish(o, 0.52, 1.5);
  }],
  qaShot: [2, (sr, v) => {
    const o = mk(sr, 0.7); add(o, sr, tone(sr, 0.18, 'sin', glide(5200, 700, 0.09)), 0, 0.16, 0.8, 0.0002); add(o, sr, hiss(sr, 0.1, 451 + v, 'hp', 2500), 0, 0.05, 1.4, 0.0001);
    add(o, sr, hiss(sr, 0.65, 453 + v, 'lp', t => 1500 * Math.exp(-t * 5) + 300), 0.02, 0.6, 0.6, 0.02); drop(o, sr, 0, 200, 60, 0.07, 0.16, 1); return finish(o, 0.68, 1.6);
  }],
  droneShot: [3, (sr, v) => {
    const o = mk(sr, 0.16); add(o, sr, tone(sr, 0.12, 'tri', glide(1500 + v * 60, 620, 0.06)), 0, 0.09, 1);
    add(o, sr, hiss(sr, 0.06, 461 + v, 'bp', 3000, 1), 0, 0.03, 0.9); return finish(o, 0.4, 1.3);
  }],
  coreShot: [2, (sr, v) => {
    const o = mk(sr, 0.75); blast(o, sr, 471 + v * 5, 0.72, 0.6, 0.6); modes(o, sr, 0, [186, 291, 437, 702], [0.5, 0.36, 0.24, 0.14], [0.6, 0.45, 0.3, 0.2], 0.9);
    return finish(o, 0.78, 1.9);
  }],
  mondayShot: [3, (sr, v) => {
    const o = mk(sr, 0.26); add(o, sr, tone(sr, 0.14, 'sq', glide(2048, 1024, 0.05), 0.25), 0, 0.08, 0.4);
    add(o, sr, hiss(sr, 0.12, 481 + v, 'bp', 1800, 0.8), 0, 0.08, 1.5); drop(o, sr, 0, 260, 70, 0.06, 0.14, 1.1); return finish(o, 0.55, 1.6);
  }],
  /** 쏘기 직전 0.25초의 예고: 소리가 끝나는 순간 탄이 나온다 */
  aimTell: [1, sr => {
    const o = mk(sr, 0.25); [0, 0.085, 0.15, 0.2].forEach((t, i) => add(o, sr, tone(sr, 0.06, 'tri', 1150 + i * 210), t, 0.05, 0.6 + i * 0.13, 0.002));
    hold(o, sr, tone(sr, 0.25, 'sin', glide(500, 1500, 0.25)), 0, 0.25, 0.3, 0.18, 0.012); return finish(o, 0.4);
  }],
  /** 저격(QA 봇) 조준: 1.6초 동안 가늘게 올라간다 */
  qaAim: [1, sr => {
    const o = mk(sr, 1.6), n = tone(sr, 1.6, 'sin', glide(1500, 3000, 1.6)), w = tone(sr, 1.6, 'sin', t => 7 + 10 * t);
    for (let i = 0; i < n.length; i++) n[i] *= 0.75 + 0.25 * w[i];
    hold(o, sr, n, 0, 1.6, 0.8, 0.3, 0.02); hold(o, sr, tone(sr, 1.6, 'sin', glide(752, 1508, 1.6)), 0, 1.6, 0.35, 0.3, 0.02); return finish(o, 0.3);
  }, HALF],
  /** 들켰다: 적이 나를 알아챈 순간 */
  spot: [2, (sr, v) => {
    const o = mk(sr, 0.22), k = 1 + v * 0.06; add(o, sr, tone(sr, 0.07, 'sq', 587 * k), 0, 0.09, 0.4, 0.002);
    add(o, sr, tone(sr, 0.14, 'sq', 880 * k), 0.065, 0.15, 0.5, 0.002); return finish(biquad(o, sr, 'lp', 4200), 0.34);
  }],
  foeHit: [3, (sr, v) => {
    const o = mk(sr, 0.18); clack(o, sr, 0, 491 + v, 760 + v * 70, 0.8, 1.2); add(o, sr, hiss(sr, 0.1, 495 + v, 'lp', 1600), 0, 0.06, 1);
    drop(o, sr, 0, 260, 110, 0.04, 0.08, 0.8); return finish(o, 0.46, 1.3);
  }],
  foeStep: [3, (sr, v) => {
    const o = mk(sr, 0.22); drop(o, sr, 0, 140, 60, 0.05, 0.1, 0.7, 0.002); add(o, sr, hiss(sr, 0.06, 505 + v, 'bp', 700, 0.8), 0, 0.05, 1.3, 0.002);
    clack(o, sr, 0.004, 501 + v, 430, 0.8, 1.4); return finish(o, 0.4);
  }],
  /** 방탄에 튕김 */
  ricochet: [4, (sr, v) => {
    const o = mk(sr, 0.45), f = 3100 + v * 230, w = tone(sr, 0.45, 'sin', 38), g = tone(sr, 0.45, 'sin',
      t => Math.max(900, f - 5200 * t + 90 * w[Math.min(w.length - 1, Math.round(t * sr))]));
    add(o, sr, g, 0, 0.36, 0.55, 0.001); clack(o, sr, 0, 511 + v, 1500, 1, 1.6); return finish(o, 0.46);
  }],
  killSmall: [3, (sr, v) => {
    const o = mk(sr, 0.36); add(o, sr, tone(sr, 0.24, 'sq', glide(620, 90, 0.18)), 0, 0.2, 0.34);
    add(o, sr, hiss(sr, 0.2, 521 + v, 'bp', t => 2600 * Math.exp(-t * 16) + 300, 1), 0, 0.17, 1.5);
    drop(o, sr, 0, 190, 60, 0.07, 0.14, 0.8); [0.09, 0.15, 0.2].forEach((t, i) => ring(o, sr, t, 1700 + 640 * i + v * 90, 0.05, 0.16)); return finish(o, 0.5, 1.2);
  }],
  killBig: [2, (sr, v) => {
    const o = mk(sr, 0.7); add(o, sr, tone(sr, 0.5, 'saw', glide(300, 38, 0.42)), 0, 0.5, 0.5);
    add(o, sr, hiss(sr, 0.4, 531 + v, 'lp', t => 2400 * Math.exp(-t * 9) + 160), 0, 0.34, 1.4);
    drop(o, sr, 0, 150, 46, 0.12, 0.26, 0.9); clack(o, sr, 0.16, 535 + v, 520, 0.8, 1.6); clack(o, sr, 0.3, 537 + v, 660, 0.35, 1.6); return finish(o, 0.62, 1.5);
  }],
  killDrone: [2, (sr, v) => {
    const o = mk(sr, 0.6), w = tone(sr, 0.5, 'sin', 27);
    add(o, sr, tone(sr, 0.5, 'saw', t => glide(900, 120, 0.45)(t) * (1 + 0.12 * w[Math.min(w.length - 1, Math.round(t * sr))])), 0, 0.42, 0.4);
    add(o, sr, hiss(sr, 0.12, 541 + v, 'bp', 2200, 0.8), 0, 0.1, 1.2); clack(o, sr, 0.42, 545 + v, 740, 0.9, 1.5); clack(o, sr, 0.5, 547 + v, 980, 0.4, 1.3);
    return finish(o, 0.48);
  }],

  // ---------- 보스 ----------
  summon: [2, (sr, v) => {
    const o = mk(sr, 0.5); bell(o, sr, 0, 196 + v * 18, 0.4, 0.8, 1.5, 5, 7, 0.02); add(o, sr, tone(sr, 0.4, 'sq', glide(180, 540, 0.3)), 0, 0.36, 0.18, 0.04);
    add(o, sr, hiss(sr, 0.3, 551 + v, 'bp', glide(500, 2600, 0.28), 1.4), 0.02, 0.32, 0.6, 0.1); return finish(o, 0.46);
  }],
  /** 순간이동: 사라짐 0.6초 · 나타남 0.4초 */
  warpOut: [1, sr => {
    const o = mk(sr, 0.66); hold(o, sr, tone(sr, 0.6, 'sin', glide(1250, 220, 0.6)), 0, 0.6, 0.5, 0.01, 0.1);
    hold(o, sr, tone(sr, 0.6, 'tri', glide(1880, 330, 0.6)), 0, 0.6, 0.2, 0.01, 0.1);
    hold(o, sr, hiss(sr, 0.6, 561, 'bp', glide(500, 5200, 0.6), 1.2), 0, 0.6, 0.7, 0.55, 0.03); return finish(o, 0.46);
  }],
  warpIn: [1, sr => {
    const o = mk(sr, 0.55); hold(o, sr, tone(sr, 0.4, 'sin', glide(230, 920, 0.38)), 0, 0.4, 0.5, 0.08, 0.02);
    add(o, sr, hiss(sr, 0.2, 565, 'bp', 1900, 0.7), 0.38, 0.12, 1); drop(o, sr, 0.38, 200, 55, 0.07, 0.17, 1.2); return finish(o, 0.5);
  }],
  /** 모놀리스 조준 1.3초: 팬이 도는 소리가 올라간다 */
  charge: [1, sr => {
    const o = mk(sr, 1.3), f = glide(55, 220, 1.3); hold(o, sr, biquad(tone(sr, 1.3, 'saw', f), sr, 'lp', glide(180, 3200, 1.3), 2), 0, 1.3, 0.6, 0.5, 0.02);
    hold(o, sr, biquad(tone(sr, 1.3, 'saw', t => f(t) * 1.51), sr, 'lp', glide(180, 2600, 1.3)), 0, 1.3, 0.35, 0.7, 0.02);
    hold(o, sr, hiss(sr, 1.3, 571, 'bp', glide(260, 3000, 1.3), 1.5), 0, 1.3, 0.5, 1.1, 0.02); return finish(o, 0.5);
  }],
  ventOpen: [1, sr => {
    const o = mk(sr, 1.5); clack(o, sr, 0, 581, 380, 1.3, 2.4); clack(o, sr, 0.09, 583, 460, 0.7, 2);
    add(o, sr, hiss(sr, 1.45, 585, 'hp', t => 2300 + 1500 * t), 0.05, 1.5, 0.9, 0.05); add(o, sr, hiss(sr, 1, 587, 'bp', 700, 0.8), 0.05, 0.7, 0.8, 0.04);
    return finish(o, 0.52);
  }],
  ventClose: [1, sr => {
    const o = mk(sr, 0.7); hold(o, sr, tone(sr, 0.3, 'saw', glide(70, 130, 0.3)), 0, 0.28, 0.25, 0.05, 0.02); clack(o, sr, 0.28, 591, 330, 1.4, 3);
    drop(o, sr, 0.28, 130, 42, 0.08, 0.3, 1.4); return finish(o, 0.6);
  }],
  bossDown: [1, sr => {
    const o = mk(sr, 2.6); blast(o, sr, 601, 0.6, 0.7, 0.9); add(o, sr, hiss(sr, 2.2, 603, 'lp', t => 2600 * Math.exp(-t * 2.6) + 70), 0.02, 2.2, 1.5, 0.02);
    drop(o, sr, 0.05, 105, 34, 0.5, 1.2, 1, 0.01); add(o, sr, hiss(sr, 1, 605, 'bp', t => 900 * Math.exp(-t * 3) + 300, 0.7), 0, 0.9, 1.6, 0.004);
    const r = rand(607);
    for (let i = 0; i < 12; i++) clack(o, sr, 0.15 + Math.abs(r()) * 1.1, 610 + i, 420 + 900 * Math.abs(r()), 0.5 * Math.abs(r()), 2); return finish(o, 0.85, 1.6);
  }, HALF],

  // ---------- 물건 · 장치 ----------
  glass: [4, (sr, v) => {
    const o = mk(sr, 0.95), r = rand(701 + v); add(o, sr, hiss(sr, 0.12, 705 + v, 'hp', 3300), 0, 0.09, 1.3, 0.0002); drop(o, sr, 0, 420, 180, 0.03, 0.05, 0.6);
    for (let i = 0; i < 22; i++) { const f = 2300 + 5400 * Math.abs(r()), t = Math.abs(r()) ** 2 * 0.6; ring(o, sr, t, f, 0.05 + 0.1 * Math.abs(r()), 0.32 * (1 - t), 0.0003); }
    return finish(o, 0.52);
  }],
  /** 벽 · 책상에 탄이 박힘 */
  impact: [4, (sr, v) => {
    const o = mk(sr, 0.2); add(o, sr, hiss(sr, 0.06, 711 + v, 'bp', 1500 + v * 180, 0.8), 0, 0.045, 1.4, 0.0002); drop(o, sr, 0, 300, 120, 0.03, 0.05, 0.6);
    const r = rand(715 + v);
    for (let i = 0; i < 6; i++) add(o, sr, hiss(sr, 0.01, 717 + i + v, 'hp', 2800), 0.03 + Math.abs(r()) * 0.12, 0.012, 0.25); return finish(o, 0.34);
  }],
  /** 경보 한 번. 높고 낮음을 번갈아 튼다 (변형 0 · 1) */
  siren: [2, (sr, v) => {
    const o = mk(sr, 0.17); const n = tone(sr, 0.17, 'sq', v ? 622 : 880); hold(o, sr, biquad(n, sr, 'lp', 2600), 0, 0.16, 0.8, 0.006, 0.02);
    hold(o, sr, tone(sr, 0.17, 'saw', v ? 311 : 440), 0, 0.16, 0.25, 0.006, 0.02); return finish(o, 0.42);
  }],
  sirenOff: [1, sr => {
    const o = mk(sr, 0.5); add(o, sr, tone(sr, 0.4, 'sq', glide(620, 45, 0.3)), 0, 0.36, 0.4); add(o, sr, hiss(sr, 0.12, 721, 'hp', 2200), 0, 0.09, 1.1, 0.0002);
    [0.05, 0.11, 0.21].forEach((t, i) => add(o, sr, hiss(sr, 0.03, 723 + i, 'bp', 3800, 1), t, 0.03, 0.7)); clack(o, sr, 0.3, 727, 820, 0.5, 1.6);
    return finish(o, 0.5);
  }],
  reinforce: [1, sr => {
    const o = mk(sr, 1.1);
    for (const [f, g] of [[110, 0.5], [164.8, 0.4], [155.6, 0.22]] as const) add(o, sr,
      biquad(tone(sr, 0.9, 'saw', f), sr, 'lp', t => 350 + 1300 * Math.min(1, t * 5) * Math.exp(-t * 2.4), 1.2), 0, 1, g, 0.03);
    [0.35, 0.52, 0.69].forEach((t, i) => { drop(o, sr, t, 130, 55, 0.05, 0.11, 0.7); add(o, sr, hiss(sr, 0.06, 731 + i, 'bp', 1200, 0.8), t, 0.05, 0.6); });
    return finish(o, 0.6, 1.3);
  }],
  /** 스위치: 켜면 형광등이 세 번 깜빡인 뒤 붙는다 */
  switchOn: [1, sr => {
    const o = mk(sr, 0.75); clack(o, sr, 0, 741, 1150, 1); const hum = biquad(tone(sr, 0.4, 'saw', 120), sr, 'hp', 700);
    [0.14, 0.27, 0.4].forEach((t, i) => {
      hold(o, sr, hum, t, i === 2 ? 0.3 : 0.05, 0.3, 0.002, i === 2 ? 0.25 : 0.01); add(o, sr, hiss(sr, 0.02, 743 + i, 'hp', 3200), t, 0.012, 0.5);
    });
    return finish(o, 0.4);
  }],
  switchOff: [1, sr => { const o = mk(sr, 0.35); clack(o, sr, 0, 747, 950, 1); drop(o, sr, 0.01, 240, 60, 0.18, 0.28, 0.5); return finish(o, 0.4); }],
  coffee: [1, sr => {
    const o = mk(sr, 0.95); hold(o, sr, hiss(sr, 0.25, 751, 'bp', glide(700, 2500, 0.24), 1.6), 0, 0.24, 0.55, 0.08, 0.03); clack(o, sr, 0.3, 753, 1500, 0.4, 1.8);
    [72, 76, 79].forEach((m, i) => bell(o, sr, 0.34 + i * 0.07, note(m), 0.45, 0.5, 2, 1.1, 9)); return finish(o, 0.44);
  }],
  /** 문: 터미널 자판 두 번 → 승인 (미 · 시) → 문이 밀린다 */
  door: [1, sr => {
    const o = mk(sr, 0.95); clack(o, sr, 0, 761, 1900, 0.4); clack(o, sr, 0.07, 763, 2100, 0.4); bell(o, sr, 0.14, note(76), 0.22, 0.45, 2, 0.8);
    bell(o, sr, 0.24, note(83), 0.34, 0.5, 2, 0.8);
    hold(o, sr, hiss(sr, 0.5, 765, 'lp', t => 1500 - 1400 * t), 0.3, 0.5, 0.55, 0.12, 0.2); clack(o, sr, 0.78, 767, 420, 0.7, 1.6); return finish(o, 0.44);
  }],
  locked: [1, sr => {
    const o = mk(sr, 0.4);
    for (const t of [0, 0.13]) { add(o, sr, biquad(tone(sr, 0.12, 'sq', 155), sr, 'lp', 1500), t, 0.12, 0.7, 0.002); clack(o, sr, t, 771, 700, 0.35); }
    return finish(o, 0.4);
  }],
  // 드문드문 들리는 방의 소리 (환경음이 고른다)
  farKeys: [4, (sr, v) => {
    const o = mk(sr, 0.9), r = rand(781 + v); let t = 0;
    for (let i = 0; i < 7; i++) { clack(o, sr, t, 783 + i, 1500 + 500 * r(), 0.4 + 0.3 * Math.abs(r()), 0.5); t += 0.07 + 0.07 * Math.abs(r()); }
    return finish(biquad(o, sr, 'lp', 1700), 0.24);
  }],
  disk: [3, (sr, v) => {
    const o = mk(sr, 0.5), r = rand(791 + v); let t = 0;
    for (let i = 0; i < 9; i++) { modes(o, sr, t, [2100, 3350], [0.012, 0.008], [0.6, 0.4], 0.4 + 0.5 * Math.abs(r())); t += 0.02 + 0.045 * Math.abs(r()); }
    return finish(o, 0.22);
  }],
  drip: [3, (sr, v) => {
    const o = mk(sr, 0.4), f = 900 + v * 130; add(o, sr, tone(sr, 0.12, 'sin', glide(f, f * 1.9, 0.05)), 0, 0.08, 0.8, 0.002);
    add(o, sr, tone(sr, 0.12, 'sin', glide(f * 1.3, f * 2.1, 0.04)), 0.09, 0.07, 0.35, 0.002); return finish(o, 0.3);
  }],
  buzz: [3, (sr, v) => {
    const o = mk(sr, 0.4), r = rand(801 + v), h = biquad(tone(sr, 0.4, 'saw', 120), sr, 'hp', 1500); let t = 0;
    for (let i = 0; i < 5; i++) { hold(o, sr, h, t, 0.02 + 0.03 * Math.abs(r()), 0.5, 0.001, 0.004); t += 0.03 + 0.05 * Math.abs(r()); } return finish(o, 0.25);
  }],
  beacon: [1, sr => { const o = mk(sr, 0.3); ring(o, sr, 0, 1900, 0.22, 0.6, 0.004); return finish(o, 0.22); }],
  groan: [2, (sr, v) => {
    const o = mk(sr, 1.8), f = 74 + v * 9;
    hold(o, sr, biquad(tone(sr, 1.8, 'saw', t => f * (1 + 0.05 * Math.sin(5 * t))), sr, 'bp', t => 320 + 160 * Math.sin(3 * t), 3), 0, 1.8, 0.8, 0.6, 0.9);
    return finish(o, 0.3);
  }],

  // ---------- 버튼 · 이야기 ----------
  uiMove: [3, (sr, v) => {
    const o = mk(sr, 0.05); add(o, sr, tone(sr, 0.04, 'tri', 1180 + v * 25), 0, 0.03, 0.8, 0.0008); clack(o, sr, 0, 901 + v, 2900, 0.25); return finish(o, 0.16);
  }],
  uiOk: [1, sr => {
    const o = mk(sr, 0.4); clack(o, sr, 0, 905, 1700, 0.35); bell(o, sr, 0, note(76), 0.16, 0.6, 2, 1, 14); bell(o, sr, 0.06, note(83), 0.28, 0.6, 2, 1, 11);
    return finish(o, 0.3);
  }],
  uiBack: [1, sr => {
    const o = mk(sr, 0.3); clack(o, sr, 0, 907, 1200, 0.35); bell(o, sr, 0, note(76), 0.12, 0.5, 2, 0.8, 14); bell(o, sr, 0.055, note(69), 0.2, 0.6, 2, 0.8, 12);
    return finish(o, 0.26);
  }],
  /** 메신저 알림: 나무를 두 번 두드린 듯 */
  chat: [2, (sr, v) => {
    const o = mk(sr, 0.32);
    const p = (t: number, f: number, g: number) => { add(o, sr, tone(sr, 0.12, 'sin', glide(f * 1.06, f, 0.02)), t, 0.11, g, 0.001); ring(o, sr, t, f * 2.76, 0.04, g * 0.35); };
    p(0, 587 + v * 73, 0.8); p(0.095, 880 + v * 108, 0.9); return finish(o, 0.3);
  }],
  type: [6, (sr, v) => { const o = mk(sr, 0.05); clack(o, sr, 0, 911 + v, 1750 + v * 130, 0.7, 0.6); drop(o, sr, 0, 330 + v * 14, 240, 0.02, 0.03, 0.5); return finish(o, 0.14); }],
  /** 막 · 보스 카드: 거꾸로 감긴 숨 → 큰 타격 */
  card: [1, sr => {
    const o = mk(sr, 2.2); drop(o, sr, 0, 130, 38, 0.2, 1, 0.95, 0.002); add(o, sr, hiss(sr, 0.2, 923, 'bp', 900, 0.7), 0, 0.14, 2.2, 0.0006);
    add(o, sr, hiss(sr, 1.6, 921, 'lp', t => 1900 * Math.exp(-t * 4) + 90), 0, 1.5, 1, 0.002);
    modes(o, sr, 0, [146.8, 220, 311, 466], [2, 1.6, 1.2, 0.8], [0.3, 0.28, 0.2, 0.12], 1); return finish(o, 0.62, 1.4);
  }, HALF],
  // 보스 이름이 뜰 때: 머지 지옥(엇갈린 두 화음) · 모놀리스(쇳덩이) · 월요일 아침(전작에서 월요일이 올 때의 세 음)
  bossMerge: [1, sr => {
    const o = mk(sr, 2.2);
    for (const [f, t] of [[110, 0], [130.8, 0], [164.8, 0], [116.5, 0.11], [138.6, 0.11], [174.6, 0.11]] as const) add(o, sr,
      biquad(tone(sr, 2, 'saw', f * 2), sr, 'lp', x => 3000 * Math.exp(-x * 2.2) + 300), t, 1.8, 0.34, 0.004);
    drop(o, sr, 0, 130, 42, 0.12, 0.5, 0.8); drop(o, sr, 0.11, 130, 42, 0.12, 0.5, 0.7); return finish(o, 0.6, 1.3);
  }, HALF],
  bossMono: [1, sr => {
    const o = mk(sr, 2.4);
    for (const t of [0, 0.5]) {
      const g = t ? 1 : 0.6; modes(o, sr, t, [73.4, 118, 187, 262, 409, 655], [1.7, 1.3, 1, 0.8, 0.5, 0.35], [0.4, 0.5, 0.6, 0.5, 0.4, 0.3], g);
      drop(o, sr, t, 150, 42, 0.1, 0.4, 0.7 * g); clack(o, sr, t, 931, 520, 1.3 * g, 4);
    }
    return finish(o, 0.62, 1.5);
  }, HALF],
  bossMonday: [1, sr => {
    const o = mk(sr, 1.7);
    for (const [f, t, d] of [[196, 0, 0.27], [196, 0.35, 0.27], [146.8, 0.7, 0.9]] as const) {
      hold(o, sr, biquad(tone(sr, d, 'sq', f), sr, 'lp', 2600), t, d, 0.5, 0.004, 0.06); hold(o, sr, tone(sr, d, 'saw', f / 2), t, d, 0.35, 0.004, 0.06);
      drop(o, sr, t, 130, 45, 0.08, 0.25, 0.9);
    }
    return finish(o, 0.42, 1.3);
  }, HALF],
  /** 시계: 똑 · 딱 */
  clock: [2, (sr, v) => { const o = mk(sr, 0.16); clack(o, sr, 0, 941 + v, v ? 1350 : 1750, 1, 1.2); modes(o, sr, 0, [v ? 610 : 790], [0.09], [0.4], 1); return finish(o, 0.34); }],
  /** 롤백 완료: 주제 선율이 다장조로 풀린다 */
  win: [1, sr => {
    const o = mk(sr, 2.6); [69, 72, 76, 81, 79, 84].forEach((m, i) => bell(o, sr, i * 0.11, note(m), 1, 0.4, 2, 1.2, 5));
    [48, 55, 64, 67].forEach(m => bell(o, sr, 0.55, note(m), 1.5, 0.3, 1, 0.8, 3, 0.02)); return finish(o, 0.42);
  }, HALF],
  uiTick: [2, (sr, v) => { const o = mk(sr, 0.06); add(o, sr, tone(sr, 0.05, 'tri', 1560 + v * 60), 0, 0.035, 0.8, 0.0008); return finish(o, 0.18); }],
  /** 메모를 펼침: 종이 */
  read: [2, (sr, v) => {
    const o = mk(sr, 0.34), r = rand(951 + v); hold(o, sr, hiss(sr, 0.3, 953 + v, 'bp', t => 2400 + 2600 * Math.sin(11 * t), 0.8), 0, 0.28, 0.5, 0.05, 0.12);
    for (let i = 0; i < 7; i++) add(o, sr, hiss(sr, 0.01, 957 + i, 'hp', 3000), Math.abs(r()) * 0.22, 0.012, 0.5); return finish(o, 0.24);
  }],

  // ---------- 음악의 타악기 ----------
  kick: [1, sr => {
    const o = mk(sr, 0.42); drop(o, sr, 0, 150, 47, 0.06, 0.36, 1.2, 0.0008); drop(o, sr, 0, 420, 160, 0.015, 0.03, 0.6, 0.0004);
    add(o, sr, hiss(sr, 0.01, 961, 'bp', 2500, 0.8), 0, 0.008, 0.6); return finish(o, 0.85, 1.8);
  }],
  kickSoft: [1, sr => {
    const o = mk(sr, 0.36); drop(o, sr, 0, 110, 48, 0.05, 0.28, 1.2, 0.002); add(o, sr, hiss(sr, 0.03, 963, 'lp', 900), 0, 0.03, 0.4, 0.001);
    return finish(o, 0.7, 1.2);
  }],
  snare: [3, (sr, v) => {
    const o = mk(sr, 0.36); add(o, sr, hiss(sr, 0.3, 965 + v, 'bp', 2600, 0.5), 0, 0.2, 1.5); add(o, sr, hiss(sr, 0.05, 968 + v, 'hp', 5000), 0, 0.05, 0.6);
    drop(o, sr, 0, 330, 185, 0.02, 0.11, 1); hold(o, sr, hiss(sr, 0.22, 971 + v, 'bp', 1500, 0.6), 0.02, 0.2, 0.5, 0.002, 0.05); return finish(o, 0.75, 1.5);
  }],
  rim: [2, (sr, v) => {
    const o = mk(sr, 0.12); modes(o, sr, 0, [820, 1690, 2480], [0.05, 0.03, 0.02], [0.8, 0.5, 0.3], 1);
    add(o, sr, hiss(sr, 0.02, 975 + v, 'bp', 2200, 1), 0, 0.02, 0.8); return finish(o, 0.45);
  }],
  hat: [4, (sr, v) => {
    const o = mk(sr, 0.08);
    for (const f of [2050, 3069, 3697, 4551, 5402, 8000]) add(o, sr, tone(sr, 0.07, 'sq', f), 0, 0.045, 0.2, 0.0003);
    add(o, sr, noise(sr, 0.07, 977 + v), 0, 0.04, 0.6, 0.0003); return finish(biquad(biquad(o, sr, 'hp', 6200), sr, 'lp', 10500), 0.34);
  }],
  hatOpen: [2, (sr, v) => {
    const o = mk(sr, 0.4);
    for (const f of [2050, 3069, 3697, 4551, 5402, 8000]) add(o, sr, tone(sr, 0.36, 'sq', f), 0, 0.3, 0.2, 0.0003);
    add(o, sr, noise(sr, 0.36, 981 + v), 0, 0.28, 0.6, 0.0003); return finish(biquad(biquad(o, sr, 'hp', 5600), sr, 'lp', 10000), 0.34);
  }],
  tom: [3, (sr, v) => {
    const o = mk(sr, 0.5), f = [150, 112, 84][v]; drop(o, sr, 0, f * 1.7, f, 0.05, 0.4, 1.2, 0.001); add(o, sr, hiss(sr, 0.1, 983 + v, 'bp', 900, 0.7), 0, 0.07, 0.6);
    return finish(o, 0.75, 1.5);
  }],
  crash: [1, sr => {
    const o = mk(sr, 1.9);
    for (const f of [1970, 2640, 3480, 4310, 5870, 7340]) add(o, sr, tone(sr, 0.9, 'sq', f), 0, 0.8, 0.14, 0.001); add(o, sr, noise(sr, 1.8, 987), 0, 1.6, 0.8, 0.001);
    return finish(biquad(biquad(o, sr, 'hp', 2600), sr, 'lp', 9000), 0.4);
  }],
  /** 쇳덩이를 치는 소리 (모놀리스) */
  anvil: [2, (sr, v) => {
    const o = mk(sr, 0.9), b = 147 * (1 + v * 0.5);
    modes(o, sr, 0, [b, b * 1.59, b * 2.41, b * 3.55, b * 5.9], [0.8, 0.6, 0.45, 0.3, 0.15], [0.6, 0.5, 0.5, 0.35, 0.25], 0.8); drop(o, sr, 0, 140, 42, 0.08, 0.3, 1.2);
    clack(o, sr, 0, 991 + v, 520, 0.8, 3); return finish(o, 0.8, 1.8);
  }],
  /** 다음 마디로 끌고 가는 거꾸로 심벌 (끝에서 가장 크다) */
  swell: [1, sr => { const o = mk(sr, 1.2); add(o, sr, noise(sr, 1.2, 995), 0, 1.2, 1, 0.001); return finish(biquad(reverse(o), sr, 'bp', glide(900, 5200, 1.15), 0.6), 0.4); }],
} as const satisfies Record<string, Def>;

export type SoundId = keyof typeof SOUNDS;
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];
export const variants = (id: SoundId): number => SOUNDS[id][0];
export const rateOf = (id: SoundId): number => (SOUNDS[id] as Def)[2] ?? BAKE_RATE;
export const bake = (id: SoundId, v: number): Buf => (SOUNDS[id][1] as Make)(rateOf(id), v);

// ---------- 울림 ----------
export type Space = 'office' | 'server' | 'stair' | 'roof' | 'hall';
/** 길이(초) · 벽이 먹는 높은 음(Hz) · 첫 반사까지(초) · 앞쪽 반사들 [시각, 크기] · 쇠 울림(Hz) */
interface Room { sec: number; lp: number; pre: number; early: readonly (readonly [number, number])[]; ring?: readonly number[]; tail: number }
const ROOM: Record<Space, Room> = {
  office: { sec: 0.42, lp: 4200, pre: 0.004, early: [[0.009, 0.7], [0.017, 0.5], [0.026, 0.4], [0.041, 0.25]], tail: 0.5 },
  server: { sec: 0.95, lp: 5200, pre: 0.006, early: [[0.012, 0.6], [0.024, 0.55], [0.036, 0.45], [0.048, 0.35], [0.06, 0.3]], ring: [410, 733, 1290], tail: 0.55 },
  stair: { sec: 1.9, lp: 3000, pre: 0.012, early: [[0.021, 0.6], [0.047, 0.5], [0.083, 0.45], [0.131, 0.3]], tail: 0.7 },
  // 옥상은 벽이 없다: 건너편 건물에서 한 번 (0.18초), 더 먼 곳에서 또 한 번 되울린다
  roof: { sec: 0.6, lp: 2600, pre: 0, early: [[0.004, 0.25], [0.18, 1], [0.187, 0.6], [0.335, 0.4], [0.347, 0.25]], tail: 0.1 },
  // 음악 전용: 어둡고 긴 울림
  hall: { sec: 1.7, lp: 2400, pre: 0.02, early: [[0.03, 0.3], [0.057, 0.25]], tail: 0.8 },
};
/** 방의 울림 (한쪽 귀). 두 귀에 다른 잡음을 써서 넓게 들린다 */
export function impulse(space: Space, ear: 0 | 1, sr = BAKE_RATE): Buf {
  const R = ROOM[space], o = mk(sr, R.sec + R.pre), n = hiss(sr, R.sec, 1001 + ear * 17 + space.length, 'lp', t => R.lp * Math.exp(-t * 1.6 / R.sec) + 200);
  add(o, sr, n, R.pre, R.sec, R.tail, 0.004);
  R.early.forEach(([t, g], i) => {
    const s0 = Math.round((t + (ear ? 0.0011 * (i % 3) : 0.0007 * ((i + 1) % 3))) * sr);
    for (let k = 0; k < 40 && s0 + k < o.length; k++) o[s0 + k] += g * Math.exp(-k / 9) * (k % 2 ? -0.35 : 1) * 0.8;
  });
  for (const f of R.ring ?? []) ring(o, sr, 0.01, f * (ear ? 1.003 : 1), R.sec * 0.8, 0.035, 0.01);
  return finish(biquad(o, sr, 'hp', 160), 0.8);
}
export const SPACES = Object.keys(ROOM) as Space[];

/** 환경음의 바탕: 끊김 없이 도는 분홍 잡음 (낮은 소리가 더 크다). 양 끝을 겹쳐 이음매를 없앤다 */
export function pinkLoop(sec: number, seed: number, sr = BAKE_RATE): Buf {
  const over = Math.round(0.25 * sr), n = Math.round(sec * sr), r = rand(seed), x: Buf = new Float32Array(n + over), o: Buf = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, mean = 0;
  for (let i = 0; i < x.length; i++) {
    const w = r(); b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; x[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
  }
  for (let i = 0; i < n; i++) { const k = i < over ? i / over : 1; o[i] = x[i] * Math.sqrt(k) + (i < over ? x[n + i] * Math.sqrt(1 - k) : 0); mean += o[i] / n; }
  for (let i = 0; i < n; i++) o[i] = Math.max(-1, Math.min(1, o[i] - mean));
  return o;
}
