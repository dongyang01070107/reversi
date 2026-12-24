export const BLACK = 'B', WHITE = 'W';
const directions = [-1, 0, 1].flatMap(r => [-1, 0, 1].filter(c => r || c).map(c => [r, c]));
const other = p => p === BLACK ? WHITE : BLACK;
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

function flipsAt(board, player, r, c) {
  if (!Number.isInteger(r) || !Number.isInteger(c) || !inside(r,c) || board[r][c]) return [];
  const flips = [];
  for (const [dr, dc] of directions) {
    let y = r + dr, x = c + dc;
    const line = [];
    while (inside(y,x) && board[y][x] === other(player)) {
      line.push([y,x]); y += dr; x += dc;
    }
    if (inside(y,x) && board[y][x] === player) flips.push(...line);
  }
  return flips;
}
export function legalMoves(board, player) {
  if (![BLACK, WHITE].includes(player)) return [];
  const moves = [];
  for (let r=0;r<8;r++) for (let c=0;c<8;c++)
    if (flipsAt(board,player,r,c).length) moves.push({row:r,col:c});
  return moves;
}
export function outcome(board) {
  const black = board.flat().filter(p => p === BLACK).length;
  const white = board.flat().filter(p => p === WHITE).length;
  const finished = !legalMoves(board,BLACK).length && !legalMoves(board,WHITE).length;
  return {finished, black, white, winner: !finished ? null : black === white ? 'draw' : black > white ? BLACK : WHITE};
}
export function createGame(firstPlayer = BLACK) {
  const board = Array.from({length:8}, () => Array(8).fill(null));
  board[3][3] = board[4][4] = WHITE;
  board[3][4] = board[4][3] = BLACK;
  return {board, turn:firstPlayer, legalMoves:legalMoves(board,firstPlayer), ...outcome(board), notice:''};
}
export function checkMove(state, row, col) {
  if (state.finished) return {valid:false, reason:'遊戲已結束'};
  if (!Number.isInteger(row) || !Number.isInteger(col) || !inside(row,col)) return {valid:false, reason:'位置超出棋盤'};
  if (state.board[row][col]) return {valid:false, reason:'此位置已有棋子'};
  const flips = flipsAt(state.board,state.turn,row,col);
  return flips.length ? {valid:true, flips} : {valid:false, reason:'此位置無法夾住對方棋子'};
}
export function applyMove(state, row, col) {
  const check = checkMove(state,row,col);
  if (!check.valid) return {ok:false, reason:check.reason, state};
  const board = state.board.map(line => [...line]);
  board[row][col] = state.turn;
  for (const [r,c] of check.flips) board[r][c] = state.turn;
  const result = outcome(board);
  let turn = other(state.turn), notice = '';
  let moves = result.finished ? [] : legalMoves(board,turn);
  if (!result.finished && !moves.length) {
    turn = state.turn; moves = legalMoves(board,turn); notice = '無處可下，換對方';
  }
  if (result.finished) turn = null;
  return {ok:true, state:{board,turn,legalMoves:moves,...result,notice}, flipped:check.flips};
}
