// しがみつきの輪 (RULES 9・ART): タイヤの真上に大きく出す。
// held ÷ need だけ満ちる (満ちたら勝ち)。自分は緑 (#1f8a3b)、ほかの人は赤 (#c8321e)。
// canvas に描いてカメラに貼り付ける (ビルボード)。満ちた分や持ち主が変わった時だけ描き直す。
import * as THREE from 'three';

export function createClingRing(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.8),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.renderOrder = 6;
  mesh.visible = false;
  scene.add(mesh);
  let lastFill = -1, lastBy = -2;
  // 十周目: しがみついた瞬間の pop (0.3 秒で 1 → 1.3 → 1) と、満ちかけ
  // (fill > 0.75) の小さなしゆれ (1.4 回/秒。ART の点滅 3 回/秒の内)。
  // scale を直すだけなので毎コマ新しい物を作らない
  let popT = 0, ringT = 0;

  function draw(fill, by) {
    g.clearRect(0, 0, 128, 128);
    g.lineWidth = 18; // 白いふち (空と草のどちからでも見えるように)
    g.strokeStyle = 'rgba(244,244,244,0.9)';
    g.beginPath(); g.arc(64, 64, 48, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 12; // 満ちていない所の暗い道
    g.strokeStyle = 'rgba(40,30,20,0.55)';
    g.beginPath(); g.arc(64, 64, 48, 0, Math.PI * 2); g.stroke();
    if (fill > 0) {
      g.strokeStyle = by === 0 ? '#1f8a3b' : '#c8321e';
      g.beginPath();
      g.arc(64, 64, 48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, fill));
      g.stroke();
    }
    tex.needsUpdate = true;
  }

  return {
    mesh,
    update(x, y, z, fill, by, camQuat, dt = 0) {
      mesh.visible = true;
      mesh.position.set(x, y, z);
      if (camQuat) mesh.quaternion.copy(camQuat); // 六周目: 始めの画面の嘘のカメラでも動く
      ringT += dt;
      let s = 1;
      if (by !== lastBy) {
        if (by >= 0) popT = 0.3; // しがみついた瞬間 (持ち主の切り替わりでも pop する)
        lastBy = by;
      }
      if (popT > 0) {
        popT -= dt;
        const k = Math.max(0, popT) / 0.3;
        s = 1 + 0.3 * 4 * k * (1 - k); // 放物線: 始め 1 → 中 1.3 → 終わり 1
      } else if (fill > 0.75) {
        s = 1 + 0.04 * Math.sin(ringT * 8.8);
      }
      mesh.scale.setScalar(s);
      if (by !== lastBy || Math.abs(fill - lastFill) >= 0.01) {
        lastFill = fill; lastBy = by;
        draw(fill, by);
      }
    },
    hide() { mesh.visible = false; lastFill = -1; lastBy = -2; popT = 0; },
  };
}