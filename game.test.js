import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,checkMove,applyMove,outcome,legalMoves,BLACK,WHITE} from './game.js';

test('opening and legal moves', () => {
  const s = createGame();
  assert.equal(s.turn,BLACK);
  assert.equal(s.black,2); assert.equal(s.white,2);
  assert.deepEqual(s.legalMoves,[{row:2,col:3},{row:3,col:2},{row:4,col:5},{row:5,col:4}]);
  assert.equal(checkMove(s,0,0).valid,false);
  assert.equal(checkMove(s,3,3).reason,'此位置已有棋子');
  assert.equal(checkMove(s,-1,0).reason,'位置超出棋盤');
});
test('move flips and preserves input', () => {
  const s = createGame(), before = JSON.stringify(s);
  const result = applyMove(s,2,3);
  assert.equal(result.ok,true);
  assert.equal(result.state.board[3][3],BLACK);
  assert.equal(result.state.black,4); assert.equal(result.state.white,1);
  assert.equal(result.state.turn,WHITE);
  assert.equal(JSON.stringify(s),before);
  assert.equal(applyMove(s,0,0).ok,false);
});
test('all eight directions flip', () => {
  const board = Array.from({length:8},()=>Array(8).fill(null));
  for (let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++) if(dr||dc) {
    board[3+dr][3+dc]=WHITE; board[3+2*dr][3+2*dc]=BLACK;
  }
  const s={board,turn:BLACK,finished:false};
  assert.equal(checkMove(s,3,3).flips.length,8);
  assert.equal(applyMove(s,3,3).state.white,0);
});
test('automatic pass and terminal outcomes in complete games', () => {
  let passed=false, ended=false;
  for(let seed=1;seed<=100 && !(passed && ended);seed++) {
    let s=createGame(), n=seed;
    while(!s.finished) {
      n=(n*1664525+1013904223)>>>0;
      const m=s.legalMoves[n%s.legalMoves.length];
      const next=applyMove(s,m.row,m.col).state;
      if(next.notice) {
        passed=true; assert.equal(next.turn,s.turn);
        assert.equal(legalMoves(next.board,s.turn===BLACK?WHITE:BLACK).length,0);
      }
      s=next;
    }
    ended=true;
    assert.equal(outcome(s.board).finished,true);
    assert.equal(s.legalMoves.length,0);
    assert.equal(checkMove(s,0,0).reason,'遊戲已結束');
  }
  assert.ok(passed && ended);
  const board=Array.from({length:8},()=>Array(8).fill(BLACK));
  assert.equal(outcome(board).winner,BLACK);
  board.forEach((row,r)=>row.fill(r<4?BLACK:WHITE));
  assert.equal(outcome(board).winner,'draw');
});
