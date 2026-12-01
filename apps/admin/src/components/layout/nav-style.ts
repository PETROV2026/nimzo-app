import { alpha } from '@mui/material/styles';

import { tokens } from '@/theme';

export const SIDEBAR_WIDTH = 240;
export const SIDEBAR_COLLAPSED_WIDTH = 64;
export const SIDEBAR_EASING = 'cubic-bezier(0.2, 0, 0, 1)';

export const navColors = {
  text: alpha(tokens.white, 0.78),
  muted: alpha(tokens.white, 0.6),
  hover: alpha(tokens.white, 0.07),
  rule: alpha(tokens.white, 0.12),
  active: alpha(tokens.teal, 0.22),
  focus: `2px solid ${tokens.sidebarHover}`,
} as const;

export const navFlyoutSx = {
  bgcolor: tokens.navFlyout,
  border: `1px solid ${navColors.rule}`,
  borderRadius: 2,
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.32)',
} as const;
