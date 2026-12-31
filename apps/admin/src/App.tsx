import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined';
import BuildOutlined from '@mui/icons-material/BuildOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import LocalFireDepartmentOutlined from '@mui/icons-material/LocalFireDepartmentOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import SpaceDashboardOutlined from '@mui/icons-material/SpaceDashboardOutlined';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import { Authenticated, Refine } from '@refinedev/core';
import routerProvider, {
  DocumentTitleHandler,
  NavigateToResource,
  UnsavedChangesNotifier,
} from '@refinedev/react-router';
import { liveProvider } from '@refinedev/supabase';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router';

import { AppLayout } from '@/components/layout/app-layout';
import { OfflineNotice } from '@/components/offline-notice';
import { dataProvider } from '@/lib/data-provider';
import { supabase } from '@/lib/supabase';
import { DashboardPage } from '@/pages/dashboard';
import { SignInRedirect } from '@/components/sign-in-redirect';
import { Toaster } from '@/components/toaster';
import { LoginPage } from '@/pages/login';
import { TwoFactorPage } from '@/pages/two-factor';
import { NotFoundPage } from '@/pages/not-found';
import { authProvider } from '@/providers/auth-provider';
import { i18nProvider } from '@/providers/i18n-provider';
import { notificationProvider } from '@/providers/notification-provider';
import { theme } from '@/theme';

const loadClients = () => import('@/pages/clients');

const ClientList = lazy(() => loadClients().then((module) => ({ default: module.ClientList })));
const ClientCreate = lazy(() => loadClients().then((module) => ({ default: module.ClientCreate })));
const ClientEdit = lazy(() => loadClients().then((module) => ({ default: module.ClientEdit })));

const loadBranches = () => import('@/pages/branches');

const BranchCreate = lazy(() =>
  loadBranches().then((module) => ({ default: module.BranchCreate })),
);
const BranchEdit = lazy(() => loadBranches().then((module) => ({ default: module.BranchEdit })));
const BranchList = lazy(() => loadBranches().then((module) => ({ default: module.BranchList })));

const loadSystems = () => import('@/pages/systems');

const SystemList = lazy(() => loadSystems().then((module) => ({ default: module.SystemList })));

const loadForms = () => import('@/pages/forms');

const ServiceFormList = lazy(() =>
  loadForms().then((module) => ({ default: module.ServiceFormList })),
);
const ServiceFormCreate = lazy(() =>
  loadForms().then((module) => ({ default: module.ServiceFormCreate })),
);
const ServiceFormEdit = lazy(() =>
  loadForms().then((module) => ({ default: module.ServiceFormEdit })),
);

const loadPackages = () => import('@/pages/packages');

const PackageEdit = lazy(() => loadPackages().then((module) => ({ default: module.PackageEdit })));

const loadReports = () => import('@/pages/reports');

const ReportList = lazy(() => loadReports().then((module) => ({ default: module.ReportList })));
const ReportShow = lazy(() => loadReports().then((module) => ({ default: module.ReportShow })));

const loadMessages = () => import('@/pages/messages');

const MessageList = lazy(() => loadMessages().then((module) => ({ default: module.MessageList })));
const MessageShow = lazy(() => loadMessages().then((module) => ({ default: module.MessageShow })));

const loadAccount = () => import('@/pages/account');

const ActivatePage = lazy(() => loadAccount().then((module) => ({ default: module.ActivatePage })));
const DownloadPage = lazy(() => loadAccount().then((module) => ({ default: module.DownloadPage })));
const ContractPage = lazy(() => loadAccount().then((module) => ({ default: module.ContractPage })));

const loadCompanies = () => import('@/pages/companies');

const CompanyList = lazy(() => loadCompanies().then((module) => ({ default: module.CompanyList })));
const CompanyCreate = lazy(() =>
  loadCompanies().then((module) => ({ default: module.CompanyCreate })),
);
const CompanyEdit = lazy(() => loadCompanies().then((module) => ({ default: module.CompanyEdit })));

