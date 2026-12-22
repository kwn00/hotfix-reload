// 바닥의 물건 · 벽의 장치: 탄창 · 커피 · 경보기 (픽셀 그림을 얇게 쌓은 것). 발밑 가운데가 원점이다.
import { Kit } from './kit.ts';

const MAG = ['.yYYYy.', '.lmmmd.', '.lmDmd.', '.lmmmd.', '..lmmmd', '..lmDmd', '..lmmmd', '..kkkkk'];
const CUP = ['..l..l..', '.l..l...', 'uuuuuu..', 'wwwwwww.', 'wwoowwlw', 'wwoowwlw', 'wwwwwww.', '.lllll..'];
const SIREN = ['..lwwwwl..', '.lwwwwwwl.', '.wddddddw.', '.wd....dw.', '.wd....dw.', '.wd....dw.', '.wddddddw.', '.leeeeeel.', '.lllllllll', '..llllll..'];
export function makeMagazine() { return new Kit().pix(MAG, 3.5, 8, { d: 2, metal: 0.5, rough: 0.4, glow: { y: 1.4 } }).build(); }
export function makeCoffee() { return new Kit().pix(CUP, 3.5, 8, { d: 4 }).build(); }
/** 가운데가 원점 (벽에 붙는다). 불빛은 화면이 따로 단다 */
export function makeSiren() { return new Kit().pix(SIREN, 5, 5, { d: 3 }).build(); }
