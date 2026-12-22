// 악보: 음악을 자료로 적고, 한 마디씩 음 목록을 뽑는다. 소리는 내지 않는다 (music.ts 가 연주한다. node 로 시험한다).
//
// 주제 선율 — 라 도 미 라' 솔 미 도 (Friday Deploy 게임 곡의 첫 마디). 세 곳에서 다시 나온다:
//   타이틀: 두 배 느리게, 멀리서 · 3막과 마지막 보스: 마단조로 옮겨 앞으로 달린다 · 엔딩: 같은 음 그대로인데 밑의 화음이 다장조로 풀린다.
//
// 악보 적는 법
//   가락  'A4:2 C5:2 -:4'  음이름:칸 수 (칸 = 16분음표, - 는 쉼). 한 줄 = 한 마디 = 16칸
//   화음  'A1 | E3 G3 C4 B4'  앞 = 베이스, 뒤 = 깔리는 음. 한 마디에 둘이면 ' / ' 로 나눈다
//   박자  'X..x' 센 타격 X · 보통 x · 여린 o · 쉼 .   베이스는 r 근음 5 다섯째 8 옥타브 7 일곱째 - 앞 음 이어서
//   분산  '0.2.1' 화음의 몇 번째 음인가 (낮은 쪽부터, 화음보다 크면 한 옥타브 위)
import type { AudioFrame } from '../contracts.ts';
import type { SoundId } from './synth.ts';
import { rand } from './dsp.ts';

export type TrackId = 'title' | 'act1' | 'act2' | 'act3' | 'merge' | 'monolith' | 'monday' | 'resolve' | 'ending';
/** 층. 장면의 긴장도에 따라 층마다 크기를 바꾼다 */
export type Stem = 'pad' | 'keys' | 'bass' | 'arp' | 'drums' | 'hats' | 'lead' | 'alt';
export const STEMS: readonly Stem[] = ['pad', 'keys', 'bass', 'arp', 'drums', 'hats', 'lead', 'alt'];
export type Voice = 'pad' | 'choir' | 'ep' | 'bell' | 'blip' | 'round' | 'pulse' | 'reese' | 'pluck' | 'glass' | 'synth' | 'soft' | 'brass' | 'square' | 'alarm';
/** 한 음: midi 여럿이면 함께 울린다. drum 이면 타악기 */
export interface Note { stem: Stem; voice?: Voice; drum?: SoundId; step: number; len: number; midi: number[]; vel: number; pan: number; variant?: number }

export function midi(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`음 이름이 이상하다: ${name}`);
  return (Number(m[3]) + 1) * 12 + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as 'C'] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
/** 가락 한 줄 → 음들 */
export function line(src: string): { step: number; len: number; midi: number }[] {
  const out: { step: number; len: number; midi: number }[] = []; let step = 0;
  for (const tok of src.trim().split(/\s+/)) { const [n, l] = tok.split(':'), len = l ? Number(l) : 1; if (n !== '-') out.push({ step, len, midi: midi(n) }); step += len; }
  if (step % 16) throw new Error(`한 마디(16칸)의 배수가 아니다 (${step}): ${src}`);
  return out;
}
export interface Chord { bass: number; notes: number[] }
const chord = (src: string): Chord => { const [b, n] = src.split('|'); return { bass: midi(b.trim()), notes: n.trim().split(/\s+/).map(midi).sort((a, c) => a - c) }; };
const bar = (src: string): Chord[] => src.split(' / ').map(chord);

/** 층의 크기: [고요(이야기 · 카드) , 정상, 경고, 장애] */
type Levels = readonly [number, number, number, number];
interface Groove { k?: string; s?: string; h?: string; o?: string; r?: string; t?: string; a?: string }
export interface Track {
  bpm: number; swing: number;
  /** 화음 (한 줄 = 한 마디. 곡의 길이) */
  chords: readonly string[];
  pad: Voice; padVel: number;
  /** 화음을 짚는 박자들 · 목소리 */
  keys?: { voice: Voice; vel: number; comp: readonly string[]; up?: number };
  bass?: { voice: Voice; vel: number; pats: readonly string[]; up?: number };
  arp?: { voice: Voice; vel: number; pats: readonly string[]; up?: number };
  /** 정상일 때의 박자 · 긴장했을 때의 박자들 · 마디를 넘기는 채움 */
  drums?: { kick: SoundId; snare: SoundId; grooves: readonly Groove[]; fills: readonly Groove[]; vel: number };
  lead?: { voice: Voice; vel: number; bars: readonly string[] };
  /** 두 번째 가락 (보스마다 뜻이 다르다. alt() 참고) */
  alt?: { voice: Voice; vel: number; bars: readonly string[] };
  mix: Record<Stem, Levels>;
  /** 한 번만 연주하고 끝난다 */
  once?: boolean;
  /** 싸움이 시작되는 순간 첫 마디부터 다시 (보스) */
  drop?: boolean;
  /** 이만큼(초) 걸려 스며든다 (없으면 바로) */
  rise?: number;
}

