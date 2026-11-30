/**
 * 픽셀 스프라이트: 글자 격자 (글자 하나 = 픽셀 하나, 색은 PAL). '.' 은 투명.
 * Friday Deploy 와 같은 팔레트 · 같은 그림 방식 (후드티 + 헤드폰 개발자, 버그들).
 */
export const PAL: Record<string, string> = {
  k: '#11111b', w: '#eff1f5', s: '#f5c9a6', h: '#5c4033',
  b: '#89b4fa', B: '#5a7fd6', r: '#f38ba8', R: '#c9516f', g: '#a6e3a1', G: '#3b7a4a',
  y: '#f9e2af', Y: '#d9a441', o: '#fab387', O: '#d9773f', p: '#cba6f7', P: '#8f6fd1',
  c: '#94e2d5', l: '#bac2de', n: '#7f849c', m: '#585b70', d: '#45475a', e: '#e64553', E: '#8f1d33',
  t: '#d8c7a0', T: '#b3a07a', x: '#1c1220', X: '#3d2a44',
};

/** 후드티 + 헤드폰 개발자 (옆모습, 오른쪽을 본다). 팔과 총은 따로 그린다 */
export const DEV_STAND = [
  '....kkkkkk....',
  '...khhhhhhk...',
  '..kdhhhhhhdk..',
  '..kdhssssskk..',
  '..kdhsskssk...',
  '...khsssssk...',
  '..kkbbssbbk...',
  '.kbbbbbbbbbk..',
  '.kbbbbbbbbbk..',
  '.kbbbbbbbbbk..',
  '..kbbbbbbbk...',
  '...kBBkkBBk...',
  '...kBBk.kBBk..',
  '...kkk..kkk...',
];
export const DEV_WALK = [...DEV_STAND.slice(0, 11), '...kBBkBBk....', '..kBBk..kBBk..', '..kkk....kkk..'];
export const DEV_CROUCH = [
  '....kkkkkk....',
  '...khhhhhhk...',
  '..kdhhhhhhdk..',
  '..kdhsskssk...',
  '..kkbbssbbk...',
  '.kbbbbbbbbbk..',
  '.kBBBBBBBBBBk.',
  '.kkkkk..kkkkk.',
];
/** 팔 + 권총 (어깨가 왼쪽 끝, 조준 방향으로 돌린다) */
export const ARM = [
  '..........kkkk',
  'kkkkkkkkkkmmmk',
  'kbbbbbsskmmmmk',
  'kkkkkkkkkkdkkk',
  '..........kk..',
];

/** 버그: 빨간 딱정벌레가 서서 총을 든다 */
export const BUG = [
  '..k.....k.....',
  '...k...k......',
  '...kkkkk......',
  '..krrrrrk.....',
  '..krkrrkrk....',
  '..krrrrrrk....',
  '.kkRRRRRRkk...',
  'k.kRrRRrRk.k..',
  '..kRRrrRRk....',
  'k.kRrRRrRk.k..',
  '..kRRRRRRk....',
  '...kRRRRk.....',
  '..k.k..k.k....',
];
/** NullPointerException: 보라색, 가늘고 빠르다 (몸에 null 무늬) */
export const NPE = [
  '...kkkkk......',
  '..kpppppk.....',
  '..kpkppkpk....',
  '..kpppppk.....',
  '...kPPPk......',
  '..kPPPPPk.....',
  '.k.kPwPk.k....',
  '...kPwPk......',
  '..kPPPPPk.....',
  '...kPPPk......',
  '...k...k......',
  '..kk...kk.....',
];
/** Merge Conflict: 주황, 몸에 <<< >>> 무늬, 넓다 */
export const CONFLICT = [
  '...kkkkkkk.....',
  '..koooooook....',
  '..kokoooko k...',
  '..kooooooook...',
  '.kkOOOOOOOkk...',
  'k.kOwOOOwOk.k..',
  '..kOOwOwOOk....',
  '..kOOOOOOOk....',
  '..kOOwOwOOk....',
  'k.kOwOOOwOk.k..',
  '..kOOOOOOOk....',
  '..kOOOOOOOk....',
  '...kOOOOOk.....',
  '..k.k...k.k....',
];
/** 기술 부채: 오래된 베이지 PC 가 걸어 다닌다. 크고 느리다 */
export const DEBT = [
  '.kkkkkkkkkkk...',
  '.kttttttttttk..',
  '.ktkkkkkkkktk..',
  '.ktkggggggktk..',
  '.ktkgkggkgktk..',
  '.ktkggggggktk..',
  '.ktkkkkkkkktk..',
  '.kttttttttttk..',
  '.kTTTTTTTTTTk..',
  'kTTTTTTTTTTTTk.',
  'kTTkkTTTTkkTTk.',
  'kTTTTTTTTTTTTk.',
  '.kTTTTTTTTTTk..',
  '..kTTk..kTTk...',
  '..kkkk..kkkk...',
];
/** 적이 드는 총 (작다) */
export const ENEMY_GUN = ['kkkkkk', 'kmmmmk', 'kkkdkk', '...kk.'];

