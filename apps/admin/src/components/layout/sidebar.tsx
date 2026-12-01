import ChevronLeft from '@mui/icons-material/ChevronLeft';
import Box from '@mui/material/Box';
import { useMenu, type TreeMenuItem } from '@refinedev/core';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { navColors, navFlyoutSx, SIDEBAR_EASING } from '@/components/layout/nav-style';
import { tokens } from '@/theme';

export type SubmenuItem = { label: string; to: string };

type MenuGroup = { label?: string; items: TreeMenuItem[] };

function groupItems(items: TreeMenuItem[]): MenuGroup[] {
  const groups: MenuGroup[] = [];
  for (const item of items) {
    const label = item.meta?.group as string | undefined;
    const last = groups.at(-1);
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

function SidebarLink({
  to,
  icon,
  label,
  active,
  collapsed,
  onNavigate,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Box
      component={Link}
      to={to}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      className="sidebar-link"
      sx={{
        position: 'relative',
        zIndex: 1,
        display: 'flex',
        alignItems: 'center',
        minHeight: 44,
        mx: 1,
        px: 1.75,
        borderRadius: 2,
        overflow: 'hidden',
        color: active ? tokens.white : navColors.text,
        textDecoration: 'none',
        fontSize: 14,
        fontWeight: active ? 600 : 500,
        transition: 'color 150ms ease-out, background-color 150ms ease-out',
        '& .sidebar-icon': { display: 'flex', flexShrink: 0, opacity: active ? 1 : 0.8 },
        '& .sidebar-icon svg': { fontSize: 20 },
        '&:focus-visible': { outline: navColors.focus, outlineOffset: -2 },
      }}
    >
      <span className="sidebar-icon" aria-hidden>
        {icon}
      </span>
      <Box
        component="span"
        sx={{
          ml: 1.5,
          whiteSpace: 'nowrap',
          opacity: collapsed ? 0 : 1,
          transition: `opacity 160ms ${SIDEBAR_EASING}`,
        }}
      >
        {label}
      </Box>
    </Box>
  );
}

function SubmenuLinks({
  items,
  pathname,
  onNavigate,
  variant,
}: {
  items: SubmenuItem[];
  pathname: string;
  onNavigate?: () => void;
  variant: 'inline' | 'flyout';
}) {
  const inline = variant === 'inline';
  return (
    <>
      {items.map((sub) => {
        const current = pathname === sub.to;
        return (
          <li key={sub.to}>
            <Box
              component={Link}
              to={sub.to}
              onClick={onNavigate}
              aria-current={current ? 'page' : undefined}
              sx={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                minHeight: 36,
                mx: inline ? 1 : 0,
                pl: inline ? 5.75 : 3,
                pr: 2,
                borderRadius: 1.5,
                fontSize: 13,
                whiteSpace: 'nowrap',
                textDecoration: 'none',
                color: current ? tokens.white : navColors.text,
                fontWeight: current ? 600 : 400,
                transition: 'color 150ms ease-out, background-color 150ms ease-out',
                '&:hover': { color: tokens.white, bgcolor: navColors.hover },
                '&:focus-visible': { outline: navColors.focus, outlineOffset: -2 },
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  left: inline ? 21 : 11,
                  top: '50%',
                  width: 6,
                  height: 6,
                  mt: '-3px',
                  borderRadius: '50%',
                  bgcolor: tokens.teal,
                  transform: current ? 'scale(1)' : 'scale(0)',
                  transition: `transform 200ms ${SIDEBAR_EASING}`,
                },
              }}
            >
              {sub.label}
            </Box>
          </li>
        );
      })}
    </>
  );
}

function InlineSubmenu({
  items,
  label,
  open,
  pathname,
  onNavigate,
}: {
  items: SubmenuItem[];
  label: string;
  open: boolean;
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateRows: open ? '1fr' : '0fr',
        visibility: open ? 'visible' : 'hidden',
        transition: open
          ? `grid-template-rows 260ms ${SIDEBAR_EASING}`
          : `grid-template-rows 200ms ${SIDEBAR_EASING}, visibility 0s linear 200ms`,
      }}
    >
      <Box sx={{ minHeight: 0, overflow: 'hidden' }}>
        <Box
          component="ul"
          aria-label={label}
          sx={{
            position: 'relative',
            listStyle: 'none',
            m: 0,
            pt: 0.5,
            pb: 1,
            pl: 0,
            '&::before': {
              content: '""',
              position: 'absolute',
              left: 31,
              top: 4,
              bottom: 12,
              width: '1px',
              bgcolor: navColors.rule,
            },
          }}
        >
          <SubmenuLinks
            items={items}
            pathname={pathname}
            onNavigate={onNavigate}
            variant="inline"
          />
        </Box>
      </Box>
    </Box>
  );
}

