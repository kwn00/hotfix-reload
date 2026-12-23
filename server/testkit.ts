// 서버 시험의 도구: 완주 입력 · API 만 띄우기 · 진짜 서버 띄우기 · 시험마다 따로 쓰는 DB 스키마 · 끊을 수 있는 전선.
import { spawn } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { replay, type ReplayLog, type RunResult } from '../src/shared/replay.ts';
import { makeApi } from './api.ts';
import { issueRun } from './runs.ts';
import type { RunStore } from './store.ts';

export const TEST_DB = process.env.TEST_DATABASE_URL, noDb = !TEST_DB && 'TEST_DATABASE_URL 없음';

/** 규칙 3 으로 끝까지 깬 입력 (12 · 101 · 202 · 303) */
export function win(n: number): { seed: number; log: ReplayLog; result: RunResult } {
  const w = JSON.parse(readFileSync(new URL(`../src/shared/testdata/win-${n}.json`, import.meta.url), 'utf8')) as { seed: number; log: ReplayLog };
  return { ...w, result: replay(w.seed, w.log) };
}
/** 10분 전에 시작한 판의 토큰 */
export const tokenFor = (seed: number, ver?: string) => issueRun(Date.now() - 600_000, ver, seed).token;
/** 다른 프로세스의 서버가 준 것과 같은 토큰 */
export function signedToken(secret: string, seed: number, ver: string) {
  const rid = randomBytes(9).toString('base64url'), data = Buffer.from(JSON.stringify({ rid, seed, iat: Date.now() - 600_000, ver })).toString('base64url');
  return { rid, token: `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}` };
}
export const newKey = () => randomBytes(16).toString('base64url');
export const result = (o: Partial<RunResult>): RunResult => ({ won: true, room: 14, kills: 70, deaths: 0, time: 200, score: 9000, ticks: 6000, record: 200_000, splits: [], ...o });

export interface Reply { status: number; text: string; body: Record<string, any>; type: string | null }
/** 화면처럼 부른다. ip 는 CLIENT_IP_HEADER 로 넘긴다 */
export function caller(port: number, origin?: string) {
  const call = async (method: string, path: string, { key, token, body, ip = '1.1.1.1', head = {} }: { key?: string; token?: string; body?: unknown; ip?: string; head?: Record<string, string> } = {}): Promise<Reply> => {
    const h: Record<string, string> = { ...head, 'x-test-ip': ip, ...(key ? { 'X-Player': key } : {}), ...(token ? { 'X-Run-Token': token } : {}), ...(origin && method !== 'GET' ? { Origin: origin } : {}) };
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), text = await r.text();
    return { status: r.status, text, body: text ? JSON.parse(text) : {}, type: r.headers.get('content-type') };
  };
  return { call, finish: (token: string, log: unknown, o: { key?: string; ip?: string } = {}) => call('POST', '/api/run/finish', { ...o, token, body: { log } }), board: (key?: string) => call('GET', '/api/board', { key }), film: (id: string, o: { key?: string; ip?: string } = {}) => call('GET', `/api/board/film?id=${id}`, o), name: (key: string, name: unknown) => call('POST', '/api/board/name', { key, body: { name } }) };
}
const listen = (s: net.Server) => new Promise<number>(ok => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port)));

/** API 만 이 프로세스에 띄운다 (고장 난 저장소를 끼울 수 있게) */
export async function serveApi(store: RunStore, o: Parameters<typeof makeApi>[1] = {}) {
  process.env.CLIENT_IP_HEADER = 'x-test-ip';
  const api = makeApi(store, o), s = http.createServer((q, r) => { void api(q, r, new URL(q.url!, 'http://x').pathname); }), port = await listen(s);
  return { port, ...caller(port), close: () => { s.closeAllConnections(); s.close(); } };
}
/** 본문의 앞만 보내고 붙들고 있는 연결. size 를 주면 그만큼 보내고 한 글자만 남긴다 */
export function hold(port: number, token: string, ip: string, size = 0) {
  const s = net.connect(port, '127.0.0.1'); let text = '';
  s.on('error', () => { /* 끊김 */ }); s.on('data', d => { text += d; });
  s.write(`POST /api/run/finish HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nX-Run-Token: ${token}\r\nX-Test-Ip: ${ip}\r\nContent-Type: application/json\r\nContent-Length: ${size ? size + 1 : 1000}\r\n\r\n${size ? 'x'.repeat(size) : '{"lo'}`);
  return { text: () => text, drop: () => s.destroy() };
}

/** 진짜 서버를 다른 프로세스로 띄운다. term: 끄는 신호를 보내고, 끝날 때까지 걸린 시간과 끝난 코드 (stop 은 그냥 죽인다) */
export async function spawnServer(env: Record<string, string>) {
  const p = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PORT: '0', DATABASE_URL: '', NODE_ENV: 'test', CLIENT_IP_HEADER: 'x-test-ip', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let err = ''; p.stderr.on('data', d => { err += d; });
  const port = await new Promise<number>((ok, no) => {
    let t = ''; p.stdout.on('data', d => { t += d; const m = /localhost:(\d+)/.exec(t); if (m) ok(Number(m[1])); }); p.on('exit', c => no(new Error(`서버가 뜨지 않았다 (${c}) ${err}`)));
  });
  const term = (sig: 'SIGTERM' | 'SIGINT' = 'SIGTERM') => new Promise<{ code: number | null; ms: number }>(ok => { const at = Date.now(); p.on('exit', code => ok({ code, ms: Date.now() - at })); p.kill(sig); });
  return { port, term, errors: () => err, alive: () => p.exitCode === null && p.signalCode === null, stop: () => new Promise<void>(ok => { if (p.exitCode !== null) return ok(); p.on('exit', () => ok()); p.kill('SIGKILL'); }) };
}

/** 시험 파일들이 한 DB 를 함께 써도 부딪치지 않게, 시험마다 스키마를 따로 만든다 */
export async function schema() {
  const name = `hr_test_${randomBytes(6).toString('hex')}`, u = new URL(TEST_DB!); u.searchParams.set('options', `-c search_path=${name}`);
  const raw = new pg.Client({ connectionString: u.href }); await raw.connect(); await raw.query(`CREATE SCHEMA ${name}`);
  return { url: u.href, raw, drop: async () => { await raw.query(`DROP SCHEMA ${name} CASCADE`); await raw.end(); } };
}
/** DB 앞에 끼우는 전선. 끊었다 이을 수 있다 */
export async function wire(url: string) {
  const to = new URL(url), port = Number(to.port || 5432), host = to.hostname, socks = new Set<net.Socket>(); let on = true;
  const s = net.createServer(a => {
    if (!on) return void a.destroy();
    const b = net.connect(port, host); for (const x of [a, b]) { socks.add(x); x.on('error', () => { /* 끊김 */ }); x.on('close', () => { socks.delete(x); a.destroy(); b.destroy(); }); }
    a.pipe(b); b.pipe(a);
  });
  to.port = String(await listen(s)); to.hostname = '127.0.0.1';
  const cut = () => { on = false; for (const x of socks) x.destroy(); };
  return { url: to.href, cut, join: () => { on = true; }, close: () => { cut(); s.close(); } };
}
