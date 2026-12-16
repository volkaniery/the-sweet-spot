import type { SceneThemeId } from '../types/game';

export interface ThemePalette {
  id: SceneThemeId;
  bgCanvas: string;
  bgPanel: string;
  bgPanelSolid: string;
  bgElevated: string;
  bgElevatedHover: string;
  borderPixel: string;
  borderStrong: string;
  catAccent: string;
  catAccentShadow: string;
  catAccentInk: string;
  catAccentTint: string;
}

export const THEME_PALETTES: Record<SceneThemeId, ThemePalette> = {
  night: {
    id: 'night',
    bgCanvas: '#0D1017',
    bgPanel: 'rgba(14, 17, 25, 0.90)',
    bgPanelSolid: '#121621',
    bgElevated: '#1B2130',
    bgElevatedHover: '#242C3F',
    borderPixel: '#2F384D',
    borderStrong: '#4A5673',
    catAccent: '#E8B042',
    catAccentShadow: '#9A6E1B',
    catAccentInk: '#12100B',
    catAccentTint: 'rgba(232, 176, 66, 0.16)',
  },
  geography: {
    id: 'geography',
    bgCanvas: '#0A1315',
    bgPanel: 'rgba(11, 21, 24, 0.90)',
    bgPanelSolid: '#0F1C20',
    bgElevated: '#16282E',
    bgElevatedHover: '#1F363E',
    borderPixel: '#284750',
    borderStrong: '#3C6975',
    catAccent: '#3ED6A0',
    catAccentShadow: '#1D7D5A',
    catAccentInk: '#071711',
    catAccentTint: 'rgba(62, 214, 160, 0.16)',
  },
  cinema: {
    id: 'cinema',
    bgCanvas: '#140D11',
    bgPanel: 'rgba(24, 15, 20, 0.90)',
    bgPanelSolid: '#1B1117',
    bgElevated: '#291922',
    bgElevatedHover: '#37222E',
    borderPixel: '#4A2D3D',
    borderStrong: '#6E435A',
    catAccent: '#F0A838',
    catAccentShadow: '#9C6212',
    catAccentInk: '#170E05',
    catAccentTint: 'rgba(240, 168, 56, 0.16)',
  },
  science: {
    id: 'science',
    bgCanvas: '#0C0E1C',
    bgPanel: 'rgba(13, 16, 30, 0.90)',
    bgPanelSolid: '#111528',
    bgElevated: '#1A203B',
    bgElevatedHover: '#232B4F',
    borderPixel: '#313D6E',
    borderStrong: '#4B5CA3',
    catAccent: '#45D4F0',
    catAccentShadow: '#1B7B91',
    catAccentInk: '#06151A',
    catAccentTint: 'rgba(69, 212, 240, 0.16)',
  },
  wildlife: {
    id: 'wildlife',
    bgCanvas: '#15100B',
    bgPanel: 'rgba(24, 18, 12, 0.90)',
    bgPanelSolid: '#1C150E',
    bgElevated: '#2B2015',
    bgElevatedHover: '#3A2B1D',
    borderPixel: '#4E3926',
    borderStrong: '#755639',
    catAccent: '#EB8F3E',
    catAccentShadow: '#965117',
    catAccentInk: '#170C04',
    catAccentTint: 'rgba(235, 143, 62, 0.16)',
  },
  landmarks: {
    id: 'landmarks',
    bgCanvas: '#111218',
    bgPanel: 'rgba(19, 20, 28, 0.90)',
    bgPanelSolid: '#171923',
    bgElevated: '#222636',
    bgElevatedHover: '#2D3347',
    borderPixel: '#3D445E',
    borderStrong: '#5B658A',
    catAccent: '#E6C153',
    catAccentShadow: '#94771F',
    catAccentInk: '#141106',
    catAccentTint: 'rgba(230, 193, 83, 0.16)',
  },
  gaming: {
    id: 'gaming',
    bgCanvas: '#120B1A',
    bgPanel: 'rgba(20, 13, 30, 0.90)',
    bgPanelSolid: '#180F24',
    bgElevated: '#241736',
    bgElevatedHover: '#32204B',
    borderPixel: '#492E6B',
    borderStrong: '#6C459E',
    catAccent: '#F062C2',
    catAccentShadow: '#992875',
    catAccentInk: '#1A0714',
    catAccentTint: 'rgba(240, 98, 194, 0.16)',
  },
  food: {
    id: 'food',
    bgCanvas: '#160E0E',
    bgPanel: 'rgba(26, 16, 16, 0.90)',
    bgPanelSolid: '#1F1313',
    bgElevated: '#2E1C1C',
    bgElevatedHover: '#3E2626',
    borderPixel: '#543333',
    borderStrong: '#7A4B4B',
    catAccent: '#F2745C',
    catAccentShadow: '#9C3B28',
    catAccentInk: '#1A0906',
    catAccentTint: 'rgba(242, 116, 92, 0.16)',
  },
  history: {
    id: 'history',
    bgCanvas: '#12100E',
    bgPanel: 'rgba(22, 19, 16, 0.90)',
    bgPanelSolid: '#1A1713',
    bgElevated: '#26221C',
    bgElevatedHover: '#342E26',
    borderPixel: '#4A4236',
    borderStrong: '#6E6250',
    catAccent: '#D9AE6C',
    catAccentShadow: '#8A6732',
    catAccentInk: '#141008',
    catAccentTint: 'rgba(217, 174, 108, 0.16)',
  },
};

export function applyThemePalette(themeId: SceneThemeId): void {
  if (typeof document === 'undefined') return;
  const p = THEME_PALETTES[themeId];
  const root = document.documentElement;
  root.style.setProperty('--bg-canvas', p.bgCanvas);
  root.style.setProperty('--bg-panel', p.bgPanel);
  root.style.setProperty('--bg-panel-solid', p.bgPanelSolid);
  root.style.setProperty('--bg-elevated', p.bgElevated);
  root.style.setProperty('--bg-elevated-hover', p.bgElevatedHover);
  root.style.setProperty('--border-pixel', p.borderPixel);
  root.style.setProperty('--border-strong', p.borderStrong);
  root.style.setProperty('--cat-accent', p.catAccent);
  root.style.setProperty('--cat-accent-shadow', p.catAccentShadow);
  root.style.setProperty('--cat-accent-ink', p.catAccentInk);
  root.style.setProperty('--cat-accent-tint', p.catAccentTint);
}
