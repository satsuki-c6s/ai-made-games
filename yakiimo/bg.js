// bg.js
// Background drawing with two parallax layers
import { getState } from './game.js';

const farLayer = {
  speed: 0.2,
  roofs1: [200,800,1400,2000,2600,3200,3800,4400],
  roofs2: [100,700,1300,1900,2500,3100,3700,4300],
  color1: '#f7d1b3',
  color2: '#d9e6f7',
};
const midLayer = {
  speed: 0.5,
  shopBuildings1: [400,1200,2000,2800,3600],
  shopBuildings2: [300,1100,1900,2700,3500],
  color1: '#f7f2e1',
  color2: '#f0f8ff',
};

// Decorative items: lanterns, stone tiles with snow, wood boxes, floating platforms snow, hole edges
const lanternPositions = [200, 800, 1400, 2000, 2600, 3200, 3800, 4400];
const stoneTilePositions = [0,400,800,1200,1600,2000,2400,2800,3200,3600,4000];
const snowDotPositions = [100, 500, 900, 1300, 1700, 2100, 2500, 2900, 3300, 3700];

export function drawBackground(ctx) {
  const state = getState();
  const camX = state.camX;
  // clear
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  // sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
  if (state.stage===3){
    skyGrad.addColorStop(0, '#ffcc99'); // bright orange
    skyGrad.addColorStop(1, '#ffb3cc'); // soft pink
  } else {
    skyGrad.addColorStop(0, '#ffe5b4'); // light orange
    skyGrad.addColorStop(1, '#ffe5ec'); // light pink
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // far layer roofs
  ctx.fillStyle = farLayer.color;
  const roofPositions = state.stage===2? farLayer.roofs2 : farLayer.roofs1;
  for (const x of roofPositions) {
    const fx = x - camX * farLayer.speed;
    ctx.fillRect(fx, 300, 150, 50);
    // lanterns on roofs
    ctx.fillStyle = '#ff6f00';
    const ly = 280; const lx = fx + 75;
    ctx.beginPath(); ctx.arc(lx, ly, 10, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = state.stage===2? farLayer.color2 : farLayer.color1;
  }

  // mid layer shop buildings
  ctx.fillStyle = state.stage===2? midLayer.color2 : midLayer.color1;
  const buildingPositions = state.stage===2? midLayer.shopBuildings2 : midLayer.shopBuildings1;
  for (const x of buildingPositions) {
    const fx = x - camX * midLayer.speed;
    ctx.fillRect(fx, 250, 200, 150);
    // windows
    ctx.fillStyle = '#ffffe0';
    ctx.fillRect(fx + 40, 260, 40, 30);
    ctx.fillRect(fx + 120, 260, 40, 30);
    ctx.fillStyle = state.stage===2? midLayer.color2 : midLayer.color1;
  }

  // stone tiles with snow
  ctx.fillStyle = '#888888';
  for (const x of stoneTilePositions) {
    const fx = x - camX;
    ctx.fillRect(fx, 440, 200, 100); // stone
    // snow on top
    ctx.fillStyle = '#ffffff';
    for (let i=0;i<5;i++){
      const sx = fx + Math.random()*180;
      ctx.beginPath(); ctx.arc(sx, 440, 3, 0, Math.PI*2); ctx.fill();
    }
    ctx.fillStyle = '#888888';
  }
  // stage 3 river and bridge
  if (state.stage===3){
    ctx.fillStyle = '#a0c8ff';
    ctx.fillRect(0, 460, ctx.canvas.width, 80); // river
    // bridge plates
    ctx.fillStyle = '#654321';
    ctx.fillRect(100, 440, ctx.canvas.width-200, 20); // plate
    // handrail
    ctx.fillStyle = '#8b4513';
    ctx.fillRect(100, 430, ctx.canvas.width-200, 10);
  }

  // wooden boxes and floating platforms (from current stage)
  const cur = state.stages[state.stage-1];
  if(cur){
    // boxes
    ctx.fillStyle = '#a0522d';
    cur.solids.forEach(s=>{ if(s.w>=140 && s.h===48){ const fx=s.x-camX; ctx.fillRect(fx,s.y,s.w,s.h); } });
    // floating platforms
    cur.solids.forEach(s=>{ if(s.h===24){ const fx=s.x-camX; ctx.fillRect(fx,s.y,s.w,s.h); // snow on top
      ctx.fillStyle='#ffffff'; for(let i=0;i<5;i++){ const sx=fx+Math.random()*s.w; ctx.beginPath(); ctx.arc(sx,s.y,3,0,Math.PI*2); ctx.fill(); }
      ctx.fillStyle='#a0522d'; } });
  }

  // hole edges darker
  if(cur){
    cur.holes.forEach(h=>{ const fx=h.x-camX; ctx.fillStyle='#555555'; ctx.fillRect(fx,440, h.w,5); });
  }

  // snow dots
  ctx.fillStyle = '#ffffff';
  for (const x of snowDotPositions) {
    const fx = x - camX;
    ctx.beginPath();
    ctx.arc(fx, 100, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}
