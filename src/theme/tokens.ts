export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedThemeMode = 'light' | 'dark';

export interface ThemeTokens {
  mode: ResolvedThemeMode;
  name: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  track: string;
  sheetBg: string;
  keyBg: string;
  dockBg: string;
  dockActive: string;
  dockActiveText: string;
  cardBorder: string;
  border: string;
  borderStrong: string;
  text: string;
  textSec: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  ctaBg: string;
  ctaText: string;
  fabBg: string;
  fabText: string;
  good: string;
  goodSoft: string;
  warn: string;
  warnSoft: string;
  bad: string;
  badSoft: string;
  plannedBg: string;
  plannedBorder: string;
  plannedText: string;
  heatLow: string;
  heatMid: string;
  heatHigh: string;
  selBg: string;
  selRing: string;
  selText: string;
  selSub: string;
  todayRing: string;
  todayText: string;
  overlay: string;
  statusBarStyle: 'light' | 'dark';
  categorySwatches: string[];
}

export const WARM_PAPER: ThemeTokens = {
  mode: 'light',
  name: 'Warm Paper',
  bg: '#F4EFE7',
  surface: '#FCFBF8',
  surfaceAlt: '#ECE5D9',
  track: '#E7DFD2',
  sheetBg: '#FAF7F2',
  keyBg: '#EFE9DE',
  dockBg: 'rgba(252, 251, 248, 0.96)',
  dockActive: '#261E18',
  dockActiveText: '#FCFBF8',
  cardBorder: 'rgba(65, 47, 30, 0.08)',
  border: 'rgba(65, 47, 30, 0.10)',
  borderStrong: 'rgba(65, 47, 30, 0.20)',
  text: '#231C16',
  textSec: '#6D5F53',
  textMuted: '#9E8F80',
  accent: '#C45D3B',
  accentSoft: 'rgba(196, 93, 59, 0.12)',
  ctaBg: '#231C16',
  ctaText: '#FCFBF8',
  fabBg: '#C45D3B',
  fabText: '#FCFBF8',
  good: '#2F7D57',
  goodSoft: 'rgba(47, 125, 87, 0.13)',
  warn: '#B9781D',
  warnSoft: 'rgba(185, 120, 29, 0.13)',
  bad: '#C44545',
  badSoft: 'rgba(196, 69, 69, 0.13)',
  plannedBg: 'rgba(65, 47, 30, 0.04)',
  plannedBorder: 'rgba(65, 47, 30, 0.18)',
  plannedText: '#7D6E60',
  heatLow: 'rgba(196, 93, 59, 0.08)',
  heatMid: 'rgba(196, 93, 59, 0.17)',
  heatHigh: 'rgba(196, 69, 69, 0.18)',
  selBg: '#231C16',
  selRing: '#231C16',
  selText: '#FCFBF8',
  selSub: '#D7CCC0',
  todayRing: 'rgba(196, 93, 59, 0.6)',
  todayText: '#C45D3B',
  overlay: 'rgba(35, 25, 18, 0.42)',
  statusBarStyle: 'dark',
  categorySwatches: [
    '#2F7D57',
    '#C45D3B',
    '#A66D24',
    '#3A7499',
    '#7B5399',
    '#B54B6E',
    '#515E99',
    '#2A7F76',
    '#C44545',
    '#6C7D32',
  ],
};

export const WARM_ESPRESSO: ThemeTokens = {
  mode: 'dark',
  name: 'Warm Espresso',
  bg: '#161210',
  surface: '#211B18',
  surfaceAlt: '#2D2520',
  track: '#312823',
  sheetBg: '#1D1714',
  keyBg: '#2A221E',
  dockBg: 'rgba(35, 28, 24, 0.96)',
  dockActive: '#382D27',
  dockActiveText: '#F6EFE7',
  cardBorder: 'rgba(255, 236, 215, 0.07)',
  border: 'rgba(255, 236, 215, 0.09)',
  borderStrong: 'rgba(255, 236, 215, 0.18)',
  text: '#F6EFE7',
  textSec: '#B9A99B',
  textMuted: '#7E6F63',
  accent: '#E08E5A',
  accentSoft: 'rgba(224, 142, 90, 0.18)',
  ctaBg: '#F6EFE7',
  ctaText: '#1A1411',
  fabBg: '#E08E5A',
  fabText: '#1A120D',
  good: '#7EC699',
  goodSoft: 'rgba(126, 198, 153, 0.16)',
  warn: '#EBB85E',
  warnSoft: 'rgba(235, 184, 94, 0.16)',
  bad: '#E87A7A',
  badSoft: 'rgba(232, 122, 122, 0.16)',
  plannedBg: 'rgba(255, 236, 215, 0.03)',
  plannedBorder: 'rgba(255, 236, 215, 0.15)',
  plannedText: '#9D8C7F',
  heatLow: 'rgba(224, 142, 90, 0.12)',
  heatMid: 'rgba(224, 142, 90, 0.24)',
  heatHigh: 'rgba(232, 122, 122, 0.26)',
  selBg: '#3A2E27',
  selRing: '#F6EFE7',
  selText: '#FFFBF7',
  selSub: '#E6D6C8',
  todayRing: 'rgba(224, 142, 90, 0.65)',
  todayText: '#F0A97A',
  overlay: 'rgba(8, 5, 4, 0.72)',
  statusBarStyle: 'light',
  categorySwatches: [
    '#7EC699',
    '#E89B6C',
    '#EBC16D',
    '#8BBCD8',
    '#C7A0D9',
    '#E595A8',
    '#A8B0DC',
    '#76C7BA',
    '#E87A7A',
    '#B7C97E',
  ],
};

export const RADII = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;
