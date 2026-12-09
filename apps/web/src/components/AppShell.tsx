import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Brand } from './Brand';
import { LocaleSwitch } from './LocaleSwitch';
import { getAuth } from '../lib/api';

export function AppShell() {
  useLocation();
  const auth = getAuth();
  const isSecurity = auth?.user.role === 'ADMIN' || auth?.user.role === 'SECURITY';
  const isVolunteer = auth?.user.role === 'VOLUNTEER';

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-semibold transition ${
      isActive ? 'bg-raised text-cream' : 'text-muted hover:text-cream'
    }`;

  const desktopNav = isSecurity ? (
    <>
      <NavLink to="/" className={linkClass} end>
        Home
      </NavLink>
      <NavLink to="/admin" className={linkClass} end>
        Security console
      </NavLink>
      <NavLink to="/admin/qr" className={linkClass}>
        QR posters
      </NavLink>
    </>
  ) : isVolunteer ? (
    <>
      <NavLink to="/" className={linkClass} end>
        Home
      </NavLink>
      <NavLink to="/volunteer" className={linkClass}>
        Volunteer HQ
      </NavLink>
      <a href="/#report" className="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:text-cream">
        Report emergency
      </a>
    </>
  ) : (
    <>
      <NavLink to="/" className={linkClass} end>
        Home
      </NavLink>
      <a href="/#report" className="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:text-cream">
        Report emergency
      </a>
      <NavLink to="/volunteer/login" className={linkClass}>
        Volunteer
      </NavLink>
      <NavLink to="/admin/login" className={linkClass}>
        Security
      </NavLink>
    </>
  );

  return (
    <div className="min-h-screen bg-ink text-cream">
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(225,29,46,0.18),transparent_70%)]" />

      <header className="sticky top-0 z-40 border-b border-line/80 bg-ink/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <nav className="hidden items-center gap-1 md:flex">{desktopNav}</nav>
          <div className="flex items-center gap-2">
            <LocaleSwitch />
            {!auth ? (
              <Link
                to="/volunteer/login"
                className="hidden rounded-lg bg-sos px-3.5 py-2 text-sm font-bold text-white hover:bg-red-600 sm:inline-flex"
              >
                Sign in
              </Link>
            ) : (
              <Link
                to={isSecurity ? '/admin' : '/volunteer'}
                className="hidden rounded-lg border border-line bg-raised px-3 py-2 text-sm font-semibold text-cream hover:border-zinc-500 sm:inline-flex"
              >
                {auth.user.name.split(' ')[0]}
              </Link>
            )}
          </div>
        </div>

        <div className="border-t border-line/60 bg-ink/70 md:hidden">
          <nav className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-2 py-1.5 [scrollbar-width:none]">
            {desktopNav}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 pb-20 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-line/80">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>CampusSOS · Built for the 90-second window · Hackathon demo</p>
          <p className="flex flex-wrap gap-4">
            <Link to="/privacy" className="hover:text-cream">
              Privacy & limits
            </Link>
            <a href="tel:112" className="hover:text-cream">
              Emergency: 112
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
