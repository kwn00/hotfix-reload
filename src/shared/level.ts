// 손으로 만든 방들. 건물 아래층(B1)에서 시작해 옥상(RF)의 롤백 터미널까지 간다. 3막 × (방 4개 + 보스방) = 15개 방.
// 한 글자 = 타일 하나 (32px). 높이는 12줄. 모든 줄의 길이가 같아야 한다.
//   #  벽/바닥 (막힘)            =  책상 (막힘. 한 칸 높이: 숙이면 몸을 가린다)
//   G  유리 (막힘. 너머가 보이고, 탄이 지나가며 깬다. 쓰러졌다 다시 하면 되살아남)
//   D  다음 방으로 가는 문 (E). 보스방에서는 보스를 쓰러뜨려야 열린다. 마지막 방의 문 = 롤백 터미널
//   P  시작 자리
//   적 (땅 위에 둔다. 드론만 공중):
//   b  버그 (권총)                n  NullPointerException (빠른 3연사)
//   m  Merge Conflict (산탄, 두 방)  t  기술 부채 (느리지만 세 방)
//   l  레거시 코드 (앞쪽 방탄: 뒤나 위에서 쏘거나 근접 제압. 천천히 돈다)
//   q  QA 봇 (움직이지 않는 저격수. 조준이 길고 탄이 빠르다)
//   d  핫픽스 드론 (공중에 둔다. 날아다니며 연사)
//   B  보스 자리 (방의 boss 로 종류를 정한다. 보스방에만 하나)
//   T  보스(월요일 아침)가 순간이동하는 자리 (땅 위, 3곳 이상)
//   물건 · 장치:
//   M  바닥에 떨어진 탄창 (몇 발인지는 시드로 정해진다)
//   C  커피 (지나가면 체력 +1, 체력이 가득이면 그대로 남는다)
//   X  전등 스위치 (E. 어두운 방의 불을 켜고 끈다)
//   A  경보기 (벽에 붙음. 적이 나를 보면 2.5초 뒤 지원 병력이 R 자리에 나온다. 쏘면 부서진다)
//   R  지원 병력이 나오는 자리 (땅 위)
//   L  형광등 (그림만)   S  서버랙 (그림만)   W  창문 (그림만)
// 그림만인 것과 적 · 물건 · 시작 자리는 바닥(빈칸)으로 친다.

export type BossKind = 'merge' | 'monolith' | 'monday';
export interface RoomDef {
  name: string;
  /** 막 (1: 금요일 밤, 2: 새벽 장애, 3: 월요일 아침 직전) */
  act: 1 | 2 | 3;
  /** 막의 첫 방에서 보여 줄 한 줄 (막 제목 카드) */
  intro?: string;
  /** 불이 꺼진 채로 시작하는 방 (적이 가까이 와야 나를 보고, 나도 가까운 것만 또렷하다) */
  dark?: boolean;
  /** 보스방이면 보스 종류 (B 자리에 나온다) */
  boss?: BossKind;
  rows: string[];
}

export const ROOMS: readonly RoomDef[] = [
  {
    name: 'B1 · 탕비실',
    act: 1,
    rows: [
      '##################################',
      '#     L          L         L     #',
      '#                                #',
      '#                                #',
      '#                                #',
      '#                                #',
      '#                     ###        #',
      '#                                #',
      '#                                #',
      '#              =                 D',
      '# P    M       =       b       = D',
      '##################################',
    ],
  },
  {
    name: '1F · 오픈 오피스',
    act: 1,
    rows: [
      '##############################################',
      '#    L        L         L          L         #',
      '#                                            #',
      '#                                            #',
      '#                  ######                    #',
      '#                                            #',
      '#                    n                       #',
      '#          ####    ######     ####           #',
      '#                                            #',
      '#                                            D',
      '# P   =   b   =      =    M   =  b =    =  b D',
      '##############################################',
    ],
  },
  {
    name: '2F · 회의실',
    act: 1,
    rows: [
      '##########################################',
      '#  L    W  W  W   L   W  W  W    L       #',
      '#                                        #',
      '#                                        #',
      '#                     b                  #',
      '#        #####     #######     #####     #',
      '#                                        #',
      '#                                        #',
      '#                                        #',
      '#               ====                     D',
      '# P    =   m    ====    M    = n   b   t D',
      '##########################################',
    ],
  },
  {
    name: '3F · 서버실',
    act: 2,
    rows: [
      '################################################',
      '#  L   SS   L   SS    L   SS   L    SS   L     #',
      '#      SS       SS        SS        SS         #',
      '#      SS       SS        SS        SS         #',
      '#      SS   n   SS        SS        SS         #',
      '#   ##########  ####  ##########  ######       #',
      '#                                              #',
      '#                                              #',
      '#                                              #',
      '#           =             =             =      D',
      '# P    M    =    b    t   =    bn   M   =   m  D',
      '################################################',
    ],
  },
  {
    name: '4F · 대표실',
    act: 2,
    rows: [
      '########################################',
      '#   L    W   W   W   W   L    W   W    #',
      '#                                      #',
      '#                                      #',
      '#              n           n           #',
      '#         ###########  ##########      #',
      '#                                      #',
      '#                                      #',
      '#                                      #',
      '#       ==                  ==         D',
      '# P     ==    b    m    M   ==    b tt D',
      '########################################',
    ],
  },
  {
    name: 'RF · 옥상',
    act: 2,
    rows: [
      '##################################',
      '#                                #',
      '#                                #',
      '#                                #',
      '#                                #',
      '#                                #',
      '#                                #',
      '#            ######              #',
      '#                                #',
      '#        =                       D',
      '# P      =     b    n m    =  tt D',
      '##################################',
    ],
  },
];

