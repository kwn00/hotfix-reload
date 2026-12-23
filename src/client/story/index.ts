// 이야기: 등장인물 · 방마다의 목표와 시각 · 막 카드 · 보스 카드 · 장면(프롤로그 · 막 사이 · 결말) · 사건 기록(도감) · 상황 대사.
// 글은 data-*.ts (docs/design/story-0.6.md 와 똑같다), 진행은 director.ts, 장면은 shots.ts · stage.ts, 시계는 clock.ts.
export { SPEAKERS, ROOM_INFO, ACT_CARD, BOSS_CARD, NAMETAG, TITLE, PAUSE, PRO_WAIT, REPORT, RICOCHET, BOARD, FILM, COFFEE } from './data-text.ts';
export { PROPS } from './data-props.ts';
export { CHAT, CODEX, CODEX_GROUP, deathText, type CodexEntry } from './text.ts';
export { ClockMarks, wallClock, restartPercent, realTime, realShort, elapsed, coffee, dateText, valuesOf, fill, type WallClock } from './clock.ts';
export { report, endingOf, type Report, type RunSummary, type Verify } from './report.ts';
export { PROLOGUE, PROLOGUE_AGAIN, COOKIES, interlude, ending } from './shots.ts';
export { Director, type StoryStore } from './director.ts';
export { Stage } from './stage.ts';
export { RoomClock } from './matte.ts';
export { portrait } from './portraits.ts';
