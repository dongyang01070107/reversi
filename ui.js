import {BLACK, WHITE, createGame, applyMove} from './game.js';
import {ReversiNetwork} from './net.js';
const $ = id => document.getElementById(id);
let state=createGame(), mode='home', net=null, mySide=null, opponent='對手', localActive=false;
let myReady=false, opponentReady=false, nextFirst=WHITE, flipCells=[];
const name=p=>p===BLACK?'黑方':'白方', color=p=>p===BLACK?'black':'white';
function clearRoomFromAddress(){
  const url=new URL(location.href);
  if(!url.searchParams.has('room'))return;
  url.searchParams.delete('room');
  history.replaceState(null,'',url.pathname+(url.search?url.search:'')+url.hash);
}
document.querySelector('.top-coords').innerHTML=[...'ABCDEFGH'].map(x=>`<span>${x}</span>`).join('');
document.querySelector('.side-coords').innerHTML=Array.from({length:8},(_,i)=>`<span>${i+1}</span>`).join('');

function showHome(){mode='home';mySide=null;localActive=false;$('mode-title').textContent='選擇對戰方式';$('mode-description').textContent='兩位玩家共用一台裝置，或透過房間代碼連線對戰。';$('home-actions').hidden=false;$('start').hidden=true;$('again').hidden=true;$('back').hidden=true;$('room-invite').hidden=true;$('notice').textContent='';render();}
function boardClick(row,col){
  if(mode==='online'){
    if(!net?.connected || !state || state.finished)return;
    if(mySide===BLACK){
      if(state.turn!==BLACK){$('notice').textContent='等待對手落子';return;}
      const result=applyMove(state,row,col);if(!result.ok){$('notice').textContent=result.reason;return;}
      state=result.state;flipCells=result.flipped;broadcastState();
    } else {
      if(state.turn!==WHITE){$('notice').textContent='等待對手落子';return;}
      net.send({type:'move',row,col});
    }
    render();return;
  }
  if(!localActive)return;
  const result=applyMove(state,row,col);
  if(!result.ok){$('notice').textContent=result.reason;return;}
  state=result.state;flipCells=result.flipped;render();
}
function render(){
  const legal=new Set((state?.legalMoves||[]).map(m=>`${m.row},${m.col}`));
  const frag=document.createDocumentFragment();
  state.board.forEach((row,r)=>row.forEach((piece,c)=>{
    const available=legal.has(`${r},${c}`), cell=document.createElement('button');
    const canPlay=mode==='local'&&localActive || mode==='online'&&net?.connected&&state.turn===mySide;
    cell.type='button';cell.className='cell'+((r+c)%2?' dark':'')+(available?' legal':'');
    cell.disabled=!(available&&canPlay)||state.finished;
    cell.setAttribute('aria-label',`${'ABCDEFGH'[c]}${r+1}，${piece?name(piece):available?'可落子':'空格'}`);
    if(piece){const disc=document.createElement('span');disc.className=`disc ${color(piece)}`+(flipCells.some(([y,x])=>y===r&&x===c)?' flip':'');cell.append(disc);}
    cell.addEventListener('click',()=>boardClick(r,c));frag.append(cell);
  }));
  $('board').replaceChildren(frag);flipCells=[];
  $('black-score').textContent=state.black;$('white-score').textContent=state.white;
  let turn=state.finished?(state.winner==='draw'?'和局':`${name(state.winner)}獲勝`):name(state.turn)+'回合';
  if(mode==='home')turn='黑方先手';
  if(mode==='online')turn=state.finished?(state.winner==='draw'?'和局':`${name(state.winner)}獲勝`):`${name(state.turn)}回合 · 你是${name(mySide)}`;
  $('turn').textContent=turn;
  $('turn-disc').className='disc '+color(state.finished?state.winner:state.turn);
  $('turn-disc').hidden=state.finished&&state.winner==='draw';
  $('notice').textContent=state.notice;
  $('start').textContent='開始同一台練習';
  $('again').hidden=!(mode==='online'&&state.finished)||myReady;
}
function broadcastState(){net?.send({type:'state',state});}
function beginOnline(nickname,host,room){
  mode='online';mySide=host?BLACK:WHITE;localActive=false;
  if(host)clearRoomFromAddress();
  let roomReady=false,hostWatchdog=null;
  $('home-actions').hidden=true;$('start').hidden=true;$('again').hidden=true;$('back').hidden=true;
  $('mode-title').textContent=host?'連線房間':'等待裁判狀態';
  $('mode-description').textContent=host?'保持此頁開啟，分享房間代碼，對手加入後即可開始。':`正在連接房間 ${room}，請稍候。`;
  $('notice').textContent=host?'正在向 PeerJS 註冊房間…':'正在連接…';
  $('turn').textContent=host?'等待對手加入':'等待房主';
  net=new ReversiNetwork({onStatus:event=>{
    if(event.kind==='waiting'&&host){roomReady=true;clearTimeout(hostWatchdog);$('room-value').textContent=event.room;$('room-invite').hidden=false;$('notice').textContent='等待對手加入…';}
    if(event.kind==='connected'){
      $('mode-description').textContent='已連線，黑白雙方輪流落子。';
      $('room-invite').hidden=true;
      if(host){state=createGame();broadcastState();render();} else {$('notice').textContent='已連線，等待房主狀態…';render();}
    }
    if(event.kind==='offline'){
      mode='offline';$('mode-title').textContent='對手已離線';$('mode-description').textContent='連線已中斷。';$('notice').textContent='對手已離線';$('home-actions').hidden=true;$('back').hidden=false;$('again').hidden=true;
      $('board').querySelectorAll('button').forEach(b=>b.disabled=true);
    }
    if(event.kind==='retrying')$('notice').textContent='連線中斷，正在重新連線…';
  },onError:message=>{
    $('notice').textContent=message;
    if(!host){
      const missing=message.includes('找不到房間');
      $('mode-title').textContent=missing?'找不到房間':'資料連線逾時';
      $('mode-description').textContent=missing
        ?'房主頁可能已關閉或代碼已失效，請向房主索取目前的邀請連結。'
        :'已找到房間，但兩個瀏覽器的即時資料通道沒有建立。請按回首頁後用同一個代碼再加入一次。';
      $('back').hidden=false;
    }
  },onMessage:msg=>{
    if(msg.type==='hello'){
      opponent=String(msg.nickname||'對手').slice(0,20);
      $('mode-description').textContent=`你是${name(mySide)}，對手是${opponent}。`;
      if(mySide===BLACK)broadcastState();
    } else if(msg.type==='move'&&mySide===BLACK){
      const result=applyMove(state,Number(msg.row),Number(msg.col));
      if(!result.ok){net.send({type:'reject',reason:result.reason});return;}
      state=result.state;flipCells=result.flipped;broadcastState();render();
    } else if(msg.type==='state'&&mySide===WHITE&&msg.state){
      state=msg.state;myReady=false;render();
    } else if(msg.type==='reject'&&mySide===WHITE){
      render();$('notice').textContent=String(msg.reason||'落子不合法');
    } else if(msg.type==='restart'&&mySide===BLACK){
      opponentReady=!!msg.ready;
      if(myReady&&opponentReady){state=createGame(nextFirst);nextFirst=nextFirst===BLACK?WHITE:BLACK;myReady=false;opponentReady=false;broadcastState();render();}
    } else if(msg.type==='restart'&&mySide===WHITE&&msg.ready){opponentReady=true;$('notice').textContent='房主已同意，再來一局將開始。';}
  }});
  try{
    if(host){
      hostWatchdog=setTimeout(()=>{
        if(roomReady||mode!=='online')return;
        $('notice').textContent='PeerJS 房間伺服器沒有回應，請確認網路後回首頁重試。';
        $('mode-title').textContent='房間建立逾時';
        $('mode-description').textContent='目前無法連上 PeerJS 房間伺服器。';
        $('back').hidden=false;
      },15000);
      net.host(nickname).then(code=>{roomReady=true;clearTimeout(hostWatchdog);$('room-value').textContent=code;$('room-invite').hidden=false;}).catch(err=>{
        clearTimeout(hostWatchdog);
        $('notice').textContent=err.message;
        $('mode-title').textContent='房間建立失敗';
        $('mode-description').textContent='無法連上 PeerJS 房間伺服器，請確認網路後重試。';
        $('back').hidden=false;
      });
    }
    else net.join(room,nickname);
  }catch(err){$('notice').textContent=err.message;}
}

