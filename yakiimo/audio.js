// audio.js
// Simple audio system using Web Audio API
const AudioContext = window.AudioContext || window.webkitAudioContext;
const ctx = new AudioContext();
// Cache for generated tones
const tones = {};
// Background music state
let bgSource = null;
let bgGain = null;
function createTone(freq, duration, volume = 0.3) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  osc.type = 'sine';
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration);
}
export function startBg(){
  if(bgSource) return;
  // simple white noise buffer
  const bufferSize = 2 * ctx.sampleRate;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for(let i=0;i<bufferSize;i++) data[i] = (Math.random()*2-1)*0.02; // low volume
  bgSource = ctx.createBufferSource();
  bgSource.buffer = buffer;
  bgSource.loop = true;
  bgGain = ctx.createGain();
  bgGain.gain.setValueAtTime(0.05, ctx.currentTime); // very small
  bgSource.connect(bgGain).connect(ctx.destination);
  bgSource.start();
}
export function stopBg(){
  if(bgSource){
    bgSource.stop();
    bgSource.disconnect();
    bgGain.disconnect();
    bgSource = null; bgGain = null;
  }
}
export function initAudio(){ if(ctx.state==='suspended')ctx.resume(); startBg(); }
export let muted=false;
export function toggleMute(){ muted=!muted; if(muted){ctx.suspend();}else{ctx.resume();} }
export function playJump() {createTone(200,0.08,0.2);}export function playLand(){createTone(120,0.05,0.2);}export function playIceStep(){createTone(800,0.18,0.25);}export function playIceHit(){createTone(120,0.2,0.3);}export function playHeatLow(){createTone(400,0.1,0.15);}export function playFireDust(){createTone(500,0.05,0.2);setTimeout(()=>createTone(500,0.05,0.2),50);}export function playGoal(){createTone(300,0.6,0.3);}
export function playIcicleShiver(){createTone(400,0.1,0.2);}export function playIcicleBreak(){createTone(700,0.05,0.3);}
// start/stop background are defined earlier
