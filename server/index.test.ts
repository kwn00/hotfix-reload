// 진짜 서버를 띄워서 본다: 이상한 요청 하나로 프로세스가 죽지 않는가.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** 주소를 고치지 않고 그대로 보낸다 (fetch 는 '//' · '/%' 를 다듬거나 거절한다) */
const raw = (port: number, line: string, more = '') => new Promise<number>((ok, no) => {
  let t = ''; const c = net.connect(port, '127.0.0.1', () => c.write(`${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n${more}\r\n`));
  c.setTimeout(5000, () => c.destroy(new Error('답이 없다'))); c.on('data', d => { t += d; }); c.on('error', no); c.on('close', () => ok(Number(/^HTTP\/1\.1 (\d+)/.exec(t)?.[1] ?? 0)));
});

test('읽을 수 없는 주소에는 400 을 주고, 서버는 계속 떠 있다', { timeout: 30_000 }, async () => {
  const p = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PORT: '0', DATABASE_URL: '', NODE_ENV: 'test' }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const port = await new Promise<number>((ok, no) => {
      let t = ''; p.stdout.on('data', d => { t += d; const m = /localhost:(\d+)/.exec(t); if (m) ok(Number(m[1])); }); p.on('exit', c => no(new Error(`서버가 뜨지 않았다 (${c})`)));
    });
    for (const u of ['/%', '//', '/%c0%ae%c0%ae/etc/passwd', '/api/%', '/assets/%E0%A4%A']) assert.equal(await raw(port, `GET ${u}`), 400, u);
    for (const u of ['/%00', '/..%2f..%2fetc%2fpasswd', '/../../etc/passwd', '/nope.js']) assert.equal(await raw(port, `GET ${u}`), 404, u);
    assert.equal(await raw(port, 'OPTIONS *'), 405); assert.equal(await raw(port, 'GET /api/run/start'), 405);
    assert.equal(await raw(port, 'POST /api/run/finish', 'Content-Length: 0\r\n'), 400); // 토큰이 없다
    assert.equal(await raw(port, 'GET /healthz'), 200); assert.equal(p.exitCode, null);
  } finally { p.kill(); }
});
