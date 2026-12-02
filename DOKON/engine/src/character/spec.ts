// Описание персонажа = сборка из частей. Ничего случайного: всё задаётся значениями.
export type Age = 'child' | 'teen' | 'adult' | 'elder';
export type CharSpec = {
  id: string;
  age: Age;
  build?: 'slim' | 'normal' | 'broad';
  skin: string;
  headShape?: 'round' | 'oval' | 'square' | 'heart';
  hair: { style: string; color: string };
  brow?: string;           // цвет бровей (по умолчанию темнее волос)
  eye?: string;            // цвет радужки
  lashes?: boolean;
  top: { style: string; color: string; color2?: string };
  bottom: { style: string; color: string };
  shoes?: { style: string; color: string };
  accessories?: string[];  // glasses_round, glasses_square, beanie, cap, headphones, scarf, backpack, beard, stubble, mustache, freckles, earrings, bandage, wrinkles, bow
  accent?: string;
  faceStyle?: 'big' | 'dot';   // big — большие глаза с ресницами, dot — глаза-точки
  // ---- стиль «stick» (силуэтные фигуры с шарообразной головой): цвет тела и пропорции задают узнаваемость
  look?: 'stick' | 'toon';
  body?: string;           // цвет тела/головы (главный признак различия)
  height?: number;         // 0.7..1.2 — множитель роста
  thick?: number;          // 0.8..1.6 — толщина тела/конечностей
  headSize?: number;       // 0.85..1.25 — множитель головы
  face?: 'none' | 'eyes';  // по умолчанию без лица (как у референса)
};

export type Dims = {
  legL: number; torsoH: number; neckL: number; headRx: number; headRy: number;
  shW: number; hipW: number; armU: number; armF: number; armW: number; legW: number; handS: number; footL: number; footW: number;
  scale: number; hunch: number; browW: number; browY: number;
};

export function dimsOf(s: CharSpec): Dims {
  // Пропорции «большая голова»: голова ≈ 40–45 % роста, короткое мягкое тело, тонкие конечности (подход референса, но свои числа)
  let d: Dims;
  switch (s.age) {
    case 'child': d = { legL: 56, torsoH: 64, neckL: 4, headRx: 78, headRy: 74, shW: 70, hipW: 58, armU: 34, armF: 32, armW: 12, legW: 15, handS: 0.8, footL: 24, footW: 15, scale: 1, hunch: 0, browW: 5, browY: 0 }; break;
    case 'teen': d = { legL: 80, torsoH: 80, neckL: 6, headRx: 74, headRy: 72, shW: 84, hipW: 68, armU: 44, armF: 40, armW: 13, legW: 17, handS: 0.88, footL: 28, footW: 17, scale: 1, hunch: 0, browW: 5.2, browY: 0 }; break;
    case 'elder': d = { legL: 84, torsoH: 88, neckL: 6, headRx: 70, headRy: 70, shW: 92, hipW: 78, armU: 44, armF: 40, armW: 14, legW: 18, handS: 0.92, footL: 28, footW: 17, scale: 0.97, hunch: 1, browW: 6, browY: 2 }; break;
    default: d = { legL: 96, torsoH: 92, neckL: 7, headRx: 72, headRy: 72, shW: 96, hipW: 74, armU: 48, armF: 44, armW: 14, legW: 18, handS: 0.95, footL: 31, footW: 18, scale: 1, hunch: 0, browW: 5.6, browY: 0 };
  }
  const b = s.build || 'normal';
  const k = b === 'slim' ? 0.88 : b === 'broad' ? 1.2 : 1;
  d.shW *= k; d.hipW *= k; if (b === 'broad') { d.armW *= 1.12; d.legW *= 1.12; } if (b === 'slim') { d.armW *= 0.94; d.legW *= 0.94; }
  return d;
}

