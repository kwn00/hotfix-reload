// 이야기의 그 밖의 글: 말하는 사람 · 방마다의 할 일 · 막/보스 카드 · 이름표 · 타이틀 · 쓰러짐 · 보고서 양식 (docs/design/story-0.6.md 그대로).
import type { BossKind } from '../../shared/level.ts';
import type { Card } from '../contracts.ts';

/** 말하는 사람. 'narae.auto' 는 나래가 미리 써 둔 자동 답장, 'cap' 은 자막(이름이 없다) */
export const SPEAKERS: Record<string, { name: string; color: string }> = {
  sin: { name: '신입', color: '#89b4fa' }, narae: { name: '나래', color: '#a6e3a1' }, 'narae.auto': { name: '나래(자동)', color: '#a6e3a1' },
  han: { name: '한 선배', color: '#d8c7a0' }, pa: { name: '안내', color: '#9399b2' }, sys: { name: '채널', color: '#6c7086' },
  merge: { name: '머지 지옥', color: '#f38ba8' }, monolith: { name: '모놀리스', color: '#f38ba8' }, monday: { name: '월요일 아침', color: '#f38ba8' },
  maru: { name: '마루', color: '#fab387' }, cap: { name: '', color: '#cdd6f4' },
};

/** 방마다의 시각(방에 들어설 때의 벽시계. 흐르는 시각은 clock.ts) · 지금 할 일 한 줄 */
export const ROOM_INFO: { clock: string; goal: string }[] = [
  ['금 23:47', '비상함의 총을 들고 위로 올라간다'],
  ['금 23:47', '잠긴 정문을 지나 위로 올라간다'],
  ['금 23:47', '내 자리를 지나 계단으로'],
  ['금 23:47', '앞이 안 뚫리는 적을 돌아서 간다'],
  ['금 23:47', '엉킨 배포 셋을 풀어 3층 문을 연다'],
  ['토 03:12', '불 꺼진 입구를 지난다'],
  ['토 03:12', '조준선을 피해 랙 뒤로 건너간다'],
  ['토 03:12', '경보기를 다스리며 지나간다'],
  ['토 03:12', '불 꺼진 복도를 지난다'],
  ['토 03:12', '위층 문을 쥔 서버를 끈다'],
  ['월 06:58', '왜 월요일 7시인지 알아낸다'],
  ['월 06:58', '계단을 올라간다. 숨을 고른다'],
  ['월 06:58', '시각 세 개의 답을 본다'],
  ['월 06:58', '옥상 문까지 간다'],
  ['월 06:58', '월요일을 돌려보내고, 두 번째 버튼을 누른다'],
].map(([clock, goal]) => ({ clock, goal }));

/** level.ts 의 intro ('1막 · 시각 — 한 줄') 를 나눈 것 */
export const ACT_CARD: Record<1 | 2 | 3, Card> = {
  1: { over: '1막', title: '금요일 밤 11:47', sub: '배포는 99%에서 멈췄고, 버그가 걸어 나왔다' },
  2: { over: '2막', title: '새벽 3:12', sub: '벽시계가 세 시간을 건너뛰었다. 건물이 나를 찾는다' },
  3: { over: '3막', title: '월요일 아침 6:58', sub: '벽시계가 멈췄다. 다시 가기 전에 옥상까지' },
};
export const BOSS_CARD: Record<BossKind, Card> = {
  merge: { over: '보스', title: '머지 지옥', sub: '세 사람이 같은 줄을 고쳤다', line: '"셋 다 맞습니다. 그러니 아무도 못 지나갑니다."' },
  monolith: { over: '보스', title: '모놀리스', sub: '10년째 켜져 있는 서버', line: '"저를 끄면 시계도 멈춥니다. 계속할까요?"' },
  monday: { over: '보스', title: '월요일 아침', sub: '부르지 않아도 매주 온다', line: '"좋은 아침입니다. 조금 어둡네요."' },
};

/** 적을 처음 봤을 때 머리 위에 2.2초 (브라우저마다 한 번) */
export const NAMETAG: Record<string, { name: string; tip: string }> = {
  bug: { name: '버그', tip: '비상함에서 총을 훔쳤다' },
  npe: { name: 'NullPointerException', tip: '빈 곳을 가리킨다. 세 발씩' },
  conflict: { name: 'Merge Conflict', tip: '둘 다 우긴다. 넓게 쏜다' },
  debt: { name: '기술 부채', tip: '느리지만 한 방에 안 없어진다' },
  legacy: { name: '레거시 코드', tip: '앞은 안 뚫린다. 뒤로, 또는 붙어서 V' },
  qa: { name: 'QA 봇', tip: '빨간 선이 보이면 숨는다' },
  drone: { name: '핫픽스 드론', tip: '사람도 고치려 든다' },
};

/** 탄이 처음 튕겼을 때의 한 줄 (시스템 문구) */
export const RICOCHET: Record<'legacy' | 'monolith', string> = { legacy: '앞이 단단해요. 뒤에서 쏘거나, 붙어서 V', monolith: '통풍구가 열렸을 때만 맞아요' };

export const DEATH: [string, string] = ['Segmentation fault (core dumped)', '나래가 되살리는 중 · 스톱워치 +10초'];
export const DEATH_AUTO: [string, string] = ['Segmentation fault (core dumped)', '옥상 단말기가 되살리는 중 · 스톱워치 +10초'];

