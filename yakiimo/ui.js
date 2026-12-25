export function drawUI(ctx, state){
  const {heat, lives, score, stage} = state;
  const {canvas} = ctx; // assume canvas attached
  const w = canvas.width;
  const h = canvas.height;

  // --- heat bar ---
  const barX = 10, barY = 10, barW = 200, barH = 20;
  ctx.strokeStyle = 'black';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, barW, barH);
  ctx.fillStyle = '#444';
  ctx.fillRect(barX, barY, barW, barH);
  let barColor='red';
  if(heat<30){
    const blink = (Date.now() % 500) < 250;
    barColor = blink? 'white':'red';
  }
  ctx.fillStyle = barColor;
  ctx.fillRect(barX, barY, barW * (heat / 100), barH);
  // heat number
  ctx.font = '24px sans-serif';
  ctx.fillStyle = 'white';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(heat.toFixed(0), barX + barW / 2, barY + barH / 2);

  // --- lives icons (potato shape) ---
  const iconSize = 20;
  const iconStartX = w - 10 - lives * (iconSize + 5);
  const iconY = 10;
  for (let i = 0; i < lives; i++) {
    const x = iconStartX + i * (iconSize + 5);
    ctx.fillStyle = 'orange';
    ctx.fillRect(x, iconY, iconSize, iconSize);
    ctx.strokeStyle = 'black';
    ctx.strokeRect(x, iconY, iconSize, iconSize);
  }

  // --- score at bottom left ---
  ctx.font = '24px sans-serif';
  ctx.fillStyle = 'black';
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillText('Score: '+score, 10, h - 10);

  // --- stage at bottom center ---
  ctx.textAlign = 'center';
  ctx.fillText('Stage '+stage+' / 3', w / 2, h - 10);
}