// ---- 0.5 새 적 · 보스 · 물건 (모두 왼쪽을 본다. 화면이 방향에 맞춰 뒤집는다) ----
/** 레거시 코드: 낡은 회색 투구 + 갑옷, 호박색으로 빛나는 눈구멍. 앞(왼쪽)에 플로피 디스크 모양의 두꺼운 방패. 판정 26×56 */
export const LEGACY = [
  '.....kkkkkk..',
  '....kllllnnk.',
  '....knnnnnnmk',
  '....kYyyykknk',
  'kkkkkkkmnnnmk',
  'kBbbbBkllllmk',
  'kBlllBknnnnmk',
  'kBldlBkkkkkmk',
  'kBlllBknnnnmk',
  'kBBBBBknknnmk',
  'kBwwwBkmmmmmk',
  'kBwnwBkmYmmk.',
  'kBwwwBknnnmk.',
  'kkkkkkkknnmk.',
  '..kmmk..kmmk.',
  '.kkkkk.kkkkk.',
];
/** QA 봇: 삼각대 위의 카메라 머리 (앞쪽 렌즈 + 빨간 녹화 불빛), 몸 화면에 초록 체크 표시. 판정 20×52 */
export const QA = [
  '....kkkkkk.',
  '.kkkwwwwllk',
  'kbbklllllek',
  'kbwklllllnk',
  '.kkkkkkkkkk',
  '.....knk...',
  '...kkkkkkk.',
  '...kddddgk.',
  '...kdddgdk.',
  '...kgdgddk.',
  '...kdgdddk.',
  '...kkkkkkk.',
  '....knnnk..',
  '...n..n..n.',
  '..kk.kkk.kk',
];
/** QA 봇의 긴 저격총 (개머리판이 왼쪽, 총구가 오른쪽. 위에 조준경) */
export const QA_GUN = [
  '....kkkkkk....',
  'kkkkkmmmmckkkk',
  'knnmmmmmmmmmmk',
  'kkkkkkdkkkkkkk',
];
/** 핫픽스 드론: 노란 몸 + 프로펠러 두 개, 앞쪽 빨간 눈, 아래에 경고 줄무늬. 판정 22×18 */
export const DRONE = [
  'lllll..lllll',
  '..kkkkkkkk..',
  '.kyyyyyyyyk.',
  'keeyyyyyyyYk',
  'kkkYkYkYkYYk',
  '.kkkkkkkkkk.',
];
/** 보스 머지 지옥: 두 갈래가 하나로 합쳐진 주황 덩어리 (위에 혹 둘), 눈 여러 개, 몸에 <<<<<<< ======= >>>>>>> 무늬. 판정 48×66 */
export const MERGE = [
  '....kkk...kkk....',
  '...kyook.kyook...',
  '..kowwwokowwook..',
  '.kookkwoookwoook.',
  '.koowwwokwoookwk.',
  'koooooooooooooook',
  'kOOgOOgOOgOOgOOgk',
  'kOgOOgOOgOOgOOgOk',
  'kOOgOOgOOgOOgOOgk',
  'kOwwwwwwwwwwwwwOk',
  'kOOOOOOOOOOOOOOOk',
  'kOwwwwwwwwwwwwwOk',
  'kObOObOObOObOObOk',
  'kOObOObOObOObOObk',
  'kObOObOObOObOObOk',
  'kOOOOkkOOOkkOOOOk',
  '.kkkk..kkk..kkkk.',
];
/** 보스 모놀리스: 거대한 서버랙. 위에 경고등, 화면에 화난 얼굴, 깜빡이는 불빛들.
 * 닫힌 통풍구 자리: 가로 가운데 (격자 4~11칸), 격자 14~17줄 = 발에서 20~36px 위. MONOLITH_VENT 를 여기에 겹친다. 판정 56×84 */