const loadUsers = () => import('@/pages/users');

const UserList = lazy(() => loadUsers().then((module) => ({ default: module.UserList })));
const UserCreate = lazy(() => loadUsers().then((module) => ({ default: module.UserCreate })));
const UserEdit = lazy(() => loadUsers().then((module) => ({ default: module.UserEdit })));

const loadTools = () => import('@/pages/tools');

const ToolsDiagnostics = lazy(() =>
  loadTools().then((module) => ({ default: module.ToolsDiagnostics })),
);
const ToolsQueries = lazy(() => loadTools().then((module) => ({ default: module.ToolsQueries })));
const ToolsLinks = lazy(() => loadTools().then((module) => ({ default: module.ToolsLinks })));
const ToolsBilling = lazy(() => loadTools().then((module) => ({ default: module.ToolsBilling })));
const ToolsAppRelease = lazy(() =>
  loadTools().then((module) => ({ default: module.ToolsAppRelease })),
);

function ProtectedLayout() {
  useEffect(() => {
    const id = setTimeout(() => {
      void loadClients();
      void loadBranches();
      void loadSystems();
      void loadForms();
      void loadPackages();
      void loadReports();
    }, 1500);
    return () => clearTimeout(id);
  }, []);
  return <AppLayout />;
}

function PageLoader({ label }: { label: string }) {
  return (
    <Box
      role="status"
      sx={{ display: 'grid', placeItems: 'center', gap: 1.5, py: 12, color: 'text.secondary' }}
    >
      <CircularProgress aria-hidden />
      <Typography>{label}</Typography>
    </Box>
  );
}

const resources = [
  {
    name: 'dashboard',
    list: '/',
    meta: { label: 'Escritorio', icon: <SpaceDashboardOutlined /> },
  },
  {
    name: 'clients',
    list: '/clients',
    create: '/clients/create',
    edit: '/clients/:id/edit',
    meta: {
      label: 'Clientes',
      group: 'Catálogos',
      icon: <BusinessOutlined />,
      canDelete: false,
      submenu: [
        { label: 'Todos los clientes', to: '/clients' },
        { label: 'Agregar cliente', to: '/clients/create' },
      ],
    },
  },
  {
    name: 'branches',
    list: '/branches',
    create: '/branches/create',
    edit: '/branches/:id/edit',
    meta: {
      label: 'Sucursales',
      group: 'Catálogos',
      icon: <PlaceOutlined />,
      canDelete: false,
      submenu: [
        { label: 'Todas las sucursales', to: '/branches' },
        { label: 'Agregar sucursal', to: '/branches/create' },
      ],
    },
  },
  {
    name: 'systems',
    list: '/systems',
    meta: {
      label: 'Sistemas',
      group: 'Catálogos',
      icon: <LocalFireDepartmentOutlined />,
      canDelete: false,
    },
  },
  {
    name: 'service_forms',
    list: '/forms',
    create: '/forms/create',
    edit: '/forms/:id/edit',
    meta: {
      label: 'Formatos',
      group: 'Catálogos',
      icon: <DescriptionOutlined />,
      canDelete: false,
      submenu: [
        { label: 'Todos los formatos', to: '/forms' },
        { label: 'Agregar formato', to: '/forms/create' },
      ],
    },
  },
  {
    name: 'service_packages',
    edit: '/packages/:id',
    meta: { label: 'Paquetes de servicio', hide: true, canDelete: false },
  },
  {
    name: 'service_package_forms',
    meta: { label: 'Formatos del paquete', hide: true },
  },
  {
    name: 'reports',
    list: '/reports',
    show: '/reports/:id',
    meta: {
      label: 'Reportes',
      group: 'Actividad',
      icon: <ReceiptLongOutlined />,
      canDelete: false,
    },
  },
  {
    name: 'feedback_messages',
    list: '/messages',
    show: '/messages/:id',
    meta: { label: 'Mensajes', group: 'Actividad', icon: <ChatOutlined />, canDelete: false },
  },
  {
    name: 'companies',
    list: '/companies',
    create: '/companies/create',
    edit: '/companies/:id/edit',
    meta: {
      label: 'Empresas',
      group: 'Administración',
      icon: <ApartmentOutlined />,
      canDelete: false,
      submenu: [
        { label: 'Todas las empresas', to: '/companies' },
        { label: 'Agregar empresa', to: '/companies/create' },
      ],
    },
  },
  {
    name: 'profiles',
    list: '/users',
    create: '/users/create',
    edit: '/users/:id/edit',
    meta: {
      label: 'Usuarios',
      group: 'Administración',
      icon: <GroupOutlined />,
      canDelete: false,
      submenu: [
        { label: 'Todos los usuarios', to: '/users' },
        { label: 'Agregar usuario', to: '/users/create' },
      ],
    },
  },
  {
    name: 'tools',
    list: '/tools',
    meta: {
      label: 'Herramientas',
      group: 'Administración',
      icon: <BuildOutlined />,
      submenu: [
        { label: 'Diagnóstico', to: '/tools' },
        { label: 'Consultas SQL', to: '/tools/queries' },
        { label: 'Accesos rápidos', to: '/tools/links' },
        { label: 'App Android', to: '/tools/app' },
        { label: 'Cobro', to: '/tools/billing' },
      ],
    },
  },
];

