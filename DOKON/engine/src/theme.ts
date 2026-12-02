import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/900.css';
import '@fontsource/rubik/cyrillic-500.css';
import '@fontsource/rubik/cyrillic-700.css';
import '@fontsource/rubik/cyrillic-900.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/jetbrains-mono/cyrillic-700.css';

export const FONT = "'Rubik', 'DejaVu Sans', Arial, sans-serif";
export const MONO = "'JetBrains Mono', 'DejaVu Sans Mono', monospace";
export const W = 1920, H = 1080;
export const INK = '#2a1a2e';

export type Pal = {
  name: string;
  wallTop: string; wallBot: string; floorA: string; floorB: string;
  skyTop: string; skyBot: string;
  a1: string; a2: string; a3: string;    // акценты (мебель, декор)
  key: string; rim: string; shadow: string; vign: number;
  dark: boolean;
};

// Палитры СВОИ: тёплые/холодные ключи + акценты. Подобраны от измеренной палитры группы What-if (тёмно-синий низ + тёплые нейтрали + оранж/бирюза/красный акценты),
// но не повторяют пары конкретных кадров.
export const PALS: Record<string, Pal> = {
  warm_day: { name: 'warm_day', wallTop: '#f2dcb0', wallBot: '#e0b97f', floorA: '#b4773e', floorB: '#a06832', skyTop: '#7cc4ee', skyBot: '#d9f0fb', a1: '#d4553a', a2: '#2f8f83', a3: '#f1b73f', key: '#fff1c9', rim: '#ffe7a8', shadow: '#5a3a2a', vign: 0.28, dark: false },
  cool_day: { name: 'cool_day', wallTop: '#d7e6f2', wallBot: '#a9c4da', floorA: '#6d7f95', floorB: '#5f7087', skyTop: '#5fa8e8', skyBot: '#cfe9fb', a1: '#e0793a', a2: '#3b6ea8', a3: '#f2d15c', key: '#f4fbff', rim: '#bfe6ff', shadow: '#2c3a52', vign: 0.3, dark: false },
  dusk: { name: 'dusk', wallTop: '#7a5a86', wallBot: '#c9806b', floorA: '#4a3a5e', floorB: '#3e3050', skyTop: '#2f3f7a', skyBot: '#f2955a', a1: '#f2b63f', a2: '#d9496b', a3: '#4fb3bf', key: '#ffb27a', rim: '#ff9a6a', shadow: '#241a3a', vign: 0.4, dark: false },
  night: { name: 'night', wallTop: '#1d2744', wallBot: '#2c3a63', floorA: '#232c4a', floorB: '#1b2340', skyTop: '#070b1c', skyBot: '#1d2a55', a1: '#f2b63f', a2: '#3fb7c9', a3: '#d9496b', key: '#a9c2ff', rim: '#6fa3ff', shadow: '#05081a', vign: 0.5, dark: true },
  neon: { name: 'neon', wallTop: '#150f2e', wallBot: '#2a1a52', floorA: '#1d1440', floorB: '#150e33', skyTop: '#0a0820', skyBot: '#33177a', a1: '#ff4fa3', a2: '#35e0ff', a3: '#ffd23f', key: '#b79bff', rim: '#35e0ff', shadow: '#07041a', vign: 0.5, dark: true },
  mint: { name: 'mint', wallTop: '#d3f0e2', wallBot: '#a9dcc6', floorA: '#e6d5b0', floorB: '#d6c298', skyTop: '#6bc6e8', skyBot: '#e4f7ee', a1: '#ef6f5a', a2: '#2c7a9b', a3: '#f5c542', key: '#fffbe6', rim: '#d6fff0', shadow: '#34584c', vign: 0.25, dark: false },
  school: { name: 'school', wallTop: '#cfe0c4', wallBot: '#a7c18f', floorA: '#d8c9a5', floorB: '#c1b087', skyTop: '#6fb7ec', skyBot: '#dff2fb', a1: '#c4463a', a2: '#2f5f9a', a3: '#f0b53a', key: '#fffbe0', rim: '#f2f7c8', shadow: '#3a4a2e', vign: 0.28, dark: false },
  noir: { name: 'noir', wallTop: '#221f24', wallBot: '#34292a', floorA: '#3f3128', floorB: '#33271f', skyTop: '#0c1022', skyBot: '#1f2a4a', a1: '#e3a93a', a2: '#8e2f2d', a3: '#4b6fa6', key: '#ffd08a', rim: '#ffe3b0', shadow: '#0c0a0e', vign: 0.5, dark: true },
  mono: { name: 'mono', wallTop: '#b9bcc2', wallBot: '#8f939b', floorA: '#6e727a', floorB: '#5c6068', skyTop: '#9ea3ab', skyBot: '#d9dbe0', a1: '#7c8088', a2: '#a3a7ae', a3: '#c9ccd2', key: '#f0f1f4', rim: '#ffffff', shadow: '#2a2c30', vign: 0.35, dark: false },
};
