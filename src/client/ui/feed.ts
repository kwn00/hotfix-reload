// 화면에 흘려보낼 글 고르기: 새로 생긴 로그 줄, 다른 곳에서 이미 말하는 줄 거르기, 누구에게 맞았는지 짐작하기. DOM 을 쓰지 않는다.
import { ROOMS, type EnemyKind } from '../../shared/level.ts';
import { ENEMY } from '../../shared/game.ts';
import type { SnapMsg } from '../../shared/protocol.ts';

/** 로그는 뒤에 붙고 앞에서 사라진다: 가장 길게 겹치는 곳 다음부터가 새 줄이다 */
export function newLines(before: readonly string[], now: readonly string[]): string[] {
  for (let k = Math.min(before.length, now.length); k > 0; k--) if (now.slice(0, k).every((t, i) => t === before[before.length - k + i])) return now.slice(k);
  return [...now];
}
const NAMES = new Set(ROOMS.map(r => r.name));
/** 카드 · 안내 한 줄 · 쓰러짐 화면이 이미 말하는 줄은 뺀다 */
export const quiet = (t: string) => NAMES.has(t) || t.startsWith('Segmentation fault') || t === '다시 시도' || t === '되살아났어요' || t.includes('걸렸어요') || t.startsWith('슬라이드가') || t.startsWith('찰칵');

/** 맞은 탄을 누가 쏘았는가: 탄이 생긴 순간 가장 가까운 적을 적어 두었다가, 맞았을 때 사라진 탄 가운데 나와 가장 가까웠던 것으로 짐작한다 */
export class Culprit {
  private who = new Map<number, EnemyKind>(); private last: SnapMsg['bullets'] = [];
  kind: EnemyKind | null = null;
  reset() { this.who.clear(); this.last = []; this.kind = null; }
  tick(s: SnapMsg, events: readonly string[]) {
    const now = new Set(s.bullets.map(b => b.id));
    if (events.includes('hit')) {
      let best = 70, k: EnemyKind | null = null;
      for (const b of this.last) if (b.enemy && !now.has(b.id)) {
        const d = Math.abs(b.x - s.p.x) + Math.abs(b.y - (s.p.y - 30)) * 0.5; if (d < best) { best = d; k = this.who.get(b.id) ?? null; }
      }
      this.kind = k ?? this.kind;
    }
    for (const b of s.bullets) if (b.enemy && !this.who.has(b.id)) {
      let bd = 160, k: EnemyKind | null = null;
      for (const e of s.enemies) { const d = Math.hypot(e.x - b.x, e.y - ENEMY[e.kind].h * 0.7 - b.y); if (d < bd) { bd = d; k = e.kind; } }
      if (k) this.who.set(b.id, k);
    }
    for (const id of this.who.keys()) if (!now.has(id)) this.who.delete(id);
    this.last = s.bullets;
  }
}