const titles: Record<string, Partial<Record<'list' | 'create' | 'edit' | 'show', string>>> = {
  dashboard: { list: 'Escritorio' },
  clients: { list: 'Clientes', create: 'Agregar cliente', edit: 'Editar cliente' },
  branches: { list: 'Sucursales', create: 'Agregar sucursal', edit: 'Editar sucursal' },
  systems: { list: 'Sistemas' },
  service_forms: { list: 'Formatos', create: 'Agregar formato', edit: 'Editar formato' },
  service_packages: { edit: 'Paquete de servicio' },
  reports: { list: 'Reportes', show: 'Reporte' },
  feedback_messages: { list: 'Mensajes', show: 'Mensaje' },
  companies: { list: 'Empresas', create: 'Agregar empresa', edit: 'Editar empresa' },
  profiles: { list: 'Usuarios', create: 'Agregar usuario', edit: 'Editar usuario' },
  tools: { list: 'Herramientas' },
};

const accountTitles: Record<string, string> = {
  '/activar': 'Crea tu contraseña',
  '/descargar': 'Descarga Nimzo',
  '/contratar': 'Contrata Nimzo',
};

const toolTitles: Record<string, string> = {
  '/tools': 'Diagnóstico',
  '/tools/queries': 'Consultas SQL',
  '/tools/links': 'Accesos rápidos',
  '/tools/app': 'App Android',
  '/tools/billing': 'Cobro',
};

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Refine
          dataProvider={dataProvider}
          liveProvider={liveProvider(supabase)}
          authProvider={authProvider}
          i18nProvider={i18nProvider}
          routerProvider={routerProvider}
          notificationProvider={notificationProvider}
          resources={resources}
          options={{
            disableTelemetry: true,
            syncWithLocation: false,
            warnWhenUnsavedChanges: true,
          }}
        >
          <Routes>
            <Route
              element={
                <Suspense fallback={<PageLoader label="Cargando…" />}>
                  <Outlet />
                </Suspense>
              }
            >
              <Route path="/activar" element={<ActivatePage />} />
              <Route path="/descargar" element={<DownloadPage />} />
              <Route path="/contratar" element={<ContractPage />} />
            </Route>
            <Route
              element={
                <Authenticated
                  key="protected"
                  loading={<PageLoader label="Verificando tu sesión…" />}
                  fallback={<SignInRedirect />}
                >
                  <Outlet />
                </Authenticated>
              }
            >
              <Route element={<ProtectedLayout />}>
                <Route index element={<DashboardPage />} />
                <Route
                  path="/clients"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando clientes…" />}>
                      <Outlet />
                    </Suspense>
                  }
                >
                  <Route index element={<ClientList />} />
                  <Route path="create" element={<ClientCreate />} />
                  <Route path=":id/edit" element={<ClientEdit />} />
                </Route>
                <Route
                  path="/branches"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando sucursales…" />}>
                      <Outlet />
                    </Suspense>
                  }
                >
                  <Route index element={<BranchList />} />
                  <Route path="create" element={<BranchCreate />} />
                  <Route path=":id/edit" element={<BranchEdit />} />
                </Route>
                <Route
                  path="/systems"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando sistemas…" />}>
                      <SystemList />
                    </Suspense>
                  }
                />
                <Route
                  path="/forms"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando formatos…" />}>
                      <Outlet />
                    </Suspense>
                  }
                >
                  <Route index element={<ServiceFormList />} />
                  <Route path="create" element={<ServiceFormCreate />} />
                  <Route path=":id/edit" element={<ServiceFormEdit />} />
                </Route>
                <Route
                  path="/packages/:id"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando paquete…" />}>
                      <PackageEdit />
                    </Suspense>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando reportes…" />}>
                      <Outlet />
                    </Suspense>
                  }
                >
                  <Route index element={<ReportList />} />
                  <Route path=":id" element={<ReportShow />} />
                </Route>
                <Route
                  path="/messages"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando mensajes…" />}>
                      <Outlet />
                    </Suspense>
                  }
                >
                  <Route index element={<MessageList />} />
                  <Route path=":id" element={<MessageShow />} />
                </Route>
                <Route
                  path="/companies"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando empresas…" />}>
                      <Outlet />
                    </Suspense>
                  }
                >
                  <Route index element={<CompanyList />} />
                  <Route path="create" element={<CompanyCreate />} />
                  <Route path=":id/edit" element={<CompanyEdit />} />
                </Route>
                <Route
                  path="/users"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando usuarios…" />}>
                      <Outlet />
                    </Suspense>
                  }
                >
                  <Route index element={<UserList />} />
                  <Route path="create" element={<UserCreate />} />
                  <Route path=":id/edit" element={<UserEdit />} />
                </Route>
                <Route
                  path="/tools"
                  element={
                    <Suspense fallback={<PageLoader label="Cargando herramientas…" />}>
                      <Outlet />
                    </Suspense>
                  }
                >
                  <Route index element={<ToolsDiagnostics />} />
                  <Route path="queries" element={<ToolsQueries />} />
                  <Route path="links" element={<ToolsLinks />} />
                  <Route path="app" element={<ToolsAppRelease />} />
                  <Route path="billing" element={<ToolsBilling />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>

            <Route
              element={
                <Authenticated
                  key="public"
                  loading={<PageLoader label="Verificando tu sesión…" />}
                  fallback={<Outlet />}
                >
                  <NavigateToResource resource="dashboard" />
                </Authenticated>
              }
            >
              <Route path="/login" element={<LoginPage />} />
              <Route path="/two-factor" element={<TwoFactorPage />} />
            </Route>
          </Routes>
          <UnsavedChangesNotifier />
          <OfflineNotice />
          <DocumentTitleHandler
            handler={({ resource, action, pathname }) => {
              const toolTitle = pathname
                ? (toolTitles[pathname] ?? accountTitles[pathname])
                : undefined;
              if (toolTitle) return `${toolTitle} | Nimzo`;
              const pages = resource?.name ? titles[resource.name] : undefined;
              const title = pages?.[action as 'list' | 'create' | 'edit' | 'show'] ?? pages?.list;
              return title ? `${title} | Nimzo` : 'Nimzo';
            }}
          />
        </Refine>
        <Toaster />
      </ThemeProvider>
    </BrowserRouter>
  );
}
