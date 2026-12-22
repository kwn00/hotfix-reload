// 이야기 장면의 사람들: 총을 들지 않은 신입 · 나래(비니, 초록 후드티, 무전기, 노트북) · 한 선배(옆만 남은 흰머리, 안경, 갈색 카디건, 머그) · 쉬는 월요일 아침.
// 키 42점. 오른쪽을 보고 찍고, 왼쪽을 볼 때는 뒤집는다. 자세는 이름으로 고른다 (POSES).
import { abc, Canvas, type Brush, type Ink, type Letters, type Pt } from './npc-paint.ts';

// ---------- 신입 (주인공과 같은 그림. gfx/chars/player.ts) ----------
const SIN = abc(['ABCDE', 'brown'], ['stuvx', 'skin'], ['123456', 'blue'], ['MNOPQ', 'phones'], ['WXYZz', 'shoe'], ['ek', 'eye'], ['L', 'glowLed'], ['FGIJK', 'pack'],
  ['aci', 'sticker'], ['pqr', 'cord']);
const SIN_HEAD = ['.....AA.A....', '..AABAABB.BB.', '.ABBBMMABBBB.', 'BBBCMNBAABBCBB', '.BCCNOCBBBCCC', 'BCCNNOCCBCCCC', '.DNNOOPCuCCt.', '.DNOLOPPttekt', '.DNOLOPPttektt',
  '..OOOOOPttttu', '...EPPuOONvv.', '.....vuuttu..'];
const SIN_BACK = ['...A....A....', '..BBAAABBAB..', '.ABBMMMMMBBA.', '.BMNBBBBBNMB.', '.CNBBBCBBBNC.', 'NNCBCCBCCBCNN', 'MOCCBCCCBCCOM', 'LOCCCDCCDCCOL', 'NOCDCCDCCDCON',
  'OPDCDDCDDCDPO', '..EDDDEDDDE..', '....uvvvu....'];
const PACK = ['..GGG..', '.GFGGI.', 'GFGGGGJ', 'IGGGGIJ', 'JIIIIIJ', 'IGFGGIJ', 'IGaaGIJ', 'IGGGcIJ', 'JGiGGIJ', 'JIGGIJJ', '.JJJJJ.'];
const PACK_BACK = ['...GFGGG...', '..GFGGGGI..', '.GFGGGGGGI.', '.GFGGGGGIJ.', '.IGGGGGGIJ.', '.JIIIIIIIJ.', '.IFGGGGGIJ.', '.IGaaGccIJ.', '.IGGaGcGIJ.', '.JGGiGGGJJ.',
  '.JIGGGGIJJ.', '..JJJJJJK..'];
/** 후드티 (숫자 = 옷감의 단계). 신입은 파랑, 나래는 초록 */
const HOODIE = ['...43332...', '..4322222..', '..43222222.', '.443222223.', '.4433222233', '.4433222233', '.5433222233', '.5443322233', '.5443332334', '.5444555544',
  '.5454444454', '..555555556', '..34444445.', '..45555556.'];
const HOODIE_BACK = ['....2332....', '..22333322..', '.3222222223.', '.3222222223.', '.3322222233.', '.3322222233.', '.3332222333.', '..33222233..', '..33333333..',
  '..33333334..', '..43333334..', '..55555555..', '..34444445..', '..45555556..'];

// ---------- 나래 ----------
const NARAE = abc(['ABCD', 'black'], ['stuvx', 'skin'], ['123456', 'green'], ['PQRST', 'knit'], ['ek', 'eye'], ['WXYZz', 'shoe'], ['mnopq', 'steel'], ['aci', 'sticker'],
  ['FGIJK', 'pack'], ['r', 'glowGreen']);
const NARAE_HEAD = ['.....PQQ......', '...PPQPQQQ....', '..PPQQPQQQQ...', '.QPQQQPQQQQR..', '.QQQQRQQQRQRR.', 'PPQPPQPPQPPQQR', 'QRQQRQQRQQRQRS', '.CDCCDCDDutttC',
  '.BCBCCBDuttekt', '.CBBCBCDtttektt', '.CBCCBCDuttttu', '.CCBCCBDDuvtv.', '..CCDCDD.uuu..'];

// ---------- 한 선배 ----------
const HAN = abc(['RSTU', 'grey'], ['stuvx', 'skin'], ['12345', 'wool'], ['lmn', 'shirt'], ['0gf', 'phones'], ['ek', 'eye'], ['FGIJK', 'leather'], ['qwyz', 'mug']);
const HAN_HEAD = ['.....stt.....', '...sttttuuu..', '..sttttttttuu', '..ttttttttttuu', '.RRvttttttttu', '.SRSuuttSStSS', 'RSSSTuffffffff', 'RSTSfffekgekg', 'SSTTvuugggtggu',
  '.STSvuuttttuuv', '..TTSTuvvvvu..', '...SSTTuttuu..', '....uvSTST....'];
