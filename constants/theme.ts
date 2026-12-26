/**
 * FlowState brand palette — aligned with the logo's blue → cyan → purple gradient on black.
 */

import { Platform } from 'react-native';

export const Brand = {
  primary: '#3A86FF',
  cyan: '#5CE1E6',
  purple: '#8338EC',
  navy: '#1B2A4A',
  black: '#000000',
  darkSurface: '#12121A',
  darkElevated: '#1A1A24',
  lightSurface: '#FFFFFF',
  lightBackground: '#F8FAFF',
  gradient: ['#8338EC', '#3A86FF', '#5CE1E6'] as const,
  gradientShort: ['#3A86FF', '#5CE1E6'] as const,
};

export const Colors = {
  light: {
    text: '#0F172A',
    background: Brand.lightBackground,
    surface: Brand.lightSurface,
    tint: Brand.primary,
    icon: '#64748B',
    tabIconDefault: '#64748B',
    tabIconSelected: Brand.primary,
    accent: Brand.cyan,
    accentSecondary: Brand.purple,
  },
  dark: {
    text: '#F1F5F9',
    background: Brand.black,
    surface: Brand.darkSurface,
    tint: Brand.cyan,
    icon: '#94A3B8',
    tabIconDefault: '#94A3B8',
    tabIconSelected: Brand.cyan,
    accent: Brand.primary,
    accentSecondary: Brand.purple,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
