import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AirProvider } from '../context/AirContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ChatIcon, HomeIcon, Logo, UserIcon } from './Icons.jsx';
import { PageLoader } from './RouteGuards.jsx';

const NAV = [
  { to: '/', label: 'Home', icon: HomeIcon, end: true },
  { to: '/assistant', label: 'Assistant', icon: ChatIcon },
  { to: '/you', label: 'You', icon: UserIcon },
];

export function Avatar({ user, size = 32 }) {
  const initial = user?.username?.[0]?.toUpperCase() ?? '?';
  return user?.avatar ? (
    <img className="avatar" src={user.avatar} alt="" width={size} height={size} />
  ) : (
    <span className="avatar avatar--initial" style={{ width: size, height: size }} aria-hidden="true">
      {initial}
    </span>
  );
}

export function AppShell() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const firstRender = useRef(true);

  // Move focus to the new page on client-side navigation (screen readers
  // otherwise get no signal that the view changed).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus();
  }, [pathname]);

  return (
    <AirProvider>
      <div className="shell">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="topbar">
          <Link to="/" className="topbar__brand" aria-label="Smogwise home">
            <Logo />
          </Link>
          <nav className="tabs" aria-label="Main">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="tabs__link">
                <Icon />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <Link to="/you" className="topbar__me">
            <Avatar user={user} size={30} />
            <span className="sr-only">Your profile, signed in as {user?.username}</span>
          </Link>
        </header>
        <main id="main" ref={mainRef} tabIndex={-1} className="shell__main">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
        <footer className="shell__footer">
          <span>Guidance, not medical advice. Seek care for chest pain or severe breathlessness.</span>
          <Link to="/privacy">Privacy policy</Link>
        </footer>
      </div>
    </AirProvider>
  );
}