export const TILE = 32;
export const ROOM_H = 12;
export type EnemyKind = 'bug' | 'npe' | 'conflict' | 'debt' | 'legacy' | 'qa' | 'drone' | BossKind;
export const ENEMY_CHARS: Record<string, EnemyKind> = { b: 'bug', n: 'npe', m: 'conflict', t: 'debt', l: 'legacy', q: 'qa', d: 'drone' };
export const BOSS_KINDS: readonly BossKind[] = ['merge', 'monolith', 'monday'];

/** 판정용 타일: 0 빈칸, 1 벽, 2 책상, 3 문, 4 유리 */
export const T_EMPTY = 0, T_WALL = 1, T_DESK = 2, T_DOOR = 3, T_GLASS = 4;

type Pt = { x: number; y: number };
export interface Parsed {
  w: number; h: number; tiles: Uint8Array; start: Pt;
  /** 적. 땅 위의 적은 발 위치, 드론은 몸 가운데 아래 */
  enemies: { kind: EnemyKind; x: number; y: number }[];
  mags: Pt[];
  coffees: Pt[];
  switches: Pt[];
  /** 경보기 (벽에 붙은 판의 가운데) */
  alarms: Pt[];
  /** 지원 병력이 나오는 자리 (발 위치) */
  spawns: Pt[];
  /** 월요일 아침이 순간이동하는 자리 (발 위치) */
  anchors: Pt[];
  /** 그림만: 화면용 (판정에 안 쓴다) */
  decor: { kind: 'lamp' | 'rack' | 'window'; x: number; y: number }[];
}

export function parseRoom(def: RoomDef): Parsed {
  const h = def.rows.length, w = Math.max(...def.rows.map(r => r.length));
  const tiles = new Uint8Array(w * h);
  const out: Parsed = { w, h, tiles, start: { x: 0, y: 0 }, enemies: [], mags: [], coffees: [], switches: [], alarms: [], spawns: [], anchors: [], decor: [] };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = def.rows[y][x] ?? ' ';
    const cx = x * TILE + TILE / 2, foot = (y + 1) * TILE, mid = y * TILE + TILE / 2; // 발 높이 = 그 칸의 바닥
    if (c === '#') tiles[y * w + x] = T_WALL;
    else if (c === '=') tiles[y * w + x] = T_DESK;
    else if (c === 'D') tiles[y * w + x] = T_DOOR;
    else if (c === 'G') tiles[y * w + x] = T_GLASS;
    else if (c === 'P') out.start = { x: cx, y: foot };
    else if (c === 'M') out.mags.push({ x: cx, y: foot });
    else if (c === 'C') out.coffees.push({ x: cx, y: foot });
    else if (c === 'X') out.switches.push({ x: cx, y: mid });
    else if (c === 'A') out.alarms.push({ x: cx, y: mid });
    else if (c === 'R') out.spawns.push({ x: cx, y: foot });
    else if (c === 'T') out.anchors.push({ x: cx, y: foot });
    else if (c === 'B' && def.boss) out.enemies.push({ kind: def.boss, x: cx, y: foot });
    else if (c === 'd') out.enemies.push({ kind: 'drone', x: cx, y: mid + 9 });
    else if (ENEMY_CHARS[c]) out.enemies.push({ kind: ENEMY_CHARS[c], x: cx, y: foot });
    else if (c === 'L') out.decor.push({ kind: 'lamp', x: cx, y: y * TILE });
    else if (c === 'S') out.decor.push({ kind: 'rack', x: cx, y: y * TILE });
    else if (c === 'W') out.decor.push({ kind: 'window', x: cx, y: y * TILE });
  }
  return out;
}
