import { drawIce } from './ice.js';
export function draw(ctx, state){
  // clear
  ctx.clearRect(0,0,960,540);
  // draw solids
  ctx.fillStyle='#8B4513';
  for(let s of state.solids){ctx.fillRect(s.x-s.camX, s.y, s.w, s.h);}
  // draw ice
  for(let f of state.foes){drawIce(ctx,f);}
  // draw sparks
  ctx.fillStyle='#FF4500';
  for(let sp of state.sparks){if(!sp.taken){ctx.fillRect(sp.x-sp.camX, sp.y, sp.w, sp.h);}}
  // draw particles
  ctx.fillStyle='rgba(255,255,255,0.8)';
  for(let p of state.particles){ctx.beginPath();ctx.arc(p.x-sp.camX,p.y,3,0,2*Math.PI);ctx.fill();}
  // draw hero
  drawHero(ctx, state.hero, state.camX, state.heat);
  // draw goal kotatsu
  ctx.fillStyle='#8B4513';
  // tabletop
  ctx.fillRect(state.goalX-state.camX, 440-20, 100, 20);
  // futon rectangle
  ctx.fillStyle='#F5DEB3';
  ctx.fillRect(state.goalX-state.camX, 440, 100, 70);
  // draw steam
  if(state.steam){
    ctx.fillStyle='rgba(200,200,200,0.7)';
    for(let s of state.steam){ctx.beginPath();ctx.arc(s.x-state.camX,s.y,3,0,2*Math.PI);ctx.fill();}
  }

}

function drawHero(ctx, hero, camX, heat){
  const x = hero.x - camX;
  const y = hero.y;
  const w = hero.w;
  const h = hero.h;
  // color based on heat
  let color = '#800080'; // purple
  if(heat<30) color='#0000FF';
  // scaling for jump
  let scaleX=1, scaleY=1;
  if(hero.vy<0){ // ascending
    const t = -hero.vy/735; // 0..1
    scaleY = 1 + t*0.15; // up to 1.15
    scaleX = 1 - t*0.1; // down to 0.9
  }
  if(hero.vy>0 && hero.onGround){ // landing
    scaleY = 0.85;
    scaleX = 1.12;
  }
  ctx.save();
  ctx.translate(x + w/2, y + h/2);
  ctx.scale(scaleX, scaleY);
  ctx.translate(-w/2, -h/2);
  // body
  ctx.beginPath();
  ctx.ellipse(x + w/2, y + h/2, w/2, h/2, 0, 0, 2*Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
  // outline
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();
  // head cut (yellow rectangle)
  ctx.fillStyle = '#FFFF00';
  ctx.fillRect(x + w*0.75, y + h*0.25, w*0.15, h*0.15);
  // eyes
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(x + w*0.25, y + h*0.35, w*0.05, 0, 2*Math.PI);
  ctx.arc(x + w*0.75, y + h*0.35, w*0.05, 0, 2*Math.PI);
  ctx.fill();
  // skin lines
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1;
  for(let i=0;i<3;i++){
    let lx = x + w*0.2 + i*w*0.1;
    ctx.beginPath();
    ctx.moveTo(lx, y + h*0.1);
    ctx.lineTo(lx, y + h*0.9);
    ctx.stroke();
  }
  // invulnerable overlay
  if(hero.inv>0){
    ctx.fillStyle='rgba(255,0,0,0.3)';
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}
