// 타이틀 로고: 글자를 점으로 직접 그린다. 윗줄(HOTFIX)은 권총의 슬라이드처럼 뒤로 물러나 탄피를 튕기고 앞으로 닫힌다.
import { el } from './dom.ts';
import { type Rows } from './sprites.ts';

const H3 = '##########', L3 = '###.......', B3 = '###....###';
const GLYPH: Record<string, Rows> = {
  H: [B3, B3, B3, B3, B3, H3, H3, H3, B3, B3, B3, B3, B3], O: ['.########.', H3, H3, B3, B3, B3, B3, B3, B3, B3, H3, H3, '.########.'],
  T: [H3, H3, H3, '...####...', '...####...', '...####...', '...####...', '...####...', '...####...', '...####...', '...####...', '...####...', '...####...'],
  F: [H3, H3, H3, L3, L3, '########..', '########..', '########..', L3, L3, L3, L3, L3], I: Array.from({ length: 13 }, () => '####'),
  X: [B3, B3, '####..####', '.###..###.', '.########.', '..######..', '...####...', '..######..', '.########.', '.###..###.', '####..####', B3, B3],
  R: ['#########.', H3, H3, B3, B3, '###...####', H3, '#########.', '########..', '###.####..', '###..####.', '###...####', B3],
  E: [H3, H3, H3, L3, L3, '########..', '########..', '########..', L3, L3, H3, H3, H3],
  L: [L3, L3, L3, L3, L3, L3, L3, L3, L3, L3, H3, H3, H3], A: ['...####...', '..######..', '.########.', '####..####', B3, B3, B3, H3, H3, H3, B3, B3, B3],
  D: ['########..', '#########.', H3, '###..#####', B3, B3, B3, B3, B3, '###..#####', H3, '#########.', '########..'],
};
/** 핫픽스 리로드 (14점 높이) */
const HANGUL: Rows[] = [
  [
    '...####...##..', '..........##..', '.########.##..', '.########.##..', '..........####', '..######..####', '..##..##..##..', '..######..##..', '..........##..',
    '..............', '......##......', '.....####.....', '...###..###...', '..###....###..'
  ],
  [
    '.########..##.', '.########..##.', '..##..##...##.', '..##..##...##.', '..##..##...##.', '.########..##.', '.########..##.', '...........##.', '..............',
    '..##########..', '..##########..', '..........##..', '..........##..', '..........##..'
  ],
  [
    '......##......', '......##......', '.....####.....', '.....####.....', '....##..##....', '...###..###...', '..###....###..', '.###......###.', '..............',
    '..............', '..............', '..............', '##############', '##############'
  ],
  [],
  [
    '.########..##.', '.########..##.', '.......##..##.', '.########..##.', '.########..##.', '.##........##.', '.########..##.', '.########..##.', '...........##.',
    '...........##.', '...........##.', '...........##.', '...........##.', '...........##.'
  ],
  [
    '..##########..', '..##########..', '..........##..', '..##########..', '..##########..', '..##..........', '..##########..', '..##########..', '..............',
    '......##......', '......##......', '......##......', '##############', '##############'
  ],
  [
    '..##########..', '..##########..', '..##..........', '..##..........', '..##..........', '..##..........', '..##########..', '..##########..', '..............',
    '..............', '..............', '..............', '##############', '##############'
  ],
];

const W = 84, H = 42, TOP = 7, MID = 23, GAP = 1, BACK = 9;
type Ink = { light: string; body: string; low: string; dark: string; line: string };
const STEEL: Ink = { light: '#ffffff', body: '#cdd6f4', low: '#9aa2c0', dark: '#565b78', line: '#0b0b12' };
const GREEN: Ink = { light: '#e2ffdc', body: '#a6e3a1', low: '#6cbf78', dark: '#2f6b48', line: '#0b0b12' };

/** 글자들을 점 자리로 편다 */
function lay(word: string): { cells: Set<number>; w: number } {
  const cells = new Set<number>(); let x = 0;
  for (const c of word) { const g = GLYPH[c]; g.forEach((r, y) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') cells.add(y * 256 + x + i); }); x += g[0].length + GAP; }
  return { cells, w: x - GAP };
}
const TOPW = lay('HOTFIX'), BOTW = lay('RELOAD');

/** 점마다 빛을 준다: 위 모서리는 밝게, 아래로 갈수록 점무늬로 어둡게, 아래 모서리는 두께 */
function paint(g: CanvasRenderingContext2D, w: { cells: Set<number> }, ox: number, oy: number, ink: Ink, rows: number) {
  const has = (x: number, y: number) => w.cells.has(y * 256 + x), dot = (x: number, y: number, c: string) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, 1, 1); };
  for (const k of w.cells) { const x = k & 255, y = k >> 8; for (let j = -1; j <= 3; j++) for (let i = -1; i <= 1; i++) dot(x + i, y + j, ink.line); }
  for (const k of w.cells) { const x = k & 255, y = k >> 8; if (!has(x, y + 1)) { dot(x, y + 1, ink.dark); dot(x, y + 2, ink.dark); } }
  for (const k of w.cells) {
    const x = k & 255, y = k >> 8, v = y / rows;
    dot(x, y, !has(x, y - 1) ? ink.light : !has(x, y + 1) ? ink.low : v > 0.72 ? ink.low : v > 0.45 && (x + y) % 2 ? ink.low : ink.body);
  }
}

