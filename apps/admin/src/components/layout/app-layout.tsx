import AddIcon from '@mui/icons-material/Add';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import PersonIcon from '@mui/icons-material/Person';
import SearchIcon from '@mui/icons-material/Search';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import iconWhite from '@nimzo/brand/logos/icon-white.webp';
import { useGetIdentity, useLogout } from '@refinedev/core';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router';

import {
  navColors,
  navFlyoutSx,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_EASING,
  SIDEBAR_WIDTH,
} from '@/components/layout/nav-style';
import { Sidebar } from '@/components/layout/sidebar';
import type { Identity } from '@/providers/auth-provider';
import { ADMIN_BAR_HEIGHT, theme, tokens } from '@/theme';

const loadGlobalSearch = () => import('@/components/global-search/global-search');

const GlobalSearch = lazy(() =>
  loadGlobalSearch().then((module) => ({ default: module.GlobalSearch })),
);

const COLLAPSED_KEY = 'nimzo.sidebar.collapsed';

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

const adminBarMenuProps = {
  slotProps: {
    paper: {
      sx: { ...navFlyoutSx, mt: 0.75, minWidth: 200, color: tokens.white },
    },
    list: {
      sx: {
        p: 0.75,
        '& .MuiMenuItem-root': {
          minHeight: 36,
          px: 1.5,
          borderRadius: 1.5,
          fontSize: 14,
          color: navColors.text,
          transition: 'color 150ms ease-out, background-color 150ms ease-out',
        },
        '& .MuiMenuItem-root:hover, & .MuiMenuItem-root.Mui-focusVisible': {
          bgcolor: navColors.hover,
          color: tokens.white,
        },
        '& .MuiMenuItem-root.Mui-focusVisible': {
          outline: navColors.focus,
          outlineOffset: -2,
        },
        '& .MuiListItemIcon-root': { color: 'inherit', minWidth: 30 },
        '& .MuiDivider-root': { borderColor: navColors.rule, my: 0.75 },
      },
    },
  },
  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
  transformOrigin: { vertical: 'top', horizontal: 'left' },
} as const;

