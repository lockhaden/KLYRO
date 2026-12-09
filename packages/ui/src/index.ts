/** KLYRO brand palette (working brand; see docs/brand.md). Mirrors src/tokens.css. */
export const colors = {
  background: '#0B0B12',
  surface: '#14141E',
  surfaceElevated: '#1C1B29',
  primary: '#8B5CF6',
  secondary: '#3B82F6',
  success: '#22C55E',
  warning: '#F59E0B',
  text: '#F8FAFC',
  textMuted: '#A1A1AA',
  border: '#292938',
} as const;

export type ColorToken = keyof typeof colors;