const CARDIGAN = ['...2222ll..', '..212222lm.', '..1222222lm', '.32222222lm', '.332222222l', '.332222222m', '.4332222223', '.4332222223', '.4333222233', '.4433322333',
  '.4443333333', '.4433333334', '..444444445', '..455444554'];

// ---------- 월요일 아침 (쉬는 날: 자명종은 옆에 엎어 두었다) ----------
const MON = abc(['Zabx', 'suit'], ['wW', 'grey'], ['reE', 'tie'], ['1234', 'steel'], ['yY', 'bell']);
const SUIT = ['....Zwwa...', '..aawwwaa..', '.Zaabwwbaa.', '.Zabbbrbbaa', '.ZabbbrebbA', '.aabbbeebbx', '.aabbbbebbx', '.aabbbbbbxx', '.xabbbbbbx.', '..abbbbbbx.',
  '..abbbbbxx.', '..aabbbbxx.', '..xaabbbxx.', '..xxxbbxxx.'];
const CLOCK = ['..1.1.1.1..', '.122222223.', '12222222234', '23333333344', '.y.44444.y.'];

const SHOE = ['.12.....', '212111..', '2322221.', '44444444'], MUG = ['qwy.', 'qwyz', 'wwyz', '.yz.'];

interface Look { head: readonly string[]; map: Letters; top: readonly string[]; cloth: Ink; legs: Ink; feet: Ink; nx: number }
const LOOK: Record<string, Look> = {
  sin: { head: SIN_HEAD, map: SIN, top: HOODIE, cloth: 'blue', legs: 'jean', feet: 'shoe', nx: 5 },
  narae: { head: NARAE_HEAD, map: NARAE, top: HOODIE, cloth: 'green', legs: 'black', feet: 'leather', nx: 6 },
  han: { head: HAN_HEAD, map: HAN, top: CARDIGAN, cloth: 'wool', legs: 'slack', feet: 'leather', nx: 6 },
  monday: { head: [], map: MON, top: SUIT, cloth: 'suit', legs: 'suit', feet: 'suit', nx: 5 },
};
/** 자세: 엉덩이 · 두 발 · 두 손 (점, 발밑이 0), 윗몸이 앞으로 기운 만큼, 고개, 손에 든 것, 앉은 것 */
interface Pose { hip: Pt; near: Pt; far: Pt; hand: Pt; off: Pt; lean?: number; nod?: number; hold?: 'mug' | 'phone' | 'laptop' | 'lap'; seat?: 'stool' | 'none' }
const POSES: Record<string, Pose> = {
  stand: { hip: [0, 17], near: [-3, 0], far: [4, 0], hand: [1, 15], off: [6, 16] },
  walk: { hip: [0, 17], near: [7, 0], far: [-7, 1], hand: [-3, 17], off: [9, 19], lean: 2 },
  mug: { hip: [0, 17], near: [-3, 0], far: [4, 0], hand: [9, 24], off: [5, 16], hold: 'mug' },
  phone: { hip: [0, 17], near: [-3, 0], far: [4, 0], hand: [9, 24], off: [8, 22], nod: 1, hold: 'phone', lean: 1 },
  laptop: { hip: [0, 17], near: [-3, 0], far: [4, 0], hand: [7, 20], off: [8, 27], hold: 'laptop' },
  press: { hip: [0, 17], near: [-4, 0], far: [5, 0], hand: [13, 26], off: [5, 17], lean: 2 },
  point: { hip: [0, 17], near: [-4, 0], far: [4, 0], hand: [12, 30], off: [5, 17], lean: 1 },
  sit: { hip: [0, 13], near: [9, 0], far: [12, 0], hand: [8, 16], off: [9, 17], seat: 'stool' },
  sitmug: { hip: [0, 13], near: [9, 0], far: [12, 0], hand: [9, 21], off: [9, 16], hold: 'mug', seat: 'stool', lean: 1 },
  floor: { hip: [0, 4], near: [12, 0], far: [14, 0], hand: [9, 15], off: [11, 16], hold: 'lap', nod: 1, lean: 1 },
  ledge: { hip: [0, 2], near: [8, -10], far: [11, -8], hand: [9, 10], off: [-6, 3], hold: 'mug' },
};

