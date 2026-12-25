// コースの切り替え (I16) で古い世界を片付けるための破棄。
// geometry・material・texture を解放して scene から外す。
export function disposeObject(root) {
  root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const mats = o.material
      ? (Array.isArray(o.material) ? o.material : [o.material])
      : [];
    for (const m of mats) {
      for (const key of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'alphaMap', 'bumpMap']) {
        const t = m[key];
        if (t && typeof t.dispose === 'function') t.dispose();
      }
      // ShaderMaterial の uniform に入っているテクスチャ (I25: 鳥の絵) も解放する
      if (m.uniforms) {
        for (const u of Object.values(m.uniforms)) {
          const t = u && u.value;
          if (t && t.isTexture && typeof t.dispose === 'function') t.dispose();
        }
      }
      if (typeof m.dispose === 'function') m.dispose();
    }
  });
  if (root.parent) root.parent.remove(root);
}