const OFF: Levels = [0, 0, 0, 0];
const no = (m: Partial<Record<Stem, Levels>>): Record<Stem, Levels> => ({ pad: OFF, keys: OFF, bass: OFF, arp: OFF, drums: OFF, hats: OFF, lead: OFF, alt: OFF, ...m });

export const TRACKS: Record<TrackId, Track> = {
  // ---------- 타이틀: 불 꺼진 사무실 창밖의 도시 ----------
  title: {
    bpm: 72, swing: 0.1, pad: 'pad', padVel: 0.8, rise: 2,
    chords: ['A1 | E3 G3 C4 B4', 'F1 | E3 A3 C4 G4', 'C2 | E3 G3 D4 B4', 'G1 | D3 B3 E4 A4', 'A1 | E3 G3 C4 B4', 'F1 | E3 A3 C4 B4', 'D2 | F3 A3 C4 E4',
      'E1 | E3 A3 B3 D4 / E1 | E3 G#3 D4 F4'],
    keys: { voice: 'ep', vel: 0.5, comp: ['x.......o.......', 'x.........o.....', '....x.......o...'] },
    bass: { voice: 'round', vel: 0.75, pats: ['r-------------..', 'r---------5---..'] },
    lead: { voice: 'bell', vel: 0.62,
      bars: ['A4:4 C5:4 E5:4 A5:4', '-:4 G5:4 E5:4 C5:4', 'E5:8 D5:4 B4:4', 'A4:12 -:4', 'A4:4 C5:4 E5:4 B5:4', '-:4 A5:4 E5:4 C5:4', 'A5:8 E5:4 D5:4', 'E5:8 G#4:8'] },
    mix: no({ pad: [0.8, 0.75, 0.75, 0.75], keys: [0.25, 0.7, 0.7, 0.7], bass: [0.4, 0.65, 0.65, 0.65], lead: [0, 1, 1, 1] }),
  },
  // ---------- 1막 · 금요일 밤: 로파이 누아르 ----------
  act1: {
    bpm: 98, swing: 0.2, pad: 'pad', padVel: 0.7, rise: 0.6,
    chords: ['A1 | E3 G3 C4 B4', 'A1 | E3 G3 C4 D4', 'F1 | E3 A3 C4 G4', 'E1 | D3 G#3 B3 F4', 'A1 | E3 G3 C4 B4', 'F1 | E3 A3 C4 G4', 'D2 | F3 A3 C4 E4',
      'E1 | E3 A3 B3 D4 / E1 | D3 G#3 B3 F4'],
    keys: { voice: 'ep', vel: 0.55, comp: ['x......o..x.....', 'x..x......o.....', '..x....x..o.....', 'x.........x..o..'], up: 12 },
    bass: { voice: 'pulse', vel: 0.72, pats: ['r-.r-.r-..r-8.5.', 'r-.r..r-.r8-..7.', 'r-r.r-r.r-r.8-5.', 'r.rrr.rrr.rr8.5.'] },
    arp: { voice: 'pluck', vel: 0.5, pats: ['0.2.1.3.2.4.3.1.', '4.2.3.1.2.0.1.3.', '0123.1230123.541', '0.24.1350.42.531'], up: 12 },
    drums: {
      kick: 'kickSoft', snare: 'snare', vel: 0.8,
      grooves: [{ k: 'x.....o...x.....', s: '....x.......x..o' }, { k: 'x..o......x..o..', s: '....x.......x...' }, { k: 'x.....x...x.....', s: '....x..o....x...' }],
      fills: [{ k: 'x.....x.........', s: '....x.....o.x.xx' }, { k: 'x.........x.x...', s: '....x..x..x.x.x.' }],
    },
    lead: { voice: 'soft', vel: 0.5,
      bars: ['A4:2 C5:2 E5:2 A5:4 G5:2 E5:2 C5:2', 'D5:6 E5:10', '-:8 C5:4 E5:4', 'D5:4 B4:4 G#4:8', '-:16', 'A4:6 C5:2 G5:8', 'F5:4 E5:4 D5:4 C5:4', 'B4:8 G#4:8'] },
    mix: no({ pad: [0.65, 0.5, 0.5, 0.5], keys: [0.2, 0.6, 0.55, 0.4], bass: [0, 0, 0.7, 1],
      hats: [0, 0.35, 0.8, 1], drums: [0, 0, 0.35, 1], arp: [0, 0, 0.25, 0.9], lead: [0, 0, 0, 0.8] }),
  },
  // ---------- 2막 · 새벽 3시 12분: 서버의 맥박 (레 위에 얹힌 반음) ----------
  act2: {
    bpm: 88, swing: 0, pad: 'choir', padVel: 0.7, rise: 0.8,
    chords: ['D2 | A2 F3 A3 E4', 'D2 | A2 F3 A3 E4', 'D2 | Bb2 G3 Bb3 Eb4', 'D2 | Bb2 G3 Bb3 D4', 'D2 | A2 F3 C4 E4', 'Bb1 | A2 F3 Bb3 D4', 'G1 | Bb2 F3 A3 D4',
      'A1 | A2 G3 Bb3 C#4'],
    keys: { voice: 'blip', vel: 0.55, comp: ['x.x...x.x..x..x.', 'x.x.x.....x.x...', 'x..x..x..x..x.x.'], up: 24 },
    bass: { voice: 'reese', vel: 0.75, pats: ['r---------------', 'r-------..r-r---', 'r-----r---7---r-'] },
    arp: { voice: 'glass', vel: 0.5, pats: ['0.3.2.1.3.2.0.1.', '3..2..1..0..2.3.', '0213.021.3021.32', '3.2.1.3.2.0.4.3.'], up: 12 },
    drums: {
      kick: 'kick', snare: 'snare', vel: 0.9,
      grooves: [{ k: 'x......o..x.....', s: '........x.......', a: '..............o.' }, { k: 'x..x......x..o..', s: '........x......o' },
        { k: 'x......x.x......', s: '........x.......', a: '....o...........' }],
      fills: [{ k: 'x......x........', s: '........x..xx.xx', t: '....x.x.........' }, { k: 'x.......x...x...', t: '..x...x...x.x.x.', s: '........x.......' }],
    },
    lead: { voice: 'brass', vel: 0.5, bars: ['-:16', 'D4:8 F4:4 A4:4', 'G4:12 Eb4:4', 'D4:16', '-:16', 'D4:4 F4:4 A4:8', 'Bb4:8 A4:4 F4:4', 'E4:8 C#4:8'] },
    mix: no({ pad: [0.8, 0.7, 0.6, 0.5], keys: [0.2, 0.6, 0.7, 0.7], bass: [0.3, 0.4, 0.7, 1],
      hats: [0, 0, 0.6, 1], drums: [0, 0, 0.25, 1], arp: [0, 0, 0.3, 0.9], lead: [0, 0, 0, 0.8] }),
  },
  // ---------- 3막 · 월요일 아침 직전: 주제가 마단조로 달린다. 올라갈수록 밝아진다 ----------
  act3: {
    bpm: 118, swing: 0, pad: 'pad', padVel: 0.7, rise: 0.6,
    chords: ['E2 | G3 B3 D4 F#4', 'C2 | G3 B3 D4 E4', 'G1 | G3 B3 D4 E4', 'F#1 | F#3 A3 D4 E4', 'E2 | G3 B3 D4 F#4', 'C2 | G3 B3 D4 E4', 'A1 | G3 B3 C4 E4',
      'B1 | F#3 A3 B3 E4 / B1 | F#3 A3 B3 D#4'],
    keys: { voice: 'ep', vel: 0.5, comp: ['x.....x.....x...', 'x..x..x..x..x...'], up: 12 },
    bass: { voice: 'pulse', vel: 0.75, pats: ['r.r.r.r.r.r.r.8.', 'r.rrr.rrr.rrr.85', 'rr8rrr8rrr8rr85.'] },
    arp: { voice: 'pluck', vel: 0.55, pats: ['0123401234012345', '0.2.4.3.1.3.5.4.', '4321032143210123', '0240135024013542'], up: 12 },
    drums: {
      kick: 'kick', snare: 'snare', vel: 0.85,
      grooves: [{ k: 'x...x...x...x...', s: '....x.......x...' }, { k: 'x...x...x..xx...', s: '....x.......x..o' }, { k: 'x..x..x.x...x...', s: '....x.......x...' }],
      fills: [{ k: 'x...x...x...x...', s: '....x...x.x.xxxx' }, { k: 'x...x...........', s: '....x.......x...', t: '........x.xx.xx.' }],
    },
    lead: {
      voice: 'synth', vel: 0.55,
      bars: ['E4:2 G4:2 B4:2 E5:4 D5:2 B4:2 G4:2', 'E5:4 D5:2 B4:2 G4:8', 'B4:2 D5:2 E5:2 G5:4 F#5:2 E5:2 D5:2', 'F#5:4 E5:4 D5:8',
        'E4:2 G4:2 B4:2 E5:4 D5:2 B4:2 G4:2', 'G5:4 E5:2 D5:2 B4:8', 'C5:4 E5:4 G5:4 B5:4', 'A5:8 F#5:4 D#5:4'],
    },
    mix: no({ pad: [0.7, 0.5, 0.5, 0.55], keys: [0.2, 0.32, 0.35, 0.35], bass: [0, 0.2, 0.75, 1],
      hats: [0, 0.3, 0.7, 1], drums: [0, 0, 0.4, 1], arp: [0, 0.1, 0.35, 0.9], lead: [0, 0.1, 0.25, 1] }),
  },
  // ---------- 보스 · 머지 지옥: 같은 가락 둘이 반음 어긋나 부딪힌다 (왼쪽 · 오른쪽) ----------
  merge: {
    bpm: 126, swing: 0, pad: 'pad', padVel: 0.6, drop: true,
    chords: ['A1 | E3 A3 C4 E4', 'A1 | E3 G3 C4 E4', 'F1 | F3 A3 C4 E4', 'F1 | F3 A3 C4 E4', 'D2 | F3 A3 D4 F4', 'D2 | F3 A3 C4 E4', 'E1 | E3 G#3 B3 D4', 'E1 | D3 G#3 B3 F4'],
    bass: { voice: 'pulse', vel: 0.85, pats: ['rrr.rrr.rrr.8r5r', 'r.rrr.rrr.rrr8r5', 'rr8rr8rr8rr8rr57'] },
    arp: { voice: 'square', vel: 0.42, pats: ['0.1.2.3.0.1.2.3.', '3.3.2.2.1.1.0.0.', '0123012301230123'], up: 12 },
    drums: {
      kick: 'kick', snare: 'snare', vel: 1,
      grooves: [{ k: 'x...x...x...x...', s: '....x.......x...' }, { k: 'x..xx...x..xx...', s: '....x.......x..o' }, { k: 'x...x.x.x...x.x.', s: '....x.......x...' }],
      fills: [{ k: 'x...x...x...x...', s: '....x..xx.xxxxxx' }, { k: 'x...x...x.......', t: 'x.xx.xx.x.x.xxxx' }],
    },
    lead: {
      voice: 'synth', vel: 0.62,
      bars: ['A4:2 C5:2 E5:2 A5:4 G5:2 E5:2 C5:2', 'A5:2 A5:2 -:2 G5:2 E5:4 C5:4', 'A4:2 C5:2 F5:2 A5:4 G5:2 F5:2 C5:2', 'E5:4 C5:4 A4:8',
        'D5:2 F5:2 A5:2 D6:4 C6:2 A5:2 F5:2', 'E5:4 F5:4 D5:8', 'E5:2 G#5:2 B5:2 E6:4 D6:2 B5:2 G#5:2', 'E5:2 E5:2 -:2 D5:2 C5:2 B4:2 G#4:4'],
    },
    mix: no({ pad: [0.9, 0.6, 0.7, 0.8], bass: [0.3, 1, 1, 1],
      hats: [0, 0.8, 0.9, 1], drums: [0, 1, 1, 1], arp: [0, 0.5, 0.7, 0.9], lead: [0, 0.95, 1, 1], alt: [0, 0.95, 0.85, 0.8] }),
  },
  // ---------- 보스 · 모놀리스: 박마다 떨어지는 쇳덩이. 통풍구가 열리면 타격이 빠지고 밝은 분산화음 ----------
  monolith: {
    bpm: 72, swing: 0, pad: 'choir', padVel: 0.8, drop: true,
    chords: ['D2 | A2 D3 A3 Eb4', 'D2 | A2 D3 A3 Eb4', 'D2 | Bb2 D3 F3 E4', 'C2 | C3 G3 Bb3 D4', 'D2 | A2 D3 A3 Eb4', 'Bb1 | Bb2 F3 A3 D4', 'G1 | Bb2 G3 A3 D4',
      'A1 | A2 G3 Bb3 C#4'],
    bass: { voice: 'reese', vel: 0.95, pats: ['r---r---r---r---', 'r---r---r---r-7-', 'r---r--rr---r-r-'] },
    // 라디안 장조로 갑자기 갠 하늘: "지금 쏘라"
    arp: { voice: 'glass', vel: 0.75, pats: ['0123454321234543', '5432101234543210'], up: 0 },
    drums: {
      kick: 'anvil', snare: 'snare', vel: 1,
      grooves: [{ k: 'X...x...X...x...', a: '..........o...o.', s: '....x.......x...' }, { k: 'X...x...X..xx...', t: '......o.......xx', s: '....x.......x...' }],
      fills: [{ k: 'X...x...X...x...', t: '..xx..xx..xx.xxx', s: '....x.......x...' }],
    },
    lead: { voice: 'brass', vel: 0.75,
      bars: ['D3:4 F3:4 A3:4 D4:4', 'D4:4 C4:4 A3:4 F3:4', 'D3:8 E3:8', 'G3:12 Eb3:4', 'D3:4 F3:4 A3:4 D4:4', 'F4:4 D4:4 C4:8', 'A3:4 Bb3:4 D4:8', 'C#4:8 A3:8'] },
    mix: no({ pad: [1, 0.8, 0.85, 0.9], bass: [0.35, 0.9, 1, 1], hats: [0, 0.5, 0.8, 1], drums: [0, 1, 1, 1], arp: OFF, lead: [0, 0.8, 0.9, 1] }),
  },
  // ---------- 보스 · 월요일 아침: 자명종이 박자를 정한다. 체력 절반에서 한 음 올라간다 ----------
  monday: {
    bpm: 140, swing: 0, pad: 'pad', padVel: 0.6, drop: true,
    chords: ['E2 | G3 B3 D4 E4', 'E2 | G3 B3 D4 F#4', 'C2 | G3 B3 C4 E4', 'D2 | F#3 A3 D4 E4', 'E2 | G3 B3 D4 E4', 'G1 | G3 B3 D4 F#4', 'A1 | G3 A3 C4 E4',
      'B1 | F#3 A3 B3 E4 / B1 | F#3 A3 B3 D#4'],
    bass: { voice: 'pulse', vel: 0.85, pats: ['r.rrr.rrr.rrr.rr', 'rrr8rrr8rrr8rr85', 'r.r8r.r8r.r8rr75'] },
    arp: { voice: 'pluck', vel: 0.5, pats: ['0123012301230123', '0214021402140214', '4321432143214321'], up: 12 },
    drums: {
      kick: 'kick', snare: 'snare', vel: 1,
      grooves: [{ k: 'x...x...x...x...', s: '....x.......x...' }, { k: 'x..x..x.x..x..x.', s: '....x.......x...' }, { k: 'x...x..xx...x...', s: '....x.......x..o' }],
      fills: [{ k: 'x...x...x...x...', s: 'x.x.x.xxx.xxxxxx' }, { k: 'x...x...x...x...', s: '....x.......x.xx', t: '......xx..xx....' }],
    },
    lead: {
      voice: 'synth', vel: 0.62,
      bars: ['E4:2 G4:2 B4:2 E5:4 D5:2 B4:2 G4:2', 'E5:2 E5:2 -:2 F#5:2 G5:4 F#5:4', 'E5:2 G5:2 B5:2 E6:4 D6:2 B5:2 G5:2', 'A5:6 F#5:2 D5:8',
        'E4:2 G4:2 B4:2 E5:4 D5:2 B4:2 G4:2', 'G5:4 F#5:2 D5:2 B4:4 D5:4', 'E5:4 G5:4 A5:4 C6:4', 'B5:8 F#5:4 D#5:4'],
    },
    // 자명종: 네 번 울리고 쉰다
    alt: { voice: 'alarm', vel: 0.32, bars: ['B6:1 B6:1 B6:1 B6:1 -:12', '-:16', 'B6:1 B6:1 B6:1 B6:1 -:12', '-:8 B6:1 B6:1 B6:1 B6:1 -:4'] },
    mix: no({ pad: [0.9, 0.6, 0.7, 0.8], bass: [0.25, 1, 1, 1],
      hats: [0, 0.9, 1, 1], drums: [0, 1, 1, 1], arp: [0, 0.6, 0.75, 0.95], lead: [0, 0.95, 1, 1], alt: [0.5, 0.9, 0.9, 1] }),
  },
  // ---------- 머지 지옥이 쓰러짐: 두 가락이 하나로 합쳐진다 ----------
  resolve: {
    bpm: 84, swing: 0, pad: 'pad', padVel: 1, once: true,
    chords: ['F1 | F3 A3 C4 E4', 'A1 | E3 A3 B3 C4'],
    lead: { voice: 'bell', vel: 0.8, bars: ['A4:4 C5:4 E5:8', 'A5:16'] }, alt: { voice: 'soft', vel: 0.6, bars: ['A4:4 C5:4 E5:8', 'E5:16'] },
    bass: { voice: 'round', vel: 0.8, pats: ['r---------------'] },
    mix: no({ pad: [1, 1, 1, 1], bass: [1, 1, 1, 1], lead: [1, 1, 1, 1], alt: [0.8, 0.8, 0.8, 0.8] }),
  },
  // ---------- 엔딩: 주제의 음은 그대로, 밑의 화음이 다장조로 풀린다 ----------
  ending: {
    bpm: 80, swing: 0.12, pad: 'pad', padVel: 0.85, rise: 2.5,
    chords: ['F1 | F3 A3 C4 G4', 'G1 | G3 B3 D4 E4', 'E1 | G3 B3 D4 E4', 'A1 | G3 A3 C4 E4', 'F1 | F3 A3 C4 G4', 'G1 | G3 C4 D4 F4 / G1 | G3 B3 D4 F4',
      'C2 | E3 G3 B3 D4', 'C2 | E3 G3 C4 D4'],
    keys: { voice: 'ep', vel: 0.62, comp: ['x...o...x.o.....', 'x..o..x...o...o.', 'x.....x...x.....'] },
    bass: { voice: 'round', vel: 0.85, pats: ['r-----..r---5---', 'r---..r-8---5---'] },
    arp: { voice: 'glass', vel: 0.35, pats: ['0.2.1.3.2.4.3.5.', '5.3.4.2.3.1.2.0.'], up: 12 },
    drums: { kick: 'kickSoft', snare: 'rim', vel: 0.75, grooves: [{ k: 'x.....o.x.......', s: '....x.......x...' }, { k: 'x..o....x.o.....', s: '....x.......x..o' }],
      fills: [{ k: 'x.......x.......', s: '....x.....x.x.o.' }] },
    lead: {
      voice: 'bell', vel: 0.75,
      bars: ['A4:2 C5:2 E5:2 A5:4 G5:2 E5:2 C5:2', 'B4:4 D5:4 E5:4 D5:4', 'G4:2 B4:2 D5:2 G5:4 E5:2 D5:2 B4:2', 'C5:8 B4:4 A4:4',
        'A4:2 C5:2 E5:2 A5:4 G5:2 A5:2 C6:2', 'B5:6 A5:2 G5:4 D5:4', 'E5:12 D5:4', 'C5:16'],
    },
    mix: no({ pad: [0.9, 0.85, 0.85, 0.85], keys: [0.4, 0.9, 0.9, 0.9], bass: [0.5, 0.75, 0.75, 0.75],
      hats: [0, 0.4, 0.4, 0.4], drums: [0, 0.55, 0.55, 0.55], arp: [0, 0.5, 0.5, 0.5], lead: [0, 1, 1, 1] }),
  },
};
/** 주제 선율의 뼈대 (첫 음에서 몇 반음 위인가) */
export const MOTIF = [0, 3, 7, 12, 10, 7, 3] as const;
/** 통풍구가 열렸을 때 쓰는 밝은 음계 (레 리디안) */
const VENT: Chord = { bass: midi('D2'), notes: ['D5', 'F#5', 'A5', 'C#6', 'E6', 'G#6'].map(midi) };

