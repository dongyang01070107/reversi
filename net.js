const PREFIX = 'jit1151-04-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomRoom = () => Array.from({length:4},() => ALPHABET[Math.floor(Math.random()*ALPHABET.length)]).join('');
const PEER_OPTIONS = {
  debug: 2,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      {
        urls: [
          'turn:eu-0.turn.peerjs.com:3478',
          'turn:us-0.turn.peerjs.com:3478',
          'turn:eu-0.turn.peerjs.com:3478?transport=tcp',
          'turn:us-0.turn.peerjs.com:3478?transport=tcp'
        ],
        username: 'peerjs',
        credential: 'peerjsp'
      }
    ],
    sdpSemantics: 'unified-plan'
  }
};

export class ReversiNetwork {
  constructor({onStatus,onMessage,onError}) {
    this.onStatus=onStatus; this.onMessage=onMessage; this.onError=onError;
    this.peer=null; this.conn=null; this.role=null; this.connected=false;
    this.lastReceived=Date.now(); this.closed=false; this.room=null; this.name='';
    this.pingTimer=setInterval(()=>this.heartbeat(),2000);
    window.addEventListener('beforeunload',this.unload=()=>this.send({type:'bye'}));
  }
  log(direction,message) { if(message.type!=='ping'&&message.type!=='pong') console.log(`[net ${direction}]`,message); }
  send(message) { if(!this.conn?.open) return false; this.log('send',message); this.conn.send(JSON.stringify(message)); return true; }
  setConnection(conn) {
    this.conn=conn;
    const openTimer=setTimeout(()=>{
      if(conn.open||this.closed)return;
      if(this.conn===conn)this.conn=null;
      const iceState=conn.peerConnection?.iceConnectionState||'unknown';
      this.onError(`資料連線逾時（ICE: ${iceState}）。請讓雙方都重新加入；若仍失敗，請檢查防火牆是否允許瀏覽器連線。`);
      try{conn.close();}catch{}
    },25000);
    const pc=conn.peerConnection;
    if(pc){
      pc.addEventListener('iceconnectionstatechange',()=>console.log('[net ice]',pc.iceConnectionState));
      pc.addEventListener('icegatheringstatechange',()=>console.log('[net ice gathering]',pc.iceGatheringState));
    }
    conn.on('open',()=>{
      clearTimeout(openTimer);
      if(this.closed)return;
      this.connected=true; this.lastReceived=Date.now();
      this.send({type:'hello',nickname:this.name});
      this.onStatus({kind:'connected',role:this.role});
    });
    conn.on('data',raw=>{
      let msg; try { msg=typeof raw==='string'?JSON.parse(raw):raw; } catch{return;}
      if(!msg||typeof msg.type!=='string')return;
      this.lastReceived=Date.now();
      if(msg.type==='ping'){this.send({type:'pong'});return;}
      if(msg.type==='pong')return;
      this.log('recv',msg); this.onMessage(msg);
      if(msg.type==='bye'){this.disconnect();return;}
    });
    conn.on('close',()=>{
      clearTimeout(openTimer);
      if(this.conn===conn)this.conn=null;
      if(this.connected)this.disconnect();
    });
    conn.on('error',e=>{
      clearTimeout(openTimer);
      if(!this.connected&&this.conn===conn)this.conn=null;
      this.onError(e.message||'連線發生問題');
    });
  }
  heartbeat() {
    if(!this.connected)return;
    if(Date.now()-this.lastReceived>6000){this.disconnect();return;}
    this.send({type:'ping'});
  }
  disconnect() {
    if(this.closed||!this.connected)return;
    this.connected=false; this.closed=true; clearInterval(this.pingTimer);
    this.onStatus({kind:'offline'});
  }
  async host(nickname) {
    this.role='host'; this.name=nickname; this.onStatus({kind:'connecting'});
    for(let attempt=0;attempt<32;attempt++) {
      const room=randomRoom(), peerId=PREFIX+room;
      const peer=new Peer(peerId,PEER_OPTIONS); this.peer=peer; this.room=room;
      const result=await new Promise(resolve=>{
        let done=false;
        const timer=setTimeout(()=>finish({ok:false,error:'PeerJS 房間伺服器逾時，請檢查網路後重新開房'}),12000);
        const finish=value=>{if(done)return;done=true;clearTimeout(timer);resolve(value);};
        peer.on('open',()=>finish({ok:true}));
        peer.on('connection',conn=>{
          if(this.conn){conn.close();return;}
          this.setConnection(conn);
        });
        peer.on('disconnected',()=>{
          if(this.connected)return;
          this.onStatus({kind:'retrying'});
          try{peer.reconnect();}catch{}
        });
        peer.on('error',err=>{
          if(err.type==='unavailable-id') finish({ok:false,collision:true});
          else if(!this.connected) finish({ok:false,error:err.message||'連線失敗'});
        });
      });
      if(result.ok){this.onStatus({kind:'waiting',room});return room;}
      try{peer.destroy();}catch{}
      this.peer=null;
      if(!result.collision) throw new Error(result.error);
    }
    throw new Error('暫時無法取得房間代碼，請再試一次');
  }
  join(room,nickname) {
    room=room.toUpperCase();
    if(!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/.test(room))throw new Error('請輸入有效的 4 碼房間代碼');
    this.role='guest';this.name=nickname;this.room=room;this.onStatus({kind:'connecting'});
    const peer=new Peer(undefined,PEER_OPTIONS);this.peer=peer;
    const openTimer=setTimeout(()=>this.onError('PeerJS 伺服器沒有回應，無法加入房間。'),12000);
    peer.on('open',()=>{clearTimeout(openTimer);this.setConnection(peer.connect(PREFIX+room,{reliable:true,serialization:'json'}));});
    peer.on('disconnected',()=>{
      if(this.connected)return;
      this.onStatus({kind:'retrying'});try{peer.reconnect();}catch{}
    });
    peer.on('error',err=>{
      if(this.connected)return;
      clearTimeout(openTimer);
      if(err.type==='peer-unavailable')this.onError('找不到房間，請確認代碼或邀請連結');
      else if(err.type!=='disconnected')this.onError(err.message||'連線失敗');
    });
  }
  destroy() {
    if(this.closed)return;
    this.send({type:'bye'});this.closed=true;clearInterval(this.pingTimer);
    window.removeEventListener('beforeunload',this.unload);
    try{this.conn?.close();this.peer?.destroy();}catch{}
  }
}
