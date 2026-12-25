// 色の組み (5 色) - ART.md の決まりに従う
export const C = {
  ember: 0xff8a4a, // 炉橙 - 夕焼けの地平・灯台の光・弾
  peach: 0xf0b9c3, // 桃雲 - 雲の海・門の光
  dawn: 0x3a5f8f,  // 暁藍 - 空の上・半球光
  moss: 0x7fa860,  // 苔緑 - 島の草
  iron: 0x6e5f55,  // 鉄岩 - 岩の底・橋・石
  brass: 0xc08a4f, // 真鍮 (小さな面のみ: 敵・塔・帯)
};

export function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }