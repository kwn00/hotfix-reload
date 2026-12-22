// 화면 틀에 쓰는 픽셀 그림: 글자 하나 = 점 하나. 작은 캔버스에 그리고 CSS 로 정수배 늘린다 (바깥 그림 파일은 쓰지 않는다).

import { portrait } from '../story/index.ts';

export const C: Record<string, string> = {
  k: '#11111b', K: '#0b0b12', w: '#eff1f5', W: '#cdd6f4', l: '#a6adc8', n: '#7f849c', m: '#585b70', d: '#313244', D: '#1e1e2e',
  g: '#a6e3a1', G: '#4f9a5d', e: '#24523a', y: '#f9e2af', Y: '#d9a441', o: '#fab387', O: '#c8703c', r: '#f38ba8', R: '#b03a5b', x: '#6b1f3a',
  b: '#89b4fa', B: '#4a6fc4', c: '#89dceb', t: '#94e2d5', p: '#cba6f7', P: '#8560c4', s: '#f2c9a4', S: '#c98f68', h: '#5a3d30', H: '#3a2620',
};
export type Rows = readonly string[];

/** 글자 격자 → 캔버스. size = 점 하나를 몇 --p 로 보일지. swap 으로 글자를 다른 색으로 바꾼다 */
export function sprite(rows: Rows, size = 1, swap: Record<string, string> = {}): HTMLCanvasElement {
  const cv = document.createElement('canvas'), w = Math.max(...rows.map(r => r.length)), h = rows.length;
  cv.width = w; cv.height = h; cv.className = 'spr'; cv.setAttribute('aria-hidden', 'true');
  cv.style.width = `calc(var(--p) * ${w * size})`; cv.style.height = `calc(var(--p) * ${h * size})`;
  const g = cv.getContext('2d')!;
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = swap[r[x]] ?? C[r[x]]; if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } } });
  return cv;
}

