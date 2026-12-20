import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Compass,
  FileCheck2,
  FlaskConical,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Scale,
  Settings,
  Sun,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useOnboarding } from '../../context/OnboardingContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { ProductOnboarding } from './ProductOnboarding.jsx';

const NAV_ITEMS = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/cases', label: 'Refund Cases', icon: Scale },
  { to: '/app/policies', label: 'Policies', icon: FileCheck2 },
  { to: '/app/transactions', label: 'Transactions', icon: Receipt },
  { to: '/app/exceptions', label: 'Exceptions', icon: AlertTriangle },
  { to: '/app/reviews', label: 'Human Reviews', icon: ClipboardCheck },
  { to: '/app/evaluations', label: 'Evaluation Suites', icon: FlaskConical },
  { to: '/app/guide', label: 'Product Guide', icon: BookOpen },
  { to: '/app/organization', label: 'Organization', icon: Building2 },
  { to: '/app/settings', label: 'Settings', icon: Settings }
];

export function AppShell() {
  const { session, logout } = useAuth();
  const { startTour, guideStats } = useOnboarding();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpMenuRef = useRef(null);

  useEffect(() => {
    const openNav = () => setMobileOpen(true);
    const closeNav = () => setMobileOpen(false);
    window.addEventListener('verdict:tour-open-nav', openNav);
    window.addEventListener('verdict:tour-close-nav', closeNav);
    return () => {
      window.removeEventListener('verdict:tour-open-nav', openNav);
      window.removeEventListener('verdict:tour-close-nav', closeNav);
    };
  }, []);

  useEffect(() => {
    if (!helpOpen) return;
    const onPointerDown = (e) => {
      if (helpMenuRef.current && !helpMenuRef.current.contains(e.target)) {
        setHelpOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setHelpOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [helpOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div
        data-tour="app-brand"
        className="flex h-14 items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-4"
      >
        <NavLink to="/app/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white dark:bg-indigo-500">
            <Scale className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            VERDICT
          </span>
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="border-b border-slate-200 dark:border-zinc-800 px-4 py-3">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
          Organization
        </p>
        <p className="mt-0.5 truncate text-sm font-medium text-slate-900 dark:text-zinc-100">
          {session?.organizationName || 'Workspace'}
        </p>
        <p className="truncate font-mono text-[11px] text-slate-500 dark:text-zinc-400">
          {session?.organizationSlug}
        </p>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-200 dark:border-zinc-800 p-3">
        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-100/80 dark:bg-zinc-900 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-900 dark:text-zinc-100">
              {session?.name}
            </p>
            <p className="truncate font-mono text-[11px] text-slate-500 dark:text-zinc-400">
              {session?.role}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-rose-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-rose-400 transition-colors"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-zinc-950">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-900 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
              <Activity className="h-3.5 w-3.5 text-emerald-500" />
              <span>Evidence-Grounded Policy Engine</span>
              <span className="text-slate-300 dark:text-zinc-700">•</span>
              <span className="font-mono text-[11px]">Simulation Mode (Zero Side Effects)</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Help Menu: Permanent Replay Tour & Product Guide */}
            <div ref={helpMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setHelpOpen((prev) => !prev)}
                aria-expanded={helpOpen}
                aria-haspopup="menu"
                aria-label="Help and onboarding menu"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-900 transition-colors"
              >
                <HelpCircle className="h-3.5 w-3.5 text-indigo-500" />
                <span className="hidden sm:inline">Help</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>

              {helpOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-40 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="border-b border-slate-100 px-2.5 py-2 dark:border-zinc-800">
                    <p className="text-[11px] font-semibold text-slate-900 dark:text-zinc-100">
                      VERDICT Onboarding & Help
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-zinc-400">
                      Role: {session?.role} • Guide: {guideStats.completed}/{guideStats.total}
                    </p>
                  </div>

                  <div className="py-1 space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHelpOpen(false);
                        startTour(0);
                      }}
                      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Compass className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <div>
                        <p className="font-medium">Take a Product Tour</p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Replay the role-aware step-by-step walkthrough
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHelpOpen(false);
                        navigate('/app/guide');
                      }}
                      className="flex w-full items-start justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <div className="flex items-start gap-2.5">
                        <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <div>
                          <p className="font-medium">Product Guide</p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            Feature explorer & examiner test steps
                          </p>
                        </div>
                      </div>
                      <span className="mt-0.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {guideStats.completed}/{guideStats.total}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-900 transition-colors"
              aria-label="Toggle theme"
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-900 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      <ProductOnboarding />
    </div>
  );
}
