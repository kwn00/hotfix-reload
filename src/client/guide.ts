// 게임 중 키 설명 (위쪽 가운데, 반투명). '/' 키나 버튼으로 숨기고 펼 수 있고, 숨긴 상태를 기억한다.
// 아래 줄은 지금 할 만한 다음 키. 서버가 보낸 "보이는 상태"와 사건만 쓴다 (숨긴 탄 정보는 쓰지 않는다).
import type { SnapMsg } from '../shared/protocol.ts';

const KEY = 'hr-guide-hidden';
const DESKTOP: [string, string][] = [
  ['A D', '이동'], ['W', '점프'], ['S', '숙이기'], ['클릭', '쏘기'], ['V', '제압'], ['Shift', '슬로모션'],
  ['R', '탄창 빼기'], ['1~4', '탄창 쥐기'], ['F', '꽂기'], ['Space', '슬라이드'], ['G', '칸에 넣기'], ['Q 꾹', '남은 탄'], ['E', '줍기 / 문'],
];

export class Guide {
  private box = document.getElementById('guide')!;
  private keys = document.getElementById('guide-keys')!;
  private hint = document.getElementById('guide-hint')!;
  private toggleBtn = document.getElementById('guide-toggle') as HTMLButtonElement;
  private hidden = false;
  /**
   * 사건으로 아는 "다음에 할 일" (꽂았으면 슬라이드, 헛방이면 탄창 확인, 방금 슬라이드가 뒤로 멈췄으면 빈 탄창 빼기).
   * 걸림 · 슬라이드가 열려 있는 것은 보이는 상태로 본다 (다시 시작해 총이 돌아와도 맞게)
   */
  private need: 'rack' | 'dry' | 'open' | null = null;

  constructor() {
    try { this.hidden = localStorage.getItem(KEY) === '1'; } catch { /* 무시 */ }
    for (const [k, v] of DESKTOP) {
      const item = document.createElement('span'); item.className = 'gk';
      const kb = document.createElement('kbd'); kb.textContent = k;
      item.append(kb);
      if (v) { const t = document.createElement('span'); t.textContent = v; item.append(t); }
      this.keys.append(item);
    }
    this.toggleBtn.addEventListener('click', () => this.toggle());
    this.apply();
  }

  private apply() {
    this.box.classList.toggle('collapsed', this.hidden);
    this.toggleBtn.textContent = this.hidden ? '조작법 보기 [/]' : '숨기기 [/]';
  }

  toggle() {
    this.hidden = !this.hidden;
    try { localStorage.setItem(KEY, this.hidden ? '1' : '0'); } catch { /* 무시 */ }
    this.apply();
  }

  reset() { this.need = null; }

  update(s: SnapMsg, events: readonly string[]) {
    for (const e of events) {
      if (e === 'insert') this.need = 'rack';
      else if (e === 'dry') this.need = this.need ?? 'dry';
      // 방금 뒤로 멈춤: 그 순간 탄창은 반드시 비어 있다 (당기기 뒤에 오면 당기기보다 나중에 본다)
      else if (e === 'slide-lock') this.need = 'open';
      else if (e === 'rack' || e === 'rack-waste' || e === 'unjam' || e === 'fire' || e === 'eject') this.need = null;
    }
    if (s.dead) this.need = null;
    let h = '';
    if (s.dead || s.won) h = '';
    else if (s.gun.jammed) h = '총이 걸렸어요 → Space';
    else if (this.need === 'rack') h = '꽂았으면 → Space 로 슬라이드';
    else if (!s.gun.magIn && s.gun.grip) h = '쥔 탄창 꽂기 → F';
    else if (!s.gun.magIn && s.gun.slots.some(Boolean)) h = '탄창 쥐기 → 1~4';
    else if (!s.gun.magIn) h = '탄창이 없어요 → E 로 바닥 탄창 줍기';
    else if (this.need === 'open') h = '탄을 다 썼어요 → R 로 빈 탄창 빼기';
    // 다시 시작해 열린 총이 돌아오면 꽂힌 탄창에 탄이 있는지 알 수 없다. 당겨 보면 안다:
    // 탄이 있으면 닫히며 장전되고, 비었으면 다시 멈춰(slide-lock) 위의 "빈 탄창 빼기"로 바뀐다
    else if (s.gun.open) h = '슬라이드가 열려 있어요 → Space';
    else if (this.need === 'dry') h = '헛방! 다 썼다면 → R 로 탄창 빼기';
    else if (s.enemies.some(e => e.aim !== null)) h = '조준선! → S 로 숙이기 · 책상 뒤로';
    this.hint.textContent = h;
    this.hint.classList.toggle('empty', !h);
  }
}