function SidebarItem({
  item,
  active,
  collapsed,
  flyouts,
  pathname,
  onNavigate,
}: {
  item: TreeMenuItem;
  active: boolean;
  collapsed: boolean;
  flyouts: boolean;
  pathname: string;
  onNavigate?: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  const route = item.route ?? '/';
  const label = item.label ?? item.name;
  const submenu = (item.meta?.submenu as SubmenuItem[] | undefined) ?? [];
  const inlineOpen = active && !collapsed && submenu.length > 0;
  const showFlyout = flyouts && !inlineOpen && (collapsed || submenu.length > 0);

  function handleKeyDown(event: KeyboardEvent<HTMLLIElement>) {
    if (event.key !== 'Escape' || !showFlyout) return;
    setDismissed(true);
    event.currentTarget.querySelector<HTMLElement>('.sidebar-link')?.focus();
  }

  return (
    <Box
      component="li"
      onKeyDown={handleKeyDown}
      onMouseLeave={() => setDismissed(false)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDismissed(false);
      }}
      data-dismissed={dismissed ? '' : undefined}
      sx={{
        position: 'relative',
        '&:hover > .sidebar-link': active ? {} : { bgcolor: navColors.hover, color: tokens.white },
        '&:not([data-dismissed]):hover > .sidebar-flyout, &:not([data-dismissed]):focus-within > .sidebar-flyout':
          { visibility: 'visible', opacity: 1, transform: 'none', transitionDelay: '0s' },
      }}
    >
      <SidebarLink
        to={route}
        icon={item.icon}
        label={label}
        active={active}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />

      {submenu.length > 0 && (
        <InlineSubmenu
          items={submenu}
          label={label}
          open={inlineOpen}
          pathname={pathname}
          onNavigate={onNavigate}
        />
      )}

      {showFlyout && (
        <Box
          className="sidebar-flyout"
          sx={{
            position: 'absolute',
            left: 'calc(100% - 4px)',
            top: 0,
            zIndex: 2,
            minWidth: 200,
            p: 0.75,
            ...navFlyoutSx,
            visibility: 'hidden',
            opacity: 0,
            transform: 'translateX(-6px)',
            transition: `opacity 150ms ease-out, transform 180ms ${SIDEBAR_EASING}, visibility 0s linear 180ms`,
          }}
        >
          {collapsed && (
            <Box
              component={Link}
              to={route}
              onClick={onNavigate}
              tabIndex={-1}
              aria-hidden
              sx={{
                display: 'flex',
                alignItems: 'center',
                minHeight: 36,
                px: 1.5,
                borderRadius: 1.5,
                fontSize: 14,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                textDecoration: 'none',
                color: tokens.white,
                '&:hover': { bgcolor: navColors.hover },
              }}
            >
              {label}
            </Box>
          )}
          {submenu.length > 0 && (
            <Box
              component="ul"
              aria-label={label}
              sx={{
                listStyle: 'none',
                m: 0,
                p: 0,
                ...(collapsed && { mt: 0.5, pt: 0.5, borderTop: `1px solid ${navColors.rule}` }),
              }}
            >
              <SubmenuLinks
                items={submenu}
                pathname={pathname}
                onNavigate={onNavigate}
                variant="flyout"
              />
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}

function GroupHeading({ id, label, collapsed }: { id: string; label: string; collapsed: boolean }) {
  return (
    <Box
      id={id}
      sx={{
        position: 'relative',
        display: 'flex',
        alignItems: 'flex-end',
        height: 36,
        pl: 2.75,
        pb: 0.75,
        fontSize: 12,
        fontWeight: 600,
        letterSpacing: '0.01em',
        whiteSpace: 'nowrap',
        color: navColors.muted,
        '& > span': {
          opacity: collapsed ? 0 : 1,
          transition: `opacity 160ms ${SIDEBAR_EASING}`,
        },
        '&::after': {
          content: '""',
          position: 'absolute',
          left: 20,
          right: 20,
          bottom: 14,
          height: '1px',
          bgcolor: navColors.rule,
          opacity: collapsed ? 1 : 0,
          transition: `opacity 160ms ${SIDEBAR_EASING}`,
        },
      }}
    >
      <span>{label}</span>
    </Box>
  );
}

function useActiveIndicator(pathname: string, selectedKey: string | undefined, collapsed: boolean) {
  const containerRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const placedRef = useRef(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    function place() {
      if (!container || !indicator) return;
      const link = container.querySelector<HTMLElement>('.sidebar-link[aria-current="page"]');
      if (!link) {
        indicator.style.opacity = '0';
        return;
      }
      const top = link.getBoundingClientRect().top - container.getBoundingClientRect().top;
      const animate = placedRef.current;
      if (!animate) indicator.style.transition = 'none';
      indicator.style.transform = `translateY(${top}px)`;
      indicator.style.height = `${link.offsetHeight}px`;
      indicator.style.opacity = '1';
      if (!animate) {
        indicator.getBoundingClientRect();
        indicator.style.transition = '';
        placedRef.current = true;
      }
    }

    place();
    const list = container.querySelector(':scope > ul');
    const observer = new ResizeObserver(place);
    if (list) observer.observe(list);
    return () => observer.disconnect();
  }, [pathname, selectedKey, collapsed]);

  return { containerRef, indicatorRef };
}

export function Sidebar({
  collapsed,
  flyouts = false,
  onToggleCollapsed,
  onNavigate,
}: {
  collapsed: boolean;
  flyouts?: boolean;
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
}) {
  const { menuItems, selectedKey } = useMenu();
  const { pathname } = useLocation();
  const { containerRef, indicatorRef } = useActiveIndicator(pathname, selectedKey, collapsed);
  const groups = groupItems(menuItems);

  function isActive(item: TreeMenuItem) {
    const route = item.route ?? '/';
    return item.key === selectedKey || (route !== '/' && pathname.startsWith(`${route}/`));
  }

  return (
    <Box
      component="nav"
      aria-label="Menú principal"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        bgcolor: tokens.adminBar,
        pt: 1,
      }}
    >
      <Box ref={containerRef} sx={{ position: 'relative', flex: 1 }}>
        <Box
          ref={indicatorRef}
          aria-hidden
          sx={{
            position: 'absolute',
            top: 0,
            left: 8,
            right: 8,
            height: 44,
            borderRadius: 2,
            bgcolor: navColors.active,
            opacity: 0,
            pointerEvents: 'none',
            transition: `transform 300ms ${SIDEBAR_EASING}, height 300ms ${SIDEBAR_EASING}, opacity 150ms ease-out`,
            '&::before': {
              content: '""',
              position: 'absolute',
              left: 0,
              top: 10,
              bottom: 10,
              width: 3,
              borderRadius: '0 3px 3px 0',
              bgcolor: tokens.teal,
            },
          }}
        />
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {groups.map((group, index) => {
            const headingId = group.label ? `sidebar-group-${index}` : undefined;
            return (
              <li key={group.label ?? `group-${index}`}>
                {group.label && headingId && (
                  <GroupHeading id={headingId} label={group.label} collapsed={collapsed} />
                )}
                <Box
                  component="ul"
                  aria-labelledby={headingId}
                  sx={{
                    listStyle: 'none',
                    m: 0,
                    p: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.25,
                  }}
                >
                  {group.items.map((item) => (
                    <SidebarItem
                      key={item.key}
                      item={item}
                      active={isActive(item)}
                      collapsed={collapsed}
                      flyouts={flyouts}
                      pathname={pathname}
                      onNavigate={onNavigate}
                    />
                  ))}
                </Box>
              </li>
            );
          })}
        </Box>
      </Box>

      {onToggleCollapsed && (
        <Box sx={{ py: 1, borderTop: `1px solid ${navColors.rule}` }}>
          <Box
            component="button"
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
            sx={{
              display: 'flex',
              alignItems: 'center',
              width: (t) => `calc(100% - ${t.spacing(2)})`,
              minHeight: 40,
              mx: 1,
              px: 1.75,
              border: 0,
              borderRadius: 2,
              overflow: 'hidden',
              bgcolor: 'transparent',
              color: navColors.muted,
              font: 'inherit',
              fontSize: 13,
              cursor: 'pointer',
              transition: 'color 150ms ease-out, background-color 150ms ease-out',
              '&:hover': { bgcolor: navColors.hover, color: tokens.white },
              '&:focus-visible': { outline: navColors.focus, outlineOffset: -2 },
            }}
          >
            <ChevronLeft
              aria-hidden
              sx={{
                fontSize: 20,
                flexShrink: 0,
                transform: collapsed ? 'rotate(180deg)' : 'none',
                transition: `transform 240ms ${SIDEBAR_EASING}`,
              }}
            />
            <Box
              component="span"
              sx={{
                ml: 1.5,
                whiteSpace: 'nowrap',
                opacity: collapsed ? 0 : 1,
                transition: `opacity 160ms ${SIDEBAR_EASING}`,
              }}
            >
              Contraer menú
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  );
}