export interface Play {
  /** 판마다 다른 씨앗 */
  seed: number;
  /** 0 = 고요, 1 = 정상, 2 = 경고, 3 = 장애 */
  level: number;
  /** 보스의 남은 체력 (0~1) */
  hp: number;
}
const VEL: Record<string, number> = { X: 1, x: 0.78, o: 0.4 };
const hash = (a: number, b: number, c: number) => Math.imul(Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ (b + 0x7f4a7c15), 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f);

/** n 번째 마디의 음들. 같은 씨앗이면 언제나 같다. 마디마다 고르는 박자 · 채움 · 빠지는 음이 달라 되풀이가 티 나지 않는다 */
export function barNotes(id: TrackId, n: number, p: Play): Note[] {
  const T = TRACKS[id], len = T.chords.length, b = n % len, cyc = Math.floor(n / len), out: Note[] = [];
  const rnd = rand(hash(p.seed, n, id.length * 31 + id.charCodeAt(0))), r = () => Math.abs(rnd());
  const pick = <X>(l: readonly X[]): X => l[Math.min(l.length - 1, Math.floor(r() * l.length))];
  const up = id === 'monday' && p.hp <= 0.5 ? 2 : 0;
  const push = (o: Omit<Note, 'pan'> & { pan?: number }) => out.push({ pan: 0, ...o, midi: o.midi.map(m => m + up), vel: o.vel * (0.94 + 0.12 * r()) });
  const chords = bar(T.chords[b]), span = 16 / chords.length, at = (step: number) => chords[Math.min(chords.length - 1, Math.floor(step / span))];
  const last = b === len - 1, half = b % 4 === 3;

  chords.forEach((c, i) => push({ stem: 'pad', voice: T.pad, step: i * span, len: span, midi: c.notes, vel: T.padVel }));

  if (T.keys) {
    const K = T.keys, pat = pick(K.comp);
    [...pat].forEach((c, i) => {
      if (c === '.' || (i > 0 && r() < 0.14)) return;
      const ns = at(i).notes, m = K.voice === 'blip' ? [ns[(i + b) % ns.length] + (K.up ?? 0)] : (c === 'o' ? ns.slice(-2) : ns.slice(-3)).map(x => x + (K.up ?? 0));
      const blip = K.voice === 'blip', len = Math.min(16 - i, blip ? 1 : c === 'o' ? 3 : 6);
      push({ stem: 'keys', voice: K.voice, step: i, len, midi: m, vel: K.vel * VEL[c], pan: blip ? rnd() * 0.6 : 0 });
    });
  }
  if (T.bass) {
    // 두 마디마다 박자를 바꾼다. 긴장이 낮으면 듬성한 것(앞쪽), 높으면 촘촘한 것(뒤쪽)
    const B = T.bass, pr = rand(hash(p.seed, n >> 1, 77)), k = B.pats.length, lo = p.level >= 3 ? Math.floor(k / 2) : 0, hi = p.level >= 3 ? k : Math.max(1, Math.ceil(k / 2));
    const pat = B.pats[lo + Math.min(hi - lo - 1, Math.floor(Math.abs(pr()) * (hi - lo)))];
    for (let i = 0; i < 16; i++) {
      const c = pat[i]; if (c === '.' || c === '-') continue;
      let l = 1; while (i + l < 16 && pat[i + l] === '-') l++;
      const above = { 8: 12, 5: 7, 7: 10 }[c] ?? 0;
      push({ stem: 'bass', voice: B.voice, step: i, len: l, midi: [at(i).bass + (B.up ?? 0) + above], vel: B.vel * (i % 4 === 0 ? 1 : 0.84) });
    }
  }
  if (T.arp) {
    const A = T.arp, pat = pick(A.pats), vent = id === 'monolith';
    [...pat].forEach((c, i) => {
      if (c === '.' || (!vent && i % 4 !== 0 && r() < 0.1)) return;
      const ns = (vent ? VENT : at(i)).notes, k = Number(c), m = ns[k % ns.length] + 12 * Math.floor(k / ns.length) + (A.up ?? 0);
      push({ stem: 'arp', voice: A.voice, step: i, len: 1, midi: [m], vel: A.vel * (i % 4 === 0 ? 1 : 0.72), pan: (i % 2 ? 0.35 : -0.35) });
    });
  }
  if (T.drums) {
    const D = T.drums, g = last || (half && r() < 0.45) ? pick(D.fills) : D.grooves[(cyc + (b >> 1) + Math.floor(r() * 1.4)) % D.grooves.length];
    const hit = (pat: string | undefined, drum: SoundId, vel: number, pan = 0) => pat && [...pat].forEach((c, i) => {
      if (VEL[c]) push({ stem: 'drums', drum, step: i, len: 1, midi: [], vel: vel * VEL[c] * D.vel, pan });
    });
    hit(g.k, D.kick, 0.86); hit(g.s, D.snare, 0.85); hit(g.a, 'anvil', 0.42, 0.25);
    if (g.t) [...g.t].forEach((c, i) => {
      if (VEL[c]) push({ stem: 'drums', drum: 'tom', step: i, len: 1, midi: [], vel: 0.7 * VEL[c] * D.vel, pan: 0.5 - i / 16, variant: Math.min(2, Math.floor(i / 5.4)) });
    });
    // 첫 마디 첫 박: 심벌 (두 바퀴에 한 번은 쉰다). 스며드는 곡의 첫머리와 엔딩에는 없다
    if (b === 0 && cyc % 2 === 0 && id !== 'ending' && (n > 0 || !T.rise)) push({ stem: 'drums', drum: 'crash', step: 0, len: 1, midi: [], vel: 0.5 * D.vel });
    // 하이햇: 8분음표 바탕에 여린 16분음표를 흩뿌린다
    for (let i = 0; i < 16; i++) {
      const main = i % 2 === 0, ghost = !main && r() < (p.level >= 3 ? 0.55 : 0.2);
      if (!main && !ghost) continue;
      const vel = (i % 4 === 2 ? 0.62 : main ? 0.42 : 0.24) * D.vel;
      push({ stem: 'hats', drum: i === 14 && r() < 0.35 ? 'hatOpen' : 'hat', step: i, len: 1, midi: [], vel, pan: 0.18 });
    }
  }
  // 주 선율: 네 마디씩 부르고 쉰다. 두 바퀴째는 다른 네 마디를 쉰다 (보스는 쉬지 않는다)
  const four = (n >> 2) % 6, sing = !!T.drop || !!T.once || id === 'ending' || (id === 'title' ? cyc % 3 !== 2 : [0, 3, 4].includes(four) || (id === 'act3' && four === 1));
  if (T.lead && sing) {
    const L = T.lead, vary = !T.drop && cyc > 0 && r() < 0.3;
    for (const q of line(L.bars[b % L.bars.length])) {
      const octave = vary && q.step >= 8 && q.midi < 74 ? 12 : 0;
      push({ stem: 'lead', voice: L.voice, step: q.step, len: q.len, midi: [q.midi + octave], vel: L.vel, pan: id === 'merge' ? -0.6 : 0 });
    }
  }
  alt(id, T, b, n, p, push);
  return out.sort((x, y) => x.step - y.step);
}
/** 두 번째 가락. 머지 지옥: 같은 가락을 반음 위 · 반 박 뒤로 (체력이 줄수록 어긋남이 줄어 마지막에는 겹친다). 그 밖에는 적힌 대로 */
function alt(id: TrackId, T: Track, b: number, n: number, p: Play, push: (o: Omit<Note, 'pan'> & { pan?: number }) => void) {
  if (id === 'merge' && T.lead) {
    const semi = p.hp > 0.55 ? 1 : 0, late = p.hp > 0.75 ? 2 : p.hp > 0.3 ? 1 : 0;
    for (const q of line(T.lead.bars[b])) {
      const step = q.step + late, len = Math.min(q.len, 16 - step);
      if (len > 0) push({ stem: 'alt', voice: 'square', step, len, midi: [q.midi + semi], vel: T.lead.vel * 0.8, pan: 0.6 });
    }
  } else if (T.alt) for (const q of line(T.alt.bars[n % T.alt.bars.length])) push({ stem: 'alt', voice: T.alt.voice, step: q.step, len: q.len, midi: [q.midi], vel: T.alt.vel });
}

