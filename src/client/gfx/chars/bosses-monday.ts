// 보스 월요일 아침: 자명종 머리를 한 검은 정장의 저승사자. 예의 바르고, 초침처럼 똑딱 움직인다.
// 알아채기 전에는 얼굴 없는 얌전한 시계다. 시곗바늘은 6시 58분에서 시작해 체력이 줄수록 9시로 다가간다.
// 체력이 절반 아래면 종이 쉬지 않고 떨린다.
// 순간이동: 바늘이 핑핑 돌며 몸이 얇은 세로줄로 접히고(warp), 종을 울리며 그 줄에서 펼쳐진다(appear).
// 쓰러짐: 유리가 깨지고 바늘이 거꾸로 돈다. 정장은 인사하듯 숙이며 접히고 자명종만 남아 울린다.
import * as THREE from 'three';
import { P } from '../pixel.ts';
import type { CharModel } from './types.ts';
import { clamp, damp, lerp, smooth, Spring } from './pose.ts';
import { hash, Ink, ramp, rgb, sprite, type Rgb } from './bosses-ink.ts';

const SUIT = ramp('#100a18', '#251a33', '#443054', '#8a6a94'),
  LINING = ramp('#2a0a18', '#6a1830', '#a82c46', '#e0647a'),
  STEEL = ramp('#1a1a28', '#434860', '#8a92ac', '#e4eaf8'),
  TIE = ramp('#7f1a2e', '#d23347', '#ff6a70'),
  CUFF = ramp('#8a93ad', '#c4cbe0', '#eef0f8', '#ffffff'),
  BRASS = ramp('#3d2418', '#7a4e2a', '#c08a48', '#f2d49a');
const DIAL = rgb('#f0d2c0'),
  DIAL_H = rgb('#ee9f8c'),
  DIAL_S = rgb('#b98a86'),
  DIAL_D = rgb('#8d6070'),
  INK = rgb('#190d18'),
  EYE = rgb('#ff4a4f'),
  EYE_H = rgb('#ffd9c8'),
  MAW = rgb('#3a0a16'),
  TOOTH = rgb('#fffaf0'),
  TICK = rgb('#7a4a58'),
  SEC = rgb('#c4313f'),
  WHITE = rgb('#ffffff'),
  GLASS = rgb('#cfe6ff'),
  PAPER = rgb('#f1ead9'),
  PAPER_S = rgb('#b9ab9c'),
  APRICOT = rgb('#ffb98a');

const SP = { x: '#251a33', X: '#443054', Z: '#8a6a94', '1': '#100a18', w: '#eef0f8', W: '#a9b0c8' };
/** 윗몸: 넓은 어깨, 좁은 허리, 흰 셔츠 */
const TORSO = sprite(
  [
    '.....XZwwwwZX......',
    '...XXZXwWWwXZXX....',
    '..XZXXXwWwwXXXXX...',
    '.XZXXxXXwwXXxXXXX..',
    '.XZXxxXXwwXXxxXXx..',
    '.XXxxxxXXwXXxxxxx..',
    '.XXxxxxxXXXxxxxxx..',
    '..Xxxxxx1Xxxxxxx1..',
    '..Xxxxxx1xxwwxxx1..',
    '..Xxxxxx1xxxxxxx1..',
    '...Xxxxx1Zxxxxx1...',
    '...Xxxxx1xxxxxx1...',
    '...Xxxxx1Zxxxxx1...',
    '...XXxxx1xxxxxx1...',
    '..XXxxxx1xxxxxx11..',
    '..Xxxxxx.1xxxxx11..',
  ],
  9,
  16,
  { pal: SP, round: 0.8 },
);
const SHOE = sprite(['.xX...', 'XZZwX.', '1xxxx1'], 2, 3, { pal: SP, round: 0.15 });
const HAND = sprite(['.ww.', 'wwWw', 'wWWW', '.WW.'], 2, 2, { pal: SP });
/** 총열이 긴 리볼버 (아래로 내린 그림은 따로 돌려 찍는다) */
const GUN = sprite(['...KKKKKKKKKKKK2', '.mnnnnnnnnnnnnl.', 'dmDDlmDmDDDDDDD.', 'ddDDmDDd........', '.KddKd..........', '.KKK............'], 3, 4, {
  pal: { '2': '#7f849c' },
});
const BELL = sprite(['..3333..', '.323322.', '32232222', '22222221', '.111111.'], 4, 5, { pal: { '1': '#5a3820', '2': '#b07c40', '3': '#f0d095' } });

