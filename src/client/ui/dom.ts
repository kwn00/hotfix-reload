// 화면 조각을 만드는 작은 도구. 글자는 언제나 textContent 로만 넣는다.
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type Kid = Node | string | null | undefined | false;
/** el('div.big.red', '글', 자식…) */
export function el<K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const [tag, ...cls] = spec.split('.'), e = document.createElement(tag) as HTMLElementTagNameMap[K];
  if (cls.length) e.className = cls.join(' ');
  for (const k of kids) if (k) e.append(k);
  return e;
}
/** 바뀌었을 때만 쓴다 (매 프레임 불러도 가볍게) */
export function text(e: HTMLElement, v: string) { if (e.textContent !== v) e.textContent = v; }
export function show(e: HTMLElement, on: boolean) { if (e.classList.contains('hidden') === on) e.classList.toggle('hidden', !on); }
export function cls(e: HTMLElement, name: string, on: boolean) { if (e.classList.contains(name) !== on) e.classList.toggle(name, on); }
/** 키 모양 */
export const cap = (k: string) => { const e = el('kbd.key', k); if (k.length > 2) e.classList.add('wide'); return e; };

const FOCUS = 'button:not([disabled]), input, summary, [tabindex="0"]';
const focusables = (r: ParentNode) => Array.from(r.querySelectorAll<HTMLElement>(FOCUS)).filter(e => e.offsetParent !== null);
/** 위아래 키로 줄([data-row] 또는 단추)을, 좌우 키로 줄 안의 단추를 옮겨 다닌다. 옮겼으면 true */
export function arrows(root: HTMLElement, e: KeyboardEvent, moved?: () => void): boolean {
  const dy = e.code === 'ArrowUp' ? -1 : e.code === 'ArrowDown' ? 1 : 0, dx = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0;
  if (!dy && !dx) return false;
  const all = focusables(root), at = document.activeElement as HTMLElement | null, rowOf = (x: HTMLElement) => x.closest<HTMLElement>('[data-row]') ?? x;
  if (!all.length) return false;
  const go = (x: HTMLElement | undefined) => { if (!x || x === at) return; x.focus(); moved?.(); };
  if (!at || !all.includes(at)) { go(all[0]); e.preventDefault(); return true; }
  if (dx) {
    if (at instanceof HTMLInputElement) return false; // 막대는 좌우로 값을 바꾼다
    const row = rowOf(at); if (row === at) return false;
    const mates = all.filter(x => rowOf(x) === row); go(mates[Math.max(0, Math.min(mates.length - 1, mates.indexOf(at) + dx))]);
  } else {
    const rows = [...new Set(all.map(rowOf))], r = rows[(rows.indexOf(rowOf(at)) + dy + rows.length) % rows.length], mates = all.filter(x => rowOf(x) === r);
    go(mates.find(x => x.getAttribute('aria-checked') === 'true') ?? mates[0]);
  }
  e.preventDefault(); return true;
}
/** 단추 소리 (main.ts 가 소리 엔진에 잇는다) */
export const beep: { play(k: 'move' | 'ok' | 'back' | 'card' | 'type' | 'chat' | 'tick' | 'read' | 'boss' | 'win' | 'clock'): void } = { play() { /* 아직 소리 없음 */ } };
