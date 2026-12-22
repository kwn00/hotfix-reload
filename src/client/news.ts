// 게임 안 새 소식. 저절로 열지 않는다: 메뉴에 NEW 표시를 달고, 고르면 지난번에 본 뒤로 새로 생긴 것을 펼쳐 보여 준다.
import { APP_VERSION, RELEASES } from '../shared/releases.ts';
import { Dialog, button } from './ui/dialog.ts';
import { el } from './ui/dom.ts';
import { get, set } from './ui/store.ts';

const SEEN_KEY = 'hr-news-seen';
/** 버전 비교 (x.y.z). 모르는 글이면 0 */
export function newer(a: string, b: string): boolean {
  const p = (v: string) => v.split('.').map(n => Number(n) || 0), x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false;
}
/** 처음 온 사람에게는 새 소식이 없다 (지금 버전을 본 것으로 적어 둔다) */
export function hasNews(): boolean { const seen = get(SEEN_KEY); if (seen === null) { set(SEEN_KEY, APP_VERSION); return false; } return newer(APP_VERSION, seen); }

export function openNews(onSeen: () => void): Dialog {
  const seen = get(SEEN_KEY) ?? APP_VERSION, d = new Dialog('새 소식', { cls: 'news' });
  const section = (r: (typeof RELEASES)[number]) => el('section', el('h3', `v${r.version} · ${r.title}`), el('p.date', r.date), el('ul', ...r.items.map(t => el('li', t))));
  const fresh = RELEASES.filter((r, i) => i === 0 || newer(r.version, seen)), old = RELEASES.filter(r => !fresh.includes(r));
  const list = el('div.nlist', ...fresh.map(section));
  if (old.length) { const s = el('details', el('summary', `지난 소식 보기 (${old.length})`), ...old.map(section)); list.append(s); } list.tabIndex = 0;
  d.body.append(list, el('div.btns', button('닫기', () => d.close(), 'go'))); set(SEEN_KEY, APP_VERSION); d.open(); onSeen(); return d;
}