/** 프롤로그 4장에서 서버를 기다릴 때 막대 아래의 작은 글 */
export const PRO_WAIT = '서버를 깨우는 중이에요. 금요일 밤이라 서버도 졸려요.';
/** 타이틀의 글. 항목 하나가 화면(ui/title.ts)의 조각 하나다 */
export const TITLE = {
  name: '핫픽스 리로드',
  /** 처음 온 사람 */
  first: { line: '금요일 밤 11시 46분. 승인 하나만 누르면 퇴근이다.', request: '마지막으로 하나만', start: '승인하고 퇴근하기' },
  /** 한 번 끝까지 깬 뒤. last 의 {중괄호}는 clock.ts 의 fill 로 채운다 */
  after: { line: '금요일 밤 11시 46분. 이번에는 끝까지 읽었다.', request: '마지막으로 하나만 · 한기석', start: '읽고 승인하기',
    last: '지난 보고서: 복구 {record} · 되살리기 {deaths}번 · 두고 온 커피는 {coffee}' },
  badge: '승인 요청 1건', startHint: '누르면 게임이 시작돼요',
  /** 처음 온 사람의 [내용 더 보기] 단추(open)와, 눌렀을 때 나오는 두 줄 · 바뀐 단추 */
  more: { open: '내용 더 보기', line: '월요일 7시에 문제가 나면…', rest: '(3줄 더 있음)', close: '나중에 읽기' },
  /** 아래의 안내 두 줄 */
  words: '배포 = 새 버전 내보내기 · 롤백 = 내보내기 전으로 되돌리기 · 온콜 = 고장 나면 달려가는 당번',
  ammo: '남은 탄은 화면에 안 나와요. 직접 세세요. 두 방 맞으면 그 방 처음부터.',
  codex: '사건 기록', news: '새 소식', storyOn: '이야기 켜기', storyOff: '이야기 끄기',
  /** 소개 문장 (README · 공유) */
  intro: '읽지 않고 누른 승인 하나. 권총 한 자루. 옥상까지 방 열다섯 개.',
} as const;
/** 멈춤 메뉴(ui/pause.ts)의 제목과 그 아래 한 줄 (판에서 · 장전 연습에서) */
export const PAUSE = { title: '잠깐 멈춤', run: '스톱워치도 같이 멈췄어요.', practice: '연습은 기록에 남지 않아요.' } as const;

/** 장애 보고서 양식. {중괄호}는 report.ts 가 채운다 */
export const REPORT = {
  title: '장애 보고서',
  head: [
    ['제목', '금요일 밤 배포 장애'], ['쓴 사람', '신입 (그날 온콜)'], ['확인한 사람', '{verify}'], ['날짜', '{date}'],
    ['시작', '금요일 밤 11시 47분'], ['복구', '{realTime}'], ['복구 시간', '{record}  (되살리기 {deaths}번 × 10초 포함)'], ['고친 것', '{kills}건'],
  ],
  columns: ['진짜 시각', '벽시계', '일어난 일'],
  timeline: [
    ['금 23:47', '금 23:47', '배포가 99%에서 멈춤'],
    ['{mergeAt}', '토 03:12', '머지 지옥을 풀었더니 시계가 뜀'],
    ['{monolithAt}', '월 06:58', '모놀리스를 껐더니 시계가 뛰고 멈춤'],
    ['{realShort}', '월 06:59', '둘이 눌러서 되돌림'],
  ],
  sections: [
    ['원인', '연습용 시계가 켜진 채로 진짜 건물에 올라갔다.', '배포 세 개가 서로 모르고 같은 줄을 고쳤다.', '승인한 사람이 내용을 읽지 않았다.'],
    ['피해', '엘리베이터 1대, 갇힌 사람 1명, 유리 벽 여러 장'],
    ['피해 없음', '주말'],
    ['잘된 것', '층마다 있던 비상함, 손으로 누른 스톱워치, 커피 다섯 잔'],
    ['다시 안 나게 하려면', '1. 승인은 끝까지 읽어야 눌리게 한다.', '2. 온콜은 둘이 선다.', '3. 금요일 밤에는 배포하지 않는다. 예외 없음.'],
    ['잘못한 사람', '(이 칸은 없앴습니다)'],
  ],
  coffee: '탕비실에 두고 온 커피: {coffeeLine}',
  sign: '— 11',
  comment: '마루: 좋아 보여요! 승인합니다! (읽은 시간: 3초)',
  stamps: { friday: '금요일 안에 복구', weekend: '주말을 지킴', clean: '무중단' },
  verify: {
    checking: '한기석(손님) 님이 끝까지 읽는 중…',
    ok: '한기석(손님) · 끝까지 읽음 (서버가 기록을 다시 돌려 확인했어요)',
    'ok-unsaved': '한기석(손님) · 끝까지 읽음 (서버에 저장하지는 못했어요)',
    failed: '아직 없음 · 서버가 기록을 확인하지 못했어요',
    offline: '아직 없음 · 서버에 연결하지 못해 기록이 남지 않아요',
  },
  buttons: { again: '다시 하기', codex: '사건 기록', home: '퇴근하기', retry: '다시 확인받기', cookie: '쿠키 다시 보기' },
} as const;
/** 두고 온 커피: [이 시간(ms) 전이면, 한 마디, 한 줄] */
export const COFFEE: readonly [limit: number, word: string, line: string][] = [
  [360_000, '뜨거움', '아직 뜨겁다. 선배가 후후 불었다.'],
  [540_000, '딱 좋음', '마시기 딱 좋았다.'],
  [780_000, '미지근함', '미지근했다. 그래도 금요일 커피다.'],
  [1_200_000, '식음', '식었다. 그래도 선배는 다 마셨다.'],
  [Infinity, '차가움', '차가웠다. 셋이 반 잔을 나눠 마셨다.'],
];
