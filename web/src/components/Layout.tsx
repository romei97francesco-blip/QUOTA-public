import { Suspense, useLayoutEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { History, House, Plus, ShoppingBasket, UserRound } from 'lucide-react';
import { cx } from '../lib/cx';
import { useSession } from '../lib/session';
import { Avatar } from './Avatar';
import { Logo } from './Logo';
import { TabPager, isTabPath } from './TabPager';
import { LoadingBlock } from './ui';

const NAV = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/lista', label: 'Lista', icon: ShoppingBasket, end: false },
  { to: '/attivita', label: 'Attività', icon: History, end: false },
  { to: '/profilo', label: 'Profilo', icon: UserRound, end: false },
];

function todayLabel(): string {
  return new Date()
    .toLocaleDateString('it-IT', { weekday: 'short', day: '2-digit', month: 'short' })
    .replace(/\./g, '');
}

export function AppLayout() {
  const { user } = useSession();
  const location = useLocation();
  const outlet = useOutlet();
  // The FAB only makes sense where adding an expense is the primary action.
  // On the shopping list, activity, profile and the expense/settlement flows it
  // would just cover content, so it is hidden there.
  const showFab = location.pathname === '/';
  const fabTo = '/spese/nuova';
  const onTab = isTabPath(location.pathname);
  const subScrollRef = useRef<HTMLDivElement>(null);

  // Le sotto-pagine (spazio, form, …) scorrono dentro il proprio contenitore:
  // ogni nuova rotta riparte dall'alto.
  useLayoutEffect(() => {
    subScrollRef.current?.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="app-shell flex h-dvh flex-col">
      <a
        href="#contenuto"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:text-primary focus:ring-2 focus:ring-primary"
      >
        Vai al contenuto
      </a>

      {/* Sticky e opaco: WebKit usa il colore del primo elemento sticky/fixed a
          tutta larghezza in cima come riempimento della status bar, così su iOS
          non compare il velo sfocato di sistema. */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-line bg-canvas pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center gap-4 px-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Logo size="sm" />
            <span className="flex items-baseline gap-1">
              <span className="font-display text-[1.75rem] leading-none text-ink">Quota</span>
              <span className="mb-0.5 h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
            </span>
          </Link>

          <span className="label hidden sm:inline">{todayLabel()}</span>

          <div className="ml-auto flex items-center gap-3">
            <nav className="hidden items-center gap-1 md:flex" aria-label="Principale">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cx(
                      'flex items-center gap-2 rounded-lg px-3 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.12em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isActive ? 'text-primary' : 'text-muted hover:text-ink',
                    )
                  }
                >
                  <item.icon className="h-4 w-4" aria-hidden />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            {user && (
              <Link
                to="/profilo"
                aria-label="Profilo"
                className="rounded-full ring-1 ring-line transition-shadow hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
              >
                <Avatar user={user} size="sm" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="contenuto" tabIndex={-1} className="relative min-h-0 flex-1">
        {/* Il pager resta montato anche sulle sotto-pagine (spazio, form, …):
            lì è nascosto ma conserva lo scroll di ogni scheda e i suoi dati,
            così il ritorno a una scheda è istantaneo e non ricarica nulla. */}
        <div
          className={cx('h-full', !onTab && 'invisible')}
          inert={!onTab}
        >
          <TabPager />
        </div>

        {!onTab && (
          <div ref={subScrollRef} className="absolute inset-0 overflow-y-auto">
            <div className="mx-auto w-full max-w-4xl px-4 pb-[calc(env(safe-area-inset-bottom)_+_8rem)] pt-6 md:pb-16">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12, ease: 'easeOut' } }}
                  transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.6 }}
                >
                  <Suspense fallback={<LoadingBlock label="Carico…" />}>{outlet}</Suspense>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}
      </main>

      {/* Floating action button — mobile only, only where it does not cover content */}
      {showFab && (
        <Link
          to={fabTo}
          aria-label="Aggiungi spesa"
          className="group fixed bottom-[calc(env(safe-area-inset-bottom)_+_5.75rem)] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.4),4px_4px_0_0_rgba(0,0,0,0.55)] transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas md:hidden"
        >
          <Plus
            className="h-6 w-6 transition-transform duration-300 group-hover:rotate-90"
            aria-hidden
          />
        </Link>
      )}

      {/* Floating bottom navigation — mobile only */}
      <nav className="kb-nav fixed inset-x-0 bottom-0 z-40 px-3 md:hidden" aria-label="Principale">
        <div className="mx-auto mb-[calc(env(safe-area-inset-bottom)_+_0.75rem)] flex max-w-sm items-center rounded-2xl border border-line glass px-1.5 py-1.5 shadow-lift">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className="relative flex flex-1 flex-col items-center gap-1 rounded-xl py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      className="absolute inset-0 rounded-xl bg-primary-soft ring-1 ring-primary/25"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <item.icon
                    className={cx(
                      'relative h-5 w-5 transition-colors',
                      isActive ? 'text-primary' : 'text-muted',
                    )}
                    aria-hidden
                  />
                  <span
                    className={cx(
                      'relative font-mono text-[9px] font-medium uppercase tracking-[0.1em] transition-colors',
                      isActive ? 'text-primary-ink' : 'text-muted',
                    )}
                  >
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