function AdminBar({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const { data: identity } = useGetIdentity<Identity>();
  const { mutate: logout } = useLogout();
  const [addAnchor, setAddAnchor] = useState<HTMLElement | null>(null);
  const [userAnchor, setUserAnchor] = useState<HTMLElement | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K';

  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const barButton = {
    color: tokens.white,
    minHeight: ADMIN_BAR_HEIGHT,
    borderRadius: 0,
    px: 1.25,
    fontWeight: 500,
    transition: 'color 150ms ease-out, background-color 150ms ease-out',
    '&:hover, &[aria-expanded="true"]': { bgcolor: navColors.hover, color: tokens.white },
    '&.Mui-focusVisible': { outline: navColors.focus, outlineOffset: -2 },
  } as const;

  return (
    <AppBar
      position="fixed"
      elevation={0}
      sx={{
        bgcolor: tokens.adminBar,
        height: ADMIN_BAR_HEIGHT,
        zIndex: (t) => t.zIndex.drawer + 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', height: '100%', pr: 1 }}>
        {onOpenMenu && (
          <IconButton aria-label="Abrir menú" onClick={onOpenMenu} sx={{ ...barButton, px: 1.5 }}>
            <MenuIcon fontSize="small" />
          </IconButton>
        )}
        <Button component={Link} to="/" sx={barButton} aria-label="Nimzo, ir al escritorio">
          <Box component="img" src={iconWhite} alt="" sx={{ height: 20, mr: 1 }} />
          Nimzo
        </Button>
        <Button
          sx={barButton}
          startIcon={<AddIcon fontSize="small" />}
          aria-haspopup="menu"
          aria-expanded={Boolean(addAnchor)}
          onClick={(event) => setAddAnchor(event.currentTarget)}
        >
          Agregar
        </Button>
        <Menu
          {...adminBarMenuProps}
          anchorEl={addAnchor}
          open={Boolean(addAnchor)}
          onClose={() => setAddAnchor(null)}
        >
          <MenuItem component={Link} to="/clients/create" onClick={() => setAddAnchor(null)}>
            Cliente
          </MenuItem>
          <MenuItem component={Link} to="/branches/create" onClick={() => setAddAnchor(null)}>
            Sucursal
          </MenuItem>
          <MenuItem component={Link} to="/forms/create" onClick={() => setAddAnchor(null)}>
            Formato
          </MenuItem>
          <MenuItem component={Link} to="/companies/create" onClick={() => setAddAnchor(null)}>
            Empresa
          </MenuItem>
          <MenuItem component={Link} to="/users/create" onClick={() => setAddAnchor(null)}>
            Usuario
          </MenuItem>
        </Menu>

        <Button
          sx={barButton}
          startIcon={<SearchIcon fontSize="small" />}
          aria-haspopup="dialog"
          aria-keyshortcuts="Meta+K Control+K"
          onClick={() => setSearchOpen(true)}
          onMouseEnter={() => void loadGlobalSearch()}
          onFocus={() => void loadGlobalSearch()}
        >
          Buscar
          <Box
            component="kbd"
            aria-hidden
            sx={{
              display: { xs: 'none', sm: 'inline' },
              '@media (pointer: coarse)': { display: 'none' },
              ml: 1,
              px: 0.75,
              border: '1px solid rgba(255,255,255,0.28)',
              borderRadius: 0.75,
              fontFamily: 'inherit',
              fontSize: 12,
              color: 'rgba(255,255,255,0.8)',
            }}
          >
            {shortcut}
          </Box>
        </Button>
        {searchOpen && (
          <Suspense fallback={null}>
            <GlobalSearch open onClose={() => setSearchOpen(false)} />
          </Suspense>
        )}

        <Box sx={{ flex: 1 }} />

        {identity && (
          <>
            <Button
              sx={barButton}
              aria-haspopup="menu"
              aria-expanded={Boolean(userAnchor)}
              onClick={(event) => setUserAnchor(event.currentTarget)}
            >
              Hola, {identity.fullName}
              <Avatar
                sx={{
                  ml: 1,
                  width: 28,
                  height: 28,
                  bgcolor: tokens.tealText,
                  color: tokens.white,
                }}
              >
                <PersonIcon sx={{ fontSize: 20 }} />
              </Avatar>
            </Button>
            <Menu
              {...adminBarMenuProps}
              anchorEl={userAnchor}
              open={Boolean(userAnchor)}
              onClose={() => setUserAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
              <ListSubheader
                role="presentation"
                sx={{
                  px: 1.75,
                  py: 1,
                  minWidth: 220,
                  position: 'static',
                  lineHeight: 1.45,
                  bgcolor: 'transparent',
                  color: 'inherit',
                }}
              >
                <Typography sx={{ fontWeight: 600 }}>{identity.fullName}</Typography>
                <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.72)' }}>
                  {identity.email}
                </Typography>
              </ListSubheader>
              <Divider component="li" role="separator" />
              <MenuItem onClick={() => logout()}>
                <ListItemIcon>
                  <LogoutIcon fontSize="small" />
                </ListItemIcon>
                Cerrar sesión
              </MenuItem>
            </Menu>
          </>
        )}
      </Box>
    </AppBar>
  );
}

export function AppLayout() {
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  function toggleCollapsed() {
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, value ? '0' : '1');
      } catch {}
      return !value;
    });
  }

  const width = collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Box
        component="a"
        href="#main-content"
        sx={{
          position: 'fixed',
          top: 8,
          left: 8,
          zIndex: (t) => t.zIndex.tooltip,
          px: 2,
          py: 1.25,
          borderRadius: 1,
          bgcolor: tokens.white,
          color: tokens.tealDark,
          fontWeight: 600,
          textDecoration: 'none',
          outline: `2px solid ${tokens.tealDark}`,
          transform: 'translateY(-200%)',
          '&:focus': { transform: 'none' },
        }}
      >
        Saltar al contenido
      </Box>
      <AdminBar onOpenMenu={isDesktop ? undefined : () => setMobileOpen(true)} />

      {isDesktop ? (
        <Box
          sx={{
            position: 'fixed',
            top: ADMIN_BAR_HEIGHT,
            bottom: 0,
            left: 0,
            width,
            zIndex: (t) => t.zIndex.drawer,
            transition: `width 240ms ${SIDEBAR_EASING}`,
          }}
        >
          <Sidebar collapsed={collapsed} flyouts onToggleCollapsed={toggleCollapsed} />
        </Box>
      ) : (
        <Drawer
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          slotProps={{
            paper: { sx: { width: 264, bgcolor: tokens.adminBar, pt: `${ADMIN_BAR_HEIGHT}px` } },
          }}
        >
          <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </Drawer>
      )}

      <Box
        component="main"
        id="main-content"
        tabIndex={-1}
        sx={{
          '&:focus': { outline: 'none' },
          ml: isDesktop ? `${width}px` : 0,
          pt: `${ADMIN_BAR_HEIGHT + 20}px`,
          px: { xs: 2, sm: 2.5 },
          pb: 5,
          transition: `margin-left 240ms ${SIDEBAR_EASING}`,
        }}
      >
        <Outlet />
      </Box>
    </Box>
  );
}