export const ICON = {
  /** 들킴: 감은 눈 · 반쯤 뜬 눈 · 크게 뜬 눈 */
  calm: ['...........', '...........', 'g.........g', '.gg.....gg.', '...ggggg...', '..g..g..g..', '...........'],
  alert: ['...........', '...yyyyy...', '.yy.....yy.', 'y...yYy...y', '.yy.yYy.yy.', '...yyyyy...', '...........'],
  alarmed: ['...rrrrr...', '.rrwwwwwrr.', 'rwwwRRRwwwr', 'rwwwRkRwwwr', 'rwwwRRRwwwr', '.rrwwwwwrr.', '...rrrrr...'],
  bolt: ['...cc.', '..cc..', '.cccc.', '...cc.', '..cc..', '.cc...', '.c....'],
  heart: ['.gg.gg.', 'ggggggg', 'ggggggg', '.ggggg.', '..ggg..', '...g...'],
  lock: ['..nnnn..', '.n....n.', '.n....n.', 'rrrrrrrr', 'rrrkkrrr', 'rrrkkrrr', 'rrrrrrrr'],
  open: ['..tttt..', '.t....t.', '.t......', 'tttttttt', 'tttkkttt', 'tttkkttt', 'tttttttt'],
  door: ['nnnnnnn', 'nggggGn', 'nggggGn', 'nggggGn', 'nggykGn', 'nggggGn', 'nggggGn', 'nggggGn'],
  bulb: ['..yyy..', '.ywyyy.', '.yyyyY.', '.yyyyY.', '..yyY..', '..nnn..', '...n...'],
  mag: ['.yyyy.', '.oooo.', '.nnnn.', '.nmnm.', '.nmnm.', '.nmnm.', '.nnnnn', '.mmmmm'],
  clock: ['..yyyyy..', '....y....', '..yyyyy..', '.y..w..y.', 'y...w...y', 'y...www.y', 'y.......y', '.y.....y.', '..yyyyy..'],
  /** 메뉴의 고르는 표시: 탄 하나 */
  round: ['yyyyyyoo..', 'ywwwwyooo.', 'yYYYYyoooO', 'yYYYYyoOO.', 'YYYYYYOO..'],
  skull: ['..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'wkkwwwkkw', 'wkkwwwkkw', 'wwwwkwwww', '.wwwwwww.', '..wkwkw..', '..wkwkw..'],
  check: ['......g', '.....gg', 'g...gg.', 'gg.gg..', '.ggg...', '..g....'],
  cross: ['r...r', 'rr.rr', '.rrr.', 'rr.rr', 'r...r'],
  arrow: ['r....', 'rr...', 'rrr..', 'rrrr.', 'rrrrr', 'rrrr.', 'rrr..', 'rr...', 'r....'],
  next: ['ggggggg', '.ggggg.', '..ggg..', '...g...'],
  note: ['.yyyyyyy.', '.ykkkkky.', '.yyyyyyy.', '.ykkkyyy.', '.yyyyyyy.', '.ykkkkky.', '.yyyyyyy.', '.yyyyy...'],
  sound: ['...w...', '..ww..w', 'www.w.w', 'www.w.w', 'www.w.w', '..ww..w', '...w...'],
  muted: ['...m...', '..mmr.r', 'mmm.rrr', 'mmm..r.', 'mmm.rrr', '..mmr.r', '...m...'],
} satisfies Record<string, Rows>;

/** 말하는 사람의 얼굴 (16x16, 이야기 쪽 그림). 'narae.auto' 처럼 덧붙은 이름도 같은 얼굴 */
export function faceOf(who: string, size = 1): HTMLCanvasElement {
  const cv = portrait(who.split('.')[0]); cv.classList.add('spr'); cv.setAttribute('aria-hidden', 'true');
  cv.style.width = cv.style.height = `calc(var(--p) * ${16 * size})`; return cv;
}

/** 마우스 화살표 · 손 (고를 수 있는 것 위에서) */
const POINTER = [
  'k..........', 'kk.........', 'kwk........', 'kwwk.......', 'kwwwk......', 'kwwwwk.....', 'kwwwwwk....', 'kwwwwwwk...', 'kwwwwwwwk..', 'kwwwwwkkkk.', 'kwwkwwk....',
  'kwk.kwwk...', 'kk..kwwk...', '.....kk....'
];
const HAND = [
  '....kk......', '...kggk.....', '...kggk.....', '...kggk.....', '...kggkkk...', '...kggkggkk.', '.kkkggkggkgk', 'kggkggggggGk', 'kgggggggggGk', '.kggggggggGk',
  '..kgggggggGk', '..kggggggGk.', '...kkkkkkk..'
];
/** 커서 그림을 만들어 CSS 변수로 건다 (화면의 점 크기에 맞춰 2 · 3배) */
export function installCursors(scale: number) {
  const k = Math.max(1, Math.min(4, Math.round(scale))), url = (rows: Rows) => {
    const a = sprite(rows), b = document.createElement('canvas'); b.width = a.width * k; b.height = a.height * k;
    const g = b.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(a, 0, 0, b.width, b.height); return b.toDataURL();
  };
  const st = document.documentElement.style;
  st.setProperty('--cur', `url(${url(POINTER)}) 0 0, default`); st.setProperty('--cur-hand', `url(${url(HAND)}) ${4 * k} 0, pointer`);
}

/** 점무늬로 짙어지는 띠 (번짐 대신). 왼쪽이 짙고 오른쪽으로 갈수록 점이 성기다 */
export function dither(w: number, h: number, color: string, at: (u: number, v: number) => number): HTMLCanvasElement {
  const B = [
    0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59,
    27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21
  ];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.className = 'spr'; cv.setAttribute('aria-hidden', 'true');
  const g = cv.getContext('2d')!; g.fillStyle = color;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x / w, y / h) > (B[(y % 8) * 8 + (x % 8)] + 0.5) / 64) g.fillRect(x, y, 1, 1);
  return cv;
}