export const MONOLITH = [
  '......keek......',
  '..kkkkkkkkkkkk..',
  '.knnnnnnnnnnnnk.',
  'knmmmmmmmmmmmmdk',
  'knkkkkkkkkkkkkdk',
  'knkeexxxxxxeekdk',
  'knkxeeexxeeexkdk',
  'knkxxeexxeexxkdk',
  'knkxxxxxxxxxxkdk',
  'knkxxeeeeeexxkdk',
  'knkxxexeexexxkdk',
  'knkkkkkkkkkkkkdk',
  'kndgdcdgddkkkkdk',
  'knmmmmmmmmmmmmdk',
  'knddkkkkkkkkdddk',
  'kngdkmkmmkmkdddk',
  'knddkmkmmkmkdedk',
  'knddkkkkkkkkdddk',
  'knmmmmmmmmmmmmdk',
  'kndydedcddkkkkdk',
  'knmmmmmmmmmmmmdk',
  'kkkkkkkkkkkkkkkk',
  '.kmmk......kmmk.',
];
/** 모놀리스의 통풍구 (열렸을 때만 겹쳐 그린다. 닫힌 자리와 같은 칸살이 노랗게 빛난다) */
export const MONOLITH_VENT = [
  'kkkkkkkk',
  'kyYyyYyk',
  'kyYyyYyk',
  'kkkkkkkk',
];
/** 보스 월요일 아침: 검은 정장의 키 큰 그림자, 빨갛게 빛나는 눈, 빨간 넥타이, 앞손에 자명종. 판정 34×70 */
export const MONDAY = [
  '.....kkkkk.....',
  '....kXXXXXk....',
  '....kXxxxxk....',
  '....keexexk....',
  '....kxxxxxk....',
  '.....kxxxk.....',
  '..kkkkwewkkkk..',
  '.kXXXxwewxXXXk.',
  'kXXXXXxexXXXXXk',
  'kXXkXXXeXXXkXXk',
  'YXXkYXEeEXXkXXk',
  'kyyykXXEXXXkXXk',
  'ywkwYXXXXXXkxxk',
  'ywkkYXXXXXXkkk.',
  'kYYYkXXkXXXk...',
  '...kXXk.kXXk...',
  '...kXXk.kXXk...',
  '..kkkkk.kkkkk..',
];
/** 커피: 김이 나는 작은 머그잔 */
export const COFFEE = [
  '.l.l...',
  'khhhk..',
  'kwwwkk.',
  'kwOwk.k',
  'kwwwkk.',
  '.kkk...',
];

export const SPRITES = { DEV_STAND, DEV_WALK, DEV_CROUCH, ARM, BUG, NPE, CONFLICT, DEBT, ENEMY_GUN, LEGACY, QA, QA_GUN, DRONE, MERGE, MONOLITH, MONOLITH_VENT, MONDAY, COFFEE };

/** 격자를 캔버스로 굽는다 (scale = 픽셀 하나의 크기) */
export function bake(rows: readonly string[], scale = 1): HTMLCanvasElement {
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const cv = document.createElement('canvas'); cv.width = w * scale; cv.height = h * scale;
  const ctx = cv.getContext('2d')!;
  rows.forEach((row, y) => Array.from(row).forEach((ch, x) => {
    const c = PAL[ch]; if (!c) return;
    ctx.fillStyle = c; ctx.fillRect(x * scale, y * scale, scale, scale);
  }));
  return cv;
}
