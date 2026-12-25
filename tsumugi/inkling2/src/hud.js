// HUD: DOM updates
export class Hud {
  constructor() {
    this.el = document.getElementById('hud');
    this.stageLabel = document.getElementById('hud-stage-label');
    this.stageName = document.getElementById('hud-stage-name');
    this.hp = document.getElementById('hud-hp');
    this.spools = document.getElementById('hud-spools');
    this.defeated = document.getElementById('hud-defeated');
    this.whipPips = document.getElementById('hud-whip-pips');
    this.slide = document.getElementById('hud-slide');
  }

  update(state) {
    if (this.stageLabel) this.stageLabel.textContent = `ステージ ${state.stage}`;
    if (this.stageName) this.stageName.textContent = '村の坂道';
    if (this.hp) {
      let html = '';
      for (let i = 0; i < state.maxHp; i++) {
        html += `<span class="ball ${i < state.hp ? 'full' : 'empty'}"></span>`;
      }
      this.hp.innerHTML = html;
    }
    if (this.spools) this.spools.textContent = state.spools;
    if (this.defeated) this.defeated.textContent = state.defeated;
    if (this.whipPips) {
      const chain = state.whipChain || 0;
      let html = '';
      for (let i = 0; i < 3; i++) {
        const on = i < chain;
        const strong = i === 2 && chain === 2;
        html += `<span class="pip ${on ? 'on' : ''} ${strong ? 'strong' : ''}"></span>`;
      }
      this.whipPips.innerHTML = html;
    }
    if (this.slide) {
      this.slide.textContent = state.slideReady ? 'OK' : `${(state.slideCooldown || 0).toFixed(1)}s`;
      this.slide.classList.toggle('ready', !!state.slideReady);
    }
  }
}
