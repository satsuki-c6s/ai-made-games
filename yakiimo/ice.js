export function drawIce(ctx, ice){
  ctx.fillStyle='rgba(100,100,160,1)';
  ctx.fillRect(ice.x-ice.camX, ice.y, ice.w, ice.h);
  ctx.strokeStyle='rgba(255,255,255,0.6)';
  ctx.lineWidth=2;
  ctx.beginPath();
  ctx.moveTo(ice.x-ice.camX+5, ice.y+10);
  ctx.lineTo(ice.x-ice.camX+35, ice.y+30);
  ctx.moveTo(ice.x-ice.camX+15, ice.y+5);
  ctx.lineTo(ice.x-ice.camX+25, ice.y+35);
  ctx.stroke();
}
