/** Tacticians Arena brand palette (see docs/brand.md). Mirrors src/tokens.css. */
export const colors = {
  background: '#07070C',
  surface: '#0E0E16',
  surfaceElevated: '#16161F',
  primary: '#8B5CF6',
  secondary: '#22D3EE',
  success: '#22C55E',
  warning: '#F59E0B',
  text: '#F4F4F8',
  textMuted: '#8B8BA3',
  border: '#22222F',
} as const;

export type ColorToken = keyof typeof colors;
