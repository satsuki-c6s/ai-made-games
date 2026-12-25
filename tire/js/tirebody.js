// タイヤの体 (ART タイヤ): 黒いゴムのタイヤ・太いみぞ・真ん中は白い布を巻いた
// 木の輪・側面の白い印 3 つ・花の飾り・村の旗。九周目 (round 96): tirefx.js から
// 分けた (RULES 11: 1 file 400 行まで)。回る部品 (wheel) とつぶれ部品 (body) を
// 返すだけ。粒子と動き (土ぼこり・小石・すじ・跳ね返り) は tirefx.js が持つ。
// 十五周目 (round 156): 踏み面の白い弧 2 枚 (追っかけカメラで上を扫めて回りが
// 読める) と、旗を杖の子にして速さに従ってたなびかせる (tirefx が傾ける)。
import * as THREE from 'three';
import { grooveTexture, dashTexture } from './tiretex.js';

export function createTireBody(scene) {
  const tire = new THREE.Group();
  tire.name = 'tire';
  tire.rotation.order = 'YXZ'; // y (向き) のあと x (跳ね返りの前後傾き) を坂の絵の順に
  const wheel = new THREE.Group(); // 回る所 (印・みぞ・布の輪は全部ここ)
  // 太いみぞ (ART): ゴムにまわりの溝の texture を乗せる (九周目)。踏み板のあいだの
  // すき間に濃い線が出て、「太いみぞ」がどの角度からも読める
  const rubber = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.22, 12, 24),
    new THREE.MeshLambertMaterial({ color: 0x2a2a2e, map: grooveTexture() })
  );
  rubber.castShadow = true;
  wheel.add(rubber);
  // 太いみぞ: ゴムより明るい踏み板 12 枚。間の黒いすき間がみぞで、はみ出しは影のこぶも回りの目印 (ART)
  const lugGeo = new THREE.BoxGeometry(0.12, 0.12, 0.44);
  // 白い目印の踏み板だけ幅広 (五周目) と長い (九周目): ゴムより 0.04 ずつはみ出し
  // 側面にも帯。弧は九周目 0.24 → 十周目 0.32 → 十二周目 0.40: 後ろから見た時の
  // 白いひるまが更にある (追っかけカメラの主役)
  const lugGeoBand = new THREE.BoxGeometry(0.40, 0.12, 0.52);
  const lugMat = new THREE.MeshLambertMaterial({ color: 0x45454d });
  const lugWhite = new THREE.MeshLambertMaterial({ color: 0xf4f4f4 });
  for (let i = 0; i < 12; i++) {
    // 白い目印の踏み板 2 枚 (i=0 と i=6・180 度あいて。六周目): 1 回りに 2 回白い帯が上を回る
    const white = i === 0 || i === 6;
    const lug = new THREE.Mesh(white ? lugGeoBand : lugGeo, white ? lugWhite : lugMat);
    const ang = i * Math.PI / 6;
    lug.position.set(Math.cos(ang) * 0.80, Math.sin(ang) * 0.80, 0);
    lug.rotation.z = ang - Math.PI / 2;
    lug.castShadow = true; // 影のこぶが回る (どの角度からでも回りが読める。四周目)
    wheel.add(lug);
  }
  // 真ん中: 白い布を巻いた木の輪 (ART)。十一周目までの木の円盤 (半径 0.44) は
  // 布 (0.40) を隠してしまい、横から見た時 central が茶色だった (点検写真 mid.png)。
  // 十二周目: 木を**輪 (torus)** にして真ん中を開け、白い布の面 (半径 0.375 まで)
  // を見せる。黒いゴムとの明るさ差 (ART) もでる
  const clothGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.30, 16);
  clothGeo.rotateX(Math.PI / 2); // 軸を転がる軸 (local z) へ
  wheel.add(new THREE.Mesh(clothGeo, new THREE.MeshLambertMaterial({ color: 0xe8e0d0 })));
  const woodGeo = new THREE.TorusGeometry(0.42, 0.045, 8, 20);
  const woodMat = new THREE.MeshLambertMaterial({ color: 0xa8683a });
  for (const sz of [-0.16, 0.16]) {
    const w = new THREE.Mesh(woodGeo, woodMat);
    w.position.z = sz;
    wheel.add(w);
  }
  // 側面の白い印 3 つずつ (ART)。接線へ 0.55 rad 傾けた風車で横から向きが読める。
  // 十一周目までは hub の穴 (半径 0.30 < ゴム内側 0.38) に浮いていた。十二周目:
  // ゴムの側面 (半径 0.58・側面の外 0.22 の外) に置いて、黒に白で回りが読める
  const markGeo = new THREE.BoxGeometry(0.09, 0.32, 0.03);
  const markMat = new THREE.MeshLambertMaterial({ color: 0xf4f4f4 });
  for (let i = 0; i < 3; i++) {
    for (const sz of [-0.235, 0.235]) {
      const m = new THREE.Mesh(markGeo, markMat);
      const ang = i * 2 * Math.PI / 3;
      m.position.set(Math.cos(ang) * 0.58, Math.sin(ang) * 0.58, sz);
      m.rotation.z = ang - Math.PI / 2 + 0.55;
      wheel.add(m);
    }
  }
  // 十五周目: 踏み面の白い弧 2 枚 (180 度あいて)。追っかけカメラ (縁から見る) では
  // 白い弧が 1 回りに 2 回、柱の上を扫めて回る → 回る向きと速さが主カメラで読める。
  // 横から見ると踏み面のふちに白が乗って、みぞ texture の回りと重なる
  const arcGeo = new THREE.TorusGeometry(0.82, 0.035, 6, 10, 0.55);
  for (let i = 0; i < 2; i++) {
    const arc = new THREE.Mesh(arcGeo, markMat);
    arc.rotation.z = i * Math.PI;
    wheel.add(arc);
  }
  // 木の輪のうえの花 (ART: 村の旗と花の飾り)。印のあいだの角度に 3 輪
  const flowerGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const flowerCols = [0xffffff, 0xf2d13e, 0xe88fb4];
  for (let i = 0; i < 3; i++) {
    for (const sz of [-0.19, 0.19]) {
      const f = new THREE.Mesh(flowerGeo, new THREE.MeshLambertMaterial({ color: flowerCols[i] }));
      const ang = i * 2 * Math.PI / 3 + Math.PI / 3;
      f.position.set(Math.cos(ang) * 0.44, Math.sin(ang) * 0.44, sz);
      wheel.add(f);
    }
  }
  tire.add(wheel);
  // つぶれ・伸びの部品 (着地の重み): 輪だけを変形し、杖と旗は動さない
  const body = new THREE.Group();
  tire.add(body);
  body.add(wheel);
  // 速さのぼかし (三周目): 速い時だけ現れる半透明の暗い輪。角のすじ texture を回りの少し遅れて回す
  const blur = new THREE.Mesh(
    new THREE.TorusGeometry(0.64, 0.19, 8, 24),
    new THREE.MeshBasicMaterial({
      color: 0x33333a, map: dashTexture(), transparent: true, opacity: 0, depthWrite: false,
    })
  );
  blur.name = 'tireBlur';
  body.add(blur);
  // 村の旗 (ART): タイヤの上。輪とは回らない (回ると見づらい)。少しはためかせる
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6),
    new THREE.MeshLambertMaterial({ color: 0x8a5a34 })
  );
  pole.position.y = 1.0;
  tire.add(pole);
  // 十五周目: 旗は杖の子 (杖が速さに従ってたなびくと旗も一緒に傾く)
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.BufferAttribute(
    new Float32Array([0, 0, 0, 0.34, -0.07, 0, 0, -0.17, 0]), 3));
  flagGeo.computeVertexNormals();
  const flag = new THREE.Mesh(flagGeo,
    new THREE.MeshBasicMaterial({ color: 0xd94f3d, side: THREE.DoubleSide }));
  flag.position.y = 0.24;
  pole.add(flag);
  scene.add(tire);
  return { tire, wheel, body, blur, flag, pole };
}