$('host').addEventListener('click',()=>beginOnline(($('nickname').value.trim()||'黑方').slice(0,20),true));
$('join').addEventListener('click',()=>beginOnline(($('nickname').value.trim()||'白方').slice(0,20),false,$('room-code').value.trim().toUpperCase()));
$('local').addEventListener('click',()=>{mode='local';localActive=true;state=createGame();$('home-actions').hidden=true;$('start').hidden=false;$('mode-title').textContent='同一台練習';$('mode-description').textContent='黑方先手，兩位玩家輪流在同一畫面下棋。';$('back').hidden=false;render();});
$('start').addEventListener('click',()=>{state=createGame();localActive=true;render();});
$('again').addEventListener('click',()=>{myReady=true;$('again').hidden=true;$('notice').textContent='已準備，等待對手同意…';if(mySide===BLACK){net.send({type:'restart',ready:true});if(opponentReady){state=createGame(nextFirst);nextFirst=nextFirst===BLACK?WHITE:BLACK;myReady=false;opponentReady=false;broadcastState();render();}}else net.send({type:'restart',ready:true});});
$('back').addEventListener('click',()=>{net?.destroy();net=null;showHome();});
$('copy-link').addEventListener('click',async()=>{const url=new URL(location.href);url.search='';url.searchParams.set('room',$('room-value').textContent);try{await navigator.clipboard.writeText(url.href);$('copy-link').textContent='已複製邀請連結';}catch{$('notice').textContent=url.href;}});
$('home').addEventListener('click',e=>{e.preventDefault();if(mode==='online')return;showHome();});
$('source').addEventListener('click',e=>{e.preventDefault();$('notice').textContent='原始碼連結尚未設定';});
showHome();
const autoRoom=new URLSearchParams(location.search).get('room');
if(autoRoom){$('room-code').value=autoRoom.toUpperCase();$('nickname').value='白方';$('join').click();}
