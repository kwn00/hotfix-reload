// 사건 기록에 붙는 그림 (16x16). 글자 하나 = 점 하나, 색은 sprites.ts 의 C.
import type { Rows } from './sprites.ts';

export const PICTURE: Record<string, Rows> = {
  // 버그: 더듬이 · 껍데기 · 훔친 총
  bug: [
    '...r........r...', '....r......r....', '.....rrrrrr.....', '....rrrrrrrr....', '...rrwwrrwwrr...', '...rrwkrrkwrr...', '...rrrrrrrrrr...', '....rRRRRRRr....',
    '..r.rrrkkrrr.r..', '.r.rrRrkkrRrr.r.', '...rrRrkkrRrrnnn', '..rrrRrkkrRrrnkk', '.r.rrRrkkrRrr.k.', '...rrRrkkrRrr...', '....rrrrrrrr....', '...r..r..r..r...'
  ],
  // NullPointerException: 가운데가 빈 얼굴, 가리키는 손
  npe: [
    '................', '....pppppppp....', '...pppppppppp...', '..ppPPPPPPPPpp..', '..pPkkkkkkkkPp..', '..pPkkwkkwkkPp..', '..pPkkkkkkkkPp..', '..pPkkkkkkkkPp..',
    '..pPkkkwwkkkPp..', '..ppPPPPPPPPpp..', '...pppppppppp...', '....PppppppP....', '...pppppppppppp.', '..ppPppppppPpppw', '..pp.pppppp.....', '.....PP..PP.....'
  ],
  // Merge Conflict: 두 몸이 붙어 서로 다른 쪽을 본다
  conflict: [
    '..oooo....bbbb..', '.oooooo..bbbbbb.', '.owwooo..bbbwwb.', '.okwooo..bbbwkb.', '.oooooo..bbbbbb.', '..ooooOwwBbbbb..', '...oooOwwBbbb...', '..ooooOwwBbbbb..',
    '.ooooOOwwBBbbbb.', 'ooOoooOwwBbbbBbb', 'oo.oooOwwBbbb.bb', 'n..ooooOBbbbb..n', '...oooo..bbbb...', '...ooo....bbb...', '...OO......BB...', '..OOO......BBB..'
  ],
  // 기술 부채: 쪽지가 겹겹이 쌓인 덩어리
  debt: [
    '.....yyyyy......', '....yykkkyy.....', '...yyyyyyyyyy...', '..WWWWWyyyyyyy..', '..WkkkWWyykkyy..', '..WWWWWWyyyyyyy.', '.yyyykkyyyykkyy.', '.yykkkkkkkkkkyy.',
    '.yykwkkkkkkwkyy.', '.yykkkkkkkkkkyy.', '.yyyyyyyyyyyyWWW', '.oooooyyyyyyyWkW', '.okkkooyyyykyWWW', '.oooooooyyyyyyy.', '..yyyyyyyyyyyy..', '..YYY......YYY..'
  ],
  // 레거시 코드: 두꺼운 방패
  legacy: [
    '................', '..nnnnnnnn......', '.nllllllllnhhh..', '.nlnnnnnnlnhhhh.', '.nlnyyyynlnsshh.', '.nlnynnynlnkssh.', '.nlnyyyynlnssss.', '.nlnynnynlnsss..',
    '.nlnynnynlnOOO..', '.nlnnnnnnlnOOOO.', '.nllllllllnOOOO.', '.nlnnnnnnlnOOOO.', '.nllllllllnOOO..', '..nllllllnndd...', '...nnnnnn.dddd..', '..........dd.dd.'
  ],
  // QA 봇: 돋보기 눈 하나
  qa: [
    '.......gg.......', '.......nn.......', '..nnnnnnnnnnnn..', '..nllllllllllm..', '..nlkkkkkkkklm..', '..nlkkrrrrkklm..', '..nlkrrwwrrklm..', '..nlkrrwwrrklm..',
    '..nlkkrrrrkklm..', '..nlkkkkkkkklm..', '..nllllllllllm..', '..mmmmmmmmmmmm..', '....nl.gg.lm....', '..nnnlllllllmnn.', '..n..mmmmmmm..n.', '.....nn...nn....'
  ],
  // 핫픽스 드론
  drone: [
    'nnnnnn....nnnnnn', '..ww........ww..', '..nn........nn..', '..nn.yyyyyy.nn..', '..nnyyyyyyyynn..', '...yyYYYYYYyy...', '...yykkkkkkyy...', '...yykrrkkkyy...',
    '...yykrrkkkyy...', '...yykkkkkkyy...', '....yyyyyyyy....', '.....YYYYYY.....', '......nkkn......', '.......kk.......', '.......kk.......', '................'
  ],
  box: [
    '.RRRRRRRRRRRRRR.', '.RrrrrrrrrrrrrR.', '.RrwwrwrrrwrwrR.', '.RrwrrwwrrwrwrR.', '.RrwwrwrwrwwwrR.', '.RrrrrrrrrrrrrR.', '.RkkkkkkkkkkkkR.', '.RkknnnnnnnnkkR.',
    '.RkknlllllllkkR.', '.RkkknnnkkkkkkR.', '.RkkknnkkkykykR.', '.RkkknnkkkykykR.', '.RkkkkkkkkkkkkR.', '.RrrrrrrrrrrrrR.', '.RRRRRRRRRRRRRR.', '................'
  ],
  hotfix: [
    '................', '................', '.n...........n..', 'nllllllllllllll.', 'nlnlnlllllkkkll.', 'nlnlnllllllllll.', 'nnnnnnnnnnnnnnn.', '.mddddddddddddm.',
    '..mdddddkkkkmm..', '..mddddk..k.....', '..mdmddk.k......', '..mddmdkk.......', '..mdmddm........', '...mddmdm.......', '...mmmmmm.......', '................'
  ],
  status: [
    'nnnnnnnnnnnnnnnn', 'nkkkkkkkkkkkkkkn', 'nkgkkkkkkkkkkkkn', 'nkkgkggggkggkkkn', 'nkgkkkkkkkkkkkkn', 'nkkkkkkkkkkkkkkn', 'nkykykykykykkkkn', 'nkykykykykykkkkn',
    'nkkkkkkkkkkkkkkn', 'nkykykykkkkkkkkn', 'nkykykykkkkkkkkn', 'nkkkkkkkkkkkkkkn', 'nnnnnnnnnnnnnnnn', '......mmmm......', '....mmmmmmmm....', '................'
  ],
  mag: [
    '................', '...yyyyyyoo.....', '...oooooooO.....', '..nnnnnnnnnn....', '..nlmmlmmlmn....', '..nlmmlmmlmn....', '..nlmmlmmlmmn...', '...nlmmlmmlmn...',
    '...nlmmlmmlmn...', '...nlmmlmmlmmn..', '....nlmmlmmlmn..', '....nlmmlmmlmn..', '....nlmmlmmlmmn.', '...nnnnnnnnnnnn.', '...mmmmmmmmmmmm.', '................'
  ],
  coffee: [
    '.....w...w......', '....w...w.......', '.....w...w......', '....w...w.......', '................', '..OOOOOOOOOO....', '..OhhhhhhhhOOO..', '..OOOOOOOOOO.OO.',
    '..OOooooooOO..O.', '..OOooooooOO..O.', '..OOOOOOOOOO.OO.', '..OOOOOOOOOOOO..', '..hOOOOOOOOh....', '...hhhhhhhh.....', '.nnnnnnnnnnnn...', '................'
  ],
  notes: [
    '................', '....yyyyyyyyyy..', '....ykkkkkyyyy..', '..yyyyyyyyyyyy..', '..ykkkkkkyykky..', '..yyyyyyyyyyyy..', 'yyyyyyyyyykkyy..', 'ykkkkkkyyyyyyy..',
    'yyyyyyyyyykyyy..', 'ykkkkkyyyyyyyy..', 'yyyyyyyyyyyy....', 'ykkkkkkkkyyy....', 'yyyyyyyyyy......', 'yyyyyyrryy......', 'yyyyyyyyyy......', '................'
  ],
  glass: [
    'nnnnnnnnnnnnnnnn', 'ncBBcBBBBBBBwBBn', 'nBcBBBBBBBBwBBBn', 'nBBcBBBkBBwBBBBn', 'nBBBBBkkkBBBBBBn', 'nBBBBkkkkkkBBBBn', 'nBBkkkkkkkBBBBBn', 'nBBBkkkkkkkBBBBn',
    'nBBkkkkkkkkkBBBn', 'nBBBkkkkkkBBBBBn', 'nBBBBkkkkkkBBBBn', 'nBcBBBkkBBBBBBBn', 'ncBBBBBkBBBBcBBn', 'nBBBBBBBBBBcBBBn', 'nnnnnnnnnnnnnnnn', '................'
  ],
  switch: [
    '..nnnnnnnnnnnn..', '..nwwwwwwwwwwn..', '..nwlwwwwwwlwn..', '..nwwwnnnnwwwn..', '..nwwnyyyynwwn..', '..nwwnyyyynwwn..', '..nwwnYYYYnwwn..', '..nwwnllllnwwn..',
    '..nwwnllllnwwn..', '..nwwnnnnnnwwn..', '..nwwwwwwwwwwn..', '..nwwwwggwwwwn..', '..nwlwwwwwwlwn..', '..nwwwwwwwwwwn..', '..nnnnnnnnnnnn..', '................'
  ],
  siren: [
    '.r............r.', '..r..rrrrrr..r..', '....rrwwrrrr....', 'rr.rrwrrrrrRr.rr', '...rrwrrrrrRr...', '...rrrrrrrrRr...', 'rr.rrrrrrrRRr.rr', '...rrrrrrrRRr...',
    '..nnnnnnnnnnnn..', '..nllllllllllm..', '..nlnnnnnnnnlm..', '..nllllllllllm..', '..mmmmmmmmmmmm..', '....mm....mm....', '................', '................'
  ],
  snapshot: [
    '................', '.....nnnn.......', '..nnnnnnnnnnnn..', '.nlllllllllllln.', '.nllrrllllyylln.', '.nllllnnnnlllln.', '.nlllnkkkknllln.', '.nllnkkcckknlln.',
    '.nllnkcwckknlln.', '.nllnkkcckknlln.', '.nlllnkkkknllln.', '.nllllnnnnlllln.', '.nlllllllllllln.', '..nnnnnnnnnnnn..', '................', '................'
  ],
  focus: [
    '.....cccccc.....', '...cccccccccc...', '..cc........cc..', '..c..........c..', '.cc..........cc.', '.c............c.', 'nnn..........nnn', 'nBBn........nBBn',
    'nBBn........nBBn', 'nBBn........nBBn', 'nBBn........nBBn', 'nBBn........nBBn', '.nn..........nn.', '................', '................', '................'
  ],
  window: [
    'nnnnnnnnnnnnnnnn', 'nkkkkkknnkkkkkkn', 'nkwkkkknnkkkwkkn', 'nkkkkkknnkkkkkkn', 'nBBBkkknnkkkBBBn', 'nBByBkknnkBByBBn', 'nBBBBkknnkByBBBn', 'nnnnnnnnnnnnnnnn',
    'nByBBPPnnPPByBBn', 'nBBBPPPnnPPBBBBn', 'nPPPPpPnnPpPPPPn', 'nPPpppPnnppppPPn', 'noooooonnoooooon', 'nnnnnnnnnnnnnnnn', '..mmmmmmmmmmmm..', '................'
  ],
  clock: [
    'nnnnnnnnnnnnnnnn', 'nkkkkkkkkkkkkkkn', 'nkkkkkkkkkkkkkkn', 'nkrrrkrrkkrrrkkn', 'nkrkrkkrkrkkrkkn', 'nkrkrkkrkkkrkkkn', 'nkrkrkkrkrrkkkkn', 'nkrrrkrrrkrrrkkn',
    'nkkkkkkkkkkkkkkn', 'nkkkxxxxxxxxkkkn', 'nkkkkkkkkkkkkkkn', 'nnnnnnnnnnnnnnnn', '...mm......mm...', '................', '................', '................'
  ],
  lift: [
    '.nnnnnnnnnnnnnn.', '.nkkkkrrkkkkkkn.', '.nkkkrrrrkkkkkn.', '.nnnnnnnnnnnnnn.', '.nllllllnllllln.', '.nlnnnnlnlnnnln.', '.nlnkknlnlnknln.', '.nlnkknlnlnknln.',
    '.nlnkknlnlnknln.', '.nlnkknlnlnknln.', '.nlnkknlnlnknln.', '.nlnkknlnlnknln.', '.nlnnnnlnlnnnln.', '.nllllllnllllln.', '.nnnnnnnnnnnnnn.', 'mmmmmmmmmmmmmmmm'
  ],
  terminal: [
    '..nnnnnnnnnnnn..', '..nkkkkkkkkkkn..', '..nkgkkkkkkkkn..', '..nkkgkkggkkkn..', '..nkgkkkkkkkkn..', '..nkkkkkkkkkkn..', '..nkkkkkkkkkkn..', '..nnnnnnnnnnnn..',
    '..mllllllllllm..', '..mlrrlllgglmm..', '..mlrrlllgglmm..', '..mllllllllllm..', '..mmmmmmmmmmmm..', '..mddddddddddm..', '..mddddddddddm..', '.mmmmmmmmmmmmmm.'
  ],
  channel: [
    '................', '..gggggggggggg..', '.gkkkkkkkkkkkkg.', '.gkgggggkkkkkkg.', '.gkkkkkkkkkkkkg.', '.gkggggggggkkkg.', '.gkkkkkkkkkkkkg.', '.gkgggkkkkkkkkg.',
    '.gkkkkkkkkkkkkg.', '..gggggggggggg..', '....ggg.........', '....gg..........', '....g...........', '................', '................', '................'
  ],
};
