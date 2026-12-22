// 소리 (임시: 예전 효과음을 약속에 맞춰 잇는다. 진짜 엔진이 들어오면 바뀐다)
import type { GameAudio } from '../contracts.ts';
import { sfx } from '../sound.ts';
export const audio: GameAudio = { unlock() { /* */ }, volumes() { /* */ }, frame(f) { for (const e of f.events) sfx(e); }, trigger() { sfx('trigger'); }, ui() { /* */ } };
