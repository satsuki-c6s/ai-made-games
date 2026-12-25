import { stages } from './levels.js';
import { initAudio, toggleMute, playIceHit, playHeatLow, playJump, playLand, playIceStep, playFireDust, playGoal, playIcicleShiver, playIcicleBreak } from './audio.js';

const __gameState={
  phase:'title',
  stage:1,
  stages:3,
  heat:100,
  lives:3,
  score:0,
  hero:{x:80,y:400,w:36,h:40,vx:0,vy:0,onGround:true,inv:0},
  camX:0,
  stageW:4400,
  goalX:4300,
  solids:[],
  foes:[],
  sparks:[],
  icicles:[],
  ice:[],
  particles:[] // new particle system
};
export const getState=()=>__gameState;window.__game={getState};
const keys={};
window.addEventListener('keydown',e=>{keys[e.code]=true; if(e.code==='KeyM'){toggleMute();}});
window.addEventListener('keyup',e=>{keys[e.code]=false;});
let canvas;
function resetStage(){
  const lvl=stages[__gameState.stage-1];
  __gameState.stageW=lvl.stageW;
  __gameState.goalX=lvl.goalX;
  __gameState.solids=JSON.parse(JSON.stringify(lvl.solids));
  __gameState.foes=JSON.parse(JSON.stringify(lvl.foes));
  __gameState.sparks=JSON.parse(JSON.stringify(lvl.sparks));
  __gameState.icicles=JSON.parse(JSON.stringify(lvl.icicles));
  __gameState.ice=__gameState.foes.map(f=>({x:f.x,y:f.y,w:f.w,h:f.h,left:f.left,right:f.right,vx:f.vx}));
  __gameState.hero.x=80;
  __gameState.hero.y=440-__gameState.hero.h;
  __gameState.hero.vx=0;
  __gameState.hero.vy=0;
  __gameState.hero.onGround=true;
  __gameState.hero.inv=0;
  __gameState.heat=100;
  __gameState.particles=[]; // reset particles
}
export function init(c){canvas=c;canvas.width=960;canvas.height=540;initAudio();__gameState.heatLowFlag=false;
  const urlParams=new URLSearchParams(window.location.search);
  if(urlParams.has('stage')){const s=parseInt(urlParams.get('stage')); if(s>=1 && s<=__gameState.stages){__gameState.stage=s;}}
  const start=()=>{if(__gameState.phase==='title'){__gameState.lives=3;__gameState.phase='play';resetStage();}else if(__gameState.phase==='gameOver'){__gameState.lives=3;__gameState.phase='play';resetStage();}};window.addEventListener('keydown',e=>{if(e.code==='Enter'){start();}});canvas.addEventListener('click',e=>{start();});}

