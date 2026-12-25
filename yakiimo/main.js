import { getState, update } from './game.js';
import { drawUI } from './ui.js';
import { drawBackground } from './bg.js';
import { startBg, stopBg } from './audio.js';
const canvas=document.getElementById('gameCanvas');
import { init } from './game.js';
init(canvas);
const ctx=canvas.getContext('2d');
let last=performance.now();
let prevPhase='';
function loop(){
  const now=performance.now();
  const dt=(now-last)/1000;last=now;
  const state=getState();
  if(prevPhase!==state.phase){
    if(state.phase==='play'){startBg();}
    else{stopBg();}
    prevPhase=state.phase;
  }
  update(dt);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  drawBackground(ctx);
  if(state.phase==='play'){ ctx.fillStyle='rgba(0,0,0,0.1)'; ctx.fillRect(0,0,canvas.width,canvas.height); }
  drawObjects(ctx,state);
  drawUI(ctx,state);
  requestAnimationFrame(loop);
}
loop();
function drawObjects(ctx,state){
  if(state.phase!=='play'){
    ctx.fillStyle='rgba(0,0,0,0.5)';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='white';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='32px sans-serif';
    let lines=[];
    if(state.phase==='title') lines=['Welcome to さめるな、焼きいも','← → で走る・スペースで跳ぶ・Enter で始まる'];
    if(state.phase==='stageClear') lines=['Stage Clear!','Score: '+state.score+'  残り温度: '+state.heat,'Enter で次のステージへ'];
    if(state.phase==='gameOver') lines=['Game Over','Enter でやり直す'];
    if(state.phase==='victory') lines=['Victory!','Score: '+state.score,'Enter で始める'];
    const lineHeight=40;
    const startY=canvas.height/2-(lines.length-1)*lineHeight/2;
    for(let i=0;i<lines.length;i++){
      ctx.fillText(lines[i],canvas.width/2,startY+i*lineHeight);
    }
    return;
  }
  ctx.fillStyle='#8B4513';
  for(let s of state.solids){ctx.fillRect(s.x-state.camX, s.y, s.w, s.h);}
  ctx.fillStyle='#ADD8E6';
  for(let f of state.foes){ctx.fillRect(f.x-state.camX, f.y, f.w, f.h);}
  ctx.fillStyle='#FF4500';
  for(let sp of state.sparks){if(!sp.taken){ctx.fillRect(sp.x-state.camX, sp.y, sp.w, sp.h);}}
  if(state.phase==='victory' && state.steam){ctx.fillStyle='#FFFFFF';
    for(let p of state.steam){ctx.fillRect(p.x-state.camX, p.y, 4,4);}}
  ctx.fillStyle='#800080';
  ctx.fillRect(state.hero.x-state.camX, state.hero.y, state.hero.w, state.hero.h);
  ctx.fillStyle='#DAA520';
  ctx.fillRect(state.goalX-state.camX, 440, 100, 100);
}
