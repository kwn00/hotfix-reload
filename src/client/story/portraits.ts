// 말하는 사람의 초상화: 16 × 16 점. 글자 하나 = 점 하나. 늘리기는 화면(CSS image-rendering: pixelated)이 맡는다.
const PAL: Record<string, string> = {
  // 살 · 머리 · 눈
  s: '#f7c8a4', S: '#dd9c7c', u: '#ad6c60', a: '#ffe3c6', h: '#83603f', H: '#5e4334', j: '#43302f', k: '#2b2945', K: '#1a1830', e: '#fdf6f0', x: '#22182b', r: '#c9606a',
  // 옷 · 물건
  b: '#82aef8', B: '#4366bf', v: '#b8d6ff', w: '#eff1f5', g: '#a6e3a1', G: '#529868', f: '#356f55', p: '#c9a2c4', P: '#94719c', Q: '#6c5079', W: '#eef0f8', V: '#a3a9c0',
    c: '#ad7d50', C: '#7b5438', l: '#e6d8bc',
  m: '#c2c8dc', M: '#7a7f9a', d: '#4a4d66', D: '#30324a', n: '#1f2034', L: '#4fd2f2', o: '#fab387', O: '#d9773f', q: '#9a4a24', y: '#f2d39a', Y: '#c08a48', z: '#7a4e2a',
    R: '#ff5d7d', E: '#d23347', A: '#89dceb', F: '#3f8fb0', t: '#443054', T: '#251a33',
};
const FACE: Record<string, { bg: string; rows: string[] }> = {
  sin: { bg: '#1c2748', rows: [
    '....mMmmmmMm....', '...MhhahhhhhM...', '..MhhhhhhhahhM..', '..mhhhhhhhhhhM..', '.MdhHhhHhhHhhdM.', '.mdHssHssHssHdm.', '.LdssssssssssdL.', '.LdsxxsssxxssdL.',
      '.mdsxesssxessdm.', '.MdssssssssssdM.', '..dSsssuussssd..', '....SsssssSS....', '.....uSssSu.....', '...bbBvuuvBbb...', '..bbbbBwwBbbbB..', '.vbbbbbwwbbbbbB.'] },
  narae: { bg: '#1b3334', rows: [
    '......pppp......', '....pppPpppP....', '...ppPpppPppP...', '..ppppPpppPppP..', '..PpPpPpPpPpPQ..', '..QPQPQPQPQPQQ..', '..kkSssssssSkk..', '.kkssssssssssKk.',
      '.kKkkkssskkkskK.', '.kKsexsssexssKk.', '.kKssssssssssKk.', '..kSssssssssSK..', '..KkSssuusSSk...', '...GgGSSSSGgG...', '..gggGguugGgggG.', '.vgggggwgwggggG.'] },
  han: { bg: '#332a28', rows: [
    '................', '.....aasssS.....', '...aassssssSS...', '..aassssssssSS..', '..sssssssssssS..', '.VssssssssssssV.', 'WVsWWWssssWWWSVW', 'WWdddddssdddddWW',
      'WVdeexdddeexddVW', 'VVdexedssdexedVV', '.VsdddsuusdddSV.', '..SsssSssSsssS..', '..VWssuuuussWV..', '...cVWWSSWWVc...', '..cccClvvlCcccC.', '.ccccCClvlCccccC'] },
  pa: { bg: '#23253a', rows: [
    '................', '.MMMMMMMMMMMMMM.', '.MmmmmmmmmmmmmM.', '.MmnnnnnnnnnnmM.', '.MmnnnnnnnnnnmM.', '.MmnnLnnnnLnnmM.', '.MmnnLnnnnLnnmM.', '.MmnnnnnnnnnnmM.',
      '.MmnLnnnnnnLnmM.', '.MmnnLLLLLLnnmM.', '.MmnnnnnnnnnnmM.', '.MmmmmmmmmmmmmM.', '.MmdmdmdmdmmLmM.', '.MmmdmdmdmdmmmM.', '.MMMMMMMMMMMMMM.', '................'] },
  sys: { bg: '#20223a', rows: [
    '................', '..MMMMMMMMMMMM..', '.MmmmmmmmmmmmmM.', '.MmmmDmmmDmmmmM.', '.MmmmDmmmDmmmmM.', '.MmDDDDDDDDDmmM.', '.MmmDmmmDmmmmmM.', '.MmmDmmmDmmmmmM.',
      '.MmDDDDDDDDDmmM.', '.MmmDmmmDmmmmmM.', '.MmmDmmmDmmmmmM.', '.MmmmmmmmmmmmmM.', '..MMMMmMMMMMMM..', '....MmM.........', '....MM..........', '....M...........'] },
  merge: { bg: '#2e1c2c', rows: [
    '..OOOO....ffff..', '.OooooO..fGgggf.', '.OoeeooOOfgeegf.', '.OoexooAAfgexgf.', '.OoooooAAAggggf.', '..OoEEoAAAgEEf..', '.OOooooAAAAggGG.', '.OooOAAAAAAAGggG',
      'OooOAAeeAeeAAGgG', 'OoOFAAexAexAAFGG', 'OoOFAAAAAAAAAFGG', '.OOFAEEEEEEEAFf.', '.OoFAeEeEeEeAFg.', '.OooFAEEEEEAFgg.', '..OooFFFFFFFggf.', 'OooOOoFAAFgGGggf'] },
  monolith: { bg: '#170f1c', rows: [
    '...dddddddddd...', '...dDDDDDDDDn...', '...dDnnnnnnDn...', '...dDLnnnnRDn...', '...dDDDDDDDDn...', '...dDnnnnnnDn...', '...dnEEEEEEnn...', '...dnERRRRREn...',
      '...dnEReeRREn...', '...dnEEEEEEnn...', '...dDDDDDDDDn...', '...dDnnnnnnDn...', '...dDLLnnLnDn...', '...dDnnnnnnDn...', '...dDDDDDDDDn...', '..nnnnnnnnnnnn..'] },
  monday: { bg: '#2c1626', rows: [
    '..yyY......yyY..', '.yYYYz.YY.yYYYz.', '.YYz.mmmmmm.zYY.', '...mWWWWWWWWM...', '..mWWWWxWWWWWM..', '.mWEEWWxWWEEWWM.', '.mWREEWxWEERWWM.', '.mWWRRWxxxRWWWM.',
      '.mWWWWWWWWWWWWM.', '.mWxxxxxxxxxxWM.', '.MWxWxWxWxWxxWM.', '..MWxWxWxWxxWM..', '...MMxxxxxxMM...', '..tt.WWEEWW.tt..', '.ttttTWEEWTtttT.', 'tttttTTEETTttttT'] },
  maru: { bg: '#3a2620', rows: [
    '................', '....oooooooo....', '...ooooooooooO..', '..oooooOooooooO.', '..oooooOooooooO.', '.OOOOOOOOOOOOOO.', '.qHHssHssHssHqq.', '..HsssssssssssH.',
      '..HsxxsssxxsssH.', '..HsxesssxesssH.', '..SssssssssssS..', '..SssSrrrrSssS..', '...SsswwwwssS...', '....SSsrrsSS....', '...wwOSssSOww...', '..wwwwOooOwwwwV.'] },
};
/** 16 × 16 캔버스. 모르는 이름이면 채널(#) 그림, 자막('cap')이면 빈 그림 */
export function portrait(id: string): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = cv.height = 16; cv.className = 'portrait'; const c = cv.getContext('2d')!; if (id === 'cap') return cv;
  const auto = id === 'narae.auto', f = FACE[auto ? 'narae' : id] ?? FACE.sys, dot = (x: number, y: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  c.fillStyle = f.bg; c.fillRect(0, 0, 16, 16);
  f.rows.forEach((r, y) => { for (let x = 0; x < 16; x++) if (r[x] !== '.') dot(x, y, PAL[r[x]]); });
  if (auto) { // 미리 써 둔 답장: 꺼진 화면처럼 식은 색 + 빈 배터리
    c.globalCompositeOperation = 'color'; c.fillStyle = '#5a7fd6'; c.globalAlpha = 0.7; c.fillRect(0, 0, 16, 16); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(8, 10, 24, 0.34)'; for (let y = 1; y < 16; y += 2) c.fillRect(0, y, 16, 1);
    ['WWWWWW.', 'WnnnnWW', 'WEnnnWW', 'WWWWWW.'].forEach((r, y) => { for (let x = 0; x < 7; x++) if (r[x] !== '.') dot(x + 8, y + 1, PAL[r[x]]); });
  }
  return cv;
}
