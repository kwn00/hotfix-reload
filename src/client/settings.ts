// 설정: 소리 · 화면 · 조작. localStorage 에 모양을 맞춰(범위 밖 · 모르는 값은 처음 값으로) 저장한다. DOM 을 쓰지 않는다 (node 로 시험한다).
import type { Volumes } from './contracts.ts';
import type { Quality } from './gfx/engine.ts';

export interface Settings {
  v: 1;
  /** 소리 크기 0~100 */
  master: number; sfx: number; music: number; amb: number; mute: boolean;
  quality: 'auto' | Quality;
  /** 화면 흔들림 0~100 · 번쩍임 줄이기 · 동작 줄이기 (system = 기기 설정을 따름) */
  shake: number; calm: boolean; motion: 'system' | 'on' | 'off';
  /** 도움말: 자세히 / 막혔을 때만 / 끔 · 조준점 크기 */
  hints: 'full' | 'short' | 'off'; cross: 1 | 2 | 3;
  /** 이야기: 끄면 채팅 · 읽을거리 · 장면이 나오지 않는다 (조작 안내는 남는다) */
  story: boolean;
  /** 누르고 있기 / 한 번 누르면 켜지고 다시 누르면 꺼짐 */
  crouch: 'hold' | 'toggle'; slow: 'hold' | 'toggle';
}
export const DEFAULTS: Readonly<Settings> = {
  v: 1, master: 80, sfx: 90, music: 55, amb: 60, mute: false, quality: 'auto', shake: 70, calm: false, motion: 'system', hints: 'full', cross: 2, story: true,
  crouch: 'hold', slow: 'hold',
};

const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(100, Math.round(x / 5) * 5)) : d);
const pick = <T>(x: unknown, all: readonly T[], d: T) => (all.includes(x as T) ? (x as T) : d);
const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);

/** 저장된 글 → 설정. 읽을 수 없는 값은 처음 값으로 둔다 */
export function parseSettings(text: string | null): Settings {
  let j: Record<string, unknown> = {};
  try { const x = JSON.parse(text ?? '{}') as unknown; if (typeof x === 'object' && x !== null && !Array.isArray(x)) j = x as Record<string, unknown>; } catch { /* 처음 값으로 */ }
  const d = DEFAULTS;
  return {
    v: 1, master: num(j.master, d.master), sfx: num(j.sfx, d.sfx), music: num(j.music, d.music), amb: num(j.amb, d.amb), mute: bool(j.mute, d.mute),
    quality: pick(j.quality, ['auto', 'low', 'medium', 'high'] as const, d.quality), shake: num(j.shake, d.shake), calm: bool(j.calm, d.calm),
    motion: pick(j.motion, ['system', 'on', 'off'] as const, d.motion), hints: pick(j.hints, ['full', 'short', 'off'] as const, d.hints),
    cross: pick(j.cross, [1, 2, 3] as const, d.cross), story: bool(j.story, d.story),
    crouch: pick(j.crouch, ['hold', 'toggle'] as const, d.crouch), slow: pick(j.slow, ['hold', 'toggle'] as const, d.slow),
  };
}

/** 소리 엔진에 줄 크기 (0~100 그대로. 귀에 맞춘 곡선은 소리 쪽에서 준다) */
export const volumesOf = (s: Settings): Volumes => ({ master: s.master, sfx: s.sfx, music: s.music, amb: s.amb, mute: s.mute });

const KEY = 'hr-settings';
export function loadSettings(): Settings { try { return parseSettings(localStorage.getItem(KEY)); } catch { return { ...DEFAULTS }; } }
export function storeSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장하지 못해도 이번에는 쓴다 */ } }

/**
 * 화질 '자동': 평균 프레임이 22ms 를 넘는 채로 2초가 지나면 한 단계 내린다. 다시 올리지 않는다 (판 중에 화면이 오락가락하지 않게).
 * '낮음'은 그림자를 꺼서 셰이더를 모두 다시 만들게 하므로(한 번 크게 멈춘다) 싸우는 중에는 미뤘다가 쉬는 틈에 바꾼다.
 */
export class AutoQuality {
  private sum = 0; private n = 0; private due = false;
  constructor(public level: Quality = 'high') {}
  /** 이번 프레임에 걸린 시간(ms) · 지금 싸우는 중인가. 지금 level 로 바꿔야 하면 true */
  add(ms: number, fighting = false): boolean {
    if (this.due && !fighting) { this.due = false; return true; }
    if (ms > 250) { this.sum = this.n = 0; return false; } // 탭을 떠났다 돌아온 틈
    this.sum += ms; this.n++;
    if (this.sum < 2000) return false;
    const avg = this.sum / this.n; this.sum = this.n = 0;
    if (avg <= 22 || this.level === 'low') return false;
    this.level = this.level === 'high' ? 'medium' : 'low';
    if (this.level === 'low' && fighting) { this.due = true; return false; }
    return true;
  }
}
