// 화면 틀의 점과 글자 크기. 3D 화면의 점(세로 288점)과 같은 크기의 점(--p)으로 테두리 · 그림을 그리고,
// 픽셀 글꼴은 제 크기의 정수배일 때만 또렷하므로, 원하는 크기에 가장 가까운 또렷한 글꼴 · 배수를 고른다.

/** 글꼴마다의 제 크기 (이 크기에서 점 하나 = 화면의 점 하나) */
const FACES = [['Galmuri9', 10], ['Galmuri11', 12], ['Galmuri14', 15]] as const;
export interface Face { family: string; px: number }
/** target(CSS px)에 가장 가까운 또렷한 크기. dpr 이 2면 절반 단위까지 쓸 수 있다 */
export function crisp(target: number, dpr: number, min = 0, only?: string): Face {
  let best: Face = { family: only ?? 'Galmuri11', px: 12 }, cost = Infinity;
  for (const [family, em] of FACES) if (!only || only === family) for (let k = 1; k <= 24; k++) {
    const px = em * k / dpr, c = Math.abs(Math.log(px / target));
    if (px >= min - 0.01 && c < cost - 1e-9) { cost = c; best = { family, px }; }
  }
  return best;
}
/** 화면 크기 → 배율 (1440x810 에서 1) */
export const scaleOf = (w: number, h: number) => Math.max(0.9, Math.min(2.4, Math.min(h / 810, w / 1000)));
/** 점 하나의 크기(CSS px). 화면의 점에 딱 맞게 끊는다 */
export const dotOf = (s: number, dpr: number) => Math.max(1, Math.round(2 * s * dpr)) / dpr;

const FALLBACK = "'Galmuri11 Full', 'Galmuri11', ui-monospace, Menlo, Consolas, 'Malgun Gothic', monospace";
/** 화면 크기가 바뀔 때마다 --p · 글자 크기를 정한다 */
export function applyScale(w: number, h: number, dpr: number) {
  const s = scaleOf(w, h), st = document.documentElement.style, d = Math.max(1, dpr);
  st.setProperty('--p', `${dotOf(s, d)}px`);
  const font = (name: string, f: Face, lh: number, weight = '') => st.setProperty(name, `${weight} ${f.px}px/${Math.round(f.px * lh * d) / d}px '${f.family}', ${FALLBACK}`);
  font('--fs', crisp(12.6 * s, d, 12), 1.5);          // 작은 글: 이름표 · 보조
  font('--fb', crisp(15.4 * s, d, 12), 1.55);         // 본문: 대사 · 설명
  font('--fm', crisp(20 * s, d, 12), 1.4);            // 메뉴 · 한 줄 안내
  font('--ft', crisp(24 * s, d, 12, 'Galmuri11'), 1.5);              // 장면의 자막
  font('--fl', crisp(24 * s, d, 12, 'Galmuri11'), 1.3, 'bold');   // 제목
  font('--fx', crisp(44 * s, d, 12, 'Galmuri11'), 1.2, 'bold');   // 큰 숫자 · 카드
}