export function makeMonday(): CharModel {
  const k = new Ink(120, 84, '#ff3b52', 3400),
    root = new THREE.Group();
  root.add(k.mesh);
  k.mesh.position.z = -5;
  const nod = new Spring(0, 420, 15),
    lean = new Spring(0, 260, 16),
    rec = new Spring(0, 380, 20),
    hx = new Spring(0, 500, 18);
  let face: 1 | -1 = 1,
    flipT = 0,
    time = 0,
    hp = 1,
    phase = '',
    pt = 0,
    aimK = 0,
    ang = 0,
    tick = 0,
    tock = 1,
    ring = 0,
    mouth = 0,
    dead = 0,
    spin = 0,
    spinV = 0,
    hurtT = 0,
    wind = 0,
    moved = 0,
    pages = 9,
    alert = 0;

  /** 바람에 날리는 천: (x0, y0) 에서 뒤로 흘러가며 점점 크게 펄럭이고 끝이 찢어져 있다. out = 뒤로 밀리는 거리 */
  const cloth = (x0: number, y0: number, w0: number, len: number, out: number, col: readonly Rgb[], seed: number, torn: number) => {
    for (let i = 0; i < len; i++) {
      const u = i / len,
        off = -out * u ** 1.5 + Math.sin(wind * 3.2 - i * 0.36 + seed) * u * 2.8,
        w = Math.max(2, w0 * (1 - u * 0.3)),
        y = Math.round(y0 - i * 0.9 + Math.sin(wind * 2.1 - i * 0.2 + seed) * u * 2);
      if (y < 0) continue;
      for (let j = 0; j < w; j++) {
        const s = j >> 1;
        if (i > len - 2 - torn * 7 * hash(seed + s * 3.3) - (s % 2 ? 3 : 0)) continue;
        const x = Math.round(x0 + off) - j,
          f = Math.sin(j * 0.95 - i * 0.3 + wind * 2.4 + seed);
        k.put(x, y, f > 0.72 ? col[3] : f > 0.1 ? col[2] : f > -0.6 ? col[1] : col[0], 0, j > w - 2 ? -0.7 : j < 1 ? 0.3 : 0, 0.1);
      }
    }
  };
  /** 자명종 머리. (x, y) = 시계판 가운데, tilt = 기울기, rattle = 종이 떠는 정도 */
  const clock = (x: number, y: number, tilt: number, rattle: number, broken: number) => {
    const cs = Math.cos(tilt),
      sn = Math.sin(tilt),
      at = (a: number, b: number): [number, number] => [x + a * cs - b * sn, y + a * sn + b * cs],
      q = Math.floor(time * 32),
      jx = rattle > 0.1 ? Math.round((hash(q) - 0.5) * 2.4 * rattle) : 0,
      jy = rattle > 0.1 ? Math.round(hash(q + 5) * 1.4 * rattle) : 0;
    // 다리 · 종 · 망치
    for (const s of [-1, 1]) {
      const [a, b] = at(s * 6.4, -7.2),
        [c, d] = at(s * 8.4, -10);
      k.tube([a, b, c, d], 1.1, 0.8, STEEL, { line: 0.5 });
    }
    {
      const [m0, m1] = at(0, 9),
        [h0, h1] = at(rattle > 0.1 ? (q % 2 ? 2.4 : -2.4) : 0, 13);
      k.tube([m0, m1, h0, h1], 0.7, 0.7, STEEL, { line: 0.5 });
      k.tube([h0 - 0.8, h1, h0 + 0.8, h1], 1.2, 1.2, BRASS, { line: 0.4 });
      for (const s of [-1, 1]) {
        const [a, b] = at(s * 5.9, 8.8);
        k.stamp(BELL, a + (q % 2 ? jx : -jx) * 0.8, b + jy, { rot: tilt - s * 0.42, flip: s < 0, line: 0.35 });
      }
    }
    const R = 10,
      half = hp < 0.5,
      glow = (half ? 0.3 + 0.12 * Math.sin(time * 9) : 0.26) * (1 - broken * 0.8),
      cx = Math.floor(x),
      cy = Math.floor(y),
      fx = face; // 바늘은 뒤집히지 않게 거꾸로 센다
    for (let j = -11; j <= 11; j++)
      for (let i = -11; i <= 11; i++) {
        const dx = cx + i + 0.5 - x,
          dy = cy + j + 0.5 - y,
          d = Math.hypot(dx, dy);
        if (d > R + 0.8) continue;
        if (d > R) {
          k.dim(cx + i, cy + j, 0.2);
          continue;
        }
        const l = (dx * fx * -0.5 + dy * 0.8) / Math.max(d, 0.1);
        if (d > R - 2) {
          k.put(cx + i, cy + j, STEEL[d > R - 1 ? (l > 0.5 ? 3 : l > -0.2 ? 2 : 1) : l > -0.4 ? 1 : 2], 0, (dx / R) * 0.9, (dy / R) * 0.9);
          continue;
        }
        const sh = d > R - 3.1 && l > 0.1;
        k.put(cx + i, cy + j, sh ? DIAL_S : half ? DIAL_H : DIAL, sh ? glow * 0.5 : glow, (dx / R) * 0.3, (dy / R) * 0.3);
      }
    const dot = (a: number, b: number, c: Rgb, g = 0) => {
      const [u, v] = at(a, b);
      k.put(Math.floor(u), Math.floor(v), c, g);
    };
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      dot(Math.sin(a) * 7.2, Math.cos(a) * 7.2, h % 3 ? DIAL_S : TICK);
      if (h % 3 === 0) dot(Math.sin(a) * 6.4, Math.cos(a) * 6.4, TICK);
    }
    // 얼굴: 평소에는 얼굴 없는 얌전한 시계다가, 주인공을 알아채면 눈에 불이 켜지고 톱니 입이 찢어진다
    const wake = clamp(alert * 1.6 - 0.2, 0, 1),
      eg = (0.55 + 0.8 * alert) * (1 - broken * 0.85),
      shut = hurtT > 0 || wake < 0.3;
    for (const s of [-1, 1])
      for (let i = -1; i < 6; i++)
        for (let j = -1; j < 5; j++) {
          const lo = i < 4 ? 0 : 1,
            hi = i < 1 ? 0 : i < 3 ? 1 : 2,
            a = s * (1.7 + i) + (s > 0 ? 0 : -1) + 0.5,
            b = 1.4 + j,
            inside = i >= 0 && i < 5;
          if (shut) {
            if (hurtT > 0 && inside && j === (i < 2 ? 0 : 1)) dot(a, b, INK);
            continue;
          }
          if (inside && j >= lo && j <= hi) dot(a, b, j === 1 && i === 3 ? EYE_H : EYE, eg);
          else if ((inside && (j === hi + 1 || j === lo - 1)) || (i === 5 && j > 0 && j < 4) || (i === 4 && j === 4)) dot(a, b, INK);
        }
    const mw = Math.round(6 * smooth(wake)),
      mo = Math.round(mouth * 2.4 * wake);
    if (mw > 1)
      for (let i = -mw; i <= mw; i++) {
        const e = Math.abs(i),
          lift = e > 5 ? 2 : e > 3 ? 1 : 0,
          z = (i + 20) % 2,
          top = -3 + lift,
          bot = -5 - (e < 5 ? mo : 0) + lift;
        for (let j = bot - 1; j <= top + 1; j++) dot(i, j, j === bot - 1 || j === top + 1 || e === mw ? INK : MAW, 0.05);
        if (e < mw) {
          dot(i, top, z ? TOOTH : MAW, z ? 0.5 : 0);
          if (z) {
            if (mo > 0) dot(i, top - 1, TOOTH, 0.4);
          } else dot(i, bot, TOOTH, 0.5);
        }
      }
    // 시곗바늘 (6:58 → 9:00): 얼굴을 까맣게 가로질러 테 밖까지 칼날처럼 뻗는다
    const min = (6 * 60 + 58 + (1 - hp) * 122 + spin) / 60,
      blade = (h: number, len: number, wide: number) => {
        const a = (Math.round(h * 60) / 60) * Math.PI * 2,
          u = Math.sin(a) * fx,
          v = Math.cos(a);
        for (let r = -2; r <= len; r += 0.5)
          for (let q = 0; q < (r > len - 3 ? 1 : wide); q++) {
            const c = r > R - 0.5 ? STEEL[r > len - 2 ? 3 : 2] : INK,
              [e, g] = at(u * r - v * q, v * r + u * q);
            k.put(Math.floor(e), Math.floor(g), c, r > len - 2 ? 0.35 : 0);
          }
      };
    // 깨진 유리의 금 (바늘은 그 위에서 거꾸로 돈다)
    if (broken > 0.02) {
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.4;
        let r = 0.5,
          b = a;
        for (let n = 0; n < 9 * Math.min(1, broken * 3); n++) {
          b += (hash(i * 7 + n) - 0.5) * 0.35;
          r += 0.8;
          if (r < 8) dot(Math.sin(b) * r + 1.5, Math.cos(b) * r + 1, n % 3 ? DIAL_D : INK);
        }
      }
    }
    if (dead < 0.72) {
      blade(min / 12, 7.5, 2);
      blade(min, 13.5, 2);
    }
    k.rect(Math.floor(x) - 1, Math.floor(y) - 1, 2, 2, BRASS[2]);
    k.put(Math.floor(x) - 1, Math.floor(y), BRASS[3]);
    // 종소리: 양옆으로 퍼지는 고리
    if (rattle > 0.3)
      for (const s of [-1, 1])
        for (let w = 0; w < 2; w++) {
          const u = (time * 3.2 + w * 0.5) % 1,
            r = 10 + u * 9;
          for (let a = -4; a <= 4; a++) {
            const t = a * 0.1 + 0.45;
            k.put(Math.floor(x + s * Math.cos(t) * r), Math.floor(y + 4 + Math.sin(t) * r), APRICOT, 1.5 * (1 - u) * rattle + 0.1);
          }
        }
  };

  const draw = () => {
    const w = phase === 'warp' ? clamp(pt / 0.42, 0, 1) : phase === 'appear' ? 1 - clamp((pt - 0.05) / 0.3, 0, 1) : 0,
      half = hp < 0.5;
    k.clear(face);
    const D = dead,
      bow = smooth(D / 0.32),
      fall = smooth((D - 0.3) / 0.3),
      bx = Math.round(lean.x * 0.5),
      sway = Math.round(tock * nod.x * 0.4),
      drop = Math.round(fall * 16 + bow * 2),
      sy = 32 - drop;
    // 뒤로 날리는 코트 자락
    {
      const q = half ? 1 : 0.3,
        f = 1 - fall * 0.6;
      cloth(bx - 2, 24 - drop, 7, 24 * f, 27, SUIT, 3.7, q);
      cloth(bx, 21 - drop, 9, 22 * f, 23, LINING, 2.2, q);
      cloth(bx + 2, 22 - drop, 11, 23 * f, 15, SUIT, 0, q);
      cloth(bx - 4, 25 - drop, 5, 20 * f, 9, SUIT, 1.1, q);
    }
    // 먼 팔: 집사처럼 뒷짐을 진다
    if (D < 0.3) k.tube([bx - 6, sy - 3, bx - 9.5, sy - 9, bx - 5, sy - 13], 2.3, 1.8, SUIT, {});
    // 다리
    const stepA = Math.sin(moved) * 3;
    for (const s of [-1, 1]) {
      const fx = s * 3.2 + (s > 0 ? stepA : -stepA) + fall * s * 4,
        kn = s * 2.6 + 1 + fall * 5;
      k.tube([bx + s * 2, 18 - drop, kn, 10 - fall * 5, fx, 2.6], 2.2, 1.7, SUIT, { line: 0.4 });
      k.stamp(SHOE, fx, 0);
    }
    // 앞자락
    cloth(bx + 8, 18 - drop, 5, 13 - fall * 6, 3, SUIT, 4.1, half ? 0.9 : 0.3);
    const bowA = -(bow * 1.25 + fall * 0.35),
      tx = Math.round(bx + bow * 1),
      ty = 17 - drop;
    k.stamp(TORSO, tx, ty, { rot: bow > 0.02 ? bowA : 0, line: 0.35 });
    const neck = (a: number, b: number): [number, number] => {
      const c = Math.cos(bowA),
        s = Math.sin(bowA);
      return [tx + a * c - b * s, ty + a * s + b * c];
    };
    // 넥타이: 셔츠 앞에서 바람을 타고 흔들린다
    {
      const [x, y] = neck(0, 13.5),
        len = half ? 9 : 11;
      for (let i = 0; i < len; i++) {
        const f = Math.sin(wind * 3.6 - i * 0.55) * i * 0.13 - i * i * 0.016,
          wd = i >= 3 && i < len - 2 ? 3 : 2;
        for (let j = 0; j < wd; j++) k.put(Math.round(x + f) + j - 1, Math.round(y) - i, TIE[i === 0 || j === wd - 1 ? 0 : j === 0 ? 2 : 1], 0.15);
      }
    }
    // 머리
    const broken = D > 0 ? smooth((D - 0.02) / 0.1) : 0,
      rattle = Math.max(ring, half && D <= 0 ? 0.55 : 0, D > 0.05 && D < 0.85 ? 0.9 * (1 - smooth((D - 0.6) / 0.25)) : 0),
      hd = neck(-1.6, 24.4),
      roll = smooth((D - 0.42) / 0.3),
      hop = Math.abs(Math.cos(roll * Math.PI * 1.5)) * (1 - roll) * 7 * (D > 0.42 ? 1 : 0);
    const cx = lerp(hd[0], 21, roll) + hx.x + sway,
      cy = lerp(Math.max(10, hd[1]), 10, roll) + hop + Math.min(0, nod.x * 0.35),
      til = bowA * 0.55 - tock * 0.085 - nod.x * 0.04 * tock + hurtT * 0.8 - roll * 1.2;
    if (roll < 0.05) {
      const nk = neck(-0.4, 14.5);
      k.tube([nk[0], nk[1], (nk[0] + cx) / 2, (nk[1] + cy) / 2, cx, cy - 6], 1.9, 1.7, STEEL, { band: 2, wide: 0.9 });
    }
    const headFirst = aimK > 0.4;
    if (headFirst || D > 0) clock(cx, cy, til, rattle, broken);
    // 총 든 긴 팔
    if (D < 0.36) {
      const shX = bx + 6.5,
        shY = sy - 2,
        dx = Math.cos(ang),
        dy = Math.sin(ang),
        k1 = smooth(aimK),
        ux = lerp(13, 9.5 + dx * 1.5 - rec.x, k1),
        uy = lerp(15 + Math.sin(time * 1.1) * 0.4, 33.4 + dy * 1.5 + rec.x * 0.3, k1) - (D > 0 ? D * 40 : 0),
        el: [number, number] = [lerp(13, 12, k1), lerp(23, 25.5, k1)];
      k.tube([shX, shY, el[0], el[1], ux - 1.4, uy], 2.5, 1.7, SUIT, { tight: 0.35 });
      k.tube([ux - 1.6, uy - 0.4, ux - 0.4, uy], 1.7, 1.7, CUFF, { line: 0.5 });
      const ga = k1 < 0.08 ? -Math.PI / 2 : lerp(-1.5, ang + rec.x * 0.06, k1);
      k.stamp(GUN, ux + 1, uy + 0.5, { rot: Math.abs(ga) < 0.02 ? 0 : ga, line: 0.3 });
      k.stamp(HAND, ux, uy, { line: 0.4 });
    }
    if (!headFirst && D <= 0) clock(cx, cy, til, rattle, broken);
    // 나타날 때 흩날리는 달력 종이
    if (pages < 1.1)
      for (let i = 0; i < 12; i++) {
        const u = pages / 1.1,
          a = i * 0.52 + hash(i),
          d = (1 - (1 - u) ** 2) * (15 + hash(i * 3) * 20),
          x = Math.round(Math.cos(a) * d),
          y = Math.round(28 + Math.sin(a) * d * 0.8 - u * u * 22 + Math.sin(time * 9 + i) * 1.5),
          fl = Math.sin(time * 11 + i * 2) > -0.2;
        if (y < 0 || u > 0.92 - hash(i * 5) * 0.2) continue;
        for (let r = 0; r < (fl ? 4 : 2); r++) for (let c = 0; c < 3; c++) k.put(x + c, y - r, r === 0 ? SEC : c === 1 && r === 2 ? PAPER_S : PAPER, 0.35);
      }
    // 유리 조각
    if (D > 0.02 && D < 0.5)
      for (let i = 0; i < 16; i++) {
        const u = (D - 0.02) * 2.4,
          a = hash(i) * 6.28,
          v = 14 + hash(i * 3) * 26,
          x = Math.floor(hd[0] + Math.cos(a) * v * u + 4),
          y = Math.floor(40 + Math.sin(a) * v * u + 14 * u - 62 * u * u);
        if (y < 0) continue;
        k.put(x, y, i % 3 ? GLASS : WHITE, 1.3);
        if (i % 2) k.put(x + 1, y, GLASS, 0.8);
        if (i % 3 === 0) k.put(x, y + 1, GLASS, 0.8);
      }
    // 접히기: 얇은 세로줄로
    if (w > 0.01) {
      const e = w * w * (3 - 2 * w),
        sx = Math.max(0.035, 1 - e),
        st = 1 + e * 0.32,
        q = Math.floor(time * 30);
      k.remap((x, y, o) => {
        const j = w > 0.25 && w < 0.95 ? Math.round((hash(q * 3 + (y >> 2)) - 0.5) * 5 * e) : 0;
        o[0] = (x + 0.5 - j) / sx;
        o[1] = (y + 0.5 - 26) / st + 26;
        return y >= 0 && Math.abs(o[0]) < 40;
      });
      if (e > 0.35) {
        const h = Math.round(74 * (w > 0.9 ? 1 : e)),
          y0 = Math.max(0, Math.round(26 - h / 2));
        for (let y = y0; y < y0 + h; y++) {
          k.put(0, y, WHITE, 1.6 * e);
          if ((y + q) % 5 < 3) k.put(-1, y, APRICOT, 1.8 * e);
        }
      }
    } else if (flipT > 0) {
      const s = Math.max(0.3, 1 - flipT * 7);
      k.remap((x, y, o) => {
        o[0] = (x + 0.5) / s;
        o[1] = y;
        return true;
      });
    }
    k.pool(root, half ? EYE : APRICOT, (0.16 + 0.35 * ring + (w > 0 ? 0.4 * w : 0)) * (1 - D), 130);
  };

  return {
    root,
    mat: k.mat,
    update(f, dt, t) {
      time = t;
      hp = f.hp;
      hurtT = Math.max(0, hurtT - dt);
      if (f.phase !== phase) {
        if (f.phase === 'appear') {
          pages = 0;
          ring = 1;
        }
        phase = f.phase;
        pt = 0;
      } else pt += dt;
      if (f.face !== face) {
        flipT += dt;
        if (flipT > 0.09) {
          face = f.face;
          flipT = 0.09;
        }
      } else flipT = Math.max(0, flipT - dt);
      if (f.hurt) {
        hurtT = 0.14;
        hx.kick(-70);
        lean.kick(-45);
        ring = 1;
      }
      // 초침: 한 번에 한 칸. 절반 아래면 빨라진다
      const beat = Math.floor(t * (hp < 0.5 ? 3.2 : 2));
      if (beat !== tick) {
        tick = beat;
        tock = -tock;
        nod.kick(-64);
      }
      wind += dt * (hp < 0.5 ? 1.7 : 1.15);
      moved += Math.abs(f.vx) * dt * 0.12;
      pages += dt;
      alert = damp(alert, f.alert || phase === 'warp' || phase === 'appear' ? 1 : 0, 8, dt);
      const aiming = f.aim !== null;
      aimK = damp(aimK, aiming || f.fired ? 1 : 0, aiming ? 20 : 5, dt);
      if (f.aim !== null) ang = Math.atan2(-Math.sin(f.aim), Math.cos(f.aim) * f.face);
      if (f.fired) {
        rec.kick(70);
        ring = Math.max(ring, 0.7);
        mouth = 1;
        nod.kick(-20);
      }
      ring = Math.max(phase === 'appear' ? 1 : 0, ring - dt * 1.6);
      mouth = damp(mouth, phase === 'appear' ? 1 : aiming ? 0.7 : hp < 0.5 ? 0.35 : 0, 10, dt);
      spinV = phase === 'warp' ? Math.min(760, spinV + dt * 3600) : phase === 'appear' ? spinV * Math.exp(-dt * 7) : 0;
      spin = phase === 'warp' || phase === 'appear' ? spin + spinV * dt : 0;
      nod.step(0, dt);
      lean.step(aiming ? 2 : 0, dt);
      rec.step(0, dt);
      hx.step(0, dt);
      if (k.due(f.fired || f.hurt)) {
        draw();
        k.flush();
      }
    },
    muzzle(out) {
      return out.set(root.position.x + face * (10.5 + Math.cos(ang) * 13) * P, root.position.y + (36.75 + Math.sin(ang) * 13) * P, 4);
    },
    die(kk, _dir, dt, t) {
      alert = damp(alert, kk < 0.2 ? 1 : 0, 5, dt);
      if (!dead) k.mat.u.uEdge.value.set('#ff9a6a');
      time = t;
      dead = Math.max(0.001, kk);
      phase = 'dead';
      spin -= dt * 260 * (1 - kk);
      wind += dt;
      hurtT = 0;
      aimK = damp(aimK, 0, 9, dt);
      mouth = damp(mouth, 1 - kk, 8, dt);
      ring = 0;
      flipT = 0;
      pages = 9;
      nod.step(0, dt);
      lean.step(0, dt);
      hx.step(0, dt);
      if (k.due(false)) {
        draw();
        k.flush();
      }
    },
    dispose() {
      k.dispose();
    },
  };
}
