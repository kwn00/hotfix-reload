// 설정 창: 바꾸면 바로 적용된다.
import { DEFAULTS, type Settings } from '../settings.ts';
import { COUNT } from '../story/data-text.ts';
import { Dialog, button } from './dialog.ts';
import { beep, el, text } from './dom.ts';
import { counting, setCounting } from './trail.ts';

export function openSettings(s: Settings, apply: (s: Settings, k: keyof Settings) => void): Dialog {
  const d = new Dialog('설정', { cls: 'settings' }), redraw: (() => void)[] = [];
  const row = (label: string, note: string, ...kids: Node[]) => {
    const r = el('div.set', el('div.setl', el('span', label), note ? el('small', note) : null), el('div.setr', ...kids)); r.dataset.row = '1'; return r;
  };
  const slider = (k: 'master' | 'sfx' | 'music' | 'amb' | 'shake', label: string, note = '') => {
    const i = el('input'), v = el('b.val'); i.type = 'range'; i.min = '0'; i.max = '100'; i.step = '5'; i.setAttribute('aria-label', label);
    const draw = () => { i.value = String(s[k]); i.style.setProperty('--v', `${s[k]}%`); text(v, String(s[k])); }; draw(); redraw.push(draw);
    i.addEventListener('input', () => { s[k] = Number(i.value); draw(); apply(s, k); }); i.addEventListener('change', () => beep.play('tick'));
    return row(label, note, i, v);
  };
  const choice = <K extends keyof Settings>(k: K, label: string, all: readonly (readonly [Settings[K], string])[], note = '') => {
    const bs = all.map(
      ([v, t]) => {
        const b = el('button.seg', t); b.type = 'button'; b.setAttribute('role', 'radio');
        b.addEventListener('click', () => { s[k] = v; draw(); beep.play('ok'); apply(s, k); }); return b;
      }
    );
    const draw = () => bs.forEach((b, i) => { const on = s[k] === all[i][0]; b.setAttribute('aria-checked', String(on)); }); draw(); redraw.push(draw);
    const g = el('div.segs', ...bs); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', label); return row(label, note, g);
  };
  /** 이름 없이 세기. Settings 에 없는 값이라 '처음 값으로' 가 바꾸지 않는다: 꺼 둔 것이 말없이 켜지지 않게. 셀 수 없는 브라우저에서는 '끔' 에 잠긴다 */
  const count = () => {
    const t = COUNT.set, now = counting(), bs = ([[true, t.on], [false, t.off]] as const).map(([v, l]) => {
      const b = el('button.seg', l); b.type = 'button'; b.setAttribute('role', 'radio'); b.disabled = now === 'refused' || now === 'blocked';
      b.addEventListener('click', () => { if (v !== (counting() === 'on')) setCounting(v); draw(); beep.play('ok'); }); return b;
    });
    const draw = () => bs.forEach((b, i) => b.setAttribute('aria-checked', String((counting() === 'on') === !i))); draw();
    const g = el('div.segs', ...bs); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', t.label); return row(t.label, now === 'refused' ? t.refused : now === 'blocked' ? t.blocked : t.note, g);
  };
  const onoff = [[false, '끔'], [true, '켬']] as const, hold = [['hold', '누르고 있기'], ['toggle', '눌러서 켜고 끄기']] as const;
  d.body.append(
    el('h3', '소리'), slider('master', '전체'), slider('sfx', '효과음'), slider('music', '음악'), slider('amb', '주변 소리'), choice('mute', '음소거', onoff, 'M 키로도 돼요'),
    el('h3', '화면'), choice('quality', '화질', [['auto', '자동'], ['low', '낮음'], ['medium', '보통'], ['high', '높음']]), slider('shake', '화면 흔들림'),
    choice('calm', '번쩍임 줄이기', onoff), choice('motion', '움직임 줄이기', [['system', '기기 설정'], ['on', '켬'], ['off', '끔']]),
    choice('cross', '조준점', [[1, '작게'], [2, '보통'], [3, '크게']]),
    el('h3', '놀이'), choice('story', '이야기', [[true, '켬'], [false, '끔']], '채팅 · 쪽지 · 장면'), choice('hints', '도움말', [['full', '자세히'], ['short', '막혔을 때만'], ['off', '끔']]),
    choice('crouch', '숙이기 (S)', hold), choice('slow', '집중 (Shift · C)', hold), count(),
  );
  const b = el('div.btns', button('처음 값으로', () => { Object.assign(s, DEFAULTS); redraw.forEach(f => f()); apply(s, 'v'); }), button('닫기', () => d.close(), 'go'));
  b.dataset.row = '1'; d.body.append(b); d.open(); return d;
}
