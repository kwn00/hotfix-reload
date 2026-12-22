// 타이틀 · 보고서 뒤의 살아 있는 배경: 옥상 방을 하나 세워 두고(틱은 돌리지 않는다) 카메라만 천천히 움직인다.
import { enterRoom, newGame, TILE } from '../../shared/game.ts';
import { roomMsg, snapshot, type RoomMsg, type SnapMsg } from '../../shared/protocol.ts';
import type { Scene3D } from '../scene.ts';

const ROOF = 14;
export class Backdrop {
  private room: RoomMsg; private snap: SnapMsg; private t = 0; private set = false;
  constructor(private scene: Scene3D) {
    const s = newGame(1); enterRoom(s, ROOF); s.enemies = []; s.mags = []; s.log = []; s.p.x = 30.5 * TILE; s.p.y = 7 * TILE; s.p.onGround = true; s.p.face = 1;
    this.room = roomMsg(s); this.snap = snapshot(s);
  }
  /** clock: 전광판에 띄울 진짜 시각 */
  open(clock: string) { this.scene.setRoom(this.room); this.scene.cityClock(clock); this.set = false; }
  frame(dt: number, now: number, still: boolean) {
    this.t += still ? 0 : dt; const w = this.scene.engine.viewW / 1.25;
    // 주인공을 화면 오른쪽 3분의 1 에 두고, 24초에 한 번 좌우로 천천히
    this.scene.shot = { x: 30.5 * TILE - w * 0.2 + Math.sin(this.t * Math.PI / 12) * 22, y: 5.9 * TILE, zoom: 1.25, cut: !this.set }; this.set = true;
    this.scene.draw(null, this.snap, 1, -0.12 + Math.sin(this.t * 0.4) * 0.05, dt, now);
  }
}