function loseLife(){
  __gameState.lives--; if(__gameState.lives<=0){__gameState.phase='gameOver';return;}
  resetStage();
}
export function update(dt){
  const h=__gameState.hero;
  const groundY=440;
  const accel=2167; const maxSpeed=260; const decel=26000;
  if(keys['ArrowLeft']){h.vx-=accel*dt; if(h.vx<-maxSpeed)h.vx=-maxSpeed;}
  if(keys['ArrowRight']){h.vx+=accel*dt; if(h.vx>maxSpeed)h.vx=maxSpeed;}
  if(!keys['ArrowLeft'] && !keys['ArrowRight']){
    if(h.vx>0){h.vx-=decel*dt; if(h.vx<0)h.vx=0;}
    if(h.vx<0){h.vx+=decel*dt; if(h.vx>0)h.vx=0;}
  }
  if(keys['Space'] && h.onGround){h.vy=-883; h.onGround=false; playJump(); // add particles for jump
    const yBase=h.y+h.h;
    for(let i=0;i<5;i++){
      const angle=Math.random()*Math.PI;
      const speed=200+Math.random()*100;
      __gameState.particles.push({x:h.x+ h.w/2, y:yBase, vx:Math.cos(angle)*speed, vy:-Math.abs(Math.sin(angle)*speed), life:0.3, color:'#FFFFFF'});
    }
  }
  if(__gameState.phase==='play'){
    __gameState.heat-=4*dt; if(__gameState.heat<0)__gameState.heat=0;
    if(__gameState.heat<30 && !__gameState.heatLowFlag){__gameState.heatLowFlag=true; playHeatLow();}
    if(__gameState.heat>=30 && __gameState.heatLowFlag){__gameState.heatLowFlag=false;}
  }
  const grav=2600; h.vy+=grav*dt; if(h.vy>900)h.vy=900;
  for(const ice of __gameState.ice){ice.x+=ice.vx*dt; if(ice.x<ice.left||ice.x>ice.right){ice.vx*=-1;}}
  h.x+=h.vx*dt; h.y+=h.vy*dt;
  for(const ice of __gameState.ice){const hitTop= h.y+h.h>ice.y-20 && h.y+h.h<ice.y+20 && h.vy>0 && Math.abs(h.x+h.w/2-(ice.x+ice.w/2))<20; if(hitTop){ __gameState.ice.splice(__gameState.ice.indexOf(ice),1); h.vy=-420; __gameState.score+=100; playIceStep(); // add particles for landing
    const yBase=h.y+h.h;
    for(let i=0;i<4;i++){
      const angle=Math.random()*Math.PI;
      const speed=150+Math.random()*50;
      __gameState.particles.push({x:h.x+ h.w/2, y:yBase, vx:Math.cos(angle)*speed, vy:-Math.abs(Math.sin(angle)*speed), life:0.2, color:'#FFFFFF'});
    }
    continue;}
    if(!h.inv && h.x+h.w>ice.x && h.x<ice.x+ice.w && h.y+h.h>ice.y && h.y<ice.y+ice.h){
      loseLife(); h.inv=1.5; playIceHit();}
  }
  if(h.inv>0) h.inv-=dt;
  for(const sp of __gameState.sparks){if(!sp.taken && h.x+sp.w>sp.x && h.x<sp.x+sp.w && h.y+sp.h>sp.y && h.y<sp.y+sp.h){sp.taken=true;__gameState.score+=50;__gameState.heat=Math.min(100,__gameState.heat+6);}}
  if(h.y>560){loseLife();}
  if(h.x+__gameState.hero.w>=__gameState.goalX && __gameState.phase==='play'){ __gameState.phase='stageClear'; __gameState.score+=Math.floor(__gameState.heat*10); __gameState.heat=100; // play goal sound
    playGoal(); // steam particles
    __gameState.steam=[]; for(let i=0;i<20;i++){__gameState.steam.push({x:h.x+18,y:h.y+40,vx:(Math.random()-0.5)*0.5,vy:-1,life:0.6});}
    if(__gameState.stage===3){__gameState.phase='victory';}
  }
  for(const ic of __gameState.icicles){if(ic.state!=='gone' && h.x<h.x+ic.x && h.x+ic.w>ic.x && h.y<h.y+ic.y && h.y+h.h>ic.y){ic.state='gone'; loseLife();}}
  if(__gameState.heat<=0){loseLife();}
  // particle update
  for(let i=__gameState.particles.length-1;i>=0;i--){
    const p=__gameState.particles[i];
    p.life-=dt; if(p.life<=0){__gameState.particles.splice(i,1); continue;}
    p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=200*dt; // gravity
  }
  let grounded=false;
  for(const solid of __gameState.solids){
    if(h.x+h.w/2>=solid.x && h.x+h.w/2<=solid.x+solid.w){
      if(h.y+h.h <= solid.y+solid.h && h.vy>=0 && h.y+h.h+ h.vy*0.01 >= solid.y){
        h.y=solid.y - h.h;
        h.vy=0;
        h.onGround=true;
        grounded=true;
        break;
      }
    }
  }
  if(!grounded){
    if(h.y+h.h>560){loseLife();}
    else{h.onGround=false;}
  }
  const camTarget=h.x-0.35*canvas.width; __gameState.camX=Math.max(0,Math.min(camTarget,__gameState.stageW-canvas.width));
}