export class Logo {
  readonly root = el('div.logo');
  private g: CanvasRenderingContext2D; private t = -1; private back = -1;
  constructor(size = 3) {
    const cv = el('canvas.spr'); cv.width = W; cv.height = H; cv.style.width = `calc(var(--p) * ${W * size})`; cv.style.height = `calc(var(--p) * ${H * size})`;
    this.g = cv.getContext('2d')!; this.draw(0, 0);
    this.root.setAttribute('role', 'img'); this.root.setAttribute('aria-label', 'HOTFIX RELOAD, 핫픽스 리로드'); this.root.append(cv, korean(size - 1));
  }
  /** 슬라이드를 한 번 당긴다 */
  rack() { this.t = 0; }
  frame(dt: number) {
    if (this.t < 0) return;
    this.t += dt; const t = this.t;
    // 뒤로(0.09초) → 잠깐 잡고 → 앞으로 부딪히며 닫힘(0.07초). 탄피는 끝까지 물러난 순간 튀어나간다
    const x = t < 0.09 ? BACK * (1 - (1 - t / 0.09) ** 2) : t < 0.24 ? BACK : t < 0.31 ? BACK * (1 - ((t - 0.24) / 0.07) ** 2) : t < 0.35 ? -1 : 0;
    this.draw(Math.round(x), t);
    if (t > 1.1) { this.t = -1; this.draw(0, 0); }
  }
  private draw(back: number, t: number) {
    if (back === this.back && t === 0) return; this.back = back;
    const g = this.g, x0 = 11; g.clearRect(0, 0, W, H);
    // 총열: 슬라이드가 물러나면 앞쪽에 드러난다
    if (back > 1) {
      const ex = x0 + TOPW.w; g.fillStyle = '#0b0b12'; g.fillRect(ex - back - 1, TOP + 2, back + 4, 7); g.fillStyle = '#7f849c';
      g.fillRect(ex - back - 1, TOP + 3, back + 3, 5); g.fillStyle = '#bac2de'; g.fillRect(ex - back - 1, TOP + 3, back + 3, 1); g.fillStyle = '#313244';
      g.fillRect(ex + 1, TOP + 4, 1, 3);
    }
    paint(g, BOTW, x0 + 3, MID, GREEN, 13);
    paint(g, TOPW, x0 - back, TOP, STEEL, 13);
    // 슬라이드 뒤쪽의 손잡이 줄무늬
    for (let i = 0; i < 4; i++) {
      const x = x0 - back - 3 - i * 2; g.fillStyle = '#0b0b12'; g.fillRect(x - 1, TOP + 1, 3, 13); g.fillStyle = i % 2 ? '#7f849c' : '#9aa2c0';
      g.fillRect(x, TOP + 2, 1, 11);
    }
    // 튀어나가는 탄피
    if (t > 0.08 && t < 1.1) {
      const u = t - 0.08, x = Math.round(x0 + 30 - u * 34), y = Math.round(TOP - 2 - 46 * u + 74 * u * u), s = Math.floor(u * 22) % 4; g.fillStyle = '#0b0b12';
      g.fillRect(x - 1, y - 1, s % 2 ? 4 : 7, s % 2 ? 7 : 4); g.fillStyle = '#f9e2af'; g.fillRect(x, y, s % 2 ? 2 : 5, s % 2 ? 5 : 2); g.fillStyle = '#d9a441';
      g.fillRect(x + (s % 2 ? 1 : 0), y + (s % 2 ? 0 : 1), s % 2 ? 1 : 5, s % 2 ? 5 : 1);
    }
  }
}

/** 한글 이름: 한 획이 점 두 개 굵기 */
function korean(size: number) {
  const n = HANGUL.reduce((a, q) => a + (q.length ? 15 : 6), 0) + 2, cv = el('canvas.spr'); cv.width = n; cv.height = 18;
  cv.style.width = `calc(var(--p) * ${n * size})`; cv.style.height = `calc(var(--p) * ${18 * size})`;
  const g = cv.getContext('2d')!, each = (f: (x: number, y: number) => void) => {
    let x = 1; for (const q of HANGUL) { q.forEach((r, y) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') f(x + i, y + 1); }); x += q.length ? 15 : 6; }
  };
  g.fillStyle = '#0b0b12'; each((x, y) => g.fillRect(x - 1, y - 1, 3, 5));
  g.fillStyle = '#6b4a2b'; each((x, y) => g.fillRect(x, y + 1, 1, 1));
  each((x, y) => { g.fillStyle = y < 5 ? '#fff3d6' : '#f9e2af'; g.fillRect(x, y, 1, 1); });
  return cv;
}
