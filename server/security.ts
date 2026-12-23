import type { IncomingMessage } from 'node:http';
import { isIPv6 } from 'node:net';

export class TokenBucket {
  private tokens: number; private last = Date.now();
  constructor(private cap: number, private perSec: number, private now = () => Date.now()) { this.tokens = cap; this.last = now(); }
  take(): boolean {
    const t = this.now();
    this.tokens = Math.min(this.cap, this.tokens + (t - this.last) / 1000 * this.perSec); this.last = t;
    if (this.tokens < 1) return false;
    this.tokens--; return true;
  }
}

/**
 * 클라이언트 주소. Render 는 X-Forwarded-For 앞에 위조된 값이 올 수 있어서,
 * 앞단(Cloudflare)이 덮어쓰는 단일 값 헤더(CLIENT_IP_HEADER, 예: cf-connecting-ip)를 쓴다.
 */
export function clientIp(req: IncomingMessage): string {
  const h = process.env.CLIENT_IP_HEADER?.toLowerCase();
  const v = h ? req.headers[h] : undefined;
  if (typeof v === 'string' && v.length < 64) return v.trim();
  return req.socket.remoteAddress ?? '?';
}

/** 요청 수를 세는 단위. IPv6 는 한 집이 앞 64비트를 통째로 받아 주소를 바꿔 가며 제한을 피할 수 있으므로 앞 네 덩이로 묶는다 */
export function addressGroup(ip: string): string {
  if (!isIPv6(ip)) return ip;
  const v4 = /:(\d+\.\d+\.\d+\.\d+)$/.exec(ip)?.[1]; if (v4) return v4; // ::ffff:1.2.3.4
  const [head, tail] = ip.replace(/%.*$/, '').split('::').map(s => s.split(':').filter(Boolean)), all = tail ? [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail] : head;
  return all.slice(0, 4).map(x => parseInt(x, 16).toString(16)).join(':');
}

/**
 * 다른 사이트의 페이지가 판을 올리거나 이름을 바꾸는 것을 막는다 (ALLOWED_ORIGINS 가 없으면 같은 호스트만).
 * 바꾸는 요청(POST)에만 쓴다: 브라우저는 같은 사이트의 GET 에 Origin 을 붙이지 않아 운영에서 모두 거절된다
 */
export function originAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return process.env.NODE_ENV !== 'production';
  const allowed = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (allowed.includes(origin)) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

/** 추적 거부 신호 (Global Privacy Control · Do Not Track). 화면도 보고 보내지 않지만, 붙어 온 것은 서버도 세지 않는다 */
export const uncounted = (req: IncomingMessage): boolean => req.headers['sec-gpc'] === '1' || req.headers.dnt === '1';
