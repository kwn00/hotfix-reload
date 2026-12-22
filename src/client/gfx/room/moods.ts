// 막마다의 기본 분위기. 방은 이것을 펼쳐 조금씩 바꿔 쓴다.
import type { Mood } from './types.ts';

export const MOODS: Record<'office' | 'server' | 'roof', Mood> = {
  office: { fog: '#0a0c18', ambient: [0.05, 0.055, 0.09], key: '#dfe6ff', keyPower: 1.5, rim: '#8fb0ff', rimPower: 0.55, exposure: 1.15, lift: [0.008, 0.008, 0.02], gain: [1.02, 1, 0.98], sat: 1.1, reflect: 0.35, dust: '#c9d4ff' },
  server: { fog: '#050a12', ambient: [0.02, 0.035, 0.055], key: '#bfe3ff', keyPower: 1.2, rim: '#5fd8d0', rimPower: 0.7, exposure: 1.15, lift: [0, 0.01, 0.02], gain: [0.94, 1.02, 1.06], sat: 1.08, reflect: 0.7, dust: '#9fe8ff' },
  roof: { fog: '#33284e', ambient: [0.10, 0.075, 0.13], key: '#ffc59a', keyPower: 1.7, rim: '#ff9e64', rimPower: 1.1, exposure: 1.1, lift: [0.02, 0.006, 0.02], gain: [1.06, 0.99, 0.96], sat: 1.12, reflect: 0.6, dust: '#ffd9b0' },
};