// Базовые типы (сборка из частей; пользователь/режиссёр может менять любую часть). Лица/причёски/одежда — свои.
export const BASE: Record<string, CharSpec> = {
  kid_girl: { id: 'kid_girl', age: 'child', skin: '#f2c9a5', headShape: 'round', hair: { style: 'twin_buns', color: '#4a2e22' }, lashes: true, eye: '#3a6f8f', top: { style: 'dress', color: '#2fa39a', color2: '#f2d15c' }, bottom: { style: 'dress', color: '#2fa39a' }, shoes: { style: 'sneaker', color: '#f4efe4' }, accessories: ['freckles'] },
  kid_boy: { id: 'kid_boy', faceStyle: 'dot', age: 'child', skin: '#9b6a48', headShape: 'round', hair: { style: 'curly', color: '#1f1612' }, eye: '#3b2a20', top: { style: 'hoodie', color: '#e0793a', color2: '#f4efe4' }, bottom: { style: 'shorts', color: '#3d4a6b' }, shoes: { style: 'sneaker', color: '#e9e4d8' }, accessories: [] },
  teen_girl: { id: 'teen_girl', age: 'teen', skin: '#e8b995', headShape: 'oval', hair: { style: 'ponytail', color: '#7a3b2a' }, lashes: true, eye: '#5a8b4d', top: { style: 'tshirt', color: '#d9496b', color2: '#f4efe4' }, bottom: { style: 'jeans', color: '#35527c' }, shoes: { style: 'sneaker', color: '#f4efe4' }, accessories: ['earrings'] },
  teen_boy: { id: 'teen_boy', faceStyle: 'dot', age: 'teen', skin: '#c68e63', headShape: 'square', hair: { style: 'spiky', color: '#2b1f1a' }, eye: '#3b2a20', top: { style: 'jacket', color: '#3a7d5c', color2: '#f4efe4' }, bottom: { style: 'jeans', color: '#2c3550' }, shoes: { style: 'sneaker', color: '#d8d1c0' }, accessories: ['headphones'] },
  woman: { id: 'woman', age: 'adult', build: 'slim', skin: '#f0c7a0', headShape: 'heart', hair: { style: 'bob', color: '#17110f' }, lashes: true, eye: '#4b3426', top: { style: 'shirt', color: '#f4efe4', color2: '#b0413e' }, bottom: { style: 'skirt', color: '#2c3550' }, shoes: { style: 'boot', color: '#3a2a22' }, accessories: ['earrings'] },
  man: { id: 'man', faceStyle: 'dot', age: 'adult', build: 'broad', skin: '#7a4d34', headShape: 'square', hair: { style: 'crop', color: '#15100d' }, eye: '#2a1c14', top: { style: 'sweater', color: '#546a8f' }, bottom: { style: 'trousers', color: '#3b3a3e' }, shoes: { style: 'shoe', color: '#2a2220' }, accessories: ['beard'] },
  elder_woman: { id: 'elder_woman', age: 'elder', build: 'normal', skin: '#e6bf9f', headShape: 'round', hair: { style: 'bun', color: '#cfcfd2' }, lashes: false, eye: '#5d7f90', top: { style: 'cardigan', color: '#8b4f6a', color2: '#e6d7c2' }, bottom: { style: 'skirt', color: '#4b4150' }, shoes: { style: 'shoe', color: '#4a3a34' }, accessories: ['glasses_round', 'wrinkles'] },
  elder_man: { id: 'elder_man', faceStyle: 'dot', age: 'elder', build: 'normal', skin: '#d9a984', headShape: 'oval', hair: { style: 'elder_thin', color: '#d4d4d6' }, eye: '#47616f', top: { style: 'shirt', color: '#7a8a5a', color2: '#e6d7c2' }, bottom: { style: 'trousers', color: '#5a4b3c' }, shoes: { style: 'shoe', color: '#3a2c26' }, accessories: ['mustache', 'glasses_square', 'wrinkles'] },
};

// спецификация из раскадровки: {base:'woman', skin:..., hair:{...}} → полный CharSpec
export const resolveSpec = (x: any): CharSpec => (x && x.base && (BASE as any)[x.base] ? ({ ...(BASE as any)[x.base], ...x, hair: { ...(BASE as any)[x.base].hair, ...(x.hair || {}) } } as CharSpec) : x);