export class Npc {
  private cv: Canvas; private key = '';
  constructor(readonly id: string, private pose: string, private face: 1 | -1) { this.cv = new Canvas(id === 'narae' ? '#a6e3a1' : id === 'han' ? '#d8c7a0' : '#89b4fa');
    this.frame(0); }
  get root() { return this.cv.root; } get mat() { return this.cv.mat; }
  /** t 초의 모습: 숨쉬기 · 눈 깜빡임 · 김. 바뀐 때에만 다시 찍는다 */
  frame(t: number, pose = this.pose) {
    this.pose = pose; const breathe = Math.sin(t * 2 + this.id.length) > 0.2 ? 1 : 0, blink = (t + this.id.length * 0.7) % 3.4 < 0.12, steam = Math.floor(t * 4) % 4,
      step = Math.floor(t * 7) % 4, key = `${pose}${breathe}${blink}${pose.includes('mug') || pose === 'ledge' ? steam : ''}${pose === 'walk' ? step : ''}`;
    if (key === this.key) return; this.key = key;
    const b = this.cv.brush; b.clear(); if (pose === 'back' || pose === 'chair') back(b, breathe, pose === 'chair');
    else person(b, LOOK[this.id], pose === 'walk' ? walk(step) : POSES[pose] ?? POSES.stand, breathe, blink, steam, this.id);
    this.cv.upload(this.face);
  }
  dispose() { this.cv.dispose(); }
}
const walk = (i: number): Pose => ({ ...POSES.walk, near: ([[8, 0], [1, 0], [-7, 0], [0, 4]] as Pt[])[i], far: ([[-7, 0], [0, 4], [8, 0], [1, 0]] as Pt[])[i],
  hand: [[-4, 18], [0, 17], [5, 19], [0, 17]][i] as Pt, off: [[9, 19], [5, 18], [0, 18], [5, 18]][i] as Pt, hip: [0, i % 2 ? 18 : 17] });

function shoe(b: Brush, f: Pt, ink: Ink, far: boolean) { b.pic(SHOE, abc(['1234', ink]), f[0], f[1], 2, 0, { shade: far ? 1 : 0 }); }
function person(b: Brush, L: Look, p: Pose, breathe: number, blink: boolean, steam: number, id: string) {
  const [hx, hy] = p.hip, lean = p.lean ?? 0, top = L.top.length, sy = hy + top - 5, sx = hx + lean, sit = p.seat || p.hold === 'lap', d = 1 - breathe;
  const rows = d ? L.top.filter((_, i) => i !== 7) : L.top, ty = hy - 2, nearS: Pt = [sx - 0.5, sy - d], farS: Pt = [sx + 3, sy - d];
  if (p.seat === 'stool') { b.begin(); b.rect(-7, hy - 4, 13, 2, 'seat', 0); b.rect(-7, hy - 5, 13, 1, 'seat', 2); b.rect(-1, 1, 2, hy - 6, 'seat', 1);
    b.rect(-6, 0, 12, 1, 'seat', 2); b.end(0); }
  b.joint(farS, p.off, 6, 6.2, -1, [2.1, 1.9, 1.5], L.cloth, 3); hand(b, p.off, 1);
  if (id === 'sin' && !sit) b.pic(PACK, L.map, sx - 3, ty + top - 1 - d, 6, 10, { k: 0 });
  const leg = (f: Pt, far: boolean) => { b.joint([hx + (far ? 1 : -0.5), hy + 0.5], [f[0], f[1] + 3], 7.4, 7.5, 1, [2.75, 2.1, 1.6], L.legs, far ? 2 : 1, far ? 0 : 1);
    shoe(b, f, L.feet, far); };
  leg(p.far, true); if (!sit) leg(p.near, false);
  b.pic(rows, L.map, hx, ty, 5, 0, { lean, k: 2 }); if (sit) leg(p.near, false);
  if (id === 'narae') { b.begin(); b.rect(hx - 4, hy + (sit ? 1 : -1), 3, 5, 'pack', 1); b.rect(hx - 4, hy + (sit ? 6 : 4), 1, 3, 'pack', 3);
    b.rect(hx - 3, hy + (sit ? 4 : 2), 1, 1, 'glowGreen', 0); b.end(1); } // 허리의 무전기
  // 머리
  const nx = sx + (id === 'han' ? 1 : 0), ny = ty + rows.length - 1 - (p.nod ?? 0);
  if (L.head.length) {
    if (id !== 'han') { b.begin(); b.limb(sx - 2, ny, sx + 1, ny + 1, 2.4, 2, L.cloth, 3); b.end(1); } // 후드
    b.pic(blink ? L.head.map(r => r.replace(/e/g, 't').replace(/k/g, r.includes('g') ? 't' : 'v')) : L.head, L.map, nx, ny, L.nx + 1, 0, { lean: p.nod ?? 0, k: 2 });
  } else b.pic(['.ww.', 'wWWw'], L.map, nx + 1, ny + 1, 2, 0, { k: 1 }); // 깃만 남은 목
  // 손에 든 것 · 가까운 팔
  const [ax, ay] = p.hand;
  if (p.hold === 'lap') { b.begin(); b.rect(ax - 2, ay - 2, 10, 1, 'steel', 1); b.rect(ax - 2, ay - 3, 10, 1, 'steel', 3);
    for (let i = 0; i < 8; i++) { b.rect(ax + 8 + (i >> 2), ay - 2 + i, 1, 1, 'steel', 2); b.rect(ax + 7 + (i >> 2), ay - 2 + i, 1, 1, 'glowScreen', i % 3 ? 1 : 0); } b.end(1); }
  if (p.hold === 'laptop') { b.begin(); b.limb(ax - 1, ay - 1, ax + 3, ay + 9, 2, 2, 'steel', 1); b.end(2); b.begin(); b.rect(ax, ay + 4, 2, 2, 'sticker', 0);
    b.rect(ax + 2, ay + 7, 1, 1, 'sticker', 1); b.end(0); }
  b.joint(nearS, p.hand, 6, 6.2, -1, [2.2, 1.95, 1.55], L.cloth, id === 'monday' ? 1 : id === 'han' ? 1 : 2, 2); hand(b, p.hand, 0, id === 'monday');
  if (p.hold === 'mug') { b.pic(MUG, abc(['qwyz', id === 'han' ? 'grey' : 'mug']), ax + 1, ay, 0, 1); b.begin();
    for (let i = 0; i < 3; i++) { const y = ay + 4 + ((i * 2 + steam) % 6); b.rect(ax + 2 + ((y >> 1) % 2), y, 1, 1, 'grey', y > ay + 7 ? 2 : 1); } b.end(0); }
  if (p.hold === 'phone') { b.begin(); b.rect(ax + 1, ay, 2, 5, 'phones', 3); b.rect(ax, ay + 1, 1, 3, 'glowScreen', 0); b.end(1); }
  if (id === 'monday') b.pic(CLOCK, L.map, -17, hy - 4, 0, 0, { k: 0 });
}
function hand(b: Brush, p: Pt, shade: number, glove = false) { b.begin(); b.limb(p[0], p[1], p[0] + 0.3, p[1], 1.6, 1.5, glove ? 'grey' : 'skin', 1 + shade); b.end(1); }

/** 신입의 뒷모습 (chair 면 의자에 앉아 등받이 너머로 어깨와 머리만) */
function back(b: Brush, breathe: number, chair: boolean) {
  const y = chair ? 12 : 17, d = 1 - breathe, top = y + 12 - d;
  if (!chair) for (const s of [-1, 1]) { b.joint([s * 2.4, 17], [s * 3.4, 3], 7.4, 7.5, s < 0 ? 1 : -1, [2.7, 2.2, 1.9], 'jean', 2, 0); b.begin();
    b.rect(s * 3.4 - 2.5, 0, 5, 3, 'shoe', 2); b.rect(s * 3.4 - 2.5, 0, 5, 1, 'shoe', 4); b.end(0); }
  for (const s of [-1, 1]) { b.joint([s * 5, top - 1], chair ? [s * 8, y + 1] : [s * 7, 15], 6, 6.2, s < 0 ? 1 : -1, [2.2, 2, 1.7], 'blue', s < 0 ? 2 : 3, 0);
    if (!chair) hand(b, [s * 7, 14], 1); }
  b.pic(HOODIE_BACK, SIN, 0, y - 1 - d, 6, 0, { k: 1 }); if (!chair) b.pic(PACK_BACK, SIN, 0, y, 5, 0, { k: 1 });
  b.pic(SIN_BACK, SIN, 0, top, 6, 0, { k: 2 });
  if (chair) { b.begin(); b.rect(-9, 7, 18, 16, 'seat', 1); b.rect(-8, 23, 16, 1, 'seat', 0); b.rect(-9, 7, 1, 16, 'seat', 0); b.rect(8, 7, 1, 16, 'seat', 2);
    b.rect(-7, 9, 14, 1, 'seat', 2); b.rect(-10, 5, 20, 3, 'seat', 2); b.rect(-1, 1, 2, 4, 'seat', 2); b.rect(-8, 0, 16, 1, 'seat', 3); b.end(1); }
}
