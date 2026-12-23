# 핫픽스 리로드 (Hotfix Reload)

> 읽지 않고 누른 승인 하나. 권총 한 자루. 옥상까지 방 열다섯 개.

[Friday Deploy](https://github.com/kwn00/friday-deploy) 세계관을 잇는 **직접 장전 사이드뷰 액션** 웹 게임.
데스크톱(키보드 · 마우스) 전용입니다. 남은 탄은 화면에 나오지 않고, 장전은 손으로 하고, 두 방 맞으면 쓰러집니다. 화면은 픽셀아트입니다: 장면을 세로 288점의 작은 그림으로 그려 크게 늘리고, 그 위에 조명 · 그림자 · 바닥 반사 · 빛 번짐을 얹습니다 (three.js). 그림 · 소리 · 음악은 모두 코드로 만들고, 외부 파일은 글꼴(갈무리)뿐입니다.

## 이야기

첫 온콜을 서는 신입이 금요일 밤 11시 46분, 승인 요청 하나를 읽지 않고 3초 만에 누릅니다. 배포가 99% 에서 멈추고 버그가 걸어 나옵니다. 되돌리는 기계는 옥상에만 있습니다.
프롤로그 · 방마다의 쪽지와 대사 · 막 사이 장면 · 기록에 따라 달라지는 결말 · 장애 보고서가 있습니다 (타이틀에서 끌 수 있습니다). 기획서는 `docs/design/story-0.6.md` 입니다 (**결말까지 적혀 있습니다**).

## 조작

| 키 | 동작 |
| --- | --- |
| A · D / W / S | 이동 / 점프 / 숙이기 (숙이면 책상 높이 아래로) |
| 마우스 · 클릭 | 조준 · 쏘기 (보이는 적 가까이면 조준을 조금 도와줌) |
| R | 탄창 빼기 (발밑에 떨어짐) |
| 1~4 / F / Space | 그 칸의 탄창 쥐기 / 쥔 탄창 꽂기 / 슬라이드 당기기 (걸린 총 풀기) |
| G | 쥔 탄창을 빈 칸에 다시 넣기 |
| Shift · C | 집중: 슬로모션 (게이지) |
| V · 오른쪽 클릭 | 바로 앞의 적 제압 |
| E | 문 (롤백 터미널) / 전등 스위치 / 바닥의 탄창 줍기 |
| Q (꾹) | `git status`: 0.6초 들고 있으면 남은 탄이 보임 |
| Esc · P | 멈춤 메뉴: 조작 방법 · 설정 · 처음부터 · 타이틀로 (탭을 떠나도 멈춤) |
| M | 소리 끄고 켜기 |

- 탄창을 꽂아도 약실은 비어 있습니다. 슬라이드를 당겨야 쏠 수 있고, 약실이 찬 채로 당기면 한 발을 버립니다.
- 가끔 총이 걸립니다. 슬라이드를 당겨 걸린 탄을 버리세요.
- 빈 탄창이 꽂힌 채 마지막 탄을 쏘면 슬라이드가 뒤로 멈춥니다 (방아쇠가 먹히지 않음). 탄창을 갈아 끼우고 슬라이드를 당기면 닫히며 장전됩니다. 탄창 없이 쏜 마지막 탄은 슬라이드가 닫힌 채 끝납니다.
- 적은 빨간 조준선을 보인 뒤에 쏩니다. 산탄은 부채꼴, 저격은 두 줄이 하나로 모이고, 쏘기 직전에 하얗게 깜빡입니다. 책상 뒤에서 숙이면 조준이 풀리고, 트인 곳에서는 하얗게 깜빡일 때 뛰면 피해집니다.
- 맞은 적은 나를 보지 못해도 한동안 쫓아옵니다.
- 처음이라면 타이틀의 **장전 연습**을 해 보세요. 하던 판은 이 브라우저에 남아 이어서 할 수 있습니다 (한 번에 탭 하나에서). 그림이나 글만 바뀐 새 버전이 나와도 그대로 이어집니다. 기록은 시작한 지 하루 동안 확인받을 수 있고, 그 뒤에는 기록 없이 이어서 합니다.

## 구성

3막 × (방 4개 + 보스방) = 15개 방. B1 탕비실에서 RF 옥상의 롤백 터미널까지 (기획: `docs/design/content-0.5.md`).

## 적

- 버그(권총) · NullPointerException(빠른 연사) · Merge Conflict(산탄, 두 방) · 기술 부채(느림, 세 방)
- 레거시 코드(앞쪽 방탄: 뒤 · 위에서 쏘거나 근접 제압) · QA 봇(움직이지 않는 저격수) · 핫픽스 드론(날아다님)
- 보스: 머지 지옥(졸개를 부름) · 모놀리스(통풍구가 열렸을 때만 맞음) · 월요일 아침(순간이동)

## 방 장치

유리(쏘면 깨짐, 너머가 보임) · 어두운 방과 전등 스위치 · 경보기(울리기 전에 쏘면 지원 병력을 막음) · 커피(체력 +1).
보스방의 문은 보스를 쓰러뜨려야 열립니다. 화면 오른쪽 위의 스톱워치가 기록 시간(걸린 시간 + 되살리기 × 10초)이고, 그 옆의 벽시계는 건물이 믿는 시각입니다.

## 복구 순위

끝까지 깬 판을 빠른 순서로 보여 주는 순위표입니다. 타이틀과 장애 보고서에서 엽니다.

- 기록 시간이 짧을수록 위입니다. 브라우저 하나에 한 줄, 가장 빠른 판만 올라갑니다. 기록이 같으면 같은 순위입니다.
- 로그인은 없습니다. 보고서의 `쓴 사람` 에 이름을 적으면 순위에도 그 이름으로 보이고, 적지 않으면 `이름 없는 온콜` 입니다. 언제든 바꾸거나 뺄 수 있습니다. 브라우저의 저장 기록을 지우면 그 줄을 더 바꿀 수 없습니다.
- 줄을 골라 **다시 보기**를 누르면 그 판을 처음부터 그대로 볼 수 있습니다. 방마다 옮기고, 멈추고, 1 · 2 · 4배속으로 보고, 같은 방에서 내 가장 빠른 판과 몇 초 차이인지 견줍니다. 방금 끝낸 판은 장애 보고서에서 바로 봅니다 (순위에 오르지 않아도 됩니다).
- 순위에 오른 판은 누구나 다시 볼 수 있습니다. 볼 수 있다고 알리기 전(0.7.0 까지)에 시작한 판은 본인만 봅니다. 입력 기록에는 누른 키 · 보는 쪽 · 쏜 순간의 방향만 있어서, 쏘지 않는 동안 총을 얼마나 들고 있는지는 지어 그린 것입니다. 정한 까닭은 `docs/design/replay-0.8.md` 에 있습니다.
- 0.6.0 의 완주는 누구 것인지 몰라 순위에 넣지 않고, 몇 판이 있고 그중 가장 빠른 기록이 얼마인지만 표 아래에 적습니다. 그보다 앞 버전의 완주는 규칙이 달라 세지 않습니다 (기록은 DB 에 그대로 있습니다).
- 판을 시작할 때 서버에 닿았으면, 끝낼 때 닿지 않아도 완주가 브라우저에 셋까지 남아 있다가 다시 올라갑니다 (판을 시작한 지 하루 안. 넘치면 가장 느린 것부터 버립니다). 서버 없이 시작한 판은 기록이 남지 않습니다.

## 이름 없이 세기

어느 방이 너무 어려운지 알려고, 판마다 어디까지 갔는지 셉니다. 순위 · 기록과 섞지 않고, 게임 화면에 숫자를 내지 않습니다.

- 보내는 것: 어디까지 갔는지(시작 · 연습 · 첫 장면 · 방 · 끝), 방마다 걸린 시간 · 쓰러진 횟수 · 주운 탄창 수, 모두 걸린 시간, 처음 하는 판인지, 기록이 남는 판인지(판 토큰이 있는지), 게임 버전과 규칙 번호. 판마다 새로 뽑은 번호를 붙입니다. 게임을 연 횟수는 하루에 숫자 하나로 더하고, 창이 좁거나 3D 를 못 켜서 할 수 없던 것은 따로 더합니다.
- 담지 않는 것: 이름, 열쇠, 판 토큰, 시드, 입력 기록, 남은 탄과 쏜 수, 무엇에 쓰러졌는지. 요청에 실려 오는 주소와 브라우저의 종류도 적지 않습니다 (주소는 너무 잦은 요청을 막는 데만 봅니다).
- 서버에는 날짜만 남고 몇 시였는지는 적지 않습니다. 판 기록 · 순위와 잇지 않습니다 (끝까지 깬 판은 방마다 걸린 시간이 완주 기록과 같고, 사람이 적으면 날짜로도 짐작할 수 있습니다. 하지 않습니다). 열두 달이 지나면 지웁니다.
- 끄기: 타이틀 오른쪽 아래의 `무엇을 세나요?` 나 설정의 `이름 없이 세기`. 브라우저가 추적 거부(Global Privacy Control · Do Not Track)를 보내면 세지 않습니다. 메뉴에서 장전 연습만 따로 한 것과 다시 보기도 세지 않습니다.
- 정한 까닭은 `docs/design/trail-0.9.md` 에 있습니다.

## 구조와 보안

혼자 하는 게임이라, 게임은 브라우저에서 돕니다 (쏘기 · 장전 · 적 반응에 지연이 없습니다).
점수는 서버가 검증합니다: 판을 시작할 때 서버가 시드에 서명한 판 토큰을 주고, 판이 끝나면 화면이 틱마다의 입력 기록을 보냅니다.
서버는 같은 시드로 처음부터 다시 돌려 점수를 직접 계산합니다. 화면에서 상태를 조작해도 기록으로 다시 돌린 결과는 달라지지 않습니다.
서버가 확인하는 것은 "이 입력으로 정말 이 시간에 끝난다"까지입니다. 일어나지 않은 판의 점수는 막지만, 프로그램으로 만든 입력으로 실제로 끝낸 판은 가려내지 못합니다.

```
src/shared   총 · 방 지도 · 시뮬레이션 · 결정적 수학 · 판 진행기 · 입력 기록 (서버/화면 공용)
server       Node. 정적 파일, API (판 시작 · 완주 확인 · 복구 순위 · 이름 · 다시 보기 · 이름 없이 세기)
src/client   Vite + three.js. 판을 돌리고 그리기, 입력 기록 (gfx 그림 · story 이야기 · audio 소리 · ui 메뉴와 HUD)
```

### API

| 요청 | 하는 일 |
| --- | --- |
| `POST /api/run/start` | 시드와 서명한 판 토큰을 줍니다 |
| `POST /api/run/finish` | 입력 기록을 다시 돌려 확인하고 저장합니다. 이미 저장된 판이면 저장된 결과를 그대로 돌려줍니다. 답의 `saved: false` 는 확인은 했지만 DB 에 남기지 못했다는 뜻이라, 화면이 들고 있다가 다시 올립니다 |
| `GET /api/board` | 복구 순위: 위 100줄, 내 줄과 그 둘레 |
| `GET /api/board/film?id=…` | 다시 보기: 순위에 오른 판의 시드 · 기록 시간 · 입력 기록을 줍니다. `id` 는 순위의 줄에 붙는 `film` 입니다. 지금 순위에 있는 판만 주고, 0.7.0 까지 시작한 판은 본인에게만 줍니다 (남이 볼 수 있다고 알리기 전의 판입니다). 줄 수 없는 판은 404 입니다 |
| `POST /api/board/name` | 내 줄의 이름을 적거나(`{ "name": "푸딩" }`) 뺍니다(`{ "name": null }`). 저장된 완주가 있어야 적을 수 있습니다 |
| `POST /api/run/trail` | 이름 없이 세기: 한 판이 어느 방까지 갔는지 받습니다 (2KB 까지). 모양이 맞으면 204 이고, 본문은 없습니다. 추적 거부(`Sec-GPC` · `DNT`)가 붙은 것은 버리고 같은 답을 줍니다 |
| `GET /api/trails` | 세기의 표. 만드는 사람이 읽는 것이고 게임 화면은 쓰지 않습니다. 한 시간에 한 번만 DB 에서 세고, 적은 수는 감춥니다 ([읽는 법](#이름-없이-세기-읽기)) |
| `GET /healthz` | 살아 있는지, 버전, 저장소의 종류. `?on=play` · `small` · `nogl` 을 붙이면 게임을 연 횟수(보통 · 작은 화면 · 3D 를 못 켬)를 하나 더합니다. 답은 같습니다 |

로그인이 없어서, 브라우저에 남겨 둔 열쇠(헤더 `X-Player`)로 내 줄을 알아봅니다. 서버에는 열쇠의 해시만 남고, 순위 · 이름 · 완주 확인 · 다시 보기의 답에 열쇠 · 해시 · 판 번호를 넣지 않습니다. 줄에 붙는 `film` 은 판 번호를 해시한 값이라 판 번호로 되돌릴 수 없고, 시드는 판 시작과 다시 보기의 답에만 담습니다. 판 시작의 토큰에는 판 번호와 시드가 들어 있고 첫 열쇠를 그 서명에서 뽑으므로, 토큰을 로그에 남기지 않습니다.
세기는 판마다 화면이 새로 뽑은 번호로만 알아봅니다. 열쇠와 판 토큰은 보내지 않고, 붙어 와도 서버가 보지 않습니다. 받은 글은 로그에 남기지 않습니다.
주고받는 모양은 `src/shared/board.ts` 와 `src/shared/trail.ts`, 정한 까닭은 `docs/design/leaderboard-0.7.md` · `docs/design/replay-0.8.md` · `docs/design/trail-0.9.md` 에 있습니다.

## 개발

```bash
npm install
npm run dev        # API 서버(8787) + 화면(vite). 화면 주소로 접속
npm test           # 단위 테스트
npm run build && npm start   # 운영과 같은 방식 (http://localhost:8787)
```

## 배포

### 판 기록 DB (Neon)

검증한 판의 결과와 완주한 판의 입력 기록(압축)은 PostgreSQL 에 저장합니다. 판 번호를 DB 에 남겨 서버가 재시작돼도 같은 판이 두 번 저장되지 않습니다.
Render 대시보드 → 서비스 → **Environment** 에 `DATABASE_URL`(Neon 의 연결 주소, `sslmode=require` 그대로)을 넣으면 됩니다. 비밀번호가 들어 있으니 저장소에 커밋하지 마세요.
표는 서버가 처음 쓸 때 만들고, 새 버전에서 더한 열도 그때 더합니다 (예전 행은 고치지 않습니다). DB 가 잠들어 있거나 잠깐 닿지 않아도 게임과 검증은 계속되고, 그동안의 완주는 브라우저에 남아 있다가 다시 올라갑니다.
`DATABASE_URL` 이 없으면 메모리에만 둡니다 (서버가 재시작되면 사라짐). `/healthz` 의 `store` 가 `postgres` 면 DB 를 쓰는 중입니다.

- `runs`: 판마다 한 행. `record_ms` 가 순위의 기준, `player` 가 임자(열쇠의 해시. 0.6.0 까지의 판은 다시 올린 것이 아니면 비어 있음), `splits` 가 방마다의 기록 시간, `version` 이 판을 시작한 게임 버전, `log_gz` 가 완주한 판의 입력 기록(다시 보기가 읽는 것. 끝까지 깨지 못한 판은 비어 있음)
- `players`: 완주한 브라우저마다 한 행. 순위에 적은 이름(`name`)과 가림(`hidden`)
- `trails`: 이름 없이 세기. 판마다 한 행. `id` 는 화면이 새로 뽑은 번호라 `runs` · `players` 의 것과 이어지지 않고, `day` 는 처음 받은 한국 날짜, `at` 은 닿은 자리(-3 시작을 누름 · -2 연습 · -1 첫 장면 · 0 ~ 14 방 · 15 끝까지 깸), `first` 는 그 브라우저에서 처음 하는 판인가, `rec` 는 기록이 남는 판인가(판 토큰이 있고 시작한 지 하루가 지나지 않음), `secs` · `falls` · `picks` 는 방마다 걸린 초 · 쓰러진 횟수 · 주운 탄창 수
- `opens`: 게임을 연 횟수. 날과 화면(`play` · `small` · `nogl`)마다 숫자 하나

`trails` 와 `opens` 는 화면이 보낸 값이고 판 기록이 아닙니다: 열두 달이 지난 행은 서버가 지웁니다. 올 때마다 적으면 DB 가 잠들지 못해 무료 한도를 넘으므로, 메모리에 모았다가 10분 조용하거나 한 시간이 지나거나 서버가 꺼질 때 한꺼번에 적습니다. 그래서 방금 한 판은 바로 보이지 않습니다.

```bash
TEST_DATABASE_URL=postgres://user@127.0.0.1:5432/testdb npm test   # PostgreSQL 저장소 테스트까지
```

### 순위에서 가리기

나쁜 이름이나 이상한 기록은 Neon 의 SQL 편집기에서 가립니다. 행은 지우지 않습니다. 5분이 지난 뒤 순위를 한 번 열면 그다음에 열 때부터 바뀌어 보입니다 (바로 반영하려면 Render 에서 서버를 다시 켭니다).

```sql
-- 지금 순위의 위 100명
SELECT p.id, p.name, p.hidden, round(min(r.record_ms) / 1000.0, 2) AS best_s, count(*) AS runs FROM players p JOIN runs r ON r.player = p.id
WHERE r.won AND r.replay_version = (SELECT max(replay_version) FROM runs) GROUP BY p.id ORDER BY best_s LIMIT 100;

UPDATE players SET hidden = 'name' WHERE id = '위에서 찾은 id'; -- 이름만 '이름 없는 온콜' 로. 본인이 다른 이름을 적으면 풀립니다
UPDATE players SET hidden = 'all'  WHERE id = '위에서 찾은 id'; -- 순위에서 뺍니다. 저절로 풀리지 않고, 본인에게는 뺐다고 알립니다
UPDATE players SET hidden = NULL   WHERE id = '위에서 찾은 id'; -- 되돌리기
```

순위에서 뺀 사람의 판은 다시 보기로도 볼 수 없습니다 (이것은 5분을 기다리지 않고 바로 듣고, 누가 보려고 하면 순위에서도 그때 사라집니다). 이름만 가린 사람의 판은 그대로 볼 수 있습니다.
가려진 이름은 본인이 빼 달라고 해도 `name` 에 남겨 둡니다 (남에게는 보이지 않습니다).
가린 이름을 그대로 다시 보내는 것만 막습니다. 다른 이름을 한 번 적으면 가림이 풀리고, 그 뒤에는 원래 이름도 다시 적을 수 있습니다. 되풀이하는 사람은 `hidden = 'all'` 로 순위에서 뺍니다.

### 이름 없이 세기 읽기

사람들이 어느 방에서 멈추는지 봅니다. 무엇을 세는지, 숫자마다 무엇을 하기로 했는지는 `docs/design/trail-0.9.md` 의 '읽는 법'에 있습니다. **내보낸 지 2주와 4주에 읽고**, 자주 열어 보다가 튀는 날에 정하지 않습니다. 화면이 보낸 값이라 어림입니다.

`GET /api/trails` 를 브라우저에서 열면 표가 나옵니다.

- `rows`: 처음 온 사람의 첫 판 가운데 시작한 지 사흘이 지난 것. '읽는 법'의 1 ~ 6번 줄입니다. `of` 가 바탕, `n` 이 그런 판, `over` 가 `true` 면 그 줄의 문턱을 넘은 것입니다. 4번 줄이 함께 넘었으면 3번이 아니라 4번을 따릅니다.
- `start`: 0번 줄. 4주 동안 시작을 누른 새 사람(`pressed`)과 게임을 연 횟수(`opens`). 4주는 세기 시작한 뒤 누가 게임을 처음 연 날부터 셉니다. `weeks4` 가 `false` 면 아직 4주가 차지 않아 `over` 를 말하지 않습니다.
- `wins`: 7번 줄. 끝까지 깼고 판 토큰이 있던 판(`sent`)과, 세기 시작한 날부터 시작해 서버에 저장된 완주(`saved`). `lost` 가 `true` 면 올리기를 먼저 살펴봅니다. 저장된 쪽이 많은 것은 정상입니다 (세지 않는 사람이 있습니다). 시작한 지 하루를 넘겨 깬 판은 기록이 남지 않으므로 세지 않습니다. 저장된 쪽은 최근 이틀의 것까지 세므로, 사라진 완주가 며칠 가려질 수 있습니다.
- 수가 `null` 이면 감춘 것이고, 같은 자리의 `hidden` 에 까닭이 있습니다: 바탕이 10 아래 · 5 아래 · 다른 수에서 빼면 감춘 수가 나오는 것. `over` 가 `null` 이면 아직 말할 수 없는 것입니다.

감추지 않은 수와 날마다의 숫자는 Neon 의 SQL 편집기에서 봅니다. 숫자를 다른 곳에 옮길 때 5 아래는 '5 미만'으로 적습니다.

```sql
-- 읽는 표. '말할 수 있나'가 '예'인 줄만 믿습니다. 이상한 날은 첫 줄에 적어 빼고 읽습니다: VALUES (DATE '2026-12-25'), (DATE '2026-12-31')
WITH skip(day) AS (VALUES (DATE '2000-01-01')),
all_t AS (SELECT * FROM trails WHERE replay_version = (SELECT max(replay_version) FROM trails) AND day NOT IN (SELECT day FROM skip)),
d AS (SELECT (now() AT TIME ZONE 'Asia/Seoul')::date AS today, min(day) AS since, least(min(day), (SELECT min(day) FROM opens WHERE day NOT IN (SELECT day FROM skip)
  AND day >= coalesce((SELECT max(day) FROM trails WHERE replay_version < (SELECT max(replay_version) FROM trails)), '-infinity'))) AS began FROM all_t),
t AS (SELECT at, coalesce(falls[at + 1], 0) AS here, (SELECT sum(x) FROM unnest(picks) x)::numeric / nullif((SELECT sum(x) FROM unnest(falls) x) + cardinality(falls), 0) AS pick FROM all_t, d WHERE first AND day <= today - 3),
q(no, what, n, k) AS (
  SELECT 0, '4주 동안 시작을 누른 새 사람', NULL, count(*) FILTER (WHERE first AND day > today - 28) FROM all_t, d
  UNION ALL SELECT 1, '시작을 눌렀지만 첫 방에 못 들어옴', count(*), count(*) FILTER (WHERE at < 0) FROM t
  UNION ALL SELECT 2, '1 · 2번 방에서 세 번 미만 쓰러지고 멈춤', count(*) FILTER (WHERE at >= 0), count(*) FILTER (WHERE at IN (0, 1) AND here < 3) FROM t
  UNION ALL SELECT 3, '3 ~ 5번 방에서 세 번 이상 쓰러지고 멈춤', count(*) FILTER (WHERE at >= 2), count(*) FILTER (WHERE at BETWEEN 2 AND 4 AND here >= 3) FROM t
  UNION ALL SELECT 4, '3 의 사람들이 탄창을 거의 안 주움', count(*) FILTER (WHERE at BETWEEN 2 AND 4 AND here >= 3), count(*) FILTER (WHERE at BETWEEN 2 AND 4 AND here >= 3 AND pick < 0.34) FROM t
  UNION ALL SELECT 5, '3번 방부터 세 번 미만 쓰러지고 멈춤', count(*) FILTER (WHERE at >= 2), count(*) FILTER (WHERE at BETWEEN 2 AND 14 AND here < 3) FROM t
  UNION ALL SELECT 6, '11 ~ 15번 방에서 세 번 이상 쓰러지고 멈춤', count(*) FILTER (WHERE at >= 10), count(*) FILTER (WHERE at BETWEEN 10 AND 14 AND here >= 3) FROM t
  UNION ALL SELECT 7, '끝까지 깼고 판 토큰이 있던 판 (바탕은 저장된 완주)', (SELECT count(*) FROM runs WHERE won AND replay_version = (SELECT max(replay_version) FROM trails)
    AND (started_at AT TIME ZONE 'Asia/Seoul')::date >= since AND (started_at AT TIME ZONE 'Asia/Seoul')::date NOT IN (SELECT day FROM skip)), count(*) FILTER (WHERE at = 15 AND rec AND day <= today - 2) FROM all_t, d GROUP BY since, today
)
SELECT no AS "번호", what AS "물음", k AS "그런 판", n AS "바탕",
  CASE WHEN no = 0 THEN CASE WHEN began <= today - 27 THEN '예' ELSE '4주가 안 참' END WHEN no = 7 OR n >= 10 THEN '예' ELSE '아직' END AS "말할 수 있나",
  CASE WHEN CASE no WHEN 0 THEN k < 10 AND began <= today - 27 WHEN 7 THEN k > n ELSE n >= 10 AND k >= n * CASE WHEN n < 20 THEN 0.6 ELSE 0.4 END END THEN '넘음' ELSE '' END AS "문턱" FROM q, d ORDER BY no;

-- 자리마다: 처음 온 사람이 어디에서 멈췄고, 멈춘 판과 지나간 판이 그 방에서 어떻게 달랐나. 방 하나만 튀는 것은 우연이니 위의 표로 정하고, 여기서는 까닭만 짐작합니다
WITH skip(day) AS (VALUES (DATE '2000-01-01')),
t AS (SELECT * FROM trails WHERE replay_version = (SELECT max(replay_version) FROM trails) AND first AND day <= (now() AT TIME ZONE 'Asia/Seoul')::date - 3 AND day NOT IN (SELECT day FROM skip))
SELECT CASE r WHEN -3 THEN '시작을 누름' WHEN -2 THEN '연습' WHEN -1 THEN '첫 장면' WHEN 15 THEN '끝까지 깸' ELSE r + 1 || '번 방' END AS "자리",
  count(*) FILTER (WHERE at >= r) AS "온 판", count(*) FILTER (WHERE at = r) AS "멈춘 판",
  round(avg(falls[r + 1]) FILTER (WHERE at = r), 1) AS "멈춘 판의 쓰러짐", round(avg(falls[r + 1]) FILTER (WHERE at > r), 1) AS "지나간 판의 쓰러짐",
  percentile_cont(0.5) WITHIN GROUP (ORDER BY secs[r + 1]) FILTER (WHERE at = r) AS "멈춘 판의 초", percentile_cont(0.5) WITHIN GROUP (ORDER BY secs[r + 1]) FILTER (WHERE at > r) AS "지나간 판의 초",
  round(avg(picks[r + 1]) FILTER (WHERE at = r), 1) AS "멈춘 판이 주운 탄창", round(avg(picks[r + 1]) FILTER (WHERE at > r), 1) AS "지나간 판이 주운 탄창"
FROM t, generate_series(-3, 15) r GROUP BY r ORDER BY r;

-- 날마다: 튀는 날(장난 · 시험 삼아 한 날)을 찾아 위의 skip 에 적습니다
SELECT day AS "날", (SELECT string_agg(DISTINCT version, ' · ') FROM trails t WHERE t.day = d.day) AS "버전",
  (SELECT count(*) FROM trails t WHERE t.day = d.day) AS "시작", (SELECT count(*) FROM trails t WHERE t.day = d.day AND first) AS "처음 온 사람", (SELECT count(*) FROM trails t WHERE t.day = d.day AND at >= 0) AS "첫 방",
  (SELECT count(*) FROM trails t WHERE t.day = d.day AND at >= 5) AS "2막", (SELECT count(*) FROM trails t WHERE t.day = d.day AND at >= 10) AS "3막", (SELECT count(*) FROM trails t WHERE t.day = d.day AND at = 15) AS "끝까지",
  coalesce(sum(n) FILTER (WHERE kind = 'play'), 0) AS "연 횟수", coalesce(sum(n) FILTER (WHERE kind = 'small'), 0) AS "작은 화면", coalesce(sum(n) FILTER (WHERE kind = 'nogl'), 0) AS "3D 못 켬"
FROM (SELECT day FROM trails UNION SELECT day FROM opens) d LEFT JOIN opens o USING (day) GROUP BY day ORDER BY day DESC LIMIT 60;
```

- 장난이나 시험 삼아 한 판은 행을 지우지 않고 그날을 빼고 읽습니다. `/api/trails` 는 날을 빼지 못하므로, 튀는 날이 있으면 SQL 로 읽습니다.
- 0.8.0 으로 되돌리면 표는 남고 세기만 멈춥니다. 되돌린 날도 빼고 읽습니다.

### Render

Render Blueprint(`render.yaml`)로 웹 서비스 하나에 배포합니다. `main` 에 푸시하면 자동 배포되고,
새 버전이면 GitHub 릴리즈가 만들어집니다 (`.github/workflows/release.yml`). 릴리즈 절차는 `.claude/skills/release/SKILL.md`.

## 글꼴

화면 글꼴과 방 안의 글자 그림은 [갈무리(Galmuri)](https://github.com/quiple/galmuri)를 씁니다 (SIL Open Font License 1.1, `public/fonts/OFL.md`).
