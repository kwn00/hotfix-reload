// 멈춤 메뉴. 아무 키로나 풀리지 않는다: 계속하기를 고르면 잠깐 준비한 뒤 이어진다 (main.ts). 남은 탄 · 쏜 수는 적지 않는다.
import { Dialog, item } from './dialog.ts';
import { el } from './dom.ts';

export interface PauseActs { resume(): void; controls(): void; settings(): void; restart(): void; quit(): void }
export function openPause(line: string, practice: boolean, on: PauseActs): Dialog & { leave(): void } {
  const d = new Dialog('잠깐 멈춤', { cls: 'pause', hint: '계속하기' }); let left = false;
  const leave = (f: () => void) => () => { left = true; d.close(); f(); };
  d.body.append(el('p.dim', practice ? '연습은 기록에 남지 않아요.' : '스톱워치도 같이 멈췄어요.'), ...(line ? [el('p.pinfo', line)] : []), el('div.menu',
    item('계속하기', () => d.close()), item('조작 방법', on.controls), item('설정', on.settings),
    ...(practice ? [item('연습 그만두기', leave(on.quit), { back: true })] : [item('처음부터 다시', on.restart), item('그만두고 타이틀로', on.quit, { back: true })])));
  d.onClose = () => { if (!left) on.resume(); }; d.open(); return Object.assign(d, { leave: () => { left = true; d.close(); } });
}
