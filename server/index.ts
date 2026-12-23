// 서버: 화면 파일(dist) + /healthz + API(api.ts).
// 게임은 브라우저에서 돈다. 서버는 판이 끝날 때 입력 기록을 처음부터 다시 돌려 점수를 직접 계산한다 (runs.ts).
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../src/shared/releases.ts';
import { json, makeApi, SECURITY_HEADERS } from './api.ts';
import { openStore } from './store.ts';
import { TrailBox } from './trail.ts';

const store = openStore(), trails = new TrailBox(store), api = makeApi(store, { trails });

const PORT = Number(process.env.PORT ?? 8787);
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

const server = http.createServer((req, res) => {
  // 읽을 수 없는 주소('//' · '/%' …)에서 던지는 오류를 여기서 모두 잡는다: 잡지 않으면 요청 하나로 서버가 죽는다
  let url: URL, pathname: string;
  try { url = new URL(req.url ?? '/', 'http://x'); pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
  // ?on=… 은 게임을 연 횟수를 센다. 답은 언제나 같다 (Render 의 점검에는 on 이 없다)
  if (url.pathname === '/healthz') { api.opened(req, url.searchParams.get('on')); res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: true, version: APP_VERSION, store: store.kind })); return; }
  if (url.pathname.startsWith('/api/')) {
    api(req, res, url.pathname).catch(e => {
      console.error('[api]', (e as Error).message); if (res.headersSent) res.destroy(); else json(res, 500, { error: '문제가 생겼어요' });
    }); return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  // dist 밖으로 나가는 경로는 막는다
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(DIST, rel);
  if (!file.startsWith(DIST + path.sep)) { res.writeHead(404); res.end(); return; }
  let ok = false;
  try { ok = statSync(file).isFile(); } catch { /* 없음 */ }
  if (!ok) { res.writeHead(404); res.end('not found'); return; }
  const cache = rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': cache });
  if (req.method === 'HEAD') { res.end(); return; }
  const src = createReadStream(file);
  src.on('error', () => res.destroy());
  res.on('close', () => src.destroy());
  src.pipe(res);
});

server.requestTimeout = 60_000; // 천천히 흘려보내는 요청이 연결을 오래 붙들지 못하게 (기본은 5분. 완주 기록의 본문은 api.ts 가 더 짧게 끊는다)
server.listen(PORT, () => console.log(`[server] http://localhost:${(server.address() as AddressInfo).port}`)); // PORT=0 이면 빈 포트를 고른다 (시험용)
/**
 * 끌 때: 모은 세기를 곧바로 적고(잠든 DB 가 깨는 데 몇 초가 걸린다), 하던 답(완주 확인)을 마저 준 뒤 그사이에 온 것까지 적는다.
 * Render 는 30초를 준다. 답을 붙드는 요청이 있어도 20초에는 마지막으로 적고, 28초에는 무엇이 남았든 끝낸다
 */
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => {
  const done = Promise.race([new Promise<void>(ok => server.close(() => ok())), new Promise<void>(ok => setTimeout(ok, 20_000).unref())]); setTimeout(() => process.exit(0), 28_000).unref();
  void trails.flush().then(() => done).then(() => trails.flush()).then(() => store.close()).finally(() => process.exit(0));
});
