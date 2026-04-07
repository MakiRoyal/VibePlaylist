export const COLORS = {
  background: '#121212',
  surface: '#181818',
  surfaceLight: '#282828',
  surfaceElevated: '#333333',
  primary: '#1DB954',
  primaryDark: '#1AA34A',
  text: '#FFFFFF',
  textSecondary: '#B3B3B3',
  textMuted: '#6A6A6A',
  border: '#282828',
  error: '#E91429',
  white: '#FFFFFF',
  black: '#000000',
};

export const LIGHT_COLORS = {
  background: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceLight: '#E8E8ED',
  surfaceElevated: '#D8D8DD',
  primary: '#1DB954',
  primaryDark: '#1AA34A',
  text: '#0A0A0A',
  textSecondary: '#3C3C43',
  textMuted: '#8E8E93',
  border: '#C6C6C8',
  error: '#FF3B30',
  white: '#FFFFFF',
  black: '#000000',
};

/** Returns the right color palette based on dark/light mode */
export function getColors(isDark) {
  return isDark ? COLORS : LIGHT_COLORS;
}

export const GRADIENTS = {
  primary: ['#1DB954', '#1AA34A'],
  background: ['#121212', '#121212'],
  card: ['#181818', '#181818'],
  loading: ['#121212', '#121212'],
  vibe: ['#1DB95420', '#1DB95410'],
};

export const MOOD_GRADIENTS = {
  happy: ['#F59E0B', '#F97316'],
  sad: ['#3B82F6', '#6366F1'],
  energetic: ['#EF4444', '#F97316'],
  calm: ['#1DB954', '#06B6D4'],
  romantic: ['#EC4899', '#F43F5E'],
  melancholic: ['#6366F1', '#8B5CF6'],
  angry: ['#EF4444', '#DC2626'],
  nostalgic: ['#F59E0B', '#D97706'],
  default: ['#1DB954', '#1AA34A'],
};

export const FONTS = {
  sizes: {
    xs: 11,
    sm: 13,
    md: 16,
    lg: 18,
    xl: 22,
    xxl: 28,
    xxxl: 36,
  },
  weights: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
    extrabold: '800',
  },
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const RADIUS = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 999,
};
