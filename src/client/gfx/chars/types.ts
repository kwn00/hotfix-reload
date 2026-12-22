// 캐릭터 모형의 약속: 화면(scene.ts)은 이것만 알고, 모형(player · foes · bosses)은 저마다의 뼈대와 움직임을 갖는다.
import * as THREE from 'three';
import type { ActorMaterial } from '../materials.ts';

/** 한 프레임에 모형에게 알려 주는 것. 단위는 px, px/s, 라디안 (조준 각도는 시뮬레이션과 같다: 0 = 오른쪽, 아래가 +) */
export interface CharFrame {
  /** 보는 쪽 */
  face: 1 | -1;
  /** 화면에서 잰 가로 속도 (오른쪽 +) · 세로 속도 (위쪽 +) */
  vx: number; vy: number;
  ground: boolean; crouch: boolean;
  /** 조준 각도 (null = 겨누지 않음) */
  aim: number | null;
  /** 이번 프레임에 쐈다 / 맞았다 */
  fired: boolean; hurt: boolean;
  /** 근접 제압: 붙잡는 중(플레이어) · 붙잡힘(적) */
  grab: boolean;
  /** 경계: 0 = 모름, 1 = 알아챔, 2 = 조준 중 */
  alert: 0 | 1 | 2;
  /** 남은 체력 (0~1) */
  hp: number;
  /** 맞힐 수 있는가 (모놀리스 통풍구 · 월요일 아침의 순간이동) · 보스의 행동 단계 */
  vuln: boolean; phase: string;
  /** 플레이어의 총 다루기: 이번 프레임에 한 동작 (없으면 null) */
  act: 'eject' | 'insert' | 'rack' | 'grab' | null;
  /** 탄창이 꽂혔는가 · 손에 탄창을 쥐었는가 (플레이어) */
  magIn: boolean; grip: boolean;
  /** 슬라이드가 뒤로 멈췄는가 · 겨누는 쪽의 막힌 곳까지의 거리 px (플레이어) */
  open: boolean; wall: number;
  /** 이번 프레임에 졸개를 불렀는가 (보스) */
  summon: boolean;
}
export const IDLE_FRAME: CharFrame = { face: 1, vx: 0, vy: 0, ground: true, crouch: false, aim: null, fired: false, hurt: false, grab: false, alert: 0, hp: 1, vuln: true, phase: '', act: null, magIn: true, grip: false, open: false, wall: 999, summon: false };

export interface CharModel {
  /** 발 가운데가 원점인 그룹 (+y 위). 자리는 화면이 정하고, 도는 것(yaw)과 자세는 모형이 정한다 */
  root: THREE.Group;
  mat: ActorMaterial;
  /** dt · t 는 초 (슬로모션이면 dt 가 이미 느리다) */
  update(f: CharFrame, dt: number, t: number): void;
  /** 총구의 세계 좌표 */
  muzzle(out: THREE.Vector3): THREE.Vector3;
  /**
   * 쓰러지는 동안 매 프레임 (k: 0 → 1, dir: 탄이 날아간 쪽). 흩어지는 효과(uDissolve)는 화면이 맡고, 모형은 무너지는 자세만 만든다.
   */
  die(k: number, dir: 1 | -1, dt: number, t: number): void;
  dispose(): void;
}