// ---------- 감독: 지금 무엇을 연주할까 ----------
export interface Direction {
  track: TrackId | null;
  /** 0 = 고요, 1 = 정상, 2 = 경고, 3 = 장애 */
  level: number;
  hp: number;
  /** 모놀리스의 통풍구가 열렸다: 타격이 빠지고 밝은 분산화음 */
  vent: boolean;
  /** 월요일 아침이 순간이동 중: 한 박 끊긴다 */
  cut: boolean;
  /** 이보다 높은 소리는 가린다 (Hz): 불 꺼진 방은 먹먹하게, 3막은 올라갈수록 밝게 */
  tone: number;
}
/** 정상이 이만큼 이어져야 긴장을 내린다 (경계 상태가 자주 바뀌어도 음악이 출렁이지 않게) */
export const CALM_DOWN = 4;
const LEVEL = { calm: 1, alert: 2, alarmed: 3 } as const;
const ACT = ['act1', 'act1', 'act2', 'act3'] as const;

export class Director {
  private level = 1; private quietT = 0; private boss = -1; private after = -1; private last: Direction = { track: 'title', level: 1, hp: 1, vent: false, cut: false, tone: 18000 };

  next(f: AudioFrame): Direction {
    const { mode, room, s } = f, d: Direction = { track: null, level: 1, hp: 1, vent: false, cut: false, tone: 18000 };
    if (mode === 'pause') return this.last;
    if (mode === 'title') { this.reset(); d.track = 'title'; return this.last = d; }
    if (mode === 'result') { this.reset(); d.track = 'ending'; return this.last = d; }
    if (mode === 'scene' && s?.won) { d.track = 'ending'; d.level = 0; return this.last = d; }
    if (!room) { d.track = 'title'; d.level = 0; return this.last = d; }
    d.track = ACT[room.act] ?? 'act1';
    // 긴장: 올라갈 때는 바로, 내려갈 때는 한 단계씩 천천히. 쓰러지면 처음부터
    if (s?.dead) this.level = 1;
    const want = s && !s.dead && mode !== 'scene' ? LEVEL[s.alarm] : 1;
    if (want >= this.level) { this.level = want; this.quietT = 0; } else if ((this.quietT += f.dt) >= CALM_DOWN) { this.level--; this.quietT = CALM_DOWN / 2; }
    d.level = this.level;
    d.tone = room.act === 3 ? 1500 * 2 ** (Math.max(0, Math.min(3, room.room - 10)) * 0.9) : 18000;
    if (s && room.dark && !s.lights) d.tone = Math.min(d.tone, 1600);
    if (mode === 'practice') { d.track = 'act1'; d.tone = 18000; }
    if (s && room.boss && mode !== 'practice') this.bossRoom(d, f, s.boss ? s.boss.hp / s.boss.max : null);
    else { this.boss = this.after = -1; }
    if (mode === 'scene' || mode === 'hold') d.level = 0;
    return this.last = d;
  }
  private reset() { this.level = 1; this.quietT = 0; this.boss = this.after = -1; }
  /** 보스방: 싸우는 동안 보스의 곡, 쓰러지면 보스마다 다른 끝 */
  private bossRoom(d: Direction, f: AudioFrame, hp: number | null) {
    const room = f.room!, s = f.s!;
    d.tone = 18000;
    if (hp !== null) {
      this.boss = room.room; this.after = -1;
      const b = s.enemies.find(e => e.kind === room.boss);
      d.track = room.boss!; d.hp = hp; d.level = hp > 0.6 ? 1 : hp > 0.3 ? 2 : 3;
      d.vent = b?.phase === 'vent'; d.cut = b?.phase === 'warp';
      return;
    }
    if (this.boss !== room.room) return; // 보스를 아직 못 봤다 (막의 곡 그대로)
    if (this.after < 0) this.after = 0; else this.after += f.dt;
    d.level = 0;
    // 머지 지옥: 두 가락이 하나로 → 깔림만. 모놀리스: 팬까지 멎은 고요 → 깔림. 월요일 아침: 바람만 남는다
    d.track = room.boss === 'monday' ? null : room.boss === 'merge' ? (this.after < 5.6 ? 'resolve' : 'act1') : this.after < 4 ? null : 'act2';
  }
}